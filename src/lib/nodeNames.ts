import type { NodeInfoResponse } from "@/lib/api/get";

/**
 * The name a person gave a node under Power Control, or null.
 *
 * A node's number is the API's; its name is the person's, and the name is
 * what they remember ("rk1-ubuntu-node-01", not "node 1"). Pages that choose
 * or list nodes show it beside the number so nobody has to keep the mapping
 * in their head.
 *
 * Null when the node has no name, when the board did not answer, and when the
 * stored name only repeats the default the Power Control form fills in
 * ("Node 2", or the same in the language the form was saved in, which the
 * caller passes as `placeholder`): saving that form once without typing a
 * name stores it, and "Node 2 · Node 2" would say nothing.
 */
export function nodeOwnName(
  info: readonly NodeInfoResponse[] | undefined,
  index: number,
  placeholder?: string
): string | null {
  const raw = info?.[index]?.name?.trim();
  if (!raw) return null;
  if (/^node\s*[1-4]$/i.test(raw)) return null;
  if (raw.toLowerCase() === placeholder?.trim().toLowerCase()) return null;
  return raw;
}
