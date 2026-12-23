import assert from "node:assert/strict";
import test from "node:test";
import { describePaymentNumberChange, paymentNumberChanges, recordPaymentNumberChange } from "./payment-number-history.js";

const hotel = (values) => ({ id: "hotel", name: "Hotel H", manager_id: "manager", orange_money_number: "076 123 456", afrimoney_number: "", ...values });
async function saved(before, after, actor = { id: "owner", name: "Owner" }) {
  const queries = [];
  await recordPaymentNumberChange({ query: async (sql, values) => queries.push({ sql, values }) }, { actor, before, after });
  return {
    logs: queries.filter((query) => query.sql.includes("audit_logs")),
    told: queries.filter((query) => query.sql.includes("INTO notifications")).map((query) => query.values[1]),
  };
}

test("added, changed and removed numbers are described", () => {
  const texts = (before, after) => paymentNumberChanges(before, after).map(describePaymentNumberChange);
  assert.deepEqual(texts(null, hotel()), ["Orange Money number 076 123 456 added"]);
  assert.deepEqual(texts(hotel(), hotel({ orange_money_number: "", afrimoney_number: "077 1" })), ["Orange Money number 076 123 456 removed", "Afrimoney number 077 1 added"]);
  assert.deepEqual(texts(hotel(), hotel({ orange_money_number: "078 9" })), ["Orange Money number changed from 076 123 456 to 078 9"]);
});

test("nothing is recorded when the numbers stay the same", async () => {
  assert.deepEqual(await saved(hotel(), hotel({ name: "New name", orange_money_number: "076123456" })), { logs: [], told: [] });
  assert.deepEqual(await saved(null, hotel({ orange_money_number: "" })), { logs: [], told: [] });
});

test("the hotel admin is told, and so is the one being replaced", async () => {
  const change = { orange_money_number: "078 9" };
  assert.equal((await saved(hotel(), hotel(change))).logs.length, 1);
  assert.deepEqual((await saved(hotel(), hotel(change))).told, ["manager"]);
  assert.deepEqual((await saved(hotel(), hotel({ ...change, manager_id: "new" }))).told, ["manager", "new"]);
  assert.deepEqual((await saved(hotel({ manager_id: null }), hotel({ ...change, manager_id: null }))).told, []);
});
