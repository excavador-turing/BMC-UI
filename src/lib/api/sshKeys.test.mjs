import assert from "node:assert/strict";
import { test } from "node:test";

import { isLastKey, keyTextProblem, sshKeyListing } from "./sshKeys.ts";

const PUB = "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIexample alice@laptop";

test("a .pub line goes to the daemon, with or without its newline", () => {
  assert.equal(keyTextProblem(PUB), null);
  assert.equal(keyTextProblem(`  ${PUB}\r\n`), null);
});

test("what a key is stays the daemon's decision", () => {
  assert.equal(keyTextProblem("ssh-dss AAAA old"), null);
  assert.equal(keyTextProblem("hello"), null);
});

test("nothing and two lines are not sent", () => {
  assert.equal(keyTextProblem(" \n"), "empty");
  assert.equal(keyTextProblem(`${PUB}\n${PUB}`), "multiline");
});

test("a private key is recognised before anything else is said", () => {
  for (const text of [
    "-----BEGIN OPENSSH PRIVATE KEY-----\nabc\n-----END OPENSSH PRIVATE KEY-----",
    "-----BEGIN RSA PRIVATE KEY-----",
    "PuTTY-User-Key-File-3: ssh-ed25519",
    "b3BlbnNzaC1rZXktdjEAAAAA",
  ]) {
    assert.equal(keyTextProblem(text), "private", text);
  }
});

test("an older daemon's page is not a list", () => {
  assert.equal(sshKeyListing("<!doctype html><html></html>"), null);
  assert.equal(sshKeyListing(null), null);
  assert.equal(sshKeyListing({ response: [{ result: "no" }] }), null);
  const listing = { keys: [], unreadable_lines: [3] };
  assert.equal(sshKeyListing(listing), listing);
});

test("the last key is the last one even when two lines hold it", () => {
  const a = { fingerprint: "a" };
  const b = { fingerprint: "b" };
  assert.equal(isLastKey([a], "a"), true);
  assert.equal(isLastKey([a, a], "a"), true);
  assert.equal(isLastKey([a, b], "a"), false);
});
