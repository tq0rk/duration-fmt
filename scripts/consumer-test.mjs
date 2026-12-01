// Packs the package, installs the tarball into a throwaway project in the OS
// temp directory, and checks that it works the way a consumer would use it:
// ESM import, CommonJS require, the /auto entry point and TypeScript types.
// Run with: npm run test:consumer
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
// Run npm through node so paths with spaces need no shell quoting. npm sets
// npm_execpath when this script runs from an npm script.
const npmCli = process.env.npm_execpath;
if (!npmCli || !/\.c?js$/.test(npmCli)) {
  throw new Error("Run this through npm: npm run test:consumer");
}
const npm = (args, cwd) => execFileSync(process.execPath, [npmCli, ...args], { cwd, encoding: "utf8" }).trim();

const dir = mkdtempSync(join(tmpdir(), "duration-fmt-consumer-"));
try {
  const tarball = npm(["pack", "--silent", "--pack-destination", dir], root).split(/\r?\n/).pop();
  writeFileSync(join(dir, "package.json"), JSON.stringify({ name: "consumer", private: true }));
  npm(["install", "--no-audit", "--no-fund", "--silent", join(dir, tarball)], dir);

  const node = (file, source) => {
    writeFileSync(join(dir, file), source);
    return execFileSync(process.execPath, [file], { cwd: dir, encoding: "utf8" }).trim();
  };
  const ru = `.format({ hours: 2, minutes: 5 })`;

  assert.equal(
    node("esm.mjs", `import { DurationFormat } from "duration-fmt"; console.log(new DurationFormat("ru", { style: "long" })${ru});`),
    "2 часа 5 минут",
  );
  assert.equal(
    node("cjs.cjs", `const { DurationFormat } = require("duration-fmt"); console.log(new DurationFormat("ru", { style: "long" })${ru});`),
    "2 часа 5 минут",
  );
  assert.equal(
    node("helpers.cjs", `const { formatDuration, fromMilliseconds, parseISODuration } = require("duration-fmt"); console.log(formatDuration(fromMilliseconds(5025000), "pl", { style: "long" }) + " | " + formatDuration(parseISODuration("PT4M13S"), "pl", { style: "long" }));`),
    "1 godzina, 23 minuty i 45 sekund | 4 minuty i 13 sekund",
  );
  assert.equal(
    node("helpers.mjs", `import { formatDuration, fromMilliseconds, parseISODuration } from "duration-fmt"; console.log(formatDuration(fromMilliseconds(5025000), "en", { style: "digital" }) + " | " + formatDuration(parseISODuration("PT4M13S"), "en", { style: "long" }));`),
    "1:23:45 | 4 minutes, 13 seconds",
  );
  assert.equal(
    node("auto.mjs", `delete Intl.DurationFormat; await import("duration-fmt/auto"); console.log(new Intl.DurationFormat("pl", { style: "long" }).format({ hours: 22 }));`),
    "22 godziny",
  );
  assert.equal(
    node("auto.cjs", `delete Intl.DurationFormat; require("duration-fmt/auto"); console.log(new Intl.DurationFormat("pl", { style: "long" }).format({ hours: 22 }));`),
    "22 godziny",
  );
  console.log("runtime: ESM, CommonJS, helpers and /auto (both formats) OK");

  // Type-check with the TypeScript from this repo under each resolution mode.
  const tsc = join(root, "node_modules", "typescript", "bin", "tsc");
  const usage = `
    import { DurationFormat, formatDuration, fromMilliseconds, install, parseISODuration, type DurationFormatOptions, type DurationInput, type FromMillisecondsOptions } from "duration-fmt";
    import "duration-fmt/auto";
    const options: DurationFormatOptions = { style: "digital", fractionalDigits: 3 };
    const text: string = new DurationFormat("en", options).format({ hours: 1 }) + formatDuration("PT1H", "pl");
    const installed: boolean = install();
    const msOptions: FromMillisecondsOptions = { largest: "hours", smallest: "seconds" };
    const parsed: DurationInput = parseISODuration("PT4M13S");
    const fromMs: string = formatDuration(fromMilliseconds(5025000, msOptions), "en") + formatDuration(parsed, "en");
    // @ts-expect-error weeks is not an allowed largest unit
    fromMilliseconds(1, { largest: "weeks" });
    // @ts-expect-error invalid style
    new DurationFormat("en", { style: "full" });
    export { text, installed, fromMs };
  `;
  writeFileSync(join(dir, "check.mts"), usage);
  writeFileSync(join(dir, "check.cts"), usage);
  writeFileSync(join(dir, "check.ts"), usage);
  const modes = [
    ["--module", "nodenext", "--moduleResolution", "nodenext", "check.mts", "check.cts"],
    ["--module", "esnext", "--moduleResolution", "bundler", "check.ts"],
    ["--module", "commonjs", "--moduleResolution", "node10", "check.ts"],
  ];
  for (const mode of modes) {
    execFileSync(process.execPath, [tsc, "--noEmit", "--strict", "--target", "es2022", "--skipLibCheck", "false", ...mode], {
      cwd: dir,
      encoding: "utf8",
    });
    console.log(`types: ${mode[3]} OK`);
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
}
