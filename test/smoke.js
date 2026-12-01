// Runtime-independent smoke checks, shared by Node, Bun, Deno and browsers.
// Plain JavaScript with no imports: the caller passes the library module.
//
// `failures` lists checks whose expected strings are stable across ICU
// versions; any entry there means the ponyfill is broken in that runtime.
// `nativeDiffs` lists inputs where the runtime's own Intl.DurationFormat
// (if it has one) formats differently. Those are reported, not failed,
// because engines differ (see README "Conformance and testing").

export function runSmoke(lib) {
  const { DurationFormat, formatDuration, fromMilliseconds, parseISODuration, install } = lib;
  const failures = [];
  const check = (name, actual, expected) => {
    const a = JSON.stringify(actual);
    const e = JSON.stringify(expected);
    if (a !== e) failures.push(`${name}: expected ${e}, got ${a}`);
  };
  const attempt = (name, fn) => {
    try {
      fn();
    } catch (error) {
      failures.push(`${name}: threw ${error && error.name}: ${error && error.message}`);
    }
  };

  attempt("Polish declension", () => {
    const pl = new DurationFormat("pl", { style: "long" });
    check("pl 1h", pl.format({ hours: 1 }), "1 godzina");
    check("pl 2h", pl.format({ hours: 2 }), "2 godziny");
    check("pl 5h", pl.format({ hours: 5 }), "5 godzin");
    check("pl 22h", pl.format({ hours: 22 }), "22 godziny");
  });
  attempt("Russian declension", () => {
    const ru = new DurationFormat("ru", { style: "long" });
    check("ru 1min", ru.format({ minutes: 1 }), "1 минута");
    check("ru 3min", ru.format({ minutes: 3 }), "3 минуты");
    check("ru 5min", ru.format({ minutes: 5 }), "5 минут");
    check("ru 21min", ru.format({ minutes: 21 }), "21 минута");
  });
  attempt("English styles", () => {
    const d = { hours: 1, minutes: 46, seconds: 40 };
    check("en long", formatDuration(d, "en", { style: "long" }), "1 hour, 46 minutes, 40 seconds");
    check("en digital", formatDuration(d, "en", { style: "digital" }), "1:46:40");
    check("en fraction", formatDuration({ seconds: 5, milliseconds: 25 }, "en", { style: "digital", fractionalDigits: 3 }), "0:00:05.025");
    check("en negative", formatDuration({ hours: -1, minutes: -30 }, "en", { style: "long" }), "-1 hour, 30 minutes");
    check("en ISO string", formatDuration("PT1H30M", "en", { style: "long" }), "1 hour, 30 minutes");
  });
  attempt("formatToParts", () => {
    check("parts", new DurationFormat("en", { style: "digital" }).formatToParts({ minutes: 5 }), [
      { type: "integer", value: "0", unit: "hour" },
      { type: "literal", value: ":" },
      { type: "integer", value: "05", unit: "minute" },
      { type: "literal", value: ":" },
      { type: "integer", value: "00", unit: "second" },
    ]);
  });
  attempt("helpers", () => {
    check("fromMilliseconds", fromMilliseconds(5025000), { hours: 1, minutes: 23, seconds: 45 });
    check("parseISODuration", parseISODuration("PT4M13S"), { minutes: 4, seconds: 13 });
    check("YouTube en", formatDuration(parseISODuration("PT4M13S"), "en", { style: "long" }), "4 minutes, 13 seconds");
  });
  attempt("errors", () => {
    const kind = (fn) => {
      try {
        fn();
        return "none";
      } catch (error) {
        return error.name;
      }
    };
    check("mixed signs", kind(() => formatDuration({ hours: 1, minutes: -1 }, "en")), "RangeError");
    check("empty object", kind(() => formatDuration({}, "en")), "TypeError");
    check("bad style", kind(() => new DurationFormat("en", { style: "full" })), "RangeError");
    check("bad ISO", kind(() => parseISODuration("PT1S1M")), "RangeError");
    check("NaN ms", kind(() => fromMilliseconds(NaN)), "RangeError");
  });
  attempt("install", () => {
    const hadNative = typeof Intl.DurationFormat === "function";
    const installed = install();
    check("install return", installed, !hadNative);
    if (installed) {
      check("installed global", Intl.DurationFormat === DurationFormat, true);
      delete Intl.DurationFormat; // leave the runtime as we found it
    }
  });

  const nativeDiffs = [];
  const Native = Intl.DurationFormat;
  if (typeof Native === "function" && Native !== DurationFormat) {
    const cases = [
      ["en", { style: "long" }, { hours: 3, minutes: 25, seconds: 7 }],
      ["en", { style: "digital" }, { hours: 1, minutes: 2, seconds: 3, milliseconds: 450 }],
      ["pl", { style: "long" }, { days: 1, hours: 2, minutes: 5 }],
      ["ru", { style: "short" }, { hours: 2, minutes: 5 }],
      ["de", { style: "narrow" }, { hours: 1, minutes: 30 }],
      ["ja", { style: "long" }, { hours: 1, minutes: 30 }],
      ["ar", { style: "long" }, { hours: 2, minutes: 3 }],
      ["fr", { style: "digital", fractionalDigits: 2 }, { minutes: 4, seconds: 5, milliseconds: 678 }],
      ["en", { style: "long", milliseconds: "numeric" }, { seconds: 1, milliseconds: 500 }],
      ["en", { style: "long" }, { hours: -1, minutes: -2 }],
    ];
    for (const [locale, options, duration] of cases) {
      let expected;
      let actual;
      try { expected = new Native(locale, options).format(duration); } catch (error) { expected = `throws ${error.name}`; }
      try { actual = new DurationFormat(locale, options).format(duration); } catch (error) { actual = `throws ${error.name}`; }
      if (expected !== actual) {
        nativeDiffs.push(`${locale} ${JSON.stringify(options)} ${JSON.stringify(duration)}: native ${JSON.stringify(expected)}, ponyfill ${JSON.stringify(actual)}`);
      }
    }
  }
  return { failures, nativeDiffs, native: typeof Native === "function" };
}
