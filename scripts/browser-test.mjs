// Browser smoke test. Serves the package root over HTTP and opens
// test/browser/index.html in Chromium, Firefox and WebKit with Playwright.
//
//   npm run build
//   npm install --no-save playwright@1.65.1
//   npx playwright install chromium firefox webkit
//   node scripts/browser-test.mjs                # all three engines
//   node scripts/browser-test.mjs firefox        # one engine
//   node scripts/browser-test.mjs --serve        # only serve, open the URL yourself
//   BROWSER_CHANNEL=msedge node scripts/browser-test.mjs chromium   # use installed Edge
//
// Playwright is not a devDependency (browser downloads are large); CI installs it.
import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8" };

const server = createServer((request, response) => {
  const path = normalize(decodeURIComponent(new URL(request.url, "http://x").pathname)).replace(/^([/\\])+/, "");
  const file = join(root, path);
  if (!file.startsWith(root) || !existsSync(file) || !statSync(file).isFile() || !(extname(file) in types)) {
    response.writeHead(404).end("not found");
    return;
  }
  response.writeHead(200, { "content-type": types[extname(file)] });
  createReadStream(file).pipe(response);
});
await new Promise((resolve) => server.listen(Number(process.env.PORT ?? 0), "127.0.0.1", resolve));
const url = `http://127.0.0.1:${server.address().port}/test/browser/index.html`;

if (process.argv.includes("--serve")) {
  console.log(`Serving ${url}`);
} else {
  let playwright;
  try {
    playwright = await import("playwright");
  } catch {
    console.error("Playwright is not installed: npm install --no-save playwright@1.65.1");
    process.exit(1);
  }
  const engines = process.argv.slice(2).filter((arg) => !arg.startsWith("-"));
  let failed = false;
  for (const name of engines.length ? engines : ["chromium", "firefox", "webkit"]) {
    // BROWSER_CHANNEL=msedge or chrome uses an installed browser instead of a Playwright download.
    const channel = name === "chromium" ? process.env.BROWSER_CHANNEL : undefined;
    const browser = await playwright[name].launch(channel ? { channel } : {});
    try {
      const page = await browser.newPage();
      await page.goto(url);
      const result = await page.waitForFunction(() => window.__smoke, null, { timeout: 30_000 }).then((handle) => handle.jsonValue());
      const failures = [
        ...(result.error ? [result.error] : []),
        ...(result.withNative?.failures ?? []).map((f) => `with native: ${f}`),
        ...(result.withoutNative?.failures ?? []).map((f) => `without native: ${f}`),
        ...(result.autoInstalled ? [] : ["duration-fmt/auto did not install Intl.DurationFormat"]),
        ...(result.autoOutput === "22 godziny" ? [] : [`/auto output: ${JSON.stringify(result.autoOutput)}`]),
      ];
      console.log(`${channel ?? name} ${browser.version()}: ${failures.length} failures, native Intl.DurationFormat ${result.withNative?.native ? "present" : "absent"}`);
      for (const failure of failures) console.log(`  FAIL ${failure}`);
      for (const diff of result.withNative?.nativeDiffs ?? []) console.log(`  differs from native: ${diff}`);
      if (failures.length) failed = true;
    } finally {
      await browser.close();
    }
  }
  server.close();
  process.exitCode = failed ? 1 : 0;
}
