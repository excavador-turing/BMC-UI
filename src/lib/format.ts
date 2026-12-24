import { filesize } from "filesize";

/**
 * Formatting helpers for values that arrive from bmcd and are rendered as-is.
 *
 * These live here rather than beside a single page because the same value
 * reaches more than one render site: the daemon version is printed both on the
 * About page and in the header on every page, and a helper applied to only one
 * of them is exactly how the doubled "v" survived its first fix.
 */

/** What an absent value renders as, so a missing field looks missing. */
export const EMPTY_VALUE = "—";

/**
 * A byte count as the pages already showed it: 1024-based, so 1536 is "1.5 KB".
 * One call, so a later change of unit does not have to be made six times.
 */
export function bytesLabel(bytes: number): string {
  return filesize(bytes, { standard: "jedec" });
}

/**
 * `Number.isFinite`, in a form TypeScript narrows through.
 *
 * The daemon's generated types say a numeric field may be absent *or* null,
 * because `schemars` cannot tell a field that is always sent as `null` from
 * one that is omitted when empty -- both are `Option<T>` in Rust. Treating
 * both as "no reading" is correct for either, and is what this interface
 * already did at runtime; `Number.isFinite` just is not a type guard, so the
 * compiler could not see it.
 *
 * Written as a guard rather than a cast: a cast would assert the value is
 * there, and the whole point is that sometimes it is not.
 */
export function isReading(value: number | null | undefined): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

/**
 * Render a version string with exactly one leading "v".
 *
 * Our firmware's VERSION already carries one, so the unconditional `v${...}`
 * upstream uses printed "vv2.2.0-unstable-hive.5" on the board. Dropping the
 * "v" at the source is not an option: `tpi info` prints the same string and
 * the flash scripts verify against it, so the doubling has to be fixed here.
 *
 * A value the daemon did not send renders as a dash instead of "vundefined".
 */
export function versionLabel(value: string | undefined | null): string {
  if (value === null || value === undefined || value === "") return EMPTY_VALUE;
  // Only version-SHAPED values get the prefix. A board built from a working
  // tree reports VERSION=local, and the old rule rendered that as "vlocal" --
  // the doubled-v bug this helper exists to fix, in the other direction. An
  // unversioned build is now a state the firmware page reasons about
  // explicitly, so the label has to stop inventing a version for it.
  if (value.startsWith("v")) return value;
  return /^\d/.test(value) ? `v${value}` : value;
}

/**
 * The padding a fixed-width EEPROM field arrives with: NUL, and the U+FFFD a
 * byte that was not valid UTF-8 has already been turned into by the time the
 * string reaches us. Sitting in a padding run, that is padding too.
 *
 * Split/join rather than a regular expression: a character class holding NUL
 * is exactly what `no-control-regex` exists to catch, and the rule is right
 * that such a class is usually a mistake. Here it is not, but a lint
 * suppression on a two-character replacement is a worse trade than this.
 */
const EEPROM_PADDING = ["\u0000", "\uFFFD"];

/**
 * Render a string the daemon read out of a fixed-width EEPROM field.
 *
 * `board_model` is such a field and bmcd forwards it byte for byte, so
 * "TuringPi2" arrives with seven NULs after it and the browser lays out seven
 * characters of nothing. The padding is stripped for display only: bmcd has to
 * keep sending the field verbatim, because `tpi` reads the same JSON and those
 * bytes have been identical for years.
 */
export function eepromLabel(value: string | undefined | null): string {
  if (value === null || value === undefined) return EMPTY_VALUE;
  const trimmed = EEPROM_PADDING.reduce(
    (text, pad) => text.split(pad).join(""),
    value
  ).trim();
  return trimmed === "" ? EMPTY_VALUE : trimmed;
}

/** One unit of a rendered duration. The strings live in `src/locale/`. */
export type DurationUnit = "d" | "h" | "m" | "s";

export interface DurationPart {
  unit: DurationUnit;
  value: number;
}

/**
 * Break a number of seconds into at most two units, largest first.
 *
 * Two units and not more, because the question these durations answer is
 * "roughly how long" -- an uptime of `4 d 7 h` is read at a glance and
 * `4 d 7 h 12 m 9 s` is not. Leading zero units are dropped rather than
 * printed, and a trailing zero unit is dropped as well, so 86400 seconds is
 * `1 d` rather than `1 d 0 h`.
 *
 * The units are returned rather than joined, because the caller has the
 * translation function and this file has no business holding English in it.
 *
 * An empty array means *there is no duration to render*: a value that is not
 * a finite number, or a negative one. Negative is not folded to zero on
 * purpose -- an elapsed time that comes out negative means a clock somewhere
 * disagrees, and a caller that renders it as "0 s" has hidden that.
 */
export function durationParts(seconds: number): DurationPart[] {
  if (!Number.isFinite(seconds) || seconds < 0) return [];

  const total = Math.floor(seconds);
  const all: DurationPart[] = [
    { unit: "d", value: Math.floor(total / 86400) },
    { unit: "h", value: Math.floor((total % 86400) / 3600) },
    { unit: "m", value: Math.floor((total % 3600) / 60) },
    { unit: "s", value: total % 60 },
  ];

  const first = all.findIndex((part) => part.value > 0);
  if (first === -1) return [{ unit: "s", value: 0 }];

  return all
    .slice(first, first + 2)
    .filter((part, index) => index === 0 || part.value > 0);
}

/** The unit a clock offset was rescaled to, so the caller can name it. */
export type OffsetUnit = "s" | "ms" | "us";

export interface OffsetReading {
  unit: OffsetUnit;
  /** Already rounded; render it as-is. */
  value: string;
}

/**
 * Rescale a clock offset in seconds to a unit that can be read.
 *
 * bmcd serialises this through serde, which emits a small float in exponent
 * form -- the board sends `-3.077e-6` and means three microseconds. Printed
 * raw that is not a number anyone reads as a time, and `toFixed` on it gives
 * `-0.000003`, which is not much better. It is parsed as the number it is and
 * rescaled to whichever of seconds, milliseconds or microseconds keeps a
 * digit in front of the decimal point.
 *
 * The unit is chosen again after rounding. A value just under a threshold
 * otherwise prints as a thousand of the smaller unit: `9.999996e-4` seconds
 * is one millisecond, not `1000.000` microseconds. And `toFixed` keeps a
 * minus on a negative that rounds to zero, so anything under half a
 * nanosecond would read `-0.000`. Zero has no direction. The sign stays
 * when the rounded value is not zero.
 *
 * Null for anything that is not a finite number, so a daemon that could not
 * measure produces the words for that rather than `NaN us`.
 */
export function offsetReading(seconds: number): OffsetReading | null {
  if (!Number.isFinite(seconds)) return null;

  const magnitude = Math.abs(seconds);
  let unit: OffsetUnit = "us";
  let scale = 1e6;
  if (magnitude >= 1) {
    unit = "s";
    scale = 1;
  } else if (magnitude >= 1e-3) {
    unit = "ms";
    scale = 1e3;
  }

  let value = (seconds * scale).toFixed(3);
  // Rounding can land on 1000 of this unit. That is one of the next unit.
  // Seconds are the largest unit this reading has, so they stay put.
  while (unit !== "s" && Math.abs(Number(value)) >= 1000) {
    if (unit === "us") {
      unit = "ms";
      scale = 1e3;
    } else {
      unit = "s";
      scale = 1;
    }
    value = (seconds * scale).toFixed(3);
  }

  // "-0.000" is how toFixed spells a negative that rounded to zero.
  if (Number(value) === 0) value = (0).toFixed(3);

  return { unit, value };
}

/**
 * The symbol a card prints for an {@link OffsetUnit}.
 *
 * `us` is the ASCII code `offsetReading` returns, so a caller can switch on
 * it. The card shows µs: the same unit, and the one a person reads as
 * microseconds. Seconds and milliseconds already match their symbols.
 */
export function offsetUnitSymbol(unit: OffsetUnit): string {
  return unit === "us" ? "µs" : unit;
}

/**
 * The PWM duty a cooling step actually commands, as a percentage.
 *
 * A fan's step is an index into the `cooling-levels` table its device tree
 * declares, and those levels are not evenly spaced: `<0 16 32 64 102 170 254>`
 * means step 4 is a duty of 102/254, about 40 %, and not the 67 % that
 * dividing the index by the highest index gives. That is why this interface
 * showed a step and refused a percentage -- the table was not reported by any
 * endpoint, so a percentage would have been one board's device tree hardcoded
 * into the browser. `type=thermal` reports it now, so the percentage can be
 * computed from the board's own numbers.
 *
 * Null whenever it cannot be computed honestly, and every one of these checks
 * is a way the arithmetic could otherwise produce a plausible wrong number:
 * a missing table, a `max_level` of zero or less, a step that is not an index
 * into the table, a level that is not finite, or a level above `max_level`,
 * which would be a contradiction rather than a duty over 100 %.
 */
export function fanDutyPercent(
  levels: number[] | null,
  maxLevel: number | null,
  step: number
): number | null {
  if (!Array.isArray(levels) || levels.length === 0) return null;
  if (maxLevel === null || !Number.isFinite(maxLevel) || maxLevel <= 0)
    return null;
  if (!Number.isInteger(step) || step < 0 || step >= levels.length) return null;

  const level = levels[step];
  if (!Number.isFinite(level) || level < 0 || level > maxLevel) return null;

  return Math.round((level / maxLevel) * 100);
}

export type PromotionOutcome = "passed" | "rolledBack" | "unknown";

/**
 * What the health gate decided, read from the line it wrote.
 *
 * The daemon passes that line through unclassified, on purpose: its
 * vocabulary belongs to the firmware. So this reads only the words that are
 * unambiguous -- a rollback says it fell back, a kept boot says the metrics
 * answered, that it promoted, or that it skipped the check -- and anything
 * else is "unknown" rather than a guessed pass. A badge that says "Passed"
 * over a failure it could not parse is worse than one that says nothing.
 */
export function promotionOutcome(message: string): PromotionOutcome {
  if (/roll(ed|ing)?[\s-]?back|fall(ing)?[\s-]?back|revert/i.test(message)) {
    return "rolledBack";
  }
  if (/metrics answer|promot|skipp|\bkept\b/i.test(message)) return "passed";
  return "unknown";
}

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

/**
 * A `date`-style UTC stamp -- "Mon Sep 21 19:32:40 UTC 2026", what the gate
 * script prints -- as a Date, or null for anything else. Parsed by hand:
 * `Date.parse` accepts this shape in some engines and not others.
 */
export function parseBoardDate(stamp: string): Date | null {
  const match =
    /^\w{3}\s+(\w{3})\s+(\d{1,2})\s+(\d{2}):(\d{2}):(\d{2})\s+UTC\s+(\d{4})$/.exec(
      stamp.trim()
    );
  if (!match) return null;
  const month = MONTHS.indexOf(match[1]);
  if (month < 0) return null;
  const [, , day, hours, minutes, seconds, year] = match;
  return new Date(Date.UTC(+year, month, +day, +hours, +minutes, +seconds));
}
