import assert from "node:assert/strict";
import test from "node:test";

import { legacyResult, requireDaemon } from "./legacy.ts";

test("the legacy result is the first envelope entry", () => {
  assert.equal(legacyResult({ response: [{ result: "ok" }] }), "ok");
});

test("a page where a document should be is the missing-endpoint error", () => {
  assert.throws(
    () =>
      requireDaemon(
        "<html>",
        (value) => typeof value === "object" && value !== null,
        "this daemon has no such endpoint"
      ),
    /this daemon has no such endpoint/
  );
});

test("a document the daemon did send is returned as it is", () => {
  const document = { presets: [] };
  assert.equal(
    requireDaemon(
      document,
      (value) => typeof value === "object" && value !== null,
      "this daemon has no such endpoint"
    ),
    document
  );
});
