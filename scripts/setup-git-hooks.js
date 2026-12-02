import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";

if (!existsSync(".git")) {
  console.error("Initialize or clone the repository before installing its local hooks.");
  process.exit(1);
}

execFileSync("git", ["config", "core.hooksPath", ".githooks"], { stdio: "inherit" });
console.log("Installed version-controlled .githooks as this repository's hooks path.");
