import assert from "node:assert/strict";
import { test } from "node:test";

import { offsetReading, offsetUnitSymbol } from "../format.ts";

/** The string the time card builds from a reading. */
function shows(seconds) {
  const reading = offsetReading(seconds);
  assert.ok(reading, String(seconds));
  return `${reading.value} ${offsetUnitSymbol(reading.unit)}`;
}

test("a few microseconds keep their sign", () => {
  assert.equal(shows(-3.077e-6), "-3.077 µs");
  assert.equal(shows(3.077e-6), "3.077 µs");
});

test("zero, and a negative that rounds to zero, have no minus", () => {
  assert.equal(shows(0), "0.000 µs");
  assert.equal(shows(-0), "0.000 µs");
  // Half a nanosecond is 0.0005 µs, so anything under it rounds to 0.000.
  assert.equal(shows(-4.9e-10), "0.000 µs");
  assert.equal(shows(4.9e-10), "0.000 µs");
  assert.equal(shows(-4e-10), "0.000 µs");
});

test("a non-zero rounding keeps its sign", () => {
  assert.equal(shows(-5e-10), "-0.001 µs");
  assert.equal(shows(5e-10), "0.001 µs");
  assert.equal(shows(-1.5e-3), "-1.500 ms");
  assert.equal(shows(-1.5), "-1.500 s");
});

test("a value that would read as 1000 of the current unit steps up", () => {
  assert.equal(shows(9.999996e-4), "1.000 ms");
  assert.equal(shows(-9.999996e-4), "-1.000 ms");
  assert.equal(shows(0.9999996), "1.000 s");
  assert.equal(shows(-0.9999996), "-1.000 s");
});

test("a value that rounds to just under 1000 stays in that unit", () => {
  assert.equal(shows(9.999994e-4), "999.999 µs");
  assert.equal(shows(-9.999994e-4), "-999.999 µs");
  assert.equal(shows(0.9999994), "999.999 ms");
  assert.equal(shows(-0.9999994), "-999.999 ms");
});

test("an exact threshold is already the larger unit", () => {
  assert.equal(shows(1e-3), "1.000 ms");
  assert.equal(shows(-1e-3), "-1.000 ms");
  assert.equal(shows(1), "1.000 s");
  assert.equal(shows(-1), "-1.000 s");
});

test("seconds have no larger unit", () => {
  assert.equal(shows(999.9996), "1000.000 s");
  assert.equal(shows(-999.9996), "-1000.000 s");
});

test("a non-finite offset is not a reading", () => {
  assert.equal(offsetReading(NaN), null);
  assert.equal(offsetReading(Infinity), null);
  assert.equal(offsetReading(-Infinity), null);
});
