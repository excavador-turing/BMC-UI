/**
 * What the fan card on the Cooling page has to say, kept free of React so
 * `npm test` can run it.
 *
 * A board can have no fan the BMC controls: a fan on a 2-pin header has
 * power and ground and nothing else, and the device tree describes no
 * cooling device. The card used to be a title over nothing there, and a user
 * asked why the case fan was not registered.
 *
 * - `fans`: at least one endpoint reports a cooling device; draw the rows.
 * - `none`: both endpoints answered and neither reports one; say so.
 * - `loading`: `type=cooling` reports none and `type=thermal` has not
 *   answered yet. It may still name a fan, so the sentence waits for it.
 * - `unknown`: `type=thermal` failed before it ever answered. There is no fan
 *   to draw and no proof that there is none.
 */
export type FanCardView = "fans" | "none" | "loading" | "unknown";

export function fanCardView({
  controllable,
  thermalFans,
  failed,
}: {
  /** How many cooling devices `type=cooling` reports. */
  controllable: number;
  /** How many `type=thermal` reports; undefined until it has answered. */
  thermalFans: number | undefined;
  /** Whether the last `type=thermal` read failed. */
  failed: boolean;
}): FanCardView {
  if (controllable > 0) return "fans";
  // An answer outlives a later failed poll: the board has not lost its fan,
  // or gained one, because one read timed out.
  if (thermalFans !== undefined) return thermalFans > 0 ? "fans" : "none";
  return failed ? "unknown" : "loading";
}
