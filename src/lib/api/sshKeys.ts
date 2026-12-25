/**
 * The SSH keys that may log in as `root`, kept free of React so `npm test` can
 * run it.
 *
 * `/bmc/access/ssh-keys` is new in the next bmcd release. An older daemon
 * answers it with 404, or with 200 and its page of HTML.
 *
 * The daemon alone decides what a key is. The check here only catches what is
 * better not sent at all.
 */

/*
 * The daemon's answers, written by hand until a bmcd release publishes them.
 * After `bmcd-release.txt` names that release and `npm run api:refresh` has
 * run, these three become aliases of `schema.d.ts` and nothing else changes:
 *
 *   SshKey        components["schemas"]["SshKey"]
 *   SshKeyAdded   components["schemas"]["SshKeyAdded"]
 *   SshKeyListing operations["getSshKeys"]["responses"][200]
 *                   ["content"]["application/json"]
 */
export interface SshKey {
  /** `SHA256:…`, as `ssh-keygen -lf` prints it. */
  fingerprint: string;
  type: string;
  comment: string;
  bits: number | null;
  /** The line starts with options (`from=`, `command=`, …). */
  options: boolean;
  /** The key does not log in itself; what it has signed does. */
  cert_authority: boolean;
}

export interface SshKeyAdded {
  /** False when the key was there already. */
  added: boolean;
  key: SshKey;
  keys: number;
}

export interface SshKeyListing {
  keys: SshKey[];
  /** Line numbers (from 1) the daemon cannot read. It keeps them as they are. */
  unreadable_lines: number[];
}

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
