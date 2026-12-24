import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { fanCardView } from "./fanCard.ts";

const view = (controllable, thermalFans, failed = false) =>
  fanCardView({ controllable, thermalFans, failed });

test("a board with no cooling device says so once both endpoints answered", () => {
  assert.equal(view(0, 0), "none");
});

test("the sentence does not flash while the thermal answer is on its way", () => {
  assert.equal(view(0, undefined), "loading");
});

test("a thermal read that never answered is not proof of no fan", () => {
  assert.equal(view(0, undefined, true), "unknown");
});

test("a later failed poll keeps what the board already said", () => {
  assert.equal(view(0, 0, true), "none");
  assert.equal(view(0, 1, true), "fans");
});

test("a fan either endpoint reports is drawn, whatever the other says", () => {
  assert.equal(view(1, 1), "fans");
  assert.equal(view(1, 0), "fans");
  assert.equal(view(0, 1), "fans");
  assert.equal(view(1, undefined), "fans");
  assert.equal(view(1, undefined, true), "fans");
});

// Read as text: a locale file imports its type through the `@/` alias, which
// node does not resolve.
test("every language has the words for a board with no fan", () => {
  for (const locale of ["en", "de", "es", "nl", "pl", "zh-Hans"]) {
    const source = readFileSync(
      new URL(`../../locale/${locale}.ts`, import.meta.url),
      "utf8"
    );
    assert.match(source, /\bfanNone:\s+".*12 V.*"/, locale);
    // What is said with no fan, and what is added when there is one.
    for (const key of [
      "thermalTrips",
      "thermalNoSensors",
      "thermalNoSensorsFan",
    ]) {
      assert.match(source, new RegExp(`\\b${key}:\\s+".+"`), locale);
    }
  }
});
