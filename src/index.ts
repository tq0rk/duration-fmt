/**
 * Ponyfill for `Intl.DurationFormat`.
 *
 * Unit names and plural rules come from `Intl.NumberFormat` and list joining
 * comes from `Intl.ListFormat`, so the runtime's CLDR data does the localization.
 * No locale tables are shipped.
 */

import {
  FIELDS,
  durationSign,
  parseISODuration,
  toRecord,
  validateDuration,
  type DurationField as Field,
  type DurationInput,
  type DurationRecord,
} from "./duration.ts";

export { fromMilliseconds, parseISODuration } from "./duration.ts";
export type { DurationInput, FromMillisecondsOptions } from "./duration.ts";

const TEXT_STYLES = ["long", "short", "narrow"] as const;
const TIME_STYLES = ["long", "short", "narrow", "numeric", "2-digit"] as const;
const SUB_STYLES = ["long", "short", "narrow", "numeric"] as const;
const STYLES = ["long", "short", "narrow", "digital"] as const;

type StyleName = (typeof STYLES)[number];
type DisplayName = "auto" | "always";
type UnitStyle = "long" | "short" | "narrow" | "numeric" | "2-digit" | "fractional";

interface UnitSpec {
  field: Field;
  option: Field;
  displayOption: `${Field}Display`;
  /** Singular unit identifier used by Intl.NumberFormat and by formatToParts. */
  unit: string;
  styles: readonly string[];
  digital: string;
  track: boolean;
}

const UNITS: readonly UnitSpec[] = FIELDS.map((field, index) => ({
  field,
  option: field,
  displayOption: `${field}Display` as const,
  unit: field.slice(0, -1),
  // years..days take text styles, hours..seconds also numeric/2-digit, and
  // milliseconds..nanoseconds also numeric.
  styles: index < 4 ? TEXT_STYLES : index < 7 ? TIME_STYLES : SUB_STYLES,
  digital: index < 4 ? "short" : "numeric",
  // Units whose style constrains the next unit's style (spec: prevStyle).
  track: index >= 4 && index < 9,
}));

const SUBSECOND = new Set<Field>(["milliseconds", "microseconds", "nanoseconds"]);

export type DurationFormatStyle = StyleName;
export type DurationFormatDisplay = DisplayName;

export interface DurationFormatOptions {
  localeMatcher?: "lookup" | "best fit";
  numberingSystem?: string;
  style?: DurationFormatStyle;
  years?: "long" | "short" | "narrow";
  yearsDisplay?: DurationFormatDisplay;
  months?: "long" | "short" | "narrow";
  monthsDisplay?: DurationFormatDisplay;
  weeks?: "long" | "short" | "narrow";
  weeksDisplay?: DurationFormatDisplay;
  days?: "long" | "short" | "narrow";
  daysDisplay?: DurationFormatDisplay;
  hours?: "long" | "short" | "narrow" | "numeric" | "2-digit";
  hoursDisplay?: DurationFormatDisplay;
  minutes?: "long" | "short" | "narrow" | "numeric" | "2-digit";
  minutesDisplay?: DurationFormatDisplay;
  seconds?: "long" | "short" | "narrow" | "numeric" | "2-digit";
  secondsDisplay?: DurationFormatDisplay;
  milliseconds?: "long" | "short" | "narrow" | "numeric";
  millisecondsDisplay?: DurationFormatDisplay;
  microseconds?: "long" | "short" | "narrow" | "numeric";
  microsecondsDisplay?: DurationFormatDisplay;
  nanoseconds?: "long" | "short" | "narrow" | "numeric";
  nanosecondsDisplay?: DurationFormatDisplay;
  fractionalDigits?: number;
}

export interface DurationFormatResolvedOptions {
  locale: string;
  numberingSystem: string;
  style: DurationFormatStyle;
  years: "long" | "short" | "narrow";
  yearsDisplay: DurationFormatDisplay;
  months: "long" | "short" | "narrow";
  monthsDisplay: DurationFormatDisplay;
  weeks: "long" | "short" | "narrow";
  weeksDisplay: DurationFormatDisplay;
  days: "long" | "short" | "narrow";
  daysDisplay: DurationFormatDisplay;
  hours: "long" | "short" | "narrow" | "numeric" | "2-digit";
  hoursDisplay: DurationFormatDisplay;
  minutes: "long" | "short" | "narrow" | "numeric" | "2-digit";
  minutesDisplay: DurationFormatDisplay;
  seconds: "long" | "short" | "narrow" | "numeric" | "2-digit";
  secondsDisplay: DurationFormatDisplay;
  milliseconds: "long" | "short" | "narrow" | "numeric";
  millisecondsDisplay: DurationFormatDisplay;
  microseconds: "long" | "short" | "narrow" | "numeric";
  microsecondsDisplay: DurationFormatDisplay;
  nanoseconds: "long" | "short" | "narrow" | "numeric";
  nanosecondsDisplay: DurationFormatDisplay;
  fractionalDigits?: number;
}

export interface DurationFormatPart {
  type: string;
  value: string;
  unit?: string;
}

type ResolvedUnit = { style: UnitStyle; display: DisplayName };

const NS_PER: Record<"seconds" | "milliseconds" | "microseconds" | "nanoseconds", bigint> = {
  seconds: 1_000_000_000n,
  milliseconds: 1_000_000n,
  microseconds: 1_000n,
  nanoseconds: 1n,
};

/**
 * Spec-compliant implementation of `Intl.DurationFormat` (ECMA-402).
 *
 * @example
 * new DurationFormat("pl", { style: "long" }).format({ hours: 2, minutes: 5 });
 * // "2 godziny i 5 minut"
 */
export class DurationFormat {
  #locale: string;
  #numberingSystem: string;
  #style: StyleName;
  #units: Record<Field, ResolvedUnit>;
  #fractionalDigits: number | undefined;
  #hourMinute: string;
  #minuteSecond: string;
  #decimal: string;
  #minus: string;
  #digits: string[];
  #cache = new Map<string, Intl.NumberFormat>();
  #lists = new Map<string, Intl.ListFormat>();

  constructor(locales?: Intl.LocalesArgument, options?: DurationFormatOptions) {
    if (new.target === undefined) {
      throw new TypeError("DurationFormat must be called with new");
    }
    const opts = options === undefined ? {} : options;
    if (opts === null || typeof opts !== "object") {
      throw new TypeError("DurationFormat options must be an object");
    }
    const localeMatcher = readEnum(opts.localeMatcher, ["lookup", "best fit"], "localeMatcher", "best fit");
    const numberingSystem = opts.numberingSystem;
    if (numberingSystem !== undefined && !/^[a-z0-9]{3,8}(-[a-z0-9]{3,8})*$/i.test(numberingSystem)) {
      throw new RangeError(`Invalid numbering system ${numberingSystem}`);
    }
    let probe: Intl.NumberFormat;
    try {
      probe = new Intl.NumberFormat(locales, { localeMatcher, numberingSystem });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Invalid locale";
      throw new RangeError(message);
    }
    const resolved = probe.resolvedOptions();
    this.#locale = resolved.locale;
    this.#numberingSystem = resolved.numberingSystem ?? "latn";
    this.#style = readEnum(opts.style, STYLES, "style", "short");
    this.#fractionalDigits = readFractionalDigits(opts.fractionalDigits);

    let prev: UnitStyle | "" = "";
    const units = {} as Record<Field, ResolvedUnit>;
    for (const spec of UNITS) {
      const unit = resolveUnit(spec, opts, this.#style, prev);
      units[spec.field] = unit;
      if (spec.track) prev = unit.style;
    }
    this.#units = units;

    const time = new Intl.DateTimeFormat(this.#locale, {
      numberingSystem: this.#numberingSystem,
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
      timeZone: "UTC",
    }).formatToParts(new Date(Date.UTC(2020, 0, 1, 13, 4, 5)));
    // The spec takes the clock separator from the CLDR number symbols of the
    // numbering system in use. No Intl API exposes that symbol, so infer it:
    // when the decimal and group symbols match the locale's default system,
    // ICU is using the locale's own symbols and the time pattern's separator
    // is the right one ("." in fi). Otherwise the symbols come from CLDR root,
    // where the separator is ":" (or U+066B for arabext).
    const sameSymbols =
      symbols(new Intl.NumberFormat(new Intl.Locale(this.#locale).baseName)) === symbols(this.#nf({}));
    const fallback = this.#numberingSystem === "arabext" ? "\u066B" : ":";
    this.#hourMinute = sameSymbols ? literalBetween(time, "hour", "minute") : fallback;
    this.#minuteSecond = sameSymbols ? literalBetween(time, "minute", "second") : fallback;

    const decimal = this.#nf({ minimumFractionDigits: 1, maximumFractionDigits: 1 }).formatToParts(1.1);
    this.#decimal = decimal.find((part) => part.type === "decimal")?.value ?? ".";
    const minus = this.#nf({}).formatToParts(-1);
    this.#minus = minus.find((part) => part.type === "minusSign")?.value ?? "-";
    const digits = this.#nf({ useGrouping: false, maximumFractionDigits: 0 });
    this.#digits = Array.from({ length: 10 }, (_, index) => digits.format(index));
  }

  /** Formats a duration object (or an ISO 8601 duration string such as "PT1H30M"). */
  format(duration: DurationInput | string): string {
    return this.formatToParts(duration).map((part) => part.value).join("");
  }

  /** Like `format`, but returns the output split into typed parts. */
  formatToParts(duration: DurationInput | string): DurationFormatPart[] {
    const record = readDuration(duration);
    const sign = durationSign(record);
    const groups: DurationFormatPart[][] = [];
    let signDisplayed = true;
    let numericFound = false;

    for (const spec of UNITS) {
      if (numericFound) break;
      const { style, display } = this.#units[spec.field];
      if (style === "numeric" || style === "2-digit") {
        const parts = this.#numericCluster(record, spec.field, sign, signDisplayed);
        if (parts.length > 0) groups.push(parts);
        numericFound = true;
        continue;
      }

      const folded = this.#foldFraction(spec.field, record);
      if (folded.folded) numericFound = true;
      const hidden = isZero(folded) && display === "auto";
      if (hidden) continue;

      const showSign = signDisplayed;
      if (showSign) signDisplayed = false;
      groups.push(this.#textUnit(spec.unit, style, folded, showSign && sign < 0));
    }

    return this.#join(groups);
  }

  /** Returns the locale and every option after defaults were applied. */
  resolvedOptions(): DurationFormatResolvedOptions {
    const out = {
      locale: this.#locale,
      numberingSystem: this.#numberingSystem,
      style: this.#style,
    } as DurationFormatResolvedOptions;
    for (const spec of UNITS) {
      const unit = this.#units[spec.field];
      const style = unit.style === "fractional" ? "numeric" : unit.style;
      (out as unknown as Record<string, unknown>)[spec.option] = style;
      (out as unknown as Record<string, unknown>)[spec.displayOption] = unit.display;
    }
    if (this.#fractionalDigits !== undefined) out.fractionalDigits = this.#fractionalDigits;
    return out;
  }

  /** Returns the requested locales that the runtime's Intl.NumberFormat supports. */
  static supportedLocalesOf(
    locales?: Intl.LocalesArgument,
    options?: Pick<DurationFormatOptions, "localeMatcher">,
  ): string[] {
    const localeMatcher = options?.localeMatcher ?? "best fit";
    if (localeMatcher !== "lookup" && localeMatcher !== "best fit") {
      throw new RangeError(
        `Value ${String(localeMatcher)} out of range for Intl.DurationFormat options property localeMatcher`,
      );
    }
    return Intl.NumberFormat.supportedLocalesOf(locales, { localeMatcher });
  }

  #nf(options: Intl.NumberFormatOptions): Intl.NumberFormat {
    const key = JSON.stringify(options);
    let format = this.#cache.get(key);
    if (!format) {
      format = new Intl.NumberFormat(this.#locale, { numberingSystem: this.#numberingSystem, ...options });
      this.#cache.set(key, format);
    }
    return format;
  }

  #list(style: string): Intl.ListFormat {
    let format = this.#lists.get(style);
    if (!format) {
      format = new Intl.ListFormat(this.#locale, { type: "unit", style: style as "long" });
      this.#lists.set(style, format);
    }
    return format;
  }

  #join(groups: DurationFormatPart[][]): DurationFormatPart[] {
    if (groups.length === 0) return [];
    if (groups.length === 1) return groups[0]!;
    const listStyle = this.#style === "digital" ? "short" : this.#style;
    const strings = groups.map((group) => group.map((part) => part.value).join(""));
    const listed = this.#list(listStyle).formatToParts(strings);
    const flat: DurationFormatPart[] = [];
    let index = 0;
    for (const part of listed) {
      if (part.type === "element") {
        flat.push(...groups[index]!);
        index++;
      } else {
        flat.push({ type: "literal", value: part.value });
      }
    }
    return flat;
  }

  #numericCluster(
    record: DurationRecord,
    first: Field,
    sign: -1 | 0 | 1,
    signDisplayed: boolean,
  ): DurationFormatPart[] {
    const seconds = this.#secondsWithFraction(record);
    const hoursOn =
      first === "hours" && (record.hours !== 0 || this.#units.hours.display === "always");
    const secondsOn = !isZero(seconds) || this.#units.seconds.display === "always";
    let minutesOn = false;
    if (first === "hours" || first === "minutes") {
      if (hoursOn && secondsOn) minutesOn = true;
      else if (record.minutes !== 0 || this.#units.minutes.display === "always") minutesOn = true;
    }

    const parts: DurationFormatPart[] = [];
    let showSign = signDisplayed;
    if (hoursOn) {
      const value = sign < 0 && record.hours === 0 ? -0 : record.hours;
      parts.push(
        ...this.#integer(value, this.#units.hours.style === "2-digit" ? 2 : 1, showSign, "hour"),
      );
      showSign = false;
    }
    if (minutesOn) {
      if (hoursOn) parts.push({ type: "literal", value: this.#hourMinute });
      const value = showSign && sign < 0 && record.minutes === 0 ? -0 : record.minutes;
      parts.push(
        ...this.#integer(value, this.#units.minutes.style === "2-digit" ? 2 : 1, showSign, "minute"),
      );
      showSign = false;
    }
    if (secondsOn) {
      if (minutesOn) parts.push({ type: "literal", value: this.#minuteSecond });
      const negative = sign < 0;
      const int = negative && showSign ? -seconds.int : seconds.int;
      const zeroNeg = negative && showSign && seconds.int === 0n;
      parts.push(...this.#integer(zeroNeg ? -0 : Number(int), this.#units.seconds.style === "2-digit" ? 2 : 1, showSign, "second"));
      if (seconds.frac !== "") {
        parts.push({ type: "decimal", value: this.#decimal, unit: "second" });
        parts.push({ type: "fraction", value: this.#mapDigits(seconds.frac), unit: "second" });
      }
    }
    return parts;
  }

  #secondsWithFraction(record: DurationRecord): Split {
    let total = BigInt(record.seconds) * NS_PER.seconds;
    if (record.milliseconds !== 0 || record.microseconds !== 0 || record.nanoseconds !== 0) {
      if (this.#units.milliseconds.style === "fractional") {
        total += BigInt(record.milliseconds) * NS_PER.milliseconds;
      }
      if (this.#units.microseconds.style === "fractional") {
        total += BigInt(record.microseconds) * NS_PER.microseconds;
      }
      if (this.#units.nanoseconds.style === "fractional") {
        total += BigInt(record.nanoseconds);
      }
    }
    return splitNanoseconds(total < 0n ? -total : total, this.#fractionalDigits);
  }

  #foldFraction(field: Field, record: DurationRecord): Folded {
    const specIndex = UNITS.findIndex((unit) => unit.field === field);
    const next = UNITS[specIndex + 1];
    const canFold = field === "seconds" || field === "milliseconds" || field === "microseconds";
    if (!canFold || !next || this.#units[next.field].style !== "fractional") {
      const value = record[field];
      return {
        folded: false,
        int: BigInt(Math.abs(value)),
        frac: "",
        zero: value === 0,
      };
    }
    const parent = field as "seconds" | "milliseconds" | "microseconds";
    let total = BigInt(record[parent]) * NS_PER[parent];
    for (const finer of UNITS.slice(specIndex + 1)) {
      if (this.#units[finer.field].style !== "fractional") continue;
      total += BigInt(record[finer.field]) * NS_PER[finer.field as "nanoseconds"];
    }
    const negative = total < 0n;
    const split = splitNanoseconds(negative ? -total : total, this.#fractionalDigits, NS_PER[parent]);
    return { folded: true, ...split };
  }

  #textUnit(unit: string, style: UnitStyle, folded: Folded, negative: boolean): DurationFormatPart[] {
    const displayStyle = style === "fractional" ? "long" : style;
    const fractionDigits = folded.frac.length;
    const options: Intl.NumberFormatOptions = {
      style: "unit",
      unit,
      unitDisplay: displayStyle as "long",
      signDisplay: negative ? "auto" : "never",
    };
    if (fractionDigits > 0) {
      options.minimumFractionDigits = fractionDigits;
      options.maximumFractionDigits = fractionDigits;
    } else {
      options.maximumFractionDigits = 0;
    }
    const numeric = fractionDigits > 0 ? Number(`${folded.int}.${folded.frac}`) : Number(folded.int);
    const signed = negative ? (numeric === 0 ? -0 : -numeric) : numeric;
    return this.#nf(options)
      .formatToParts(signed)
      .map((part) => ({ type: part.type, value: part.value, unit }));
  }

  #integer(value: number, minimumIntegerDigits: number, showSign: boolean, unit: string): DurationFormatPart[] {
    const negative = value < 0 || Object.is(value, -0);
    const nf = this.#nf({
      useGrouping: false,
      minimumIntegerDigits,
      maximumFractionDigits: 0,
      signDisplay: showSign ? "auto" : "never",
    });
    const signed = showSign && negative ? (value === 0 ? -0 : value) : Math.abs(value);
    const parts = nf.formatToParts(signed).map((part) => ({ type: part.type, value: part.value, unit }));
    if (showSign && negative && !parts.some((part) => part.type === "minusSign")) {
      parts.unshift({ type: "minusSign", value: this.#minus, unit });
    }
    return parts;
  }

  #mapDigits(digits: string): string {
    let out = "";
    for (const char of digits) out += this.#digits[char.charCodeAt(0) - 48] ?? char;
    return out;
  }
}

/**
 * True when the exact value is zero. Display decisions use the exact value, so
 * 5 ms shown with fractionalDigits: 2 still prints "0.00", and padding zeros
 * from fractionalDigits never make a zero visible.
 */
function isZero(value: { zero: boolean }): boolean {
  return value.zero;
}

interface Folded {
  folded: boolean;
  int: bigint;
  frac: string;
  zero: boolean;
}

/** Shorthand for `new DurationFormat(locales, options).format(duration)`. */
export function formatDuration(
  duration: DurationInput | string,
  locales?: Intl.LocalesArgument,
  options?: DurationFormatOptions,
): string {
  return new DurationFormat(locales, options).format(duration);
}

/**
 * Define `Intl.DurationFormat` when the runtime does not have it.
 * Returns false when a native constructor is already present.
 */
export function install(): boolean {
  const intl = Intl as typeof Intl & { DurationFormat?: unknown };
  if (typeof intl.DurationFormat === "function") return false;
  Object.defineProperty(Intl, "DurationFormat", {
    value: DurationFormat,
    writable: true,
    configurable: true,
  });
  return true;
}

function resolveUnit(
  spec: UnitSpec,
  options: DurationFormatOptions,
  baseStyle: StyleName,
  prevStyle: UnitStyle | "",
): ResolvedUnit {
  const raw = options[spec.option];
  if (raw !== undefined && !spec.styles.includes(raw)) {
    throw new RangeError(`Value ${String(raw)} out of range for Intl.DurationFormat options property ${spec.option}`);
  }
  let style: UnitStyle | undefined = raw as UnitStyle | undefined;
  let displayDefault: DisplayName = "always";
  if (style === undefined) {
    if (baseStyle === "digital") {
      if (spec.field !== "hours" && spec.field !== "minutes" && spec.field !== "seconds") {
        displayDefault = "auto";
      }
      style = spec.digital as UnitStyle;
    } else if (prevStyle === "fractional" || prevStyle === "numeric" || prevStyle === "2-digit") {
      if (spec.field !== "minutes" && spec.field !== "seconds") displayDefault = "auto";
      style = "numeric";
    } else {
      displayDefault = "auto";
      style = baseStyle;
    }
  }
  if (style === "numeric" && SUBSECOND.has(spec.field)) {
    style = "fractional";
    displayDefault = "auto";
  }
  const display = readEnum(options[spec.displayOption], ["auto", "always"] as const, spec.displayOption, displayDefault);
  if (display === "always" && style === "fractional") {
    throw new RangeError(`${spec.displayOption} cannot be "always" when the unit is fractional`);
  }
  if (prevStyle === "fractional" && style !== "fractional") {
    throw new RangeError(`Value ${String(style)} out of range for Intl.DurationFormat options property ${spec.option}`);
  }
  if (
    (prevStyle === "numeric" || prevStyle === "2-digit") &&
    style !== "fractional" &&
    style !== "numeric" &&
    style !== "2-digit"
  ) {
    throw new RangeError(`Value ${String(style)} out of range for Intl.DurationFormat options property ${spec.option}`);
  }
  if ((prevStyle === "numeric" || prevStyle === "2-digit") && (spec.field === "minutes" || spec.field === "seconds")) {
    style = "2-digit";
  }
  return { style, display };
}

// ToDurationRecord reads the fields in alphabetical order. The order is
// observable through getters, so keep it.
const READ_ORDER = [...FIELDS].sort();

function readDuration(input: DurationInput | string): DurationRecord {
  if (typeof input === "string") return toRecord(parseISODuration(input));
  if (input === null || (typeof input !== "object" && typeof input !== "function")) {
    throw new TypeError("Duration value must be an object or an ISO 8601 duration string");
  }
  const record = {} as DurationRecord;
  let any = false;
  for (const field of READ_ORDER) {
    // A plain property read, so getters on a prototype count too
    // (class instances, Temporal.Duration).
    const raw: unknown = input[field];
    if (raw === undefined) {
      record[field] = 0;
      continue;
    }
    any = true;
    record[field] = toIntegerIfIntegral(raw);
  }
  if (!any) throw new TypeError("Did not provide any valid Duration fields");
  validateDuration(record);
  return record;
}

/** ECMA-262 ToNumber followed by the Temporal ToIntegerIfIntegral check. */
function toIntegerIfIntegral(raw: unknown): number {
  if (typeof raw === "bigint" || typeof raw === "symbol") {
    throw new TypeError(`Cannot convert a ${typeof raw} to a number`);
  }
  const value = Number(raw);
  if (!Number.isInteger(value)) {
    throw new RangeError(`Duration fields must be finite integers, got ${String(value)}`);
  }
  // The spec works with mathematical values, so -0 is plain zero.
  return value + 0;
}

interface Split {
  int: bigint;
  frac: string;
  zero: boolean;
}

function splitNanoseconds(
  absNs: bigint,
  fractionalDigits: number | undefined,
  scale: bigint = NS_PER.seconds,
): Split {
  const int = absNs / scale;
  const remainder = absNs % scale;
  const width = scale.toString().length - 1;
  let digits = remainder.toString().padStart(width, "0");
  if (fractionalDigits === undefined) digits = digits.replace(/0+$/, "");
  else digits = fractionalDigits === 0 ? "" : digits.slice(0, fractionalDigits).padEnd(fractionalDigits, "0");
  return { int, frac: digits, zero: absNs === 0n };
}

function symbols(format: Intl.NumberFormat): string {
  return format
    .formatToParts(1234.5)
    .filter((part) => part.type === "decimal" || part.type === "group")
    .map((part) => part.value)
    .join("|");
}

function literalBetween(parts: Intl.DateTimeFormatPart[], start: string, end: string): string {
  const from = parts.findIndex((part) => part.type === start);
  const to = parts.findIndex((part) => part.type === end);
  if (from === -1 || to === -1 || from > to) return ":";
  const literal = parts.slice(from + 1, to).map((part) => part.value).join("");
  // Some locales put unit words between the fields ("13 h 04 min" in fr-CA).
  // Those are not clock separators, so fall back to a colon.
  return literal.length === 1 && !/[\p{L}\s]/u.test(literal) ? literal : ":";
}

function readEnum<T extends string>(
  value: unknown,
  allowed: readonly T[],
  name: string,
  fallback: T,
): T {
  if (value === undefined) return fallback;
  if (typeof value !== "string" || !allowed.includes(value as T)) {
    throw new RangeError(`Value ${String(value)} out of range for Intl.DurationFormat options property ${name}`);
  }
  return value as T;
}

function readFractionalDigits(value: unknown): number | undefined {
  if (value === undefined) return undefined;
  // Same coercion as the spec's GetNumberOption: ToNumber, range check, floor.
  const number = Number(value);
  if (Number.isNaN(number) || number < 0 || number > 9) {
    throw new RangeError(`Value ${String(value)} out of range for Intl.DurationFormat options property fractionalDigits`);
  }
  return Math.floor(number);
}
