import assert from "node:assert/strict";
import http from "node:http";
import test from "node:test";

import { createMcpServer } from "../src/mcp/server.js";
import { TargetServiceClient } from "../src/services/targetService.js";
import { WDS_OPERATIONS } from "../src/services/wdsOperations.js";

function argsFor(operationId) {
  const coord = { productId: 35100003, coordinate: "1.12.0.0.0.0.0.0.0.0" };
  const vector = { vectorId: 32164132 };
  const releaseDateTime = "2018-03-31T19:00";
  switch (operationId) {
    case "getChangedCubeList": return { releaseDate: "2020-01-31" };
    case "getCubeMetadata": return { productIds: [35100003] };
    case "getSeriesInfoFromCubePidCoord":
    case "getChangedSeriesDataFromCubePidCoord": return { series: [coord] };
    case "getSeriesInfoFromVector":
    case "getChangedSeriesDataFromVector": return { vectorIds: [32164132] };
    case "getDataFromCubePidCoordAndLatestNPeriods": return { series: [{ ...coord, latestN: 3 }] };
    case "getDataFromVectorsAndLatestNPeriods": return { series: [{ ...vector, latestN: 3 }] };
    case "getBulkVectorDataByRange": return {
      vectorIds: [32164132],
      startDataPointReleaseDate: "2015-12-01T08:30",
      endDataPointReleaseDate: releaseDateTime
    };
    case "getDataFromVectorByReferencePeriodRange": return {
      vectorIds: [32164132],
      startRefPeriod: "2016-01-01",
      endReferencePeriod: "2017-01-01"
    };
    case "getFullTableDownloadCSV": return { productId: 35100003, language: "en" };
    case "getFullTableDownloadSDMX": return { productId: 35100003 };
    default: return {};
  }
}

function clientMock(calls) {
  return {
    getConnectionInfo: () => ({ provider: "Statistics Canada Web Data Service" }),
    listKnownEndpoints: () => [],
    healthCheck: async () => ({ ok: true, status: 200 }),
    async request(request) {
      calls.push(request);
      return { status: 200, ...request };
    }
  };
}

test("all documented WDS methods register dedicated schema-validated tools", async () => {
  assert.equal(WDS_OPERATIONS.length, 16);
  const calls = [];
  const server = createMcpServer({
    name: "statistics-canada-mcp",
    version: "0.1.0",
    serviceClient: clientMock(calls)
  });

  for (const operation of WDS_OPERATIONS) {
    const tool = server._registeredTools[operation.toolName];
    assert.ok(tool, `Missing ${operation.toolName}`);
    const result = await tool.handler(argsFor(operation.operationId));
    const payload = JSON.parse(result.content[0].text);
    assert.equal(payload.ok, true, operation.operationId);
  }
  assert.equal(calls.length, 16);
  assert.deepEqual(calls.map((entry) => entry.path), [
    "getChangedSeriesList",
    "getChangedCubeList/2020-01-31",
    "getCubeMetadata",
    "getSeriesInfoFromCubePidCoord",
    "getSeriesInfoFromVector",
    "getAllCubesList",
    "getAllCubesListLite",
    "getChangedSeriesDataFromCubePidCoord",
    "getChangedSeriesDataFromVector",
    "getDataFromCubePidCoordAndLatestNPeriods",
    "getDataFromVectorsAndLatestNPeriods",
    "getBulkVectorDataByRange",
    "getDataFromVectorByReferencePeriodRange",
    "getFullTableDownloadCSV/35100003/en",
    "getFullTableDownloadSDMX/35100003",
    "getCodeSets"
  ]);
  assert.deepEqual(calls[2].body, [{ productId: 35100003 }]);
  assert.equal(calls[11].body.startDataPointReleaseDate, "2015-12-01T08:30");
  assert.equal(calls[12].query.endReferencePeriod, "2017-01-01");
  assert.equal(calls[13].method, "GET");
});

test("WDS adapter rejects arbitrary paths, methods, hosts and credential headers", async () => {
  const client = new TargetServiceClient();
  await assert.rejects(client.request({ method: "DELETE", path: "getCodeSets" }), { status: 400 });
  await assert.rejects(client.request({ method: "POST", path: "undocumentedEndpoint", body: {} }), { status: 400 });
  await assert.rejects(client.request({ method: "GET", path: "//example.com/getCodeSets" }), { status: 400 });
  await assert.rejects(
    client.request({ method: "GET", path: "getCodeSets", headers: { Authorization: "Bearer secret" } }),
    { status: 400 }
  );
  assert.throws(
    () => new TargetServiceClient({ baseUrl: "https://user:password@www150.statcan.gc.ca/t1/wds/rest" }),
    /must not contain credentials/
  );
});

test("WDS adapter issues expected GET/POST formats and retries transient failures", async (t) => {
  const requests = [];
  let attempts = 0;
  const server = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const body = Buffer.concat(chunks).toString("utf8");
    requests.push({ method: req.method, url: req.url, body });
    if (req.url.startsWith("/t1/wds/rest/getCodeSets") && attempts++ === 0) {
      res.writeHead(503, { "content-type": "application/json" });
      res.end(JSON.stringify({ status: "FAILED" }));
      return;
    }
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ status: "SUCCESS", object: [] }));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));

  const address = server.address();
  const client = new TargetServiceClient({
    baseUrl: `http://127.0.0.1:${address.port}/t1/wds/rest`,
    timeoutMs: 2000
  });
  const post = WDS_OPERATIONS.find((entry) => entry.operationId === "getCubeMetadata");
  await client.request(post.request.build({ productIds: [35100003] }));
  await client.request({
    method: "GET",
    path: "getDataFromVectorByReferencePeriodRange",
    query: { vectorIds: '"1","2"', startRefPeriod: "2016-01-01", endReferencePeriod: "2017-01-01" }
  });
  await client.request({ method: "GET", path: "getCodeSets" });

  assert.equal(requests[0].method, "POST");
  assert.deepEqual(JSON.parse(requests[0].body), [{ productId: 35100003 }]);
  assert.match(requests[1].url, /vectorIds=%221%22%2C%222%22/);
  assert.equal(requests[2].method, "GET");
  assert.equal(requests[3].method, "GET", "503 response is retried once");
});

