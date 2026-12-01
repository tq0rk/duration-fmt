/**
 * Behaviour tests with fixed expected strings. These do not use native
 * Intl.DurationFormat, so they run on every supported Node version.
 * Expected values follow the ECMA-402 spec and, where V8 agrees, match it.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { DurationFormat, formatDuration, install } from "../src/index.ts";

const long = (locale: string) => new DurationFormat(locale, { style: "long" });

test("English styles", () => {
  const duration = { hours: 1, minutes: 46, seconds: 40 };
  assert.equal(new DurationFormat("en").format(duration), "1 hr, 46 min, 40 sec");
  assert.equal(long("en").format(duration), "1 hour, 46 minutes, 40 seconds");
  assert.equal(new DurationFormat("en", { style: "narrow" }).format(duration), "1h 46m 40s");
  assert.equal(new DurationFormat("en", { style: "digital" }).format(duration), "1:46:40");
});

test("Polish declension (one / few / many)", () => {
  const pl = long("pl");
  assert.equal(pl.format({ hours: 1 }), "1 godzina");
  assert.equal(pl.format({ hours: 2 }), "2 godziny");
  assert.equal(pl.format({ hours: 5 }), "5 godzin");
  assert.equal(pl.format({ hours: 22 }), "22 godziny");
  assert.equal(pl.format({ days: 1, hours: 2, minutes: 5 }), "1 dzień, 2 godziny i 5 minut");
  assert.equal(pl.format({ years: 1, months: 2, weeks: 3, days: 4 }), "1 rok, 2 miesiące, 3 tygodnie i 4 dni");
  assert.equal(pl.format({ years: 5, months: 5, weeks: 5, days: 5 }), "5 lat, 5 miesięcy, 5 tygodni i 5 dni");
  assert.equal(new DurationFormat("pl", { style: "short" }).format({ hours: 2, minutes: 30 }), "2 godz. i 30 min");
});

test("Russian, Ukrainian and Czech declension", () => {
  const ru = long("ru");
  assert.equal(ru.format({ hours: 1, minutes: 2, seconds: 5 }), "1 час 2 минуты 5 секунд");
  assert.equal(ru.format({ hours: 2 }), "2 часа");
  assert.equal(ru.format({ hours: 5 }), "5 часов");
  assert.equal(ru.format({ years: 21, months: 3, days: 11 }), "21 год 3 месяца 11 дней");
  assert.equal(ru.format({ minutes: 22, seconds: 25 }), "22 минуты 25 секунд");
  assert.equal(long("uk").format({ hours: 21, minutes: 3 }), "21 година і 3 хвилини");
  assert.equal(long("cs").format({ hours: 1, minutes: 2, seconds: 5 }), "1 hodina, 2 minuty a\u00a05 sekund");
});

test("other locales", () => {
  // CLDR uses a no-break space (U+00A0) in some French and Czech patterns.
  assert.equal(long("de").format({ hours: 1, minutes: 30 }), "1 Stunde, 30 Minuten");
  assert.equal(long("fr").format({ hours: 1, minutes: 30 }), "1\u00a0heure et 30 minutes");
  assert.equal(long("ja").format({ hours: 1, minutes: 30 }), "1 時間 30 分");
  assert.equal(long("ar").format({ hours: 2, minutes: 3 }), "ساعتان و3 دقائق");
});

test("digital style and fractional seconds", () => {
  const digital = new DurationFormat("en", { style: "digital" });
  assert.equal(digital.format({ hours: 1, minutes: 2, seconds: 3 }), "1:02:03");
  assert.equal(digital.format({ minutes: 2, seconds: 3 }), "0:02:03");
  assert.equal(digital.format({ seconds: 0 }), "0:00:00");
  assert.equal(digital.format({ milliseconds: 40 }), "0:00:00.04");
  assert.equal(digital.format({ milliseconds: 5 }), "0:00:00.005");
  assert.equal(digital.format({ milliseconds: 1500 }), "0:00:01.5");
  assert.equal(digital.format({ seconds: 1, milliseconds: 1000 }), "0:00:02");
  assert.equal(digital.format({ seconds: 1, milliseconds: 5, microseconds: 6 }), "0:00:01.005006");
  assert.equal(digital.format({ days: 2 }), "2 days, 0:00:00");
  assert.equal(digital.format({ hours: 1234567 }), "1234567:00:00");
  assert.equal(
    new DurationFormat("en", { style: "digital", hours: "2-digit" }).format({ hours: 3, minutes: 4, seconds: 5 }),
    "03:04:05",
  );
  assert.equal(
    new DurationFormat("en", { style: "digital", hoursDisplay: "auto" }).format({ minutes: 2, seconds: 3 }),
    "02:03",
  );
  assert.equal(
    new DurationFormat("pl", { style: "digital" }).format({ hours: 1, minutes: 2, seconds: 3, milliseconds: 40 }),
    "1:02:03,04",
  );
  assert.equal(new DurationFormat("fi", { style: "digital" }).format({ hours: 1, minutes: 2, seconds: 3 }), "1.02.03");
});

test("fractionalDigits truncates and pads", () => {
  const value = { seconds: 1, milliseconds: 999 };
  assert.equal(new DurationFormat("en", { style: "digital", fractionalDigits: 0 }).format(value), "0:00:01");
  assert.equal(new DurationFormat("en", { style: "digital", fractionalDigits: 2 }).format(value), "0:00:01.99");
  assert.equal(
    new DurationFormat("en", { style: "digital", fractionalDigits: 9 }).format({ seconds: 1, milliseconds: 5 }),
    "0:00:01.005000000",
  );
  const text = new DurationFormat("en", { style: "long", milliseconds: "numeric", fractionalDigits: 2 });
  assert.equal(text.format({ seconds: 3, milliseconds: 456 }), "3.45 seconds");
  // A zero value stays hidden even though fractionalDigits would pad it.
  assert.equal(text.format({ minutes: 1 }), "1 minute");
  // A non-zero value is shown even when it truncates to zero.
  assert.equal(text.format({ milliseconds: 5 }), "0.00 seconds");
  // Spec GetNumberOption coercion: floor, and numeric strings are accepted.
  assert.equal(new DurationFormat("en", { fractionalDigits: 1.7 }).resolvedOptions().fractionalDigits, 1);
  assert.equal(
    new DurationFormat("en", { fractionalDigits: "3" as unknown as number }).resolvedOptions().fractionalDigits,
    3,
  );
});

test("display: always", () => {
  assert.equal(
    new DurationFormat("en", { style: "long", hoursDisplay: "always", minutesDisplay: "always" }).format({ seconds: 5 }),
    "0 hours, 0 minutes, 5 seconds",
  );
  assert.equal(
    new DurationFormat("en", { style: "long", daysDisplay: "always", hoursDisplay: "always" }).format({ minutes: 1 }),
    "0 days, 0 hours, 1 minute",
  );
  const all = Object.fromEntries(
    ["years", "months", "weeks", "days", "hours", "minutes", "seconds", "milliseconds", "microseconds", "nanoseconds"].map(
      (unit) => [`${unit}Display`, "always"],
    ),
  );
  assert.equal(
    new DurationFormat("en", { style: "short", ...all }).format({ seconds: 0 }),
    "0 yrs, 0 mths, 0 wks, 0 days, 0 hr, 0 min, 0 sec, 0 ms, 0 μs, 0 ns",
  );
});

test("zeros, negative values and -0", () => {
  assert.equal(long("en").format({ seconds: 0 }), "");
  assert.equal(long("en").format({ hours: 0, minutes: 5 }), "5 minutes");
  assert.equal(long("en").format({ hours: -0 }), "");
  assert.equal(long("en").format({ hours: -0, minutes: -0, seconds: 5 }), "5 seconds");
  assert.equal(new DurationFormat("en", { style: "digital" }).format({ seconds: -0 }), "0:00:00");
  // The sign is shown once, on the first displayed unit.
  assert.equal(long("en").format({ hours: -1, minutes: -2 }), "-1 hour, 2 minutes");
  assert.equal(long("en").format({ seconds: -1, milliseconds: -500 }), "-1 second, 500 milliseconds");
  assert.equal(new DurationFormat("en", { style: "digital" }).format({ hours: -1, minutes: -2, seconds: -3 }), "-1:02:03");
  assert.equal(new DurationFormat("en", { style: "digital" }).format({ milliseconds: -1 }), "-0:00:00.001");
  assert.equal(
    new DurationFormat("en", { style: "long", milliseconds: "numeric" }).format({ milliseconds: -1 }),
    "-0.001 seconds",
  );
});

test("very large values stay exact", () => {
  assert.equal(long("en").format({ years: 4294967295 }), "4,294,967,295 years");
  assert.equal(long("en").format({ hours: 1234567 }), "1,234,567 hours");
  const digital = new DurationFormat("en", { style: "digital" });
  assert.equal(digital.format({ seconds: 9007199254740991 }), "0:00:9007199254740991");
  // V8 overflows int64 nanoseconds here and prints 9223372036.854775808.
  assert.equal(digital.format({ milliseconds: 9007199254740991 }), "0:00:9007199254740.991");
});

test("numberingSystem", () => {
  assert.equal(
    new DurationFormat("en", { style: "digital", numberingSystem: "arab" }).format({
      hours: 1,
      minutes: 2,
      seconds: 3,
      milliseconds: 450,
    }),
    "١:٠٢:٠٣٫٤٥",
  );
  assert.equal(new DurationFormat("en", { style: "long", numberingSystem: "arab" }).format({ hours: 12, minutes: 5 }), "١٢ hours, ٥ minutes");
  assert.equal(new DurationFormat("en-u-nu-arab", { style: "long" }).resolvedOptions().numberingSystem, "arab");
  // V8 ignores numberingSystem: "latn" for ar-EG and prints Arabic-Indic digits.
  assert.equal(new DurationFormat("ar-EG", { style: "long", numberingSystem: "latn" }).format({ hours: 12 }), "12 ساعة");
  // The clock separator follows the numbering system's symbols.
  assert.equal(new DurationFormat("fi", { style: "digital", numberingSystem: "arab" }).format({ hours: 1, minutes: 2, seconds: 3 }), "١:٠٢:٠٣");
  assert.equal(new DurationFormat("fi", { style: "digital", numberingSystem: "deva" }).format({ hours: 1, minutes: 2, seconds: 3 }), "१.०२.०३");
});

test("numeric cluster after a text unit is a separate list element (spec; V8 differs)", () => {
  // V8 prints "2 days:00:00" and "2 minutes:3" for these.
  assert.equal(new DurationFormat("en", { style: "digital", hoursDisplay: "auto" }).format({ days: 2 }), "2 days, 00:00");
  assert.equal(new DurationFormat("en", { style: "long", seconds: "numeric" }).format({ minutes: 2, seconds: 3 }), "2 minutes, 3");
});

test("formatToParts", () => {
  assert.deepEqual(long("en").formatToParts({ hours: 1, minutes: 2 }), [
    { type: "integer", value: "1", unit: "hour" },
    { type: "literal", value: " ", unit: "hour" },
    { type: "unit", value: "hour", unit: "hour" },
    { type: "literal", value: ", " },
    { type: "integer", value: "2", unit: "minute" },
    { type: "literal", value: " ", unit: "minute" },
    { type: "unit", value: "minutes", unit: "minute" },
  ]);
  assert.deepEqual(new DurationFormat("en", { style: "digital" }).formatToParts({ minutes: 5, milliseconds: 20 }), [
    { type: "integer", value: "0", unit: "hour" },
    { type: "literal", value: ":" },
    { type: "integer", value: "05", unit: "minute" },
    { type: "literal", value: ":" },
    { type: "integer", value: "00", unit: "second" },
    { type: "decimal", value: ".", unit: "second" },
    { type: "fraction", value: "02", unit: "second" },
  ]);
  assert.deepEqual(long("en").formatToParts({ seconds: 0 }), []);
});

test("resolvedOptions", () => {
  assert.deepEqual(new DurationFormat("en", { style: "digital" }).resolvedOptions(), {
    locale: "en",
    numberingSystem: "latn",
    style: "digital",
    years: "short",
    yearsDisplay: "auto",
    months: "short",
    monthsDisplay: "auto",
    weeks: "short",
    weeksDisplay: "auto",
    days: "short",
    daysDisplay: "auto",
    hours: "numeric",
    hoursDisplay: "always",
    minutes: "2-digit",
    minutesDisplay: "always",
    seconds: "2-digit",
    secondsDisplay: "always",
    milliseconds: "numeric",
    millisecondsDisplay: "auto",
    microseconds: "numeric",
    microsecondsDisplay: "auto",
    nanoseconds: "numeric",
    nanosecondsDisplay: "auto",
  });
  assert.equal(new DurationFormat().resolvedOptions().style, "short");
  assert.equal(new DurationFormat("en", { fractionalDigits: 0 }).resolvedOptions().fractionalDigits, 0);
  assert.equal("fractionalDigits" in new DurationFormat("en").resolvedOptions(), false);
});

test("rejects invalid durations", () => {
  const df = new DurationFormat("en");
  assert.throws(() => df.format({}), TypeError);
  assert.throws(() => df.format(null as never), TypeError);
  assert.throws(() => df.format(5 as never), TypeError);
  assert.throws(() => df.format({ hours: 2n as never }), TypeError);
  assert.throws(() => df.format({ hours: Symbol() as never }), TypeError);
  assert.throws(() => df.format({ hour: 1 } as never), TypeError);
  assert.throws(() => df.format({ hours: 1, minutes: -1 }), RangeError);
  assert.throws(() => df.format({ seconds: 1.5 }), RangeError);
  assert.throws(() => df.format({ seconds: Infinity }), RangeError);
  assert.throws(() => df.format({ seconds: NaN }), RangeError);
  assert.throws(() => df.format({ years: 2 ** 32 }), RangeError);
  assert.throws(() => df.format({ seconds: 2 ** 53 }), RangeError);
  assert.throws(() => df.format({ days: 104249991375 }), RangeError);
  // Exact limit check: 2^53 - 1 seconds plus 999999999 ns is still valid.
  assert.equal(
    new DurationFormat("en", { style: "digital" }).format({ seconds: 9007199254740991, nanoseconds: 999999999 }),
    "0:00:9007199254740991.999999999",
  );
  assert.throws(() => df.format({ seconds: 9007199254740991, milliseconds: 1000 }), RangeError);
});

test("reads any object, including getters and valueOf", () => {
  class Elapsed {
    get minutes() {
      return 3;
    }
  }
  const df = long("en");
  assert.equal(df.format(new Elapsed()), "3 minutes");
  assert.equal(df.format(Object.create({ hours: 1 })), "1 hour");
  assert.equal(df.format({ hours: "2" as never }), "2 hours");
  assert.equal(df.format({ hours: { valueOf: () => 4 } as never }), "4 hours");
});

test("ISO 8601 duration strings", () => {
  const df = long("en");
  assert.equal(df.format("PT1H30M"), "1 hour, 30 minutes");
  assert.equal(df.format("P1Y2M3W4D"), "1 year, 2 months, 3 weeks, 4 days");
  assert.equal(df.format("-PT1H30M"), "-1 hour, 30 minutes");
  assert.equal(df.format("PT1.5H"), "1 hour, 30 minutes");
  assert.equal(df.format("PT1,5M"), "1 minute, 30 seconds");
  assert.equal(df.format("PT0.123456789S"), "123 milliseconds, 456 microseconds, 789 nanoseconds");
  assert.equal(new DurationFormat("en", { style: "digital" }).format("PT1M2.5S"), "0:01:02.5");
  for (const bad of ["", "P", "PT", "P1DT", "1H", "PT-1H", "P1.5D", "PT1.5H30M", "PT1S1M", "P1Y1Y", " PT1H", "PT1.0000000001H"]) {
    assert.throws(() => df.format(bad), RangeError, bad);
  }
});

test("rejects invalid options", () => {
  assert.throws(() => new DurationFormat("en", null as never), TypeError);
  assert.throws(() => new DurationFormat("en", { style: "nope" as "long" }), RangeError);
  assert.throws(() => new DurationFormat("en", { hours: "fractional" as "long" }), RangeError);
  assert.throws(() => new DurationFormat("en", { years: "numeric" as "long" }), RangeError);
  assert.throws(() => new DurationFormat("en", { hoursDisplay: "never" as "auto" }), RangeError);
  assert.throws(() => new DurationFormat("en", { fractionalDigits: 10 }), RangeError);
  assert.throws(() => new DurationFormat("en", { fractionalDigits: -1 }), RangeError);
  assert.throws(() => new DurationFormat("en", { style: "digital", millisecondsDisplay: "always" }), RangeError);
  assert.throws(() => new DurationFormat("en", { style: "digital", milliseconds: "long" }), RangeError);
  assert.throws(() => new DurationFormat("en", { hours: "numeric", minutes: "long" }), RangeError);
  assert.throws(() => new DurationFormat("en", { numberingSystem: "x" }), RangeError);
  assert.throws(() => new DurationFormat("en", { localeMatcher: "fast" as "lookup" }), RangeError);
  assert.throws(() => new DurationFormat("not a locale!"), RangeError);
  assert.throws(() => (DurationFormat as unknown as () => void)(), TypeError);
});

test("formatDuration, supportedLocalesOf and install", () => {
  assert.equal(formatDuration({ minutes: 1 }, "cs", { style: "long" }), "1 minuta");
  assert.equal(formatDuration({ minutes: 1 }), "1 min");
  assert.deepEqual(DurationFormat.supportedLocalesOf(["en", "pl", "xx-YY"]), ["en", "pl"]);
  assert.throws(() => DurationFormat.supportedLocalesOf("en", { localeMatcher: "x" as "lookup" }), RangeError);

  const intl = Intl as unknown as { DurationFormat?: unknown };
  const original = Object.getOwnPropertyDescriptor(Intl, "DurationFormat");
  try {
    delete intl.DurationFormat;
    assert.equal(install(), true);
    assert.equal(intl.DurationFormat, DurationFormat);
    assert.equal(install(), false);
    const descriptor = Object.getOwnPropertyDescriptor(Intl, "DurationFormat")!;
    assert.equal(descriptor.enumerable, false);
    assert.equal(descriptor.writable, true);
    assert.equal(descriptor.configurable, true);
  } finally {
    delete intl.DurationFormat;
    if (original) Object.defineProperty(Intl, "DurationFormat", original);
  }
});
