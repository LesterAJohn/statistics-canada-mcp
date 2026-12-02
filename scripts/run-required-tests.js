import { spawnSync } from "node:child_process";

const required = ["MCP_AGENT_TEST_DATABASE_URL", "VAULT_ADDR", "VAULT_TOKEN"];
const missing = required.filter((name) => !process.env[name]);
if (missing.length) {
  console.error(`Required disposable integration services are not configured: ${missing.join(", ")}`);
  console.error("Start the local Postgres/Vault test services and export their connection settings.");
  process.exit(1);
}

const result = spawnSync("npm", ["test"], {
  stdio: "inherit",
  env: { ...process.env, MCP_REQUIRED_INTEGRATION_SERVICES: "true" }
});
if (result.error) {
  console.error(result.error.message);
  process.exit(1);
}
process.exit(result.status ?? 1);
