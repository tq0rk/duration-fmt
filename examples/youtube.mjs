// Formats video lengths as returned by the YouTube Data API
// (videos.list, part=contentDetails), which uses ISO 8601 durations.
//
//   node examples/youtube.mjs
import { DurationFormat, parseISODuration } from "duration-fmt";

// Shape of a real API response, trimmed to the field we need.
const response = {
  items: [
    { id: "a", contentDetails: { duration: "PT4M13S" } },
    { id: "b", contentDetails: { duration: "PT1H2M5S" } },
    { id: "c", contentDetails: { duration: "PT45S" } },
    { id: "d", contentDetails: { duration: "P1DT3H" } },
  ],
};

const clock = new DurationFormat("en", { style: "digital", hoursDisplay: "auto" });
const english = new DurationFormat("en", { style: "long" });
const polish = new DurationFormat("pl", { style: "long" });

for (const { id, contentDetails } of response.items) {
  const duration = parseISODuration(contentDetails.duration);
  console.log(`${id}  ${clock.format(duration).padEnd(16)} ${english.format(duration).padEnd(34)} ${polish.format(duration)}`);
}
