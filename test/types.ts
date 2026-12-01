// Type-level tests, checked with `npm run test:types` (tsc, no emit) against
// the built declaration files, imported through the package name as a
// consumer would. A line fails the check if an expected error does not occur
// (@ts-expect-error) or if a type assertion does not hold.
import {
  DurationFormat,
  formatDuration,
  fromMilliseconds,
  install,
  parseISODuration,
  type DurationFormatOptions,
  type DurationFormatPart,
  type DurationFormatResolvedOptions,
  type DurationInput,
  type FromMillisecondsOptions,
} from "duration-fmt";

type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
function assertType<T extends true>(): T | void {}

// --- DurationFormat options use literal types -------------------------------

new DurationFormat();
new DurationFormat("en");
new DurationFormat(["pl", "en"], { style: "digital", hours: "2-digit", fractionalDigits: 3 });
new DurationFormat(new Intl.Locale("pl"), { style: "long", minutesDisplay: "always" });
new DurationFormat("en", { milliseconds: "numeric", numberingSystem: "arab", localeMatcher: "lookup" });

// @ts-expect-error style must be one of long/short/narrow/digital
new DurationFormat("en", { style: "full" });
// @ts-expect-error years cannot be numeric
new DurationFormat("en", { years: "numeric" });
// @ts-expect-error milliseconds cannot be 2-digit
new DurationFormat("en", { milliseconds: "2-digit" });
// @ts-expect-error display is auto or always
new DurationFormat("en", { hoursDisplay: "never" });
// @ts-expect-error fractionalDigits is a number
new DurationFormat("en", { fractionalDigits: "3" });
// @ts-expect-error unknown option
new DurationFormat("en", { color: "red" });

assertType<Equal<DurationFormatOptions["style"], "long" | "short" | "narrow" | "digital" | undefined>>();
assertType<Equal<DurationFormatOptions["hours"], "long" | "short" | "narrow" | "numeric" | "2-digit" | undefined>>();

// --- Methods ----------------------------------------------------------------

const df = new DurationFormat("en");
assertType<Equal<ReturnType<typeof df.format>, string>>();
assertType<Equal<ReturnType<typeof df.formatToParts>, DurationFormatPart[]>>();
assertType<Equal<ReturnType<typeof df.resolvedOptions>, DurationFormatResolvedOptions>>();
assertType<Equal<ReturnType<typeof DurationFormat.supportedLocalesOf>, string[]>>();
assertType<Equal<DurationFormatResolvedOptions["minutes"], "long" | "short" | "narrow" | "numeric" | "2-digit">>();
assertType<Equal<ReturnType<typeof formatDuration>, string>>();
assertType<Equal<ReturnType<typeof install>, boolean>>();

df.format({ hours: 1, minutes: 2 });
df.format("PT1H30M");
// @ts-expect-error unknown duration field
df.format({ hour: 1 });
// @ts-expect-error fields are numbers
df.format({ hours: "1" });
// @ts-expect-error not a duration
df.format(5);

// --- fromMilliseconds -------------------------------------------------------

assertType<Equal<ReturnType<typeof fromMilliseconds>, DurationInput>>();
assertType<Equal<FromMillisecondsOptions["largest"], "days" | "hours" | "minutes" | "seconds" | undefined>>();
assertType<
  Equal<
    FromMillisecondsOptions["smallest"],
    "days" | "hours" | "minutes" | "seconds" | "milliseconds" | "microseconds" | "nanoseconds" | undefined
  >
>();
fromMilliseconds(5025000);
fromMilliseconds(5025000, { largest: "hours", smallest: "seconds" });
// @ts-expect-error weeks vary in length and are not allowed
fromMilliseconds(1, { largest: "weeks" });
// @ts-expect-error years are not allowed
fromMilliseconds(1, { largest: "years" });
// @ts-expect-error largest cannot be below seconds
fromMilliseconds(1, { largest: "milliseconds" });
// @ts-expect-error months are not a valid smallest unit
fromMilliseconds(1, { smallest: "months" });
// @ts-expect-error input is a number
fromMilliseconds("5000");
// @ts-expect-error bigint is not accepted
fromMilliseconds(5000n);

// --- parseISODuration -------------------------------------------------------

const parsed = parseISODuration("PT4M13S");
assertType<Equal<typeof parsed, DurationInput>>();
assertType<Equal<DurationInput["minutes"], number | undefined>>();
assertType<Equal<keyof DurationInput, "years" | "months" | "weeks" | "days" | "hours" | "minutes" | "seconds" | "milliseconds" | "microseconds" | "nanoseconds">>();
// The result goes straight into format().
df.format(parseISODuration("PT1H"));
df.format(fromMilliseconds(1000));
// @ts-expect-error input is a string
parseISODuration(5);
