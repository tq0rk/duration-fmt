# duration-fmt

[![npm](https://img.shields.io/npm/v/duration-fmt)](https://www.npmjs.com/package/duration-fmt)
[![CI](https://github.com/tq0rk/duration-fmt/actions/workflows/ci.yml/badge.svg)](https://github.com/tq0rk/duration-fmt/actions/workflows/ci.yml)
[![minzipped size](https://img.shields.io/bundlephobia/minzip/duration-fmt)](https://bundlephobia.com/package/duration-fmt)
[![license](https://img.shields.io/github/license/tq0rk/duration-fmt)](./LICENSE)

A ponyfill for [`Intl.DurationFormat`](https://tc39.es/ecma402/#durationformat-objects) that ships no locale data.

Unit names and plural forms come from the runtime's `Intl.NumberFormat` (`style: "unit"`), list joining comes from `Intl.ListFormat`, and clock separators come from `Intl.DateTimeFormat`. The package holds the formatting algorithm only, about 3.9 kB minified and gzipped for the formatter. Every locale the runtime knows works, with that runtime's CLDR rules.

```js
import { formatDuration } from "duration-fmt";

formatDuration({ hours: 2, minutes: 5, seconds: 11 }, "ru", { style: "long" });
// "2 часа 5 минут 11 секунд"
```

## Why

`Intl.DurationFormat` is native in Chrome 129, Firefox 136, Safari 16.4 and Node.js 23 (Node.js 23 to 25 implement an older version of the spec, without ISO 8601 string input). Older runtimes, including Node.js 18, 20 and 22, don't have it. Without it, durations are usually glued together by hand (`${h}h ${m}m`), and that breaks in languages with more than two plural forms:

| Count | Polish  | Russian |
| ----- | ------- | ------- |
| 1     | godzina | минута  |
| 2     | godziny | минуты  |
| 5     | godzin  | минут   |
| 22    | godziny | минуты  |

All runtimes this package supports already have these rules in `Intl.NumberFormat`. `duration-fmt` uses them instead of shipping its own tables.

## Install

```sh
npm install duration-fmt
```

The package has no dependencies. It ships ES modules and CommonJS with type definitions for both.

## Usage

### As a ponyfill (recommended)

Import the class or the helper. Nothing global changes.

```js
import { DurationFormat, formatDuration } from "duration-fmt";
// or: const { DurationFormat, formatDuration } = require("duration-fmt");

const duration = { hours: 1, minutes: 46, seconds: 40 };

formatDuration(duration, "en");                       // "1 hr, 46 min, 40 sec"
formatDuration(duration, "en", { style: "long" });    // "1 hour, 46 minutes, 40 seconds"
formatDuration(duration, "en", { style: "narrow" });  // "1h 46m 40s"
formatDuration(duration, "en", { style: "digital" }); // "1:46:40"
```

Reuse an instance when you format many values with the same locale and options:

```js
const pl = new DurationFormat("pl", { style: "long" });

pl.format({ hours: 1 });                       // "1 godzina"
pl.format({ hours: 2 });                       // "2 godziny"
pl.format({ hours: 5 });                       // "5 godzin"
pl.format({ hours: 22 });                      // "22 godziny"
pl.format({ days: 1, hours: 2, minutes: 5 });  // "1 dzień, 2 godziny i 5 minut"

const ru = new DurationFormat("ru", { style: "long" });

ru.format({ minutes: 1 });   // "1 минута"
ru.format({ minutes: 3 });   // "3 минуты"
ru.format({ minutes: 5 });   // "5 минут"
ru.format({ minutes: 21 });  // "21 минута"
```

### Digital clocks and fractions

```js
new DurationFormat("en", { style: "digital" }).format({ minutes: 4, seconds: 5, milliseconds: 250 });
// "0:04:05.25"

new DurationFormat("en", { style: "digital", fractionalDigits: 3 }).format({ seconds: 5, milliseconds: 25 });
// "0:00:05.025"

new DurationFormat("en", { style: "digital", hours: "2-digit" }).format({ hours: 3, minutes: 4 });
// "03:04:00"

new DurationFormat("de", { style: "digital" }).format({ hours: 1, minutes: 2, seconds: 3, milliseconds: 400 });
// "1:02:03,4"

new DurationFormat("en", { style: "long", milliseconds: "numeric" }).format({ seconds: 1, milliseconds: 500 });
// "1.5 seconds"
```

### Other inputs and options

```js
const en = new DurationFormat("en", { style: "long" });

en.format({ hours: -1, minutes: -30 });  // "-1 hour, 30 minutes" (the sign is shown once)
en.format("PT1H30M");                    // "1 hour, 30 minutes" (ISO 8601 duration string)

new DurationFormat("en", { style: "long", minutesDisplay: "always" }).format({ hours: 2 });
// "2 hours, 0 minutes"

new DurationFormat("en", { style: "short", numberingSystem: "arab" }).format({ hours: 2, minutes: 3 });
// "٢ hr, ٣ min"

new DurationFormat("pl", { style: "long" }).formatToParts({ hours: 2 });
// [
//   { type: "integer", value: "2", unit: "hour" },
//   { type: "literal", value: " ", unit: "hour" },
//   { type: "unit", value: "godziny", unit: "hour" }
// ]
```

Any object with duration fields works, including class instances with getters and `Temporal.Duration`.

### From milliseconds

`fromMilliseconds` splits a millisecond count, such as a `Date` difference or a media player position, into a duration object:

```js
import { formatDuration, fromMilliseconds } from "duration-fmt";

fromMilliseconds(5025000);  // { hours: 1, minutes: 23, seconds: 45 }

formatDuration(fromMilliseconds(5025000), "en", { style: "long" });     // "1 hour, 23 minutes, 45 seconds"
formatDuration(fromMilliseconds(5025000), "pl", { style: "long" });     // "1 godzina, 23 minuty i 45 sekund"
formatDuration(fromMilliseconds(5025000), "en", { style: "digital" });  // "1:23:45"

fromMilliseconds(90061001);                         // { days: 1, hours: 1, minutes: 1, seconds: 1, milliseconds: 1 }
fromMilliseconds(90061001, { largest: "hours" });   // { hours: 25, minutes: 1, seconds: 1, milliseconds: 1 }
fromMilliseconds(59999, { smallest: "seconds" });   // { seconds: 59 } (truncated, not rounded)
fromMilliseconds(-5025000);                         // { hours: -1, minutes: -23, seconds: -45 }
fromMilliseconds(1.5, { smallest: "microseconds" }); // { milliseconds: 1, microseconds: 500 }
```

### From ISO 8601 strings

`parseISODuration` turns an ISO 8601 duration, the format used by YouTube's Data API and schema.org, into a duration object:

```js
import { formatDuration, parseISODuration } from "duration-fmt";

parseISODuration("PT4M13S");  // { minutes: 4, seconds: 13 }

formatDuration(parseISODuration("PT4M13S"), "en", { style: "long" });  // "4 minutes, 13 seconds"
formatDuration(parseISODuration("PT4M13S"), "pl", { style: "long" });  // "4 minuty i 13 sekund"
formatDuration(parseISODuration("PT4M13S"), "en", { style: "digital", hoursDisplay: "auto" });  // "04:13"

parseISODuration("P1Y2M3W4DT5H6M7.5S");
// { years: 1, months: 2, weeks: 3, days: 4, hours: 5, minutes: 6, seconds: 7, milliseconds: 500 }
parseISODuration("-PT1.5S");  // { seconds: -1, milliseconds: -500 }
parseISODuration("PT1.5H");   // { hours: 1, minutes: 30 }
```

`format()` also accepts these strings directly, as the spec requires (`en.format("PT4M13S")`). Use `parseISODuration` when you want the object, for example to validate input early or to change it before formatting.

## API

### `new DurationFormat(locales?, options?)`

Same constructor as `Intl.DurationFormat`. `locales` is a BCP 47 tag or an array of tags. It throws a `RangeError` for invalid options or locales, and a `TypeError` when `options` is not an object.

- `format(duration)`: returns a string.
- `formatToParts(duration)`: returns `{ type, value, unit? }[]`, the same shape as native.
- `resolvedOptions()`: returns the locale, the numbering system and every option after defaults were applied.
- `DurationFormat.supportedLocalesOf(locales, { localeMatcher? })`: the requested locales the runtime supports.

`duration` is an object with any of `years`, `months`, `weeks`, `days`, `hours`, `minutes`, `seconds`, `milliseconds`, `microseconds` and `nanoseconds`, or an ISO 8601 duration string. Values must be integers with the same sign. Invalid input throws the same error types as native: `TypeError` for no fields or a non-object, `RangeError` for fractions, mixed signs or out-of-range values.

### `formatDuration(duration, locales?, options?)`

Shorthand for `new DurationFormat(locales, options).format(duration)`. It builds a new formatter on every call, so use the class in hot loops.

### `fromMilliseconds(ms, options?)`

Returns a duration object for a number of milliseconds. Days count as exactly 24 hours.

- `largest`: the largest unit in the result: `"days"` (default), `"hours"`, `"minutes"` or `"seconds"`. Years, months and weeks vary in length, so they are not allowed.
- `smallest`: the smallest unit in the result: `"milliseconds"` (default), or any unit from `"days"` down to `"nanoseconds"`. It must not be larger than `largest`. Anything below it is truncated toward zero, the same as Temporal's `roundingMode: "trunc"`.

Zero fields are left out, which keeps the object short; `format()` hides zero units by default anyway. A result that is zero is `{ [smallest]: 0 }`, so it is still a valid duration. With the default `display: "auto"` it formats as an empty string, so pass a display option such as `secondsDisplay: "always"` to get "0 seconds". A negative input gives all-negative fields. A fractional input such as `1.5` becomes microseconds and nanoseconds when `smallest` allows them. The fraction is first rounded to whole nanoseconds, so binary floating-point error does not leak in: `0.3` gives 300 microseconds, not 299. It throws a `TypeError` for non-numbers and a `RangeError` for `NaN`, `Infinity` or invalid options.

### `parseISODuration(text)`

Parses an ISO 8601 duration string and returns a duration object. It accepts the same strings as `Temporal.Duration.from`:

- the form `P[n]Y[n]M[n]W[n]DT[n]H[n]M[n]S`, designators in that order, case-insensitive
- an optional leading `-` or `+`
- a fraction of up to 9 digits (`.` or `,`) on the last time unit only

A fraction is spread over the smaller units and truncated to whole nanoseconds. The result has the fields written in the string, plus any non-zero fields a fraction produces. It throws a `RangeError` for anything else, for example `""`, `"P"`, `"PT"`, `"P1H"` (no `T`), `"PT1S1M"` (out of order), `"PT1.5H30M"` (a fraction that is not last), or values beyond Temporal's limits. One difference from V8: V8's `Temporal.Duration.from` accepts a repeated designator such as `"P1Y1Y"`, which the grammar does not allow. This function rejects it.

### `install()`

Defines `Intl.DurationFormat` as this implementation, but only when the runtime has none. It returns `true` when it installed the ponyfill and `false` when a native implementation was already there.

### Options

| Option | Values | Default |
| --- | --- | --- |
| `style` | `"long"`, `"short"`, `"narrow"`, `"digital"` | `"short"` |
| `years`, `months`, `weeks`, `days` | `"long"`, `"short"`, `"narrow"` | the `style` (`"short"` for digital) |
| `hours`, `minutes`, `seconds` | `"long"`, `"short"`, `"narrow"`, `"numeric"`, `"2-digit"` | the `style` (`"numeric"` for digital; minutes and seconds become `"2-digit"` after a numeric unit) |
| `milliseconds`, `microseconds`, `nanoseconds` | `"long"`, `"short"`, `"narrow"`, `"numeric"` | the `style` (`"numeric"` for digital or after a numeric unit) |
| `<unit>Display` (for example `hoursDisplay`) | `"auto"` (hide when zero), `"always"` | `"auto"`; `"always"` for hours, minutes and seconds in digital style, and for minutes and seconds after a numeric unit |
| `fractionalDigits` | `0` to `9` | as many digits as needed, up to 9 |
| `numberingSystem` | a numbering system the runtime supports, for example `"arab"` or `"deva"` | the locale's default |
| `localeMatcher` | `"best fit"`, `"lookup"` | `"best fit"` |

A `"numeric"` sub-second unit is folded into the larger unit as a decimal fraction ("1.5 seconds"). Once a unit is numeric, every smaller unit must be numeric too, as the spec requires.

## `install()` and `duration-fmt/auto`

To make `Intl.DurationFormat` available globally, for example for code you don't control, call `install()` once at startup:

```js
import { install } from "duration-fmt";

install();
```

Or import the side-effect entry point, which does the same:

```js
import "duration-fmt/auto";
// or: require("duration-fmt/auto");
```

Both leave a native implementation alone. `duration-fmt/auto` is the only module listed in `sideEffects`, so bundlers can still tree-shake the main entry.

TypeScript 5.9's standard library has no declarations for `Intl.DurationFormat`. `/auto` doesn't add any, because a later TypeScript `lib` would clash with them. With the ponyfill import (`DurationFormat`), you get full types.

## Runtime support

The package needs these runtime features:

- `Intl.NumberFormat` with `style: "unit"`
- `Intl.ListFormat`
- `Intl.Locale`
- `Intl.DateTimeFormat.prototype.formatToParts`
- `BigInt`
- ES2022 classes with private methods

Node.js 18 and later have all of these (`engines: >=18`). Feature tables put the browser minimums at about Chrome 84, Firefox 90 and Safari 15.

What is tested:

| Where | Versions | How |
| --- | --- | --- |
| Node.js | 26 locally; 18, 20, 22, 24 and 26 in CI | full test suite on 22+, built-package tests and smoke test on 18 and 20 |
| Deno | 2.6.7 locally; latest 2.x in CI | smoke test of both builds |
| Bun | latest in CI | smoke test of both builds |
| Chromium | Chromium 156 and Edge 158 locally; Playwright's Chromium in CI | smoke test with native `Intl.DurationFormat` present and removed, plus `duration-fmt/auto` |
| Firefox, WebKit | Playwright's builds in CI | same as Chromium |

Removing native `Intl.DurationFormat` in a current browser shows how the package behaves in an older one, but it does not catch features an old engine lacks. The browser minimums above come from compatibility data and have not been tested on those old versions.

The package works the same when native `Intl.DurationFormat` exists, so you can import it unconditionally.

## Conformance and testing

The implementation follows the ECMA-402 `DurationFormat` algorithm. On runtimes whose native implementation follows the current spec (Node.js 26+), the test suite runs a differential test against native `Intl.DurationFormat`. It covers 14 locales and locale variants (en, pl, ru, cs, uk, ar, ja, de, fr, fi, zh, es, en-u-nu-arab, ar-EG), 27 option sets and 37 durations, checking `formatToParts`, `format` and `resolvedOptions`. Seeded random option and duration combinations, error types for invalid input, and ISO string parsing are also compared. On Node.js 26.12 (V8 14.6, ICU 78.3), 13,310 fixed cases and 2,525 random cases are identical to native.

The comparison found three V8 bugs. In these cases the ponyfill follows the spec, so its output differs from V8:

- **Numeric clock after a text unit.** V8 glues the clock to the previous unit with the clock separator, while the spec makes it a separate list item. With `{ style: "digital", hoursDisplay: "auto" }`, `{ days: 2 }` gives `"2 days:00:00"` in V8 and `"2 days, 00:00"` here. With `{ style: "long", seconds: "numeric" }`, `{ minutes: 2, seconds: 3 }` gives `"2 minutes:3"` in V8 and `"2 minutes, 3"` here.
- **Large sub-second values.** V8 stores the folded fraction as 64-bit nanoseconds. `{ milliseconds: 9007199254740991 }` in digital style gives `"0:00:9223372036.854775808"` in V8 and `"0:00:9007199254740.991"` here.
- **`numberingSystem: "latn"` on locales whose default is another system (ar-EG, fa).** V8 reports `latn` in `resolvedOptions()` but still prints the native digits. `Intl.NumberFormat` honors the option, and so does this package.

Separately, V8 accepts a repeated part in ISO strings (`"P1Y1Y"`). The Temporal grammar forbids it, and this package throws a `RangeError`.

## Comparison

[`@formatjs/intl-durationformat`](https://www.npmjs.com/package/@formatjs/intl-durationformat) is another implementation of `Intl.DurationFormat`. Measured on 2026-11-30 with `@formatjs/intl-durationformat` 0.13.2 and `duration-fmt` 0.1.0, each installed into an empty project and bundled with esbuild 0.28.2 (`minify: true`):

| | duration-fmt 0.1.0 | @formatjs/intl-durationformat 0.13.2 |
| --- | --- | --- |
| Installed size (`node_modules`) | 98.2 kB, 1 package | 942.8 kB, 4 packages |
| Bundle, class import (min + gzip) | 3,867 B | 23,266 B |
| Bundle, global polyfill entry (min + gzip) | 3,926 B (`duration-fmt/auto`) | 23,382 B (`/polyfill.js`) |
| Unit names and plurals | runtime `Intl.NumberFormat` | runtime `Intl.NumberFormat` |
| Clock separators and numbering systems | inferred from runtime `Intl` (see Limitations) | bundled table for about 640 locales |
| Digital clock matches native, 1,326 locale and numbering system pairs | 1,302 (13 differ) | 1,193 (122 differ) |
| Module formats | ESM and CommonJS | ESM only |

Both take unit names from the runtime, so neither ships translations. In the formatjs bundle, about 33 kB of the minified output is the package itself, including its locale table, and about 40 kB is its locale-matching and decimal-arithmetic dependencies. The separator row comes from `scripts/compare-numbering-systems.ts` on Node.js 26.12, run against each package; the other 11 pairs hit the V8 `latn` bug described above.

## Limitations

- **Output depends on the runtime's ICU and CLDR version.** Strings can differ between runtimes and versions, as with any `Intl` API. For example, some locales use a no-break space (U+00A0) where you might expect a plain space. Don't compare output against hard-coded strings across environments.
- **The clock separator for non-default numbering systems is inferred.** The spec takes it from CLDR number symbols, which no `Intl` API exposes. The package infers it. `scripts/compare-numbering-systems.ts` checks 1,326 locale and numbering system pairs in digital style: 1,302 match native, 11 differ only because of the V8 `latn` bug above, and 13 differ. Those 13 are unusual pairs such as `ar` with `arabext` or `sv` with `fullwide`. With a locale's default numbering system, the separator comes straight from `Intl.DateTimeFormat`.
- **Locale coverage follows the runtime.** Browsers ship full ICU. Node.js builds with `small-icu` support fewer locales. Unsupported locales fall back the same way `Intl.NumberFormat` does.
- **Two classes under a dual import.** If an app loads both the ESM and the CommonJS build, there are two `DurationFormat` classes, so `instanceof` checks across them fail. Formatting is not affected.

## Size

These numbers come from `npm run size`, which bundles each import from the ESM build with esbuild 0.28.2 (`minify: true`, unused exports tree-shaken) and compresses it with Node's zlib:

| Import | Minified | Min + gzip | Min + brotli |
| --- | --- | --- | --- |
| `{ DurationFormat }` | 10,658 B | 3,867 B | 3,512 B |
| `{ formatDuration }` | 10,704 B | 3,890 B | 3,530 B |
| `{ fromMilliseconds }` | 1,680 B | 814 B | 720 B |
| `{ parseISODuration }` | 2,279 B | 994 B | 909 B |
| everything | 11,940 B | 4,272 B | 3,883 B |
| `duration-fmt/auto` | 10,784 B | 3,926 B | 3,554 B |

The helpers can be used without the formatter, and the formatter without `fromMilliseconds`.

The npm tarball is 25.1 kB (97.8 kB unpacked). It holds both builds, the type definitions and this README, so it is larger than what ends up in a bundle.

## License

[MIT](./LICENSE) © Maksymilian Greń
