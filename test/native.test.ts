/**
 * Differential test: compares the ponyfill against the runtime's native
 * Intl.DurationFormat. Skipped when the runtime has no native implementation,
 * or when it follows the older spec (Node 23-25), which rejects ISO 8601
 * strings and differs from the current spec in other places.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { DurationFormat, type DurationFormatOptions, type DurationInput } from "../src/index.ts";

type NativeCtor = new (locales?: string, options?: object) => {
  format(duration: object): string;
  formatToParts(duration: object): { type: string; value: string; unit?: string }[];
  resolvedOptions(): Record<string, unknown>;
};

const Native = (Intl as unknown as { DurationFormat?: NativeCtor }).DurationFormat;

// Only the current spec accepts ISO 8601 duration strings, so this tells a
// current native implementation from an older one.
function followsCurrentSpec(Ctor: NativeCtor): boolean {
  try {
    new Ctor("en").format("PT1H" as unknown as object);
    return true;
  } catch {
    return false;
  }
}

const skip =
  Native === undefined
    ? "native Intl.DurationFormat is not available in this runtime"
    : !followsCurrentSpec(Native)
      ? "native Intl.DurationFormat follows an older spec in this runtime"
      : false;

const LOCALES = ["en", "pl", "ru", "cs", "uk", "ar", "ja", "de", "fr", "fi", "zh", "es", "en-u-nu-arab", "ar-EG"];

const OPTION_SETS: DurationFormatOptions[] = [
  {},
  { style: "long" },
  { style: "short" },
  { style: "narrow" },
  { style: "digital" },
  { style: "digital", hours: "2-digit" },
  { style: "digital", hoursDisplay: "auto" },
  { style: "digital", fractionalDigits: 0 },
  { style: "digital", fractionalDigits: 3 },
  { style: "digital", fractionalDigits: 9 },
  { style: "digital", daysDisplay: "always" },
  { style: "long", hours: "narrow" },
  { style: "long", hoursDisplay: "always", minutesDisplay: "always", secondsDisplay: "always" },
  { style: "long", yearsDisplay: "always", daysDisplay: "always" },
  { style: "long", seconds: "numeric" },
  { style: "long", minutes: "numeric" },
  { style: "short", hours: "numeric" },
  { style: "narrow", milliseconds: "numeric" },
  { style: "long", milliseconds: "numeric", fractionalDigits: 2 },
  { style: "short", microseconds: "numeric" },
  { style: "long", nanoseconds: "numeric" },
  { style: "long", milliseconds: "narrow", microseconds: "short", nanoseconds: "long" },
  { hours: "numeric", minutes: "numeric", seconds: "numeric" },
  { hours: "2-digit", minutes: "numeric" },
  { style: "long", numberingSystem: "arab" },
  { style: "digital", numberingSystem: "arab" },
  { style: "short", numberingSystem: "deva" },
];

const DURATIONS: DurationInput[] = [
  { hours: 1 },
  { hours: 2 },
  { hours: 5 },
  { hours: 22 },
  { minutes: 21 },
  { seconds: 101 },
  { hours: 3, minutes: 25, seconds: 7 },
  { days: 1, hours: 2, minutes: 5 },
  { hours: 1, minutes: 2, seconds: 3 },
  { minutes: 2, seconds: 3 },
  { hours: 1, seconds: 3 },
  { milliseconds: 40 },
  { milliseconds: 5 },
  { milliseconds: 1500 },
  { microseconds: 7 },
  { nanoseconds: 1 },
  { seconds: 1, milliseconds: 5, microseconds: 6, nanoseconds: 7 },
  { seconds: 59, milliseconds: 999, microseconds: 999, nanoseconds: 999 },
  { days: 2 },
  { years: 1, months: 2, days: 3 },
  { years: 1, months: 2, weeks: 3, days: 4, hours: 5, minutes: 6, seconds: 7, milliseconds: 8, microseconds: 9, nanoseconds: 10 },
  { hours: -1, minutes: -2 },
  { hours: -1, minutes: -2, seconds: -3 },
  { minutes: -5 },
  { seconds: -1, milliseconds: -500 },
  { milliseconds: -1 },
  { days: -3, seconds: -4 },
  { years: -2 },
  { hours: 0, minutes: -0 },
  { seconds: 0 },
  { hours: 0 },
  { hours: 1234567 },
  { years: 4294967295 },
  { seconds: 9007199254740991 },
  { milliseconds: 9007199254740991 },
  { days: 104249991374 },
  { hours: 1.0, minutes: 2 },
];

type Part = { type: string; value: string; unit?: string };

const NUMERIC_STYLES = new Set(["numeric", "2-digit"]);
const FIELD_OF: Record<string, string> = {
  year: "years", month: "months", week: "weeks", day: "days", hour: "hours",
  minute: "minutes", second: "seconds", millisecond: "milliseconds",
  microsecond: "microseconds", nanosecond: "nanoseconds",
};

/**
 * V8 (checked on V8 14.6 / Node 26) has a bug: when a text unit is followed by
 * the numeric clock cluster, it glues the cluster to that unit with the clock
 * separator instead of making it a separate list element. Examples:
 *
 *   { style: "digital", hoursDisplay: "auto" }, { days: 2 }   -> "2 days:00:00"
 *   { style: "long", seconds: "numeric" },      { minutes: 2 } -> "2 minutes:0"
 *
 * The spec (PartitionDurationFormatPattern / FormatNumericUnits) adds the clock
 * separator only between numeric units and passes the numeric cluster to
 * Intl.ListFormat as its own element, which is what the ponyfill does:
 * "2 days, 00:00" and "2 minutes, 0".
 *
 * This function splits the ponyfill's parts into text groups and the numeric
 * cluster. It returns the spec-shaped string (rebuilt with Intl.ListFormat, to
 * check the ponyfill) and the V8-shaped string (to recognise the native bug).
 */
function shapes(pony: DurationFormat, parts: Part[], locale: string): { spec: string; v8: string } | undefined {
  const options = pony.resolvedOptions() as unknown as Record<string, string>;
  const isNumeric = (unit: string | undefined) =>
    unit !== undefined && NUMERIC_STYLES.has(options[FIELD_OF[unit]!]!);
  const texts: string[] = [];
  let numeric = "";
  let lastUnit: string | undefined;
  parts.forEach((part, index) => {
    if (part.unit === undefined) {
      if (numeric !== "" && isNumeric(parts[index + 1]?.unit)) numeric += part.value;
      lastUnit = undefined;
    } else if (isNumeric(part.unit)) {
      numeric += part.value;
    } else {
      if (part.unit !== lastUnit) texts.push("");
      texts[texts.length - 1] += part.value;
      lastUnit = part.unit;
    }
  });
  if (numeric === "" || texts.length === 0) return undefined;
  const listStyle = options.style === "digital" ? "short" : (options.style as "long");
  const list = new Intl.ListFormat(locale, { type: "unit", style: listStyle });
  const separator = new DurationFormat(locale, { style: "digital", numberingSystem: options.numberingSystem })
    .formatToParts({ hours: 1 })
    .find((part) => part.type === "literal")!.value;
  const glued = [...texts.slice(0, -1), texts[texts.length - 1] + separator + numeric];
  return { spec: list.format([...texts, numeric]), v8: list.format(glued) };
}

/**
 * V8 computes the folded sub-second total in int64 nanoseconds and saturates
 * above 2^63 ns (about 292 years), so { milliseconds: 9007199254740991 } in
 * digital style prints "9223372036.854775808" seconds. The ponyfill uses BigInt
 * and is exact; format.test.ts checks those values directly.
 */
function overflowsV8Int64(duration: DurationInput): boolean {
  const ns =
    BigInt(duration.seconds ?? 0) * 1_000_000_000n +
    BigInt(duration.milliseconds ?? 0) * 1_000_000n +
    BigInt(duration.microseconds ?? 0) * 1_000n +
    BigInt(duration.nanoseconds ?? 0);
  return (ns < 0n ? -ns : ns) >= 2n ** 63n;
}

/**
 * V8 ignores an explicit numberingSystem: "latn" for locales whose default is
 * another system (ar-EG, fa): resolvedOptions() reports "latn" but the digits
 * stay native. Intl.NumberFormat honours the option, and so does the ponyfill.
 */
function v8IgnoresNumberingSystem(native: InstanceType<NativeCtor>, locale: string, options: DurationFormatOptions): boolean {
  if (options.numberingSystem === undefined) return false;
  const one = new Intl.NumberFormat(locale, { numberingSystem: options.numberingSystem }).format(1);
  return !native.format({ seconds: 1 }).includes(one);
}

function describeError(error: unknown): string {
  return error instanceof Error ? error.constructor.name : typeof error;
}

test("matches native Intl.DurationFormat across locales, options and durations", { skip }, (t) => {
  const mismatches: string[] = [];
  let compared = 0;
  let knownBug = 0;
  for (const locale of LOCALES) {
    for (const options of OPTION_SETS) {
      const label = `${locale} ${JSON.stringify(options)}`;
      let native: InstanceType<NativeCtor> | undefined;
      let nativeError: unknown;
      try {
        native = new Native!(locale, options);
      } catch (error) {
        nativeError = error;
      }
      let pony: DurationFormat | undefined;
      let ponyError: unknown;
      try {
        pony = new DurationFormat(locale, options);
      } catch (error) {
        ponyError = error;
      }
      if (!native || !pony) {
        if (describeError(nativeError) !== describeError(ponyError)) {
          mismatches.push(`${label} constructor: native ${describeError(nativeError)} pony ${describeError(ponyError)}`);
        }
        continue;
      }

      assert.deepEqual(
        { ...pony.resolvedOptions() },
        { ...native.resolvedOptions() },
        `${label} resolvedOptions`,
      );
      if (v8IgnoresNumberingSystem(native, locale, options)) {
        knownBug += DURATIONS.length;
        continue;
      }

      for (const duration of DURATIONS) {
        const durationLabel = `${label} ${JSON.stringify(duration)}`;
        let expected: unknown;
        let actual: unknown;
        try {
          expected = native.formatToParts(duration);
        } catch (error) {
          expected = `throws ${describeError(error)}`;
        }
        try {
          actual = pony.formatToParts(duration);
        } catch (error) {
          actual = `throws ${describeError(error)}`;
        }
        if (typeof expected !== "string" && typeof actual !== "string") {
          const nativeText = native.format(duration);
          const ponyText = pony.format(duration);
          const shape = nativeText !== ponyText ? shapes(pony, actual as Part[], locale) : undefined;
          if (shape && shape.v8 === nativeText && shape.spec === ponyText) {
            knownBug++;
            continue;
          }
          if (nativeText !== ponyText && overflowsV8Int64(duration)) {
            knownBug++;
            continue;
          }
        }
        compared++;
        try {
          assert.deepEqual(actual, expected);
          if (typeof expected !== "string") assert.equal(pony.format(duration), native.format(duration));
        } catch {
          mismatches.push(`${durationLabel}\n  native ${JSON.stringify(expected)}\n  pony   ${JSON.stringify(actual)}`);
        }
      }
    }
  }
  assert.equal(mismatches.length, 0, `${mismatches.length} mismatches\n${mismatches.slice(0, 20).join("\n")}`);
  assert.ok(compared > 10000, `only ${compared} cases compared`);
  t.diagnostic(`compared ${compared} cases, skipped ${knownBug} known V8 cases`);
});

/** Small deterministic PRNG (mulberry32) so fuzz failures are reproducible. */
function prng(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let x = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

test("matches native on randomized options and durations", { skip }, (t) => {
  const random = prng(Number(process.env.FUZZ_SEED ?? 20261130));
  const pick = <T,>(items: readonly T[]): T => items[Math.floor(random() * items.length)]!;
  const maybe = <T,>(value: T): T | undefined => (random() < 0.3 ? value : undefined);
  const textStyles = ["long", "short", "narrow"] as const;
  const timeStyles = ["long", "short", "narrow", "numeric", "2-digit"] as const;
  const subStyles = ["long", "short", "narrow", "numeric"] as const;
  const displays = ["auto", "always"] as const;
  const fields = ["years", "months", "weeks", "days", "hours", "minutes", "seconds", "milliseconds", "microseconds", "nanoseconds"] as const;
  const magnitudes = [0, 1, 2, 5, 11, 21, 59, 61, 999, 1001, 123456];

  let compared = 0;
  let rejectedBoth = 0;
  let knownBug = 0;
  const mismatches: string[] = [];
  for (let i = 0; i < Number(process.env.FUZZ_RUNS ?? 4000); i++) {
    const locale = pick(LOCALES);
    const raw: Record<string, unknown> = {
      style: maybe(pick(["long", "short", "narrow", "digital"])),
      fractionalDigits: maybe(Math.floor(random() * 10)),
      numberingSystem: random() < 0.1 ? pick(["arab", "deva", "thai", "latn"]) : undefined,
    };
    for (const field of fields) {
      const styles = field === "hours" || field === "minutes" || field === "seconds" ? timeStyles : field.endsWith("seconds") ? subStyles : textStyles;
      raw[field] = maybe(pick(styles));
      raw[`${field}Display`] = maybe(pick(displays));
    }
    const options = Object.fromEntries(Object.entries(raw).filter(([, value]) => value !== undefined)) as DurationFormatOptions;
    let native: InstanceType<NativeCtor> | undefined;
    let pony: DurationFormat | undefined;
    let nativeError = "none";
    let ponyError = "none";
    try { native = new Native!(locale, options); } catch (error) { nativeError = describeError(error); }
    try { pony = new DurationFormat(locale, options); } catch (error) { ponyError = describeError(error); }
    if (!native || !pony) {
      if (nativeError !== ponyError) mismatches.push(`${locale} ${JSON.stringify(options)} constructor native ${nativeError} pony ${ponyError}`);
      else rejectedBoth++;
      continue;
    }
    if (v8IgnoresNumberingSystem(native, locale, options)) {
      knownBug++;
      continue;
    }
    const negative = random() < 0.25;
    const duration: Record<string, number> = {};
    for (const field of fields) {
      if (random() < 0.35) duration[field] = (negative ? -1 : 1) * pick(magnitudes);
    }
    if (Object.keys(duration).length === 0) duration.seconds = 0;
    const label = `${locale} ${JSON.stringify(options)} ${JSON.stringify(duration)}`;
    try {
      assert.deepEqual({ ...pony.resolvedOptions() }, { ...native.resolvedOptions() });
      const expected = native.formatToParts(duration);
      const actual = pony.formatToParts(duration);
      const nativeText = native.format(duration);
      const ponyText = pony.format(duration);
      if (nativeText !== ponyText) {
        const shape = shapes(pony, actual as Part[], locale);
        if (shape && shape.v8 === nativeText && shape.spec === ponyText) {
          knownBug++;
          continue;
        }
      }
      compared++;
      assert.deepEqual(actual, expected);
    } catch (error) {
      mismatches.push(`${label}: ${(error as Error).message.split("\n").slice(0, 6).join(" | ")}`);
    }
  }
  assert.equal(mismatches.length, 0, `${mismatches.length} mismatches\n${mismatches.slice(0, 10).join("\n")}`);
  t.diagnostic(`compared ${compared} random cases, ${rejectedBoth} option sets rejected by both, skipped ${knownBug} known V8 cases`);
});

test("rejects the same invalid options and durations as native", { skip }, () => {
  const badOptions: unknown[] = [
    null,
    "long",
    { style: "full" },
    { hours: "fractional" },
    { milliseconds: "2-digit" },
    { years: "numeric" },
    { fractionalDigits: 10 },
    { fractionalDigits: -1 },
    { fractionalDigits: 1.5 },
    { hoursDisplay: "never" },
    { style: "digital", millisecondsDisplay: "always" },
    { style: "digital", milliseconds: "long" },
    { seconds: "numeric", milliseconds: "long" },
    { hours: "numeric", minutes: "long" },
    { localeMatcher: "fast" },
    { numberingSystem: "x" },
    { numberingSystem: "latn-arab" },
  ];
  for (const options of badOptions) {
    let nativeError = "none";
    let ponyError = "none";
    try {
      new Native!("en", options as object);
    } catch (error) {
      nativeError = describeError(error);
    }
    try {
      new DurationFormat("en", options as DurationFormatOptions);
    } catch (error) {
      ponyError = describeError(error);
    }
    assert.equal(ponyError, nativeError, `options ${JSON.stringify(options)}`);
  }

  const badDurations: unknown[] = [
    {},
    { hour: 1 },
    { hours: 1.5 },
    { hours: Infinity },
    { hours: NaN },
    { hours: "x" },
    { hours: 1, minutes: -1 },
    { years: 2 ** 32 },
    { weeks: -(2 ** 32) },
    { seconds: 2 ** 53 },
    { days: 104249991375 },
    { milliseconds: 2 ** 63 },
    null,
    5,
  ];
  const native = new Native!("en", { style: "long" });
  const pony = new DurationFormat("en", { style: "long" });
  for (const duration of badDurations) {
    let nativeError = "none";
    let ponyError = "none";
    try {
      native.format(duration as object);
    } catch (error) {
      nativeError = describeError(error);
    }
    try {
      pony.format(duration as DurationInput);
    } catch (error) {
      ponyError = describeError(error);
    }
    assert.equal(ponyError, nativeError, `duration ${JSON.stringify(duration)}`);
  }
});

test("reads durations like native: getters, coercion and ISO 8601 strings", { skip }, () => {
  class Getters {
    get hours() { return 2; }
    get minutes() { return 3; }
  }
  const inputs: unknown[] = [
    Object.create({ hours: 1 }),
    new Getters(),
    { hours: "2" },
    { hours: true },
    { hours: { valueOf: () => 4 } },
    { hours: 2n },
    { hours: Symbol("x") },
    { hours: 1, years: undefined },
    { hours: null },
    { seconds: 9007199254740991, nanoseconds: 999999999 },
    { seconds: 9007199254740991, milliseconds: 1000 },
    "PT1H", "P1Y2M3W4D", "P1DT2H3M4S", "PT1.5H", "PT0.123456789S", "PT1,5M", "-PT1H30M", "+P1D",
    "pt1h", "PT1.0000000001H", "PT1.123456789H", "PT1.5H30M", "P1.5D", "P", "PT", "P1DT", "1H", "PT-1H",
    "PT1H2.5M", "PT1.5M2S", "P4294967296Y", "PT9007199254740992S", "", " PT1H", "PT1H ",
    // Not compared: "P1Y1Y". V8 accepts repeated parts (also in Temporal.Duration.from);
    // the Temporal grammar does not, and the ponyfill throws RangeError.
  ];
  if (typeof (globalThis as { Temporal?: unknown }).Temporal === "object") {
    const Temporal = (globalThis as unknown as { Temporal: { Duration: { from(v: object): object } } }).Temporal;
    inputs.push(Temporal.Duration.from({ hours: 5, minutes: 6, milliseconds: 7 }));
  }
  const options: DurationFormatOptions[] = [{ style: "long" }, { style: "digital" }];
  for (const option of options) {
    const native = new Native!("en", option);
    const pony = new DurationFormat("en", option);
    for (const input of inputs) {
      let expected: string;
      let actual: string;
      try { expected = JSON.stringify(native.formatToParts(input as object)); } catch (error) { expected = `throws ${describeError(error)}`; }
      try { actual = JSON.stringify(pony.formatToParts(input as DurationInput)); } catch (error) { actual = `throws ${describeError(error)}`; }
      assert.equal(actual, expected, `${JSON.stringify(option)} ${typeof input === "string" ? JSON.stringify(input) : String(input)}`);
    }
  }
});

test("supportedLocalesOf matches native", { skip }, () => {
  const input = ["en", "pl", "xx-YY", "ar-EG", "zh-Hant-TW"];
  const nativeStatic = Native as unknown as { supportedLocalesOf(l: string[]): string[] };
  assert.deepEqual(DurationFormat.supportedLocalesOf(input), nativeStatic.supportedLocalesOf(input));
});
