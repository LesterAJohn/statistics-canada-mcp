import { z } from "zod";

const identifier = z.union([
  z.number().int().positive(),
  z.string().regex(/^\d{1,10}$/, "Expected a positive numeric identifier of at most 10 digits")
]);
const productId = z.union([
  z.number().int().positive(),
  z.string().regex(/^\d{5,10}$/, "Expected a numeric Statistics Canada product ID")
]);
const coordinate = z.string().regex(/^\d+(?:\.\d+){0,9}$/, "Use up to 10 dot-separated dimension member IDs");
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Expected YYYY-MM-DD");
const releaseDateTime = z.string().regex(
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?$/,
  "Expected an ISO-like local release timestamp, YYYY-MM-DDTHH:MM[:SS]"
);

function operation(method, path, inputSchema, request) {
  const toolName = `wds_${method.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`)}`;
  return {
    apiVersion: "WDS REST (documented user-guide revision 1.6)",
    method: request.method,
    path,
    operationId: method,
    toolName,
    classification: "read-only",
    permissions: ["public Statistics Canada WDS data"],
    description: `Read Statistics Canada WDS data using ${method}.`,
    inputSchema,
    request
  };
}

const productCoord = z.object({ productId, coordinate });
const vector = z.object({ vectorId: identifier });
const productCoordList = z.array(productCoord).min(1);
const vectorList = z.array(vector).min(1);
const periodCount = z.number().int().positive();

export const WDS_OPERATIONS = [
  operation("getChangedSeriesList", "getChangedSeriesList", z.object({}), {
    method: "GET",
    build: () => ({ method: "GET", path: "getChangedSeriesList" })
  }),
  operation("getChangedCubeList", "getChangedCubeList/{releaseDate?}", z.object({
    releaseDate: isoDate.optional()
  }), {
    method: "GET",
    build: ({ releaseDate }) => ({
      method: "GET",
      path: releaseDate ? `getChangedCubeList/${releaseDate}` : "getChangedCubeList"
    })
  }),
  operation("getCubeMetadata", "getCubeMetadata", z.object({
    productIds: z.array(productId).min(1)
  }), {
    method: "POST",
    build: ({ productIds }) => ({
      method: "POST",
      path: "getCubeMetadata",
      body: productIds.map((id) => ({ productId: id }))
    })
  }),
  operation("getSeriesInfoFromCubePidCoord", "getSeriesInfoFromCubePidCoord", z.object({
    series: productCoordList
  }), {
    method: "POST",
    build: ({ series }) => ({ method: "POST", path: "getSeriesInfoFromCubePidCoord", body: series })
  }),
  operation("getSeriesInfoFromVector", "getSeriesInfoFromVector", z.object({
    vectorIds: z.array(identifier).min(1)
  }), {
    method: "POST",
    build: ({ vectorIds }) => ({
      method: "POST",
      path: "getSeriesInfoFromVector",
      body: vectorIds.map((vectorId) => ({ vectorId }))
    })
  }),
  operation("getAllCubesList", "getAllCubesList", z.object({}), {
    method: "GET",
    build: () => ({ method: "GET", path: "getAllCubesList" })
  }),
  operation("getAllCubesListLite", "getAllCubesListLite", z.object({}), {
    method: "GET",
    build: () => ({ method: "GET", path: "getAllCubesListLite" })
  }),
  operation("getChangedSeriesDataFromCubePidCoord", "getChangedSeriesDataFromCubePidCoord", z.object({
    series: productCoordList
  }), {
    method: "POST",
    build: ({ series }) => ({
      method: "POST",
      path: "getChangedSeriesDataFromCubePidCoord",
      body: series
    })
  }),
  operation("getChangedSeriesDataFromVector", "getChangedSeriesDataFromVector", z.object({
    vectorIds: z.array(identifier).min(1)
  }), {
    method: "POST",
    build: ({ vectorIds }) => ({
      method: "POST",
      path: "getChangedSeriesDataFromVector",
      body: vectorIds.map((vectorId) => ({ vectorId }))
    })
  }),
  operation("getDataFromCubePidCoordAndLatestNPeriods", "getDataFromCubePidCoordAndLatestNPeriods", z.object({
    series: z.array(productCoord.extend({ latestN: periodCount })).min(1)
  }), {
    method: "POST",
    build: ({ series }) => ({
      method: "POST",
      path: "getDataFromCubePidCoordAndLatestNPeriods",
      body: series
    })
  }),
  operation("getDataFromVectorsAndLatestNPeriods", "getDataFromVectorsAndLatestNPeriods", z.object({
    series: z.array(vector.extend({ latestN: periodCount })).min(1)
  }), {
    method: "POST",
    build: ({ series }) => ({
      method: "POST",
      path: "getDataFromVectorsAndLatestNPeriods",
      body: series
    })
  }),
  operation("getBulkVectorDataByRange", "getBulkVectorDataByRange", z.object({
    vectorIds: z.array(identifier).min(1),
    startDataPointReleaseDate: releaseDateTime,
    endDataPointReleaseDate: releaseDateTime
  }), {
    method: "POST",
    build: ({ vectorIds, startDataPointReleaseDate, endDataPointReleaseDate }) => ({
      method: "POST",
      path: "getBulkVectorDataByRange",
      body: {
        vectorIds: vectorIds.map(String),
        startDataPointReleaseDate,
        endDataPointReleaseDate
      }
    })
  }),
  operation("getDataFromVectorByReferencePeriodRange", "getDataFromVectorByReferencePeriodRange", z.object({
    vectorIds: z.array(identifier).min(1),
    startRefPeriod: isoDate,
    endReferencePeriod: isoDate
  }), {
    method: "GET",
    build: ({ vectorIds, startRefPeriod, endReferencePeriod }) => ({
      method: "GET",
      path: "getDataFromVectorByReferencePeriodRange",
      query: {
        vectorIds: vectorIds.map((id) => `"${id}"`).join(","),
        startRefPeriod,
        endReferencePeriod
      }
    })
  }),
  operation("getFullTableDownloadCSV", "getFullTableDownloadCSV/{productId}/{language}", z.object({
    productId,
    language: z.enum(["en", "fr"])
  }), {
    method: "GET",
    build: ({ productId, language }) => ({
      method: "GET",
      path: `getFullTableDownloadCSV/${encodeURIComponent(String(productId))}/${language}`
    })
  }),
  operation("getFullTableDownloadSDMX", "getFullTableDownloadSDMX/{productId}", z.object({
    productId
  }), {
    method: "GET",
    build: ({ productId }) => ({
      method: "GET",
      path: `getFullTableDownloadSDMX/${encodeURIComponent(String(productId))}`
    })
  }),
  operation("getCodeSets", "getCodeSets", z.object({}), {
    method: "GET",
    build: () => ({ method: "GET", path: "getCodeSets" })
  })
];

export function getWdsOperation(method) {
  return WDS_OPERATIONS.find((entry) => entry.operationId === method);
}
