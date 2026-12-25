/**
 * The SSH keys that may log in as `root`, kept free of React so `npm test` can
 * run it.
 *
 * `/bmc/access/ssh-keys` is new in bmcd v2.56.0. An older daemon
 * answers it with 404, or with 200 and its page of HTML.
 *
 * The daemon alone decides what a key is. The check here only catches what is
 * better not sent at all.
 */

import type { components, operations } from "./schema";

export type SshKey = components["schemas"]["SshKey"];
export type SshKeyAdded = components["schemas"]["SshKeyAdded"];
export type SshKeyListing =
  operations["getSshKeys"]["responses"][200]["content"]["application/json"];

export const SSH_KEYS_PATH = "/bmc/access/ssh-keys";

/** The list, or null for anything else: an older daemon's page of HTML. */
export function sshKeyListing(data: unknown): SshKeyListing | null {
  if (typeof data !== "object" || data === null) return null;
  const v = data as Record<string, unknown>;
  return Array.isArray(v.keys) && Array.isArray(v.unreadable_lines)
    ? (data as SshKeyListing)
    : null;
}

export type KeyTextProblem = "empty" | "private" | "multiline";

/**
 * What not to send. The private-key marks are the daemon's own: PEM and
 * OpenSSH, PuTTY, and the body of an OpenSSH key pasted without its first
 * line (`openssh-key-v1` in base64).
 */
export function keyTextProblem(text: string): KeyTextProblem | null {
  if (
    (text.includes("BEGIN") && text.includes("PRIVATE KEY")) ||
    text.includes("PuTTY-User-Key-File") ||
    text.includes("b3BlbnNzaC1rZXktdjE")
  ) {
    return "private";
  }
  // A trailing newline is how a .pub file ends.
  const line = text.trim();
  if (line === "") return "empty";
  return /[\r\n]/.test(line) ? "multiline" : null;
}

/**
 * Whether removing this key leaves no other in the list. Removing takes every
 * line holding the key, so a second line with the same key does not count.
 */
export function isLastKey(keys: SshKey[], fingerprint: string): boolean {
  return keys.every((key) => key.fingerprint === fingerprint);
}
