// Fixes up tsc output after `tsc -p tsconfig.json && tsc -p tsconfig.cjs.json`.
//
// - Sources import each other as "./x.ts" so Node can run them directly.
//   tsc rewrites those to ".js" in JavaScript output (rewriteRelativeImportExtensions)
//   but leaves ".ts" in declaration files, so rewrite them here.
// - The CommonJS build is written as .js / .d.ts. Because package.json has
//   "type": "module", Node would load those as ESM, so rename them to .cjs /
//   .d.cts and point relative imports at the renamed files.
import { readdir, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";

const relative = /((?:require\(|from\s+|import\()\s*["'])(\.{1,2}\/[^"']+)\.(?:js|ts)(["'])/g;

async function rewrite(dir, extension, renameTo) {
  for (const name of await readdir(dir)) {
    const match = /^(.*)\.(d\.ts|js)$/.exec(name);
    if (!match) continue;
    const [, base, kind] = match;
    const from = join(dir, name);
    const source = await readFile(from, "utf8");
    await writeFile(from, source.replace(relative, (_, head, path, tail) => `${head}${path}.${extension}${tail}`));
    if (renameTo) await rename(from, join(dir, `${base}.${kind === "js" ? "cjs" : "d.cts"}`));
  }
}

await rewrite("dist/esm", "js", false);
await rewrite("dist/cjs", "cjs", true);
