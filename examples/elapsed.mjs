// Prints how long a task took, in the user's language.
//
//   node examples/elapsed.mjs            # times a short task, English
//   node examples/elapsed.mjs pl         # same, Polish
//   node examples/elapsed.mjs ru 5025000 # format a given number of milliseconds
import { DurationFormat, fromMilliseconds } from "duration-fmt";

const [locale = "en", given] = process.argv.slice(2);

let ms;
if (given !== undefined) {
  ms = Number(given);
} else {
  const start = performance.now();
  await new Promise((resolve) => setTimeout(resolve, 1250)); // stand-in for real work
  ms = performance.now() - start;
}

// Show milliseconds only for short tasks.
const short = Math.abs(ms) < 60_000;
const duration = fromMilliseconds(ms, { smallest: short ? "milliseconds" : "seconds" });
console.log(new DurationFormat(locale, { style: "long" }).format(duration));
console.log(new DurationFormat(locale, { style: "digital", fractionalDigits: short ? 1 : 0 }).format(duration));
