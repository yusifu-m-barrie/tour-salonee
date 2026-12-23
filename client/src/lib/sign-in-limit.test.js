import assert from "node:assert/strict";
import test from "node:test";
import { clientNetwork, countSignInAttempt, MAX_SIGN_IN_ATTEMPTS, signInLimitMessage } from "./sign-in-limit.js";

const requestWith = (address, device) => ({
  headers: new Headers(address ? { "x-test-ip": address } : {}),
  cookies: { get: () => (device ? { value: device } : undefined) },
});
const databaseWith = (attempts, secondsLeft, knownDevice = false) => ({
  query: async (sql) => ({ rows: sql.startsWith("SELECT") ? (knownDevice ? [{}] : []) : [{ attempts, seconds_left: secondsLeft }] }),
});

test("sign-in is blocked only after the allowed number of attempts", async () => {
  const wait = async (attempts, seconds) => (await countSignInAttempt(databaseWith(attempts, seconds), requestWith(), "a@example.com")).secondsLeft;
  assert.equal(await wait(MAX_SIGN_IN_ATTEMPTS, 600), 0);
  assert.equal(await wait(MAX_SIGN_IN_ATTEMPTS + 1, 600), 600);
  assert.equal(await wait(MAX_SIGN_IN_ATTEMPTS + 1, 0), 1);
});

test("a known browser is counted apart from everyone else", async () => {
  const known = await countSignInAttempt(databaseWith(1, 600, true), requestWith("", "token"), "a@example.com");
  const unknown = await countSignInAttempt(databaseWith(1, 600), requestWith("", "forged"), "a@example.com");
  const none = await countSignInAttempt(databaseWith(1, 600), requestWith(), "a@example.com");
  assert.notEqual(known.key, none.key);
  assert.equal(unknown.key, none.key);
});

test("the address is used only from the header the host is known to set", () => {
  const network = (address) => clientNetwork(requestWith(address), "x-test-ip");
  assert.equal(clientNetwork(requestWith("41.223.1.2"), ""), "");
  assert.equal(network("41.223.1.2"), "41.223.1.2");
  assert.equal(network("::ffff:41.223.1.2"), "41.223.1.2");
  assert.equal(network("1.1.1.1, 2.2.2.2"), "");
  assert.equal(network("unknown"), "");
  assert.equal(network(""), "");
  assert.equal(network("2001:DB8:0:1::5"), "2001:db8:0:1::/64");
  assert.equal(network("2001:0db8:0:1:ffff:1:2:3"), "2001:db8:0:1::/64");
  assert.equal(network("2001:db8::5"), "2001:db8:0:0::/64");
  assert.equal(network("::1"), "0:0:0:0::/64");
});

test("the wait is given in whole minutes", () => {
  assert.match(signInLimitMessage(601), /in 11 minutes\.$/);
  assert.match(signInLimitMessage(20), /in 1 minute\.$/);
});
