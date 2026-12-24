/**
 * The switch and the address share one pending change: the same apply body,
 * the same window check, and the same countdown. Kept free of React so the
 * tests can run it.
 */

/** A moment as the daemon sends it, or unix seconds. */
export type DaemonTime =
  string | number | { secs_since_epoch: number; nanos_since_epoch: number };

/**
 * Milliseconds since the epoch. Accepts unix seconds, an RFC 3339 string, and
 * Rust's `{secs_since_epoch, nanos_since_epoch}`. Null when it cannot be read.
 */
export function epochMillis(
  value: DaemonTime | null | undefined
): number | null {
  if (value == null) return null;
  if (typeof value === "number") {
    return Number.isFinite(value) ? value * 1000 : null;
  }
  if (typeof value === "string") {
    const ms = Date.parse(value);
    return Number.isFinite(ms) ? ms : null;
  }
  if (typeof value.secs_since_epoch === "number") {
    return (
      value.secs_since_epoch * 1000 +
      Math.floor((value.nanos_since_epoch ?? 0) / 1e6)
    );
  }
  return null;
}

export interface WindowLimits {
  window_min_s: number;
  window_max_s: number;
}

/**
 * An untouched window (`null`) is in range: the board uses its own default.
 * A typed value outside the board's published range is not sent.
 */
export function windowInRange(
  windowSeconds: number | null,
  limits: WindowLimits | undefined
): boolean {
  if (windowSeconds === null || limits === undefined) return true;
  return (
    Number.isInteger(windowSeconds) &&
    windowSeconds >= limits.window_min_s &&
    windowSeconds <= limits.window_max_s
  );
}

/**
 * Seconds left. `counting_from` when the payload has that field (including
 * null, which means the window has not started), otherwise `applied_at`.
 */
export function remainingSeconds(
  pending: {
    window_s: number;
    applied_at?: DaemonTime | null;
    counting_from?: DaemonTime | null;
  } | null,
  nowMs: number
): number | null {
  if (!pending) return null;
  const origin =
    "counting_from" in pending && pending.counting_from !== undefined
      ? pending.counting_from
      : (pending.applied_at ?? null);
  const from = epochMillis(origin);
  if (from === null) return null;
  return Math.max(
    0,
    Math.round((from + pending.window_s * 1000 - nowMs) / 1000)
  );
}

/**
 * The apply body. `replace_hand_written` is sent only once it was agreed to,
 * and never as `false`: an older daemon has no such field, and the key's
 * absence is what it expects.
 */
export function applyRequestBody(
  proposed: object,
  windowSeconds: number | null,
  replaceHandWritten: boolean
): Record<string, unknown> {
  const body: Record<string, unknown> = { ...proposed };
  if (windowSeconds !== null) body.window_s = windowSeconds;
  if (replaceHandWritten) body.replace_hand_written = true;
  return body;
}

/**
 * The body to send, or null when the apply must be skipped. An out-of-range
 * window is refused, the same rule as the Apply button, and it is not pulled
 * into range. An untouched window is in range and is left off the body.
 */
export function applyBodyToSend(
  proposed: object,
  windowSeconds: number | null,
  replaceHandWritten: boolean,
  limits: WindowLimits | undefined
): Record<string, unknown> | null {
  if (!windowInRange(windowSeconds, limits)) return null;
  return applyRequestBody(proposed, windowSeconds, replaceHandWritten);
}
