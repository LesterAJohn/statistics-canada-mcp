import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import pg from "pg";
import { ConfigStore } from "../src/services/configStore.js";
import { VaultService } from "../src/services/vault.js";

const enabled = process.env.MCP_REQUIRED_INTEGRATION_SERVICES === "true";
const { Pool } = pg;

test("required disposable Postgres and Vault services are reachable and persist scoped data", {
  skip: !enabled && "set MCP_REQUIRED_INTEGRATION_SERVICES=true with disposable Postgres and Vault"
}, async () => {
  const databaseUrl = process.env.MCP_AGENT_TEST_DATABASE_URL;
  const vaultEndpoint = process.env.VAULT_ADDR;
  const vaultToken = process.env.VAULT_TOKEN;
  assert.ok(databaseUrl, "MCP_AGENT_TEST_DATABASE_URL is required for required integration tests");
  assert.ok(vaultEndpoint, "VAULT_ADDR is required for required integration tests");
  assert.ok(vaultToken, "VAULT_TOKEN is required for required integration tests");

  const pool = new Pool({ connectionString: databaseUrl });
  const configStore = new ConfigStore({}, {
    pool,
    mcpServerName: "statistics-canada-mcp-integration"
  });
  const scope = {
    tenantId: `ci-${randomUUID()}`,
    userId: `ci-${randomUUID()}`
  };
  const configKey = `integration.${randomUUID()}`;
  const client = new VaultService({
    endpoint: vaultEndpoint,
    token: vaultToken,
    kvMount: process.env.VAULT_KV_MOUNT ?? "secret"
  });
  const secretPath = `statistics-canada-mcp/integration-tests/${randomUUID()}`;
  const value = { test: true, transient: randomUUID() };
  try {
    const result = await pool.query("SELECT 1 AS ready");
    assert.equal(result.rows[0].ready, 1);
    await configStore.setConfig(configKey, value, scope);
    assert.deepEqual((await configStore.getConfig(configKey, scope)).value, value);
    await client.setSecret(secretPath, value);
    assert.deepEqual(await client.getSecret(secretPath), value);
  } finally {
    await client.deleteSecret(secretPath).catch(() => undefined);
    await configStore.deleteConfig(configKey, scope).catch(() => undefined);
    await configStore.close();
  }
});
