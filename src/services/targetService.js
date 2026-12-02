import { WDS_OPERATIONS } from "./wdsOperations.js";

const DEFAULT_TIMEOUT_MS = 15_000;
const DEFAULT_MAX_RESPONSE_BYTES = 32 * 1024 * 1024;
const MAX_ATTEMPTS = 3;
const BASE_PATH = "/t1/wds/rest";

function parseResponseBody(contentType, text) {
  if (!text) return null;
  if (contentType.includes("application/json")) {
    try {
      return JSON.parse(text);
    } catch {
      return text;
    }
  }
  return text;
}

function retryDelay(response, attempt) {
  const retryAfter = Number(response?.headers?.get("retry-after"));
  if (Number.isFinite(retryAfter) && retryAfter >= 0) {
    return Math.min(retryAfter * 1000, 5_000);
  }
  return Math.min(250 * (2 ** attempt), 2_000);
}

function matchesDocumentedEndpoint(path) {
  const normalized = String(path ?? "").replace(/^\/+/, "");
  const patterns = [
    /^getChangedSeriesList$/,
    /^getChangedCubeList(?:\/\d{4}-\d{2}-\d{2})?$/,
    /^getCubeMetadata$/,
    /^getSeriesInfoFromCubePidCoord$/,
    /^getSeriesInfoFromVector$/,
    /^getAllCubesList$/,
    /^getAllCubesListLite$/,
    /^getChangedSeriesDataFromCubePidCoord$/,
    /^getChangedSeriesDataFromVector$/,
    /^getDataFromCubePidCoordAndLatestNPeriods$/,
    /^getDataFromVectorsAndLatestNPeriods$/,
    /^getBulkVectorDataByRange$/,
    /^getDataFromVectorByReferencePeriodRange$/,
    /^getFullTableDownloadCSV\/\d{5,10}\/(?:en|fr)$/,
    /^getFullTableDownloadSDMX\/\d{5,10}$/,
    /^getCodeSets$/
  ];
  return patterns.some((pattern) => pattern.test(normalized));
}

export class TargetServiceClient {
  constructor({
    baseUrl = "https://www150.statcan.gc.ca/t1/wds/rest",
    timeoutMs = DEFAULT_TIMEOUT_MS,
    maxResponseBytes = DEFAULT_MAX_RESPONSE_BYTES
  } = {}) {
    this.baseUrl = String(baseUrl).trim().replace(/\/+$/, "");
    this.timeoutMs = Number(timeoutMs) > 0 ? Number(timeoutMs) : DEFAULT_TIMEOUT_MS;
    this.maxResponseBytes = Number(maxResponseBytes) > 0
      ? Number(maxResponseBytes)
      : DEFAULT_MAX_RESPONSE_BYTES;
    this.base = new URL(`${this.baseUrl}/`);
    if (this.base.username || this.base.password || this.base.search || this.base.hash) {
      throw new Error("Statistics Canada WDS base URL must not contain credentials, query, or fragment");
    }
    if (!["http:", "https:"].includes(this.base.protocol)) {
      throw new Error("Statistics Canada WDS base URL must use HTTP or HTTPS");
    }
    this.apiPrefix = this.base.pathname.replace(/\/+$/, "");
  }

  getConnectionInfo() {
    return {
      provider: "Statistics Canada Web Data Service",
      baseUrl: this.baseUrl,
      timeoutMs: this.timeoutMs,
      authentication: "public API; no upstream credentials configured",
      apiVersion: "WDS REST"
    };
  }

  listKnownEndpoints() {
    return WDS_OPERATIONS.map(({ method, path, operationId, toolName, classification }) => ({
      method,
      path: `${BASE_PATH}/${path}`,
      operationId,
      toolName,
      classification
    }));
  }

  async request({ method = "GET", path = "", query, body, headers = {} } = {}) {
    const upperMethod = String(method).toUpperCase();
    const normalizedPath = String(path).trim().replace(/^\/+/, "");
    if (!["GET", "POST"].includes(upperMethod) || !matchesDocumentedEndpoint(normalizedPath)) {
      throw Object.assign(new Error("Only documented read-only Statistics Canada WDS endpoints are supported"), {
        status: 400
      });
    }
    if (upperMethod === "GET" && body !== undefined && body !== null) {
      throw Object.assign(new Error("GET requests cannot include a request body"), { status: 400 });
    }

    const url = new URL(normalizedPath, `${this.baseUrl}/`);
    if (url.origin !== this.base.origin || !url.pathname.startsWith(`${this.apiPrefix}/`)) {
      throw Object.assign(new Error("Request path is outside the configured Statistics Canada WDS API base"), {
        status: 400
      });
    }
    if (query && typeof query === "object") {
      for (const [key, value] of Object.entries(query)) {
        if (value !== undefined && value !== null) url.searchParams.set(key, String(value));
      }
    }

    const requestHeaders = {
      Accept: "application/json, text/plain, application/xml, text/xml"
    };
    for (const [name, value] of Object.entries(headers ?? {})) {
      const lowerName = name.toLowerCase();
      if (!["accept", "content-type", "accept-language"].includes(lowerName)) {
        throw Object.assign(new Error(`Unsupported upstream request header: ${name}`), { status: 400 });
      }
      requestHeaders[name] = String(value);
    }

    let payload;
    if (body !== undefined && body !== null) {
      payload = JSON.stringify(body);
      if (!requestHeaders["Content-Type"] && !requestHeaders["content-type"]) {
        requestHeaders["Content-Type"] = "application/json";
      }
    }

    let lastError;
    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), this.timeoutMs);
      let response;
      try {
        response = await fetch(url, {
          method: upperMethod,
          headers: requestHeaders,
          body: payload,
          signal: controller.signal,
          redirect: "error"
        });
        const contentLength = Number(response.headers.get("content-length") ?? 0);
        if (contentLength > this.maxResponseBytes) {
          throw Object.assign(new Error("Statistics Canada response exceeds configured size limit"), {
            status: 502
          });
        }
        const text = await response.text();
        if (Buffer.byteLength(text, "utf8") > this.maxResponseBytes) {
          throw Object.assign(new Error("Statistics Canada response exceeds configured size limit"), {
            status: 502
          });
        }
        const contentType = String(response.headers.get("content-type") ?? "");
        const parsed = parseResponseBody(contentType, text);
        if (!response.ok) {
          const error = new Error(
            `Statistics Canada WDS request failed: ${upperMethod} ${url.pathname} -> ${response.status}`
          );
          error.status = response.status;
          error.response = parsed;
          if ((response.status === 429 || response.status >= 500) && attempt < MAX_ATTEMPTS - 1) {
            await new Promise((resolve) => setTimeout(resolve, retryDelay(response, attempt)));
            continue;
          }
          throw error;
        }
        return {
          method: upperMethod,
          path: url.pathname,
          status: response.status,
          contentType,
          data: parsed
        };
      } catch (error) {
        lastError = error;
        if (error?.status || attempt >= MAX_ATTEMPTS - 1) throw error;
        await new Promise((resolve) => setTimeout(resolve, retryDelay(response, attempt)));
      } finally {
        clearTimeout(timeoutId);
      }
    }
    throw lastError;
  }

  async healthCheck() {
    const result = await this.request({ method: "GET", path: "getCodeSets" });
    return {
      ok: true,
      status: result.status,
      provider: "Statistics Canada Web Data Service",
      check: "getCodeSets",
      dataAvailable: result.data !== null
    };
  }
}
