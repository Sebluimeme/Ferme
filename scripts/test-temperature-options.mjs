import assert from "node:assert/strict";
import { temperatureOptionValues } from "../src/lib/temperature-options.ts";

assert.deepEqual(temperatureOptionValues(55, 59, 1), [55, 56, 57, 58, 59]);
assert.deepEqual(temperatureOptionValues(5, 6, 0.5), [5, 5.5, 6]);
assert.deepEqual(temperatureOptionValues(60, 62, 1, "60.5"), [60, 60.5, 61, 62]);
assert.deepEqual(temperatureOptionValues(60, 62, 0), []);
console.log("Heating temperature options tests passed");
