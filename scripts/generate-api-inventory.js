import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { WDS_OPERATIONS } from "../src/services/wdsOperations.js";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const jsonPath = resolve(root, "inventory/statistics-canada-wds.json");
const reportPath = resolve(root, "docs/api-coverage.md");
const metadata = {
  source: {
    localReference: "API-DOCS.md and docs/web-data-service.html (preserved user-provided files)",
    officialLandingPage: "https://www.statcan.gc.ca/eng/developers/wds",
    officialUserGuide: "https://www.statcan.gc.ca/en/developers/wds/user-guide",
    guideRevision: "1.6",
    officialOpenApiSpecification: false,
    snapshotReviewed: "2026-12-02",
    uncertainty: [
      "The checked-in HTML is the official WDS landing page and enumerates 15 methods; it links to, but does not embed, the full user guide.",
      "The official user guide adds getCodeSets as supplemental read-only operation, included here as a sixteenth operation.",
      "The guide's getDataFromVectorByReferencePeriodRange parameter example inconsistently labels the ending range parameter. The URL example says endReferencePeriod; that documented URL spelling is used."
    ]
  },
  apiVersion: "Statistics Canada Web Data Service REST user-guide revision 1.6",
  environment: "Public Statistics Canada WDS API; no authenticated upstream environments documented",
  identityModel: "Caller identity and all agent/configuration state remain scoped by MCP tenant and user/account; public upstream data is not identity-scoped.",
  operations: WDS_OPERATIONS.map((entry) => ({
    apiVersion: entry.apiVersion,
    method: entry.method,
    path: `/t1/wds/rest/${entry.path}`,
    operationId: entry.operationId,
    toolName: entry.toolName,
    classification: entry.classification,
    permissions: entry.permissions,
    parameters: Object.entries(entry.inputSchema.shape).map(([name, schema]) => ({
      name,
      required: !schema.isOptional()
    })),
    implementationStatus: "implemented",
    testMapping: "tests/statistics-canada-wds.test.js"
  })),
  excludedOperations: []
};

const toolNames = new Set();
const operationIds = new Set();
for (const entry of metadata.operations) {
  if (!/^[a-z][a-z0-9_]*$/.test(entry.toolName)) {
    throw new Error(`Invalid MCP tool name: ${entry.toolName}`);
  }
  if (toolNames.has(entry.toolName)) throw new Error(`Duplicate tool mapping: ${entry.toolName}`);
  if (operationIds.has(entry.operationId)) throw new Error(`Duplicate operation ID: ${entry.operationId}`);
  toolNames.add(entry.toolName);
  operationIds.add(entry.operationId);
}
if (metadata.operations.length !== 16 || metadata.excludedOperations.length !== 0) {
  throw new Error("Inventory must cover all 16 documented WDS operations without exclusions");
}

const markdown = [
  "# Statistics Canada WDS API coverage",
  "",
  `Reviewed against the checked-in source documentation on ${metadata.source.snapshotReviewed}.`,
  "",
  `- API reference: [Statistics Canada Web Data Service User Guide](${metadata.source.officialUserGuide}), revision ${metadata.source.guideRevision}.`,
  `- Local source: [API-DOCS.md](../API-DOCS.md) and [the preserved landing-page snapshot](web-data-service.html).`,
  "- No official OpenAPI specification was available in the provided materials; schemas are grounded in the reviewed user guide examples and field descriptions.",
  "- All listed operations are public, read-only data/metadata retrieval. POST denotes request-body transport, not upstream mutation.",
  "",
  "| Operation | MCP tool | Method | Path | Class | Permission | Test mapping |",
  "|---|---|---:|---|---|---|---|",
  ...metadata.operations.map((entry) =>
    `| \`${entry.operationId}\` | \`${entry.toolName}\` | ${entry.method} | \`${entry.path}\` | ${entry.classification} | ${entry.permissions.join(", ")} | \`${entry.testMapping}\` |`
  ),
  "",
  "## Coverage",
  "",
  `- Documented callable operations: ${metadata.operations.length}`,
  `- Dedicated implemented MCP tools: ${metadata.operations.filter((entry) => entry.implementationStatus === "implemented").length}`,
  `- Uncovered operations: ${metadata.operations.filter((entry) => entry.implementationStatus !== "implemented").length}`,
  `- Approved exclusions: ${metadata.excludedOperations.length}`,
  "",
  "## Notes and uncertainty",
  "",
  ...metadata.source.uncertainty.map((item) => `- ${item}`),
  ""
].join("\n");
const json = `${JSON.stringify(metadata, null, 2)}\n`;

if (process.argv.includes("--check")) {
  const [existingJson, existingMarkdown] = await Promise.all([
    readFile(jsonPath, "utf8").catch(() => ""),
    readFile(reportPath, "utf8").catch(() => "")
  ]);
  if (existingJson !== json || existingMarkdown !== markdown) {
    console.error("API inventory is stale. Run npm run inventory:generate and review the diff.");
    process.exitCode = 1;
  } else {
    console.log(`Inventory current: ${metadata.operations.length} operations, no exclusions.`);
  }
} else {
  await Promise.all([
    writeFile(jsonPath, json),
    writeFile(reportPath, markdown)
  ]);
  console.log(`Generated inventory for ${metadata.operations.length} WDS operations.`);
}
