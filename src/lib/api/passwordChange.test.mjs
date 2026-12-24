import assert from "node:assert/strict";
import { test } from "node:test";

import translations from "../../locale/en.ts";
import { reportMutationError } from "./mutationError.ts";
import {
  ACCESS_QUERY_KEY,
  completePasswordChange,
  PASSWORD_SAVED_NOT_RELOADED,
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
