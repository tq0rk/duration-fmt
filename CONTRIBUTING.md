# Contributing

Bug reports and pull requests are welcome at
https://github.com/tq0rk/duration-fmt. For security issues, see
[SECURITY.md](./SECURITY.md).

## Setup

The package supports Node.js 18 and later, but development needs a newer
version:

- **Node.js 22.18+ or 23.6+** to run the tests. They are TypeScript files run
  directly by `node --test` through Node's built-in type stripping.
- **Node.js 26+** for the differential tests against native
  `Intl.DurationFormat` and `Temporal`. On older versions, including Node.js 23-25
  whose native implementation follows an older spec, those tests are skipped.

```sh
npm install
npm test
```

## Scripts

| Script | What it does |
| --- | --- |
| `npm test` | Unit and differential tests, then a build and tests of the built package |
| `npm run typecheck` | Type-checks `src/` |
| `npm run test:types` | Type-level tests in `test/types.ts` against the built declarations |
| `npm run test:consumer` | Packs the tarball, installs it in a temp project, checks `import`, `require`, `/auto` and types |
| `npm run test:smoke` | Shared smoke checks against the build (also runs under Bun and Deno, see below) |
| `npm run test:browser` | Smoke checks in Chromium, Firefox and WebKit (needs Playwright, see below) |
| `npm run size` | Minified, gzip and brotli sizes per import; fails if a size budget is exceeded |
| `npm run lint:package` | Checks `package.json`, `exports` and types for every resolution mode (publint, attw) |
| `npm run build` | Writes the ESM build to `dist/esm` and the CommonJS build to `dist/cjs` |
| `npm run bench` | Rough timing against native `Intl.DurationFormat` |

Other runtimes and browsers (all run in CI):

```sh
npm run build
bun test/smoke-runtime.mjs
deno run --allow-read test/smoke-runtime.mjs

npm install --no-save playwright@1.65.1
npx playwright install chromium firefox webkit
node scripts/browser-test.mjs
# or, with an installed Edge or Chrome and no browser download:
BROWSER_CHANNEL=msedge node scripts/browser-test.mjs chromium
```

`node scripts/compare-numbering-systems.ts` compares clock separators across
many locale and numbering system pairs (needs native `Intl.DurationFormat`).

## Guidelines

- Keep the package free of runtime dependencies and locale data.
- `DurationFormat` follows the ECMA-402 spec. When V8 and the spec disagree,
  follow the spec and document the difference in `README.md` and the tests.
- Add a test for every behaviour change. `test/format.test.ts` and
  `test/duration.test.ts` use fixed expected values and must not depend on
  native `Intl.DurationFormat` or `Temporal`.
- If a change grows the bundle past a budget in `scripts/size.mjs`, raise the
  budget in the same pull request and say why.
- Add an entry under "Unreleased" in `CHANGELOG.md`.
- Use plain English in docs and comments.

## Releasing

Releases are published from GitHub Actions by `.github/workflows/release.yml`
with [npm provenance](https://docs.npmjs.com/generating-provenance-statements).

One-time setup:

1. On npmjs.com, create a granular access token with read and write access to
   the `duration-fmt` package (for the very first publish, to all packages,
   since the package does not exist yet).
2. In the GitHub repository, add it as the secret `NPM_TOKEN`
   (Settings → Secrets and variables → Actions). The workflow runs in the
   `npm` environment, which GitHub creates on first use; add protection rules
   to it if you want a manual approval before each publish.

For each release:

1. Move the "Unreleased" entries in `CHANGELOG.md` under a new version heading
   with today's date, and update the compare links at the bottom.
2. Set the version: `npm version <patch|minor|major> --no-git-tag-version`,
   and set the same version in `jsr.json` (a test checks that they match).
3. Run `npm test`, `npm run test:types`, `npm run test:consumer` and
   `npm run size` locally.
4. Commit, then tag and push:
   ```sh
   git tag v0.1.0
   git push origin main v0.1.0
   ```
5. The Release workflow checks that the tag matches `package.json`, runs the
   tests and publishes. Check the run, then create a GitHub release from the
   tag with the changelog entry.

### JSR (optional)

`jsr.json` publishes the TypeScript sources to [JSR](https://jsr.io) as
`@tq0rk/duration-fmt`; the scope has to be created on jsr.io first.
`npx jsr publish --dry-run` checks it (including JSR's slow-types rule) and
`npx jsr publish` publishes it. The `jsr` CLI fails when the project path
contains a space; run the `deno publish` binary it downloads directly in
that case.

Once the package exists on npm, you can switch to npm
[trusted publishing](https://docs.npmjs.com/trusted-publishers) for this
workflow and delete the token.
