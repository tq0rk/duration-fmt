// Rough timing: microseconds per call over a few sample durations. Not a rigorous benchmark.
import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { DurationFormat } from "../dist/esm/index.js";

const unminifiedGzip = gzipSync(readFileSync(new URL("../dist/esm/index.js", import.meta.url))).length;
const pony = new DurationFormat("en", { style: "long" });
const digital = new DurationFormat("pl", { style: "digital" });
const NativeDurationFormat = Intl.DurationFormat;
const native = NativeDurationFormat ? new NativeDurationFormat("en", { style: "long" }) : undefined;
const samples = [
  { hours: 3, minutes: 25, seconds: 7 },
  { days: 1, hours: 2, minutes: 5 },
  { hours: 1 },
  { hours: 22, minutes: 1 },
];

function time(fn, iterations) {
  const start = performance.now();
  for (let i = 0; i < iterations; i++) fn();
  return (performance.now() - start) / iterations;
}

const iterations = 4000;
time(() => {
  for (const sample of samples) {
    pony.format(sample);
    native?.format(sample);
  }
}, 500);
const ours = time(() => {
  for (const sample of samples) pony.format(sample);
}, iterations);
const nativeMs = native
  ? time(() => {
      for (const sample of samples) native.format(sample);
    }, iterations)
  : undefined;
const polish = time(() => digital.format({ hours: 1, minutes: 2, seconds: 3, milliseconds: 40 }), iterations);

console.log(JSON.stringify({
  unminifiedGzipBytes: unminifiedGzip,
  enLongUs: { "duration-fmt": Number((ours * 1000).toFixed(1)), native: nativeMs === undefined ? "not available" : Number((nativeMs * 1000).toFixed(1)) },
  plDigitalUs: Number((polish * 1000).toFixed(1)),
}, null, 2));
