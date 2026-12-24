import assert from "node:assert/strict";
import { test } from "node:test";

import translations from "../../locale/en.ts";
import { reportMutationError } from "./mutationError.ts";
import {
  ACCESS_QUERY_KEY,
  completePasswordChange,
  PASSWORD_SAVED_NOT_RELOADED,
  passwordChangedNote,
  PasswordSavedNotReloaded,
} from "./passwordChange.ts";

const recorder = () => {
  const shown = [];
  return {
    shown,
    reporter: {
      toast: (toast) => shown.push(toast),
      t: (key) => `t(${key})`,
    },
  };
};

test("a successful password change refetches [access]", async () => {
  const keys = [];
  await completePasswordChange({
    post: async () => {},
    refetchAccess: async (queryKey) => {
      keys.push(queryKey);
      return { factory_password: false };
    },
  });
  assert.deepEqual(keys, [ACCESS_QUERY_KEY]);
  assert.deepEqual(ACCESS_QUERY_KEY, ["access"]);
});

test("a document that omits factory_password is a clean success", async () => {
  await completePasswordChange({
    post: async () => {},
    refetchAccess: async () => ({}),
  });
});

test("a failed password POST does not refetch access", async () => {
  let refetched = false;
  await assert.rejects(
    completePasswordChange({
      post: async () => {
        throw new Error("current password is wrong");
      },
      refetchAccess: async () => {
        refetched = true;
        return { factory_password: false };
      },
    }),
    (error) => {
      assert.equal(error instanceof PasswordSavedNotReloaded, false);
      assert.equal(error.message, "current password is wrong");
      return true;
    }
  );
  assert.equal(refetched, false);
});

test("a failed refetch is not a clean success", async () => {
  await assert.rejects(
    completePasswordChange({
      post: async () => {},
      refetchAccess: async () => {
        throw new Error("Network Error");
      },
    }),
    (error) => error instanceof PasswordSavedNotReloaded
  );
});

test("a document that still says factory_password is not a clean success", async () => {
  await assert.rejects(
    completePasswordChange({
      post: async () => {},
      refetchAccess: async () => ({ factory_password: true }),
    }),
    (error) => error instanceof PasswordSavedNotReloaded
  );
});

test("a missing access document is not a clean success", async () => {
  await assert.rejects(
    completePasswordChange({
      post: async () => {},
      refetchAccess: async () => undefined,
    }),
    (error) => error instanceof PasswordSavedNotReloaded
  );
});

test("the reload failure says the password was saved and the page could not be reloaded", () => {
  assert.equal(
    translations.access.passwordSavedNotReloaded,
    "The password was saved, but the page could not be reloaded."
  );
  assert.equal(PASSWORD_SAVED_NOT_RELOADED, "access.passwordSavedNotReloaded");

  const { shown, reporter } = recorder();
  reportMutationError(
    new PasswordSavedNotReloaded(),
    { errorTitle: "access.passwordFailed" },
    reporter
  );
  assert.deepEqual(shown, [
    {
      title: "t(access.passwordSavedNotReloaded)",
      description: "",
      variant: "destructive",
    },
  ]);
});

test("a failed POST is still reported as the password not having been changed", () => {
  const { shown, reporter } = recorder();
  reportMutationError(
    new Error("current password is wrong"),
    { errorTitle: "access.passwordFailed" },
    reporter
  );
  assert.equal(shown[0].title, "t(access.passwordFailed)");
  assert.equal(shown[0].description, "current password is wrong");
});

/** What axios rejects with when the board answers 401. */
const refused = () =>
  Object.assign(new Error("Request failed with status code 401"), {
    response: { status: 401, data: "" },
  });

/** A page with a session of its own, and the storage its note goes into. */
const ownSession = () => {
  const kept = new Map();
  const storage = {
    getItem: (key) => kept.get(key) ?? null,
    setItem: (key, value) => kept.set(key, value),
    removeItem: (key) => kept.delete(key),
  };
  return {
    noted: () => passwordChangedNote.isLeft(storage),
    session: {
      leaveNote: () => passwordChangedNote.leave(storage),
      clearNote: () => passwordChangedNote.clear(storage),
    },
  };
};

test("the board dropped this page's session: a 401 reread is success, and the login page is told", async () => {
  const { session, noted } = ownSession();
  await completePasswordChange({
    post: async () => {},
    refetchAccess: async () => {
      // Left before the reread: another poll's 401 may load the login page.
      assert.equal(noted(), true);
      throw refused();
    },
    ownSession: session,
  });
  assert.equal(noted(), true);
});

test("behind a gateway a 401 reread is still a reload that failed", async () => {
  await assert.rejects(
    completePasswordChange({
      post: async () => {},
      refetchAccess: async () => {
        throw refused();
      },
    }),
    (error) => error instanceof PasswordSavedNotReloaded
  );
});

test("a session that survived the change leaves no note for the login page", async () => {
  const { session, noted } = ownSession();
  await completePasswordChange({
    post: async () => {},
    refetchAccess: async () => ({ factory_password: false }),
    ownSession: session,
  });
  assert.equal(noted(), false);
});

test("a reread that got no answer is not taken for a dropped session", async () => {
  const { session } = ownSession();
  await assert.rejects(
    completePasswordChange({
      post: async () => {},
      refetchAccess: async () => {
        throw new Error("Network Error");
      },
      ownSession: session,
    }),
    (error) => error instanceof PasswordSavedNotReloaded
  );
});

test("a refused change leaves no note", async () => {
  const { session, noted } = ownSession();
  await assert.rejects(
    completePasswordChange({
      post: async () => {
        throw refused();
      },
      refetchAccess: async () => ({ factory_password: false }),
      ownSession: session,
    })
  );
  assert.equal(noted(), false);
});
