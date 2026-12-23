import { randomUUID } from "node:crypto";
import { STAY_PAYMENT_METHODS } from "./stay-payments.js";

export const PAYMENT_NUMBER_ACTION = "property.payment_numbers_changed";
const COLUMNS = { orange_money: "orange_money_number", afrimoney: "afrimoney_number" };
const digits = (number) => number.replaceAll(" ", "");

/** What changed between two saved versions of a property. Spacing alone is not a change. */
export function paymentNumberChanges(before, after) {
  return Object.entries(COLUMNS)
    .map(([method, column]) => ({ method, from: before?.[column] || "", to: after[column] || "" }))
    .filter(({ from, to }) => digits(from) !== digits(to));
}

export function describePaymentNumberChange({ method, from, to }) {
  const name = STAY_PAYMENT_METHODS[method];
  if (!from) return `${name} number ${to} added`;
  return to ? `${name} number changed from ${from} to ${to}` : `${name} number ${from} removed`;
}

/**
 * Records a change to the numbers travellers pay to, and tells the hotel admin. When the hotel
 * admin is replaced in the same save, both are told. Call it in the transaction that saves the property.
 */
export async function recordPaymentNumberChange(database, { actor, before, after }) {
  const changes = paymentNumberChanges(before, after);
  if (!changes.length) return;

  await database.query(
    `INSERT INTO audit_logs (id, actor_id, action, entity_type, entity_id, details)
     VALUES ($1, $2, $3, 'property', $4, $5::jsonb)`,
    [randomUUID(), actor.id, PAYMENT_NUMBER_ACTION, after.id, JSON.stringify({ property: after.name, changes })],
  );
  const hotelAdmins = new Set([before?.manager_id, after.manager_id].filter((id) => id && id !== actor.id));
  for (const id of hotelAdmins) {
    await database.query(
      `INSERT INTO notifications (id, user_id, title, body, href)
       VALUES ($1, $2, 'Payment number changed', LEFT($3, 500), '/workspace')`,
      [randomUUID(), id, `${after.name}: ${changes.map(describePaymentNumberChange).join("; ")}, by ${actor.name}. If the hotel did not ask for this, tell the administrator straight away.`],
    );
  }
}
