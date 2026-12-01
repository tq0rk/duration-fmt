/**
 * Side-effect entry point: `import "duration-fmt/auto"` defines
 * `Intl.DurationFormat` when the runtime does not have one.
 */
import { install } from "./index.ts";

install();
