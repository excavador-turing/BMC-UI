import assert from "node:assert/strict";
import { test } from "node:test";

import {
  applyBodyToSend,
  epochMillis,
  remainingSeconds,
  windowInRange,
} from "./pendingChange.ts";

const NOW = 1_800_000_000_000;

test("epochMillis reads unix seconds and the daemon's time object", () => {
  assert.equal(epochMillis(1_800_000_000), NOW);
  assert.equal(
    epochMillis({ secs_since_epoch: 1_800_000_000, nanos_since_epoch: 0 }),
    NOW
  );
  assert.equal(epochMillis(null), null);
  assert.equal(epochMillis(Number.NaN), null);
});

test("an out-of-range window is not in range, and an untouched one is", () => {
  const limits = { window_min_s: 10, window_max_s: 120 };
  assert.equal(windowInRange(null, limits), true);
  assert.equal(windowInRange(10, limits), true);
  assert.equal(windowInRange(9, limits), false);
  assert.equal(windowInRange(121, limits), false);
  assert.equal(windowInRange(9, undefined), true);
});

test("an out-of-range window is not sent", () => {
  const limits = { window_min_s: 10, window_max_s: 120 };
  const doc = { vlan_filtering: true, stp: false, ports: {} };
  assert.equal(applyBodyToSend(doc, 9, false, limits), null);
  assert.equal(applyBodyToSend(doc, 121, false, limits), null);
  // Left as typed: not rounded, and not pulled up to the minimum.
  assert.equal(applyBodyToSend(doc, 9.4, false, limits), null);
  assert.deepEqual(applyBodyToSend(doc, null, false, limits), doc);
  assert.deepEqual(applyBodyToSend(doc, 45, true, limits), {
    ...doc,
    window_s: 45,
    replace_hand_written: true,
  });
  assert.deepEqual(applyBodyToSend(doc, 9, false, undefined), {
    ...doc,
    window_s: 9,
  });
});

test("the countdown uses counting_from when the payload has it", () => {
  const from = { secs_since_epoch: 1_800_000_000, nanos_since_epoch: 0 };
  assert.equal(
    remainingSeconds(
      {
        window_s: 30,
        applied_at: { secs_since_epoch: 1, nanos_since_epoch: 0 },
        counting_from: from,
      },
      NOW
    ),
    30
  );
  assert.equal(
    remainingSeconds(
      {
        window_s: 30,
        applied_at: from,
        counting_from: null,
      },
      NOW
    ),
    null
  );
  assert.equal(remainingSeconds({ window_s: 30, applied_at: from }, NOW), 30);
});
