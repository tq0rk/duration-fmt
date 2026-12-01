# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.1.0] - 2026-11-30

### Added

- `DurationFormat` class implementing `Intl.DurationFormat` (ECMA-402):
  `format`, `formatToParts`, `resolvedOptions` and `supportedLocalesOf`.
- `formatDuration(duration, locales, options)` helper.
- `install()`, which defines `Intl.DurationFormat` only when the runtime has none.
- `duration-fmt/auto` side-effect entry point that calls `install()`.
- `fromMilliseconds(ms, { largest, smallest })`, which splits a millisecond count
  into a duration object (days are 24 hours; truncates below `smallest`).
- `parseISODuration(text)`, which parses ISO 8601 duration strings such as
  "PT4M13S" with the same grammar as `Temporal.Duration.from`.
- All styles (`long`, `short`, `narrow`, `digital`), per-unit styles and
  display options, `fractionalDigits` and `numberingSystem`.
- Duration input as objects (including getters, such as `Temporal.Duration`) or
  ISO 8601 duration strings.
- ES module and CommonJS builds with type definitions for both.
- No locale data: unit names, plurals, lists and separators come from the
  runtime's `Intl.NumberFormat`, `Intl.ListFormat` and `Intl.DateTimeFormat`.

[Unreleased]: https://github.com/tq0rk/duration-fmt/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/tq0rk/duration-fmt/releases/tag/v0.1.0
