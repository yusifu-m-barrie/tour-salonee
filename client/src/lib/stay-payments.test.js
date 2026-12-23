import assert from "node:assert/strict";
import test from "node:test";
import { validateStayPayment, validateSubmittedPayment } from "./stay-payments.js";

test("mobile money needs a transaction ID, cash does not", () => {
  assert.match(validateStayPayment({ status: "paid", method: "orange_money" }).error, /Orange Money transaction ID/);
  assert.match(validateStayPayment({ status: "paid", method: "afrimoney", reference: "  " }).error, /Afrimoney transaction ID/);
  assert.deepEqual(validateStayPayment({ status: "paid", method: "cash" }).data, { status: "paid", method: "cash", reference: "" });
});

test("transaction IDs are saved in one form and checked", () => {
  assert.equal(validateStayPayment({ status: "paid", method: "orange_money", reference: " mp261222.1034.a12345 " }).data.reference, "MP261222.1034.A12345");
  assert.ok(validateStayPayment({ status: "paid", method: "afrimoney", reference: "<b>1</b>" }).error);
  assert.ok(validateStayPayment({ status: "paid", method: "cash", reference: "1".repeat(61) }).error);
});

test("other methods and statuses are refused", () => {
  assert.ok(validateStayPayment({ status: "paid", method: "card" }).error);
  assert.ok(validateStayPayment({ status: "not_charged" }).error);
  assert.ok(validateStayPayment(null).error);
  assert.deepEqual(validateStayPayment({ status: "refunded" }).data, { status: "refunded" });
});

test("a traveller can send mobile money payments only, always with an ID", () => {
  assert.ok(validateSubmittedPayment({ method: "cash", reference: "ABCD1" }).error);
  assert.ok(validateSubmittedPayment({ method: "orange_money", reference: null }).error);
  assert.equal(validateSubmittedPayment({ method: "afrimoney", reference: "ab 123" }).data.reference, "AB123");
});

test("declining a proof needs a reason for the traveller", () => {
  assert.ok(validateStayPayment({ status: "declined", note: " " }).error);
  assert.equal(validateStayPayment({ status: "declined", note: " Wrong amount " }).data.note, "Wrong amount");
});
