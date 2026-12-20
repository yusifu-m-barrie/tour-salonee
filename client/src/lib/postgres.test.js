import assert from "node:assert/strict";
import test from "node:test";
import pg from "pg";
import "./postgres.js";
import { nightsBetween } from "./travel-reservations.js";

test("reads PostgreSQL DATE columns as plain date text", () => {
  const readDate = pg.types.getTypeParser(pg.types.builtins.DATE);
  assert.equal(readDate("2027-01-02"), "2027-01-02");
  assert.equal(readDate(null), null);
  assert.equal(readDate("2027-01-02") < "2027-01-03", true);
  assert.equal(nightsBetween(readDate("2027-01-02"), readDate("2027-01-05")), 3);
});
