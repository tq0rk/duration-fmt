// Tests the built files through the package's own "exports" map
// (self-reference by package name), for both ESM and CommonJS.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import test from "node:test";
import { DurationFormat, formatDuration, fromMilliseconds, install, parseISODuration } from "duration-fmt";

const require = createRequire(import.meta.url);
const duration = { hours: 1, minutes: 2, seconds: 5 };
const polish = "1 godzina, 2 minuty i 5 sekund";

test("ESM entry", () => {
  assert.equal(new DurationFormat("pl", { style: "long" }).format(duration), polish);
  assert.equal(formatDuration(duration, "pl", { style: "long" }), polish);
  assert.equal(typeof install, "function");
  assert.deepEqual(fromMilliseconds(5025000), { hours: 1, minutes: 23, seconds: 45 });
  assert.deepEqual(parseISODuration("PT4M13S"), { minutes: 4, seconds: 13 });
});

test("CommonJS entry", () => {
  const cjs = require("duration-fmt");
  assert.equal(new cjs.DurationFormat("pl", { style: "long" }).format(duration), polish);
  assert.equal(cjs.formatDuration(duration, "pl", { style: "long" }), polish);
  assert.equal(typeof cjs.install, "function");
  assert.deepEqual(cjs.fromMilliseconds(5025000), { hours: 1, minutes: 23, seconds: 45 });
  assert.deepEqual(cjs.parseISODuration("PT4M13S"), { minutes: 4, seconds: 13 });
});

// Each /auto check runs in a fresh process with Intl.DurationFormat removed,
// so it behaves like a runtime without native support.
function runWithoutNative(code, type) {
  const prelude = "delete Intl.DurationFormat;";
  const args =
    type === "module"
      ? ["--input-type=module", "-e", `${prelude} await import("duration-fmt/auto"); ${code}`]
      : ["--input-type=commonjs", "-e", `${prelude} require("duration-fmt/auto"); ${code}`];
  return execFileSync(process.execPath, args, { cwd: new URL("..", import.meta.url), encoding: "utf8" }).trim();
}

const check = `console.log(new Intl.DurationFormat("ru", { style: "long" }).format({ hours: 2, minutes: 5 }));`;

test("duration-fmt/auto installs Intl.DurationFormat (ESM)", () => {
  assert.equal(runWithoutNative(check, "module"), "2 часа 5 минут");
});

test("duration-fmt/auto installs Intl.DurationFormat (CommonJS)", () => {
  assert.equal(runWithoutNative(check, "commonjs"), "2 часа 5 минут");
});

test(
  "duration-fmt/auto keeps an existing native implementation",
  { skip: typeof Intl.DurationFormat !== "function" && "native Intl.DurationFormat is not available in this runtime" },
  () => {
    const code = `const before = Intl.DurationFormat; await import("duration-fmt/auto"); console.log(String(Intl.DurationFormat === before));`;
    const out = execFileSync(process.execPath, ["--input-type=module", "-e", code], { encoding: "utf8" }).trim();
    assert.equal(out, "true");
  },
);

test("jsr.json matches package.json", async () => {
  const { readFile } = await import("node:fs/promises");
  const pkg = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8"));
  const jsr = JSON.parse(await readFile(new URL("../jsr.json", import.meta.url), "utf8"));
  assert.equal(jsr.version, pkg.version);
  assert.equal(jsr.license, pkg.license);
  assert.deepEqual(Object.keys(jsr.exports), Object.keys(pkg.exports).filter((key) => key !== "./package.json"));
});
