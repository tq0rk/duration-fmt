// Compares the digital-style clock separator against native Intl.DurationFormat
// for many locale and numbering system pairs. Needs Node.js 23.6+ (native
// Intl.DurationFormat and type stripping). Run: node scripts/compare-numbering-systems.ts
import { DurationFormat } from "../src/index.ts";

const Native = (Intl as unknown as { DurationFormat?: new (l: string, o: object) => { format(d: object): string } }).DurationFormat;
if (!Native) throw new Error("This runtime has no native Intl.DurationFormat");

const locales = ["en", "fi", "da", "id", "de", "fr", "fr-CA", "pl", "ru", "ar", "ar-EG", "fa", "hi", "bn", "th", "my", "ja", "zh", "ko", "he", "ur", "ps", "mr", "ne", "sv", "nb", "it", "pt", "es", "tr", "el", "ka", "hy", "am", "sw", "vi", "ms", "ta", "te", "kn", "ml", "gu", "pa", "si", "lo", "km", "mn", "uz", "kk", "az", "sr", "bg", "uk", "cs", "sk", "hu", "ro", "lt", "lv", "et", "sl", "hr", "is", "ga", "cy", "eu", "ca", "gl", "af", "zu", "fil", "yue", "zh-Hant", "ckb", "sd", "ks", "bo", "dz"];
const systems = [undefined, "latn", "arab", "arabext", "deva", "beng", "thai", "mymr", "hanidec", "fullwide", "tamldec", "khmr", "laoo", "tibt", "adlm", "mong", "olck"];
const duration = { hours: 1, minutes: 2, seconds: 3, milliseconds: 450 };

let total = 0;
let same = 0;
let v8IgnoresSystem = 0;
const different: string[] = [];
for (const locale of locales) {
  for (const numberingSystem of systems) {
    const options = { style: "digital", numberingSystem };
    const expected = new Native(locale, options).format(duration);
    const actual = new DurationFormat(locale, options as never).format(duration);
    total++;
    if (expected === actual) same++;
    else if (!expected.includes(new Intl.NumberFormat(locale, { numberingSystem }).format(1))) v8IgnoresSystem++;
    else different.push(`${locale} ${numberingSystem}: native ${JSON.stringify(expected)} ponyfill ${JSON.stringify(actual)}`);
  }
}
console.log(different.join("\n"));
console.log({ total, same, v8IgnoresSystem, different: different.length });
