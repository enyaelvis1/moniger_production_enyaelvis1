import { existsSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { spawnSync } from "node:child_process";

const functionsDirectory = resolve(process.cwd(), "supabase/functions");
const entrypoints = readdirSync(functionsDirectory, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => resolve(functionsDirectory, entry.name, "index.ts"))
  .filter((entrypoint) => existsSync(entrypoint))
  .sort();

if (entrypoints.length === 0) {
  console.error("No Supabase Edge Function entrypoints were found.");
  process.exit(1);
}

const lintResult = spawnSync("deno", ["lint", "supabase/functions"], { stdio: "inherit" });
if (lintResult.error) {
  console.error(`Unable to run Deno lint for Supabase Edge Functions: ${lintResult.error.message}`);
  process.exit(1);
}
if (lintResult.status !== 0) {
  process.exit(lintResult.status ?? 1);
}

for (const entrypoint of entrypoints) {
  const result = spawnSync("deno", ["check", entrypoint], { stdio: "inherit" });
  if (result.error) {
    console.error(`Unable to run Deno check for ${entrypoint}: ${result.error.message}`);
    process.exit(1);
  }
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

console.log(`Deno lint and type-check passed for ${entrypoints.length} Edge Function entrypoints.`);
