// Runs the shared smoke checks against the built package in Node, Bun or Deno.
//   node test/smoke-runtime.mjs
//   bun test/smoke-runtime.mjs
//   deno run --allow-read test/smoke-runtime.mjs
// Run `npm run build` first.
import * as esm from "../dist/esm/index.js";
import { runSmoke } from "./smoke.js";

const runtime =
  typeof globalThis.Deno !== "undefined"
    ? `Deno ${globalThis.Deno.version.deno}`
    : typeof globalThis.Bun !== "undefined"
      ? `Bun ${globalThis.Bun.version}`
      : `Node.js ${process.versions.node}`;

const results = [["ESM build", runSmoke(esm)]];

// CommonJS through createRequire (Node and Bun; Deno supports it too).
const { createRequire } = await import("node:module");
const require = createRequire(import.meta.url);
results.push(["CommonJS build", runSmoke(require("../dist/cjs/index.cjs"))]);

let failed = false;
for (const [name, result] of results) {
  console.log(`${runtime}, ${name}: ${result.failures.length} failures, native Intl.DurationFormat ${result.native ? "present" : "absent"}`);
  for (const failure of result.failures) console.log(`  FAIL ${failure}`);
  for (const diff of result.nativeDiffs) console.log(`  differs from native: ${diff}`);
  if (result.failures.length > 0) failed = true;
}
if (failed) {
  console.error("Smoke test failed");
  if (typeof globalThis.Deno !== "undefined") globalThis.Deno.exit(1);
  process.exit(1);
}
