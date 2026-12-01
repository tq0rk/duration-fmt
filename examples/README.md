# Examples

Small, runnable uses of `duration-fmt`. They import `"duration-fmt"` by name,
so they work in a project that has the package installed. Inside this
repository, run `npm run build` first; Node resolves the name to the local
build through the package's own `exports`.

| File | What it shows | Run |
| --- | --- | --- |
| [`elapsed.mjs`](./elapsed.mjs) | Elapsed-time output for a CLI with `fromMilliseconds` | `node examples/elapsed.mjs pl` |
| [`youtube.mjs`](./youtube.mjs) | Video lengths from the YouTube Data API (ISO 8601) with `parseISODuration` | `node examples/youtube.mjs` |
| [`browser.html`](./browser.html) | `<script type="module">` page loading the package from esm.sh | open the file in a browser |

Output of `node examples/youtube.mjs`:

```text
a  04:13            4 minutes, 13 seconds              4 minuty i 13 sekund
b  1:02:05          1 hour, 2 minutes, 5 seconds       1 godzina, 2 minuty i 5 sekund
c  00:45            45 seconds                         45 sekund
d  1 day, 3:00:00   1 day, 3 hours                     1 dzień i 3 godziny
```

Output of `node examples/elapsed.mjs ru 5025000`:

```text
1 час 23 минуты 45 секунд
1:23:45
```

`browser.html` loads `https://esm.sh/duration-fmt@0.1.0`. To try it against
the local build, run `node scripts/browser-test.mjs --serve` and open
`/examples/browser.html?local` on the printed host.
