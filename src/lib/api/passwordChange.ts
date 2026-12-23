/**
 * Changing a password, kept free of React so `npm test` can run it.
 *
 * The POST is the change. It is not, by itself, the page being done. The
 * factory-password gate stands in for the whole layout while the cached
 * `/bmc/access` document says `factory_password`, and the daemon clears that
 * flag on the next read of it. That read happens only after the POST
 * succeeded, and the change counts as done only when the document comes back
 * without the flag still set. The gate then shows the page login already
 * selected. Nothing here drops the session or sends the browser anywhere.
 *
 * A read that fails, or that comes back with the flag still set, is an error.
 * The password is already saved on the board. Treating that as success would
 * clear the form and say "password changed" while the gate stayed up.
 */

/** The access document the factory-password gate reads. */
export const ACCESS_QUERY_KEY = ["access"] as const;

/**
 * Toast title when the password POST succeeded and this page could not show
 * the result. English lives in `en.ts`; other locales fall back to it.
 */
export const PASSWORD_SAVED_NOT_RELOADED = "access.passwordSavedNotReloaded";

/**
 * Reported through the mutation error path. `errorTitle` is the whole toast:
 * the message is empty so the key is not printed again underneath it, and so
 * a network error from the reread is not reported as "the board did not
 * answer" — that report says the change may not have been applied, and this
 * one was.
 */
export class PasswordSavedNotReloaded extends Error {
  readonly errorTitle = PASSWORD_SAVED_NOT_RELOADED;
  constructor() {
    super("");
    this.name = "PasswordSavedNotReloaded";
  }
}

/**
 * POST the new password, then reread access.
 *
 * Rejects with the POST's own error when that fails, and does not reread.
 * Rejects with `PasswordSavedNotReloaded` when the reread fails or the
 * document still says `factory_password`. Resolves only when the document
 * lets the gate stand down (`factory_password` absent or not true).
 */
export async function completePasswordChange(deps: {
  post: () => Promise<unknown>;
  refetchAccess: (
    queryKey: typeof ACCESS_QUERY_KEY
  ) => Promise<{ factory_password?: boolean } | undefined>;
}): Promise<void> {
  await deps.post();
  let document: { factory_password?: boolean } | undefined;
  try {
    document = await deps.refetchAccess(ACCESS_QUERY_KEY);
  } catch {
    throw new PasswordSavedNotReloaded();
  }
  if (document == null || document.factory_password === true) {
    throw new PasswordSavedNotReloaded();
  }
}
