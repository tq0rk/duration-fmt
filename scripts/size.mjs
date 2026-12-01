// Prints what a bundler ships for typical imports: the ESM build bundled and
// minified with esbuild (unused exports tree-shaken), then gzip- and
// brotli-compressed. Run after `npm run build`.
//
// `--check` fails (exit code 1) when a min+gzip size exceeds its budget. The
// budgets are about 10% above the sizes measured for 0.1.0; raise them on
// purpose, in the same change that grows the code.
import { build } from "esbuild";
import { brotliCompressSync, gzipSync } from "node:zlib";

// [import statement, min+gzip budget in bytes]
const imports = {
  "everything (index)": [`export * from "./dist/esm/index.js";`, 4700],
  "{ DurationFormat }": [`export { DurationFormat } from "./dist/esm/index.js";`, 4250],
  "{ formatDuration }": [`export { formatDuration } from "./dist/esm/index.js";`, 4280],
  "{ fromMilliseconds }": [`export { fromMilliseconds } from "./dist/esm/index.js";`, 900],
  "{ parseISODuration }": [`export { parseISODuration } from "./dist/esm/index.js";`, 1100],
  '"duration-fmt/auto"': [`import "./dist/esm/auto.js";`, 4320],
};

const rows = [];
for (const [name, [contents, budget]] of Object.entries(imports)) {
  const result = await build({
    stdin: { contents, resolveDir: process.cwd(), loader: "js" },
    bundle: true,
    minify: true,
    format: "esm",
    target: "es2022",
    write: false,
  });
  const code = result.outputFiles[0].contents;
  rows.push({
    import: name,
    minified: code.length,
    "min+gzip": gzipSync(code, { level: 9 }).length,
    "min+brotli": brotliCompressSync(code).length,
    budget,
  });
}
console.table(rows);

if (process.argv.includes("--check")) {
  const over = rows.filter((row) => row["min+gzip"] > row.budget);
  for (const row of over) console.error(`Over budget: ${row.import} is ${row["min+gzip"]} B min+gzip, budget ${row.budget} B`);
  if (over.length) process.exit(1);
  console.log("All imports are within their size budgets.");
}
