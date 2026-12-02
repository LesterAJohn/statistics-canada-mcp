import assert from "node:assert/strict";
import test from "node:test";

import { createMcpServer } from "../src/mcp/server.js";

function setEnv(updates) {
  const previous = {};
  for (const [key, value] of Object.entries(updates)) {
    previous[key] = process.env[key];
    if (value === undefined || value === null) {
      delete process.env[key];
    } else {
      process.env[key] = String(value);
    }
  }

  return () => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
  };
}

function createServiceClientMock() {
  const calls = {
    request: 0
  };

  const client = {
    getConnectionInfo() {
      return {
        provider: "Statistics Canada Web Data Service",
        baseUrl: "https://www150.statcan.gc.ca/t1/wds/rest"
      };
    },
    listKnownEndpoints() {
      return [{ method: "GET", path: "/t1/wds/rest/getCodeSets", toolName: "wds_get_code_sets" }];
    },
    async healthCheck() {
      return { ok: true, status: 200, check: "getCodeSets" };
    },
    async request(payload) {
      calls.request += 1;
      return {
        status: 200,
        ...payload
      };
    }
  };

  return { client, calls };
}

async function invokeTool(server, name, args = {}) {
  const registeredTools = server._registeredTools;
  assert.ok(registeredTools[name], `Expected tool ${name} to be registered`);
  const result = await registeredTools[name].handler(args);
  const payload = JSON.parse(result.content[0].text);
  return { result, payload };
}

test("service_health_check returns ok", async () => {
  const restoreEnv = setEnv({ MCP_ADMIN_AUTH_KEY: "" });

  try {
    const { client } = createServiceClientMock();
    const server = createMcpServer({
      name: "statistics-canada-mcp",
      version: "0.1.0",
      serviceClient: client
    });

    const { payload } = await invokeTool(server, "service_health_check");

    assert.equal(payload.ok, true);
    assert.equal(payload.status, 200);
    assert.equal(payload.data.status, 200);
  } finally {
    restoreEnv();
  }
});

test("dedicated WDS tools are read-only", async () => {
  const restoreEnv = setEnv({ MCP_ADMIN_AUTH_KEY: "super-secret" });

  try {
    const { client, calls } = createServiceClientMock();
    const server = createMcpServer({
      name: "statistics-canada-mcp",
      version: "0.1.0",
      serviceClient: client
    });

    const dedicated = await invokeTool(server, "wds_get_cube_metadata", {
      productIds: [35100003]
    });
    assert.equal(dedicated.payload.ok, true);
    assert.equal(calls.request, 1);

    const generic = await invokeTool(server, "service_api_request", {
      method: "POST",
      path: "/getCubeMetadata",
      body: [{ productId: 35100003 }]
    });
    assert.equal(generic.payload.ok, true);
    assert.equal(calls.request, 2);

  } finally {
    restoreEnv();
  }
});

test("service_query_suggestion returns tool schemas and recommended flow", async () => {
  const restoreEnv = setEnv({ MCP_ADMIN_AUTH_KEY: "" });

  try {
    const { client } = createServiceClientMock();
    const server = createMcpServer({
      name: "statistics-canada-mcp",
      version: "0.1.0",
      serviceClient: client
    });

    const { payload } = await invokeTool(server, "service_query_suggestion", {
      intent: "discover available endpoints and then retrieve the full cube list",
      method: "get",
      path: "getAllCubesList"
    });

    assert.equal(payload.ok, true);
    assert.equal(payload.status, 200);
    assert.equal(Array.isArray(payload.data.recommendedOrder), true);
    assert.equal(Array.isArray(payload.data.toolSchemas), true);
    assert.equal(payload.data.summary.operationIsMutating, false);

    const recommendedTools = payload.data.recommendedOrder.map((item) => item.tool);
    assert.ok(recommendedTools.includes("service_connection_info"));
    assert.ok(recommendedTools.includes("service_health_check"));
    assert.ok(recommendedTools.includes("service_list_endpoints"));
    assert.ok(recommendedTools.includes("wds_get_all_cubes_list"));

    const schemaTools = payload.data.toolSchemas.map((item) => item.name);
    assert.ok(schemaTools.includes("service_connection_info"));
    assert.ok(schemaTools.includes("service_scope_info"));
    assert.ok(schemaTools.includes("service_list_endpoints"));
    assert.ok(schemaTools.includes("service_health_check"));
    assert.ok(schemaTools.includes("wds_get_all_cubes_list"));
    assert.ok(schemaTools.includes("wds_get_code_sets"));
    assert.ok(schemaTools.includes("service_api_request"));
  } finally {
    restoreEnv();
  }
});

test("service_query_suggestion does not classify WDS reads as mutations", async () => {
  const restoreEnv = setEnv({ MCP_ADMIN_AUTH_KEY: "super-secret" });

  try {
    const { client } = createServiceClientMock();
    const server = createMcpServer({
      name: "statistics-canada-mcp",
      version: "0.1.0",
      serviceClient: client
    });

    const { payload } = await invokeTool(server, "service_query_suggestion", {
      operationType: "read",
      method: "POST",
      path: "getCubeMetadata"
    });

    assert.equal(payload.ok, true);
    assert.equal(payload.data.summary.operationIsMutating, false);
    assert.equal(payload.data.summary.adminAuthorizationKeyRequired, false);
  } finally {
    restoreEnv();
  }
});
