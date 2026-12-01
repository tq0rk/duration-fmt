/**
 * Duration records: validation, ISO 8601 parsing and conversion from
 * milliseconds. Kept apart from the formatter so bundlers can drop the parts
 * an app does not use.
 */

export const FIELDS = [
  "years",
  "months",
  "weeks",
  "days",
  "hours",
  "minutes",
  "seconds",
  "milliseconds",
  "microseconds",
  "nanoseconds",
] as const;

export type DurationField = (typeof FIELDS)[number];

/** A duration as an object of integer fields. All fields must have the same sign. */
export interface DurationInput {
  years?: number;
  months?: number;
  weeks?: number;
  days?: number;
  hours?: number;
  minutes?: number;
  seconds?: number;
  milliseconds?: number;
  microseconds?: number;
  nanoseconds?: number;
}

export type DurationRecord = Record<DurationField, number>;

const NS: Record<"days" | "hours" | "minutes" | "seconds" | "milliseconds" | "microseconds" | "nanoseconds", bigint> = {
  days: 86_400_000_000_000n,
  hours: 3_600_000_000_000n,
  minutes: 60_000_000_000n,
  seconds: 1_000_000_000n,
  milliseconds: 1_000_000n,
  microseconds: 1_000n,
  nanoseconds: 1n,
};

/** Throws a RangeError unless the record is a valid Temporal duration. */
export function validateDuration(record: DurationRecord): void {
  durationSign(record);
  if (
    Math.abs(record.years) >= 2 ** 32 ||
    Math.abs(record.months) >= 2 ** 32 ||
    Math.abs(record.weeks) >= 2 ** 32
  ) {
    throw new RangeError("Duration was not valid");
  }
  // Exact arithmetic: the limit is |time| < 2^53 seconds, and floating point
  // sums round across that boundary.
  let ns = 0n;
  for (const field of ["days", "hours", "minutes", "seconds", "milliseconds", "microseconds", "nanoseconds"] as const) {
    ns += BigInt(Math.abs(record[field])) * NS[field];
  }
  if (ns >= 2n ** 53n * NS.seconds) {
    throw new RangeError("Duration was not valid");
  }
}

/** Returns the common sign of all fields; throws a RangeError on mixed signs. */
export function durationSign(record: DurationRecord): -1 | 0 | 1 {
  let sign: -1 | 0 | 1 = 0;
  for (const field of FIELDS) {
    const value = record[field];
    if (value < 0) {
      if (sign > 0) throw new RangeError("Duration was not valid");
      sign = -1;
    } else if (value > 0) {
      if (sign < 0) throw new RangeError("Duration was not valid");
      sign = 1;
    }
  }
  return sign;
}

export function toRecord(input: DurationInput): DurationRecord {
  const record = {} as DurationRecord;
  for (const field of FIELDS) record[field] = input[field] ?? 0;
  return record;
}

// Temporal's ISO 8601 duration grammar: an optional sign, then P, date parts,
// and T with time parts. Only the last time part may have a fraction.
const ISO_DURATION =
  /^([+-])?P(?:(\d+)Y)?(?:(\d+)M)?(?:(\d+)W)?(?:(\d+)D)?(?:(T)(?:(\d+)(?:[.,](\d{1,9}))?H)?(?:(\d+)(?:[.,](\d{1,9}))?M)?(?:(\d+)(?:[.,](\d{1,9}))?S)?)?$/i;

/**
 * Parses an ISO 8601 duration string, such as "PT1H30M" or "P1Y2M3W4DT5H6M7.5S",
 * into a duration object for `format()`.
 *
 * Follows the grammar of `Temporal.Duration.from`: designators in order, case
 * insensitive, an optional leading "+" or "-", and a fraction of up to 9
 * digits on the last time unit only. A fraction is spread over the smaller
 * units ("PT1.5H" gives `{ hours: 1, minutes: 30 }`), truncated to whole
 * nanoseconds. The result has the fields written in the string plus any
 * non-zero fields produced by a fraction.
 *
 * @throws {RangeError} for malformed strings and out-of-range values.
 */
export function parseISODuration(text: string): DurationInput {
  if (typeof text !== "string") {
    throw new TypeError("parseISODuration expects a string");
  }
  const match = ISO_DURATION.exec(text);
  const invalid = () => new RangeError(`Invalid ISO 8601 duration: ${JSON.stringify(text)}`);
  if (!match) throw invalid();
  const [, sign, years, months, weeks, days, time, hours, hoursFraction, minutes, minutesFraction, seconds, secondsFraction] =
    match;
  const written: [DurationField, string | undefined][] = [
    ["years", years],
    ["months", months],
    ["weeks", weeks],
    ["days", days],
    ["hours", hours],
    ["minutes", minutes],
    ["seconds", seconds],
  ];
  if (written.every(([, value]) => value === undefined)) throw invalid();
  if (time !== undefined && hours === undefined && minutes === undefined && seconds === undefined) throw invalid();
  if (
    (hoursFraction !== undefined && (minutes !== undefined || seconds !== undefined)) ||
    (minutesFraction !== undefined && seconds !== undefined)
  ) {
    throw invalid();
  }

  const result: DurationInput = {};
  for (const [field, value] of written) {
    if (value !== undefined) result[field] = Number(value);
  }
  const fraction = hoursFraction ?? minutesFraction ?? secondsFraction;
  if (fraction !== undefined) {
    const unit = hoursFraction !== undefined ? "hours" : minutesFraction !== undefined ? "minutes" : "seconds";
    const ns = (BigInt(fraction) * NS[unit]) / 10n ** BigInt(fraction.length);
    const smaller = (["minutes", "seconds", "milliseconds", "microseconds", "nanoseconds"] as const).filter(
      (field) => NS[field] < NS[unit],
    );
    Object.assign(result, splitNanoseconds(ns, smaller));
  }
  if (sign === "-") {
    for (const field of FIELDS) {
      if (result[field] !== undefined) result[field] = -result[field]! + 0;
    }
  }
  validateDuration(toRecord(result));
  return result;
}

/** Spreads a non-negative nanosecond count over the given units, omitting zeros. */
function splitNanoseconds(ns: bigint, fields: readonly (keyof typeof NS)[]): DurationInput {
  const out: DurationInput = {};
  for (const field of fields) {
    const value = ns / NS[field];
    ns %= NS[field];
    if (value !== 0n) out[field] = Number(value);
  }
  return out;
}

const LARGEST = ["days", "hours", "minutes", "seconds"] as const;
const SMALLEST = ["days", "hours", "minutes", "seconds", "milliseconds", "microseconds", "nanoseconds"] as const;

export interface FromMillisecondsOptions {
  /** Largest unit in the result. Default "days". Years, months and weeks vary in length, so they are not allowed. */
  largest?: (typeof LARGEST)[number];
  /** Smallest unit in the result; anything smaller is truncated. Default "milliseconds". */
  smallest?: (typeof SMALLEST)[number];
}

/**
 * Splits a number of milliseconds into a duration object for `format()`:
 * `fromMilliseconds(5025000)` gives `{ hours: 1, minutes: 23, seconds: 45 }`.
 *
 * Days are 24 hours. Values below `smallest` are truncated toward zero, and
 * zero fields are left out. A zero result is `{ [smallest]: 0 }`, so it is
 * still a valid duration. Negative input gives all-negative fields. A
 * fractional input such as 1.5 ms becomes microseconds and nanoseconds when
 * `smallest` allows (the fraction is first rounded to whole nanoseconds, to
 * absorb binary floating-point error).
 *
 * @throws {TypeError} when `ms` is not a number.
 * @throws {RangeError} when `ms` is not finite or an option is invalid.
 */
export function fromMilliseconds(ms: number, options?: FromMillisecondsOptions): DurationInput {
  if (typeof ms !== "number") throw new TypeError("fromMilliseconds expects a number");
  if (!Number.isFinite(ms)) throw new RangeError(`Expected a finite number of milliseconds, got ${ms}`);
  if (options !== undefined && (options === null || typeof options !== "object")) {
    throw new TypeError("fromMilliseconds options must be an object");
  }
  const largest = pick(options?.largest, LARGEST, "largest", "days");
  const smallest = pick(options?.smallest, SMALLEST, "smallest", "milliseconds");
  if (NS[smallest] > NS[largest]) {
    throw new RangeError(`smallest (${smallest}) must not be larger than largest (${largest})`);
  }

  const abs = Math.abs(ms);
  const whole = Math.trunc(abs);
  // abs - whole is exact; scaling it to nanoseconds and rounding removes
  // representation error such as 0.3 ms being stored as 0.29999...
  const fractionNs = Math.round((abs - whole) * 1e6);
  const ns = BigInt(whole) * NS.milliseconds + BigInt(fractionNs);

  const fields = SMALLEST.filter((field) => NS[field] <= NS[largest] && NS[field] >= NS[smallest]);
  const result = splitNanoseconds(ns, fields);
  if (Object.keys(result).length === 0) return { [smallest]: 0 };
  if (ms < 0) {
    for (const field of fields) if (result[field] !== undefined) result[field] = -result[field]!;
  }
  return result;
}

function pick<T extends string>(value: unknown, allowed: readonly T[], name: string, fallback: T): T {
  if (value === undefined) return fallback;
  if (!allowed.includes(value as T)) {
    throw new RangeError(`Invalid ${name}: ${String(value)}. Expected one of ${allowed.join(", ")}`);
  }
  return value as T;
}
