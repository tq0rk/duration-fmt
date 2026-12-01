/**
 * Tests for parseISODuration and fromMilliseconds. The Temporal comparisons
 * are skipped when the runtime has no Temporal global.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { DurationFormat, formatDuration, fromMilliseconds, parseISODuration, type DurationInput } from "../src/index.ts";

const FIELDS = ["years", "months", "weeks", "days", "hours", "minutes", "seconds", "milliseconds", "microseconds", "nanoseconds"] as const;

type TemporalDuration = Record<(typeof FIELDS)[number], number> & {
  round(options: object): TemporalDuration;
};
const Temporal = (globalThis as unknown as {
  Temporal?: { Duration: { from(value: unknown): TemporalDuration } };
}).Temporal;
const skip = Temporal === undefined ? "Temporal is not available in this runtime" : false;

/** All ten fields, with missing ones as 0 and -0 as 0. */
function full(duration: DurationInput | TemporalDuration): Record<string, number> {
  return Object.fromEntries(FIELDS.map((field) => [field, (duration[field] ?? 0) + 0]));
}

test("parseISODuration: basic forms", () => {
  assert.deepEqual(parseISODuration("PT4M13S"), { minutes: 4, seconds: 13 });
  assert.deepEqual(parseISODuration("PT1H30M"), { hours: 1, minutes: 30 });
  assert.deepEqual(parseISODuration("P1Y2M3W4DT5H6M7.5S"), {
    years: 1, months: 2, weeks: 3, days: 4, hours: 5, minutes: 6, seconds: 7, milliseconds: 500,
  });
  assert.deepEqual(parseISODuration("P3D"), { days: 3 });
  assert.deepEqual(parseISODuration("pt1h"), { hours: 1 });
  assert.deepEqual(parseISODuration("+P1D"), { days: 1 });
});

test("parseISODuration: fractions and signs", () => {
  assert.deepEqual(parseISODuration("PT1.5S"), { seconds: 1, milliseconds: 500 });
  assert.deepEqual(parseISODuration("PT0.123456789S"), { seconds: 0, milliseconds: 123, microseconds: 456, nanoseconds: 789 });
  assert.deepEqual(parseISODuration("PT1,25S"), { seconds: 1, milliseconds: 250 });
  assert.deepEqual(parseISODuration("PT1.5H"), { hours: 1, minutes: 30 });
  assert.deepEqual(parseISODuration("PT2.5M"), { minutes: 2, seconds: 30 });
  assert.deepEqual(parseISODuration("PT1.0H"), { hours: 1 });
  assert.deepEqual(parseISODuration("-PT1.5S"), { seconds: -1, milliseconds: -500 });
  assert.deepEqual(parseISODuration("-P1DT2H"), { days: -1, hours: -2 });
  // Explicit zeros are kept, and a negative zero is plain zero.
  assert.deepEqual(parseISODuration("PT0S"), { seconds: 0 });
  assert.ok(Object.is(parseISODuration("-PT0S").seconds, 0));
});

test("parseISODuration: rejects invalid strings", () => {
  const bad = [
    "", "P", "PT", "P1DT", "1H", "T1H", "P1H", "P1S", "PT1D", "PT1Y",
    "P1M1Y", "PT1S1M", "PT1M1H", "P1D1W", "P1Y1Y",
    "P1.5D", "P1.5Y", "PT1.5H30M", "PT1.5M2S", "PT1.5H2S",
    "PT-1H", "--PT1H", "-+PT1H", "−PT1H", " PT1H", "PT1H ", "PT1.S", "PT.5S", "PT1.0000000001S",
    "P4294967296Y", "PT9007199254740992S", "P1Y-1M",
  ];
  for (const text of bad) {
    assert.throws(() => parseISODuration(text), RangeError, JSON.stringify(text));
  }
  assert.throws(() => parseISODuration(5 as never), TypeError);
});

test("parseISODuration output formats directly", () => {
  const video = parseISODuration("PT4M13S");
  assert.equal(formatDuration(video, "en", { style: "long" }), "4 minutes, 13 seconds");
  assert.equal(formatDuration(video, "pl", { style: "long" }), "4 minuty i 13 sekund");
  assert.equal(formatDuration(video, "en", { style: "digital", hoursDisplay: "auto" }), "04:13");
});

test("parseISODuration matches Temporal.Duration.from", { skip }, (t) => {
  const accepted: string[] = [
    "PT4M13S", "PT1H30M", "P1Y2M3W4DT5H6M7.5S", "P3D", "pt1h", "+P1D", "-P1DT2H", "PT0S", "-PT0S",
    "PT1.5S", "PT0.123456789S", "PT1,25S", "PT1.5H", "PT2.5M", "PT1.0H", "PT1.123456789H", "PT0.000000001H",
    "P4294967295Y", "PT9007199254740991S", "P0D", "P0Y0M0W0DT0H0M0S",
  ];
  const rejected = [
    "", "P", "PT", "P1DT", "1H", "T1H", "P1H", "P1S", "PT1D", "PT1Y", "P1M1Y", "PT1S1M", "PT1M1H", "P1D1W",
    "P1.5D", "PT1.5H30M", "PT1.5M2S", "PT-1H", "--PT1H", " PT1H", "PT1H ", "PT1.S", "PT.5S", "PT1.0000000001S",
    "P4294967296Y", "PT9007199254740992S",
  ];
  // Not compared: "P1Y1Y". V8's Temporal accepts a repeated part, which the
  // Temporal grammar does not allow; parseISODuration throws.
  let compared = 0;
  let lenient = 0;
  for (const text of accepted) {
    assert.deepEqual(full(parseISODuration(text)), full(Temporal!.Duration.from(text)), text);
    compared++;
  }
  for (const text of rejected) {
    assert.throws(() => Temporal!.Duration.from(text), RangeError, `Temporal accepts ${JSON.stringify(text)}`);
    assert.throws(() => parseISODuration(text), RangeError, JSON.stringify(text));
    compared++;
  }

  // Randomly assembled strings, valid and invalid, from grammar pieces.
  let seed = 7;
  const random = () => ((seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) / 4294967296);
  const pick = <T,>(items: readonly T[]): T => items[Math.floor(random() * items.length)]!;
  const pieces = ["1Y", "2M", "3W", "4D", "T", "5H", "6M", "7S", "0S", "1.5H", "2,25M", "3.123456789S", "8", ".5S", "12345678S", "1.5D"];
  for (let i = 0; i < 3000; i++) {
    let text = pick(["", "", "-", "+"]) + pick(["P", "P", "p", ""]);
    const count = Math.floor(random() * 5);
    for (let j = 0; j < count; j++) text += pick(pieces);
    let expected: string;
    let actual: string;
    try { expected = JSON.stringify(full(Temporal!.Duration.from(text))); } catch (error) { expected = (error as Error).constructor.name; }
    try { actual = JSON.stringify(full(parseISODuration(text))); } catch (error) { actual = (error as Error).constructor.name; }
    // Skip V8's repeated-designator leniency (see above).
    if (actual === "RangeError" && expected !== "RangeError" && /([YWDHS]).*\1|M.*M.*M|T.*M.*M|^[^T]*M[^T]*M/i.test(text.replace(/^[+-]?P/i, ""))) {
      lenient++;
      continue;
    }
    assert.equal(actual, expected, JSON.stringify(text));
    compared++;
  }
  t.diagnostic(`compared ${compared} strings with Temporal.Duration.from, skipped ${lenient} that only V8 accepts`);
});

test("fromMilliseconds: splits into units", () => {
  assert.deepEqual(fromMilliseconds(5025000), { hours: 1, minutes: 23, seconds: 45 });
  assert.deepEqual(fromMilliseconds(90061001), { days: 1, hours: 1, minutes: 1, seconds: 1, milliseconds: 1 });
  assert.deepEqual(fromMilliseconds(90061001, { largest: "hours" }), { hours: 25, minutes: 1, seconds: 1, milliseconds: 1 });
  assert.deepEqual(fromMilliseconds(90061001, { largest: "seconds", smallest: "seconds" }), { seconds: 90061 });
  assert.deepEqual(fromMilliseconds(3_600_000), { hours: 1 });
});

test("fromMilliseconds: truncates below smallest", () => {
  assert.deepEqual(fromMilliseconds(59999, { smallest: "seconds" }), { seconds: 59 });
  assert.deepEqual(fromMilliseconds(5025999, { smallest: "minutes" }), { hours: 1, minutes: 23 });
  assert.deepEqual(fromMilliseconds(1.5), { milliseconds: 1 });
  assert.deepEqual(fromMilliseconds(1.5, { smallest: "microseconds" }), { milliseconds: 1, microseconds: 500 });
  assert.deepEqual(fromMilliseconds(1234.5678, { smallest: "nanoseconds" }), { seconds: 1, milliseconds: 234, microseconds: 567, nanoseconds: 800 });
  // 0.3 is stored as 0.29999999999999998890; the fraction is rounded to whole ns first.
  assert.deepEqual(fromMilliseconds(0.3, { smallest: "nanoseconds" }), { microseconds: 300 });
});

test("fromMilliseconds: zero and negative values", () => {
  assert.deepEqual(fromMilliseconds(0), { milliseconds: 0 });
  assert.deepEqual(fromMilliseconds(-0), { milliseconds: 0 });
  assert.deepEqual(fromMilliseconds(999, { smallest: "seconds" }), { seconds: 0 });
  assert.deepEqual(fromMilliseconds(-5025000), { hours: -1, minutes: -23, seconds: -45 });
  assert.deepEqual(fromMilliseconds(-59999, { smallest: "minutes" }), { minutes: 0 });
  assert.ok(Object.is(fromMilliseconds(-59999, { smallest: "minutes" }).minutes, 0));
  assert.deepEqual(fromMilliseconds(-1.5, { smallest: "microseconds" }), { milliseconds: -1, microseconds: -500 });
});

test("fromMilliseconds: validation", () => {
  assert.throws(() => fromMilliseconds(NaN), RangeError);
  assert.throws(() => fromMilliseconds(Infinity), RangeError);
  assert.throws(() => fromMilliseconds(-Infinity), RangeError);
  assert.throws(() => fromMilliseconds("5" as never), TypeError);
  assert.throws(() => fromMilliseconds(5n as never), TypeError);
  assert.throws(() => fromMilliseconds(5, null as never), TypeError);
  assert.throws(() => fromMilliseconds(5, { largest: "weeks" as never }), RangeError);
  assert.throws(() => fromMilliseconds(5, { largest: "milliseconds" as never }), RangeError);
  assert.throws(() => fromMilliseconds(5, { smallest: "years" as never }), RangeError);
  assert.throws(() => fromMilliseconds(5, { largest: "minutes", smallest: "hours" }), RangeError);
});

test("fromMilliseconds output formats directly", () => {
  const elapsed = fromMilliseconds(5025000);
  assert.equal(formatDuration(elapsed, "en", { style: "long" }), "1 hour, 23 minutes, 45 seconds");
  assert.equal(formatDuration(elapsed, "pl", { style: "long" }), "1 godzina, 23 minuty i 45 sekund");
  assert.equal(formatDuration(elapsed, "en", { style: "digital" }), "1:23:45");
  // Zero gives an empty string with the default display: "auto"; ask for the unit explicitly.
  assert.equal(formatDuration(fromMilliseconds(0, { smallest: "seconds" }), "en", { style: "long" }), "");
  assert.equal(
    new DurationFormat("en", { style: "long", secondsDisplay: "always" }).format(fromMilliseconds(400, { smallest: "seconds" })),
    "0 seconds",
  );
});

test("fromMilliseconds matches Temporal Duration.round with trunc", { skip }, (t) => {
  const largestUnits = ["days", "hours", "minutes", "seconds"] as const;
  const smallestUnits = ["days", "hours", "minutes", "seconds", "milliseconds"] as const;
  const order = ["days", "hours", "minutes", "seconds", "milliseconds"];
  let seed = 11;
  const random = () => ((seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) / 4294967296);
  let compared = 0;
  for (let i = 0; i < 2000; i++) {
    const magnitude = 10 ** Math.floor(random() * 13);
    const ms = Math.round((random() - 0.3) * magnitude);
    const largest = largestUnits[Math.floor(random() * largestUnits.length)]!;
    const allowed = smallestUnits.filter((unit) => order.indexOf(unit) >= order.indexOf(largest));
    const smallest = allowed[Math.floor(random() * allowed.length)]!;
    const expected = Temporal!.Duration.from({ milliseconds: ms }).round({
      largestUnit: largest,
      smallestUnit: smallest,
      roundingMode: "trunc",
    });
    assert.deepEqual(full(fromMilliseconds(ms, { largest, smallest })), full(expected), `${ms} ${largest} ${smallest}`);
    compared++;
  }
  t.diagnostic(`compared ${compared} values with Temporal`);
});
