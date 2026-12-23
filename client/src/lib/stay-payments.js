/** How a hotel can be paid. Money is received outside Tour Salone and recorded here. */
export const STAY_PAYMENT_METHODS = {
  cash: "Cash",
  orange_money: "Orange Money",
  afrimoney: "Afrimoney",
};

export const needsTransactionId = (method) => method === "orange_money" || method === "afrimoney";

/** Cleans a number to pay to: a phone number or merchant code. Returns null when it is not valid. */
export function paymentNumber(value) {
  const number = typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";
  return !number || (number.length <= 20 && /^\+?\d(?: ?\d){3,}$/.test(number)) ? number : null;
}

export const MAX_PROOF_BYTES = 5 * 1024 * 1024;

/**
 * Checks what hotel staff enter about a payment: "paid" for money they record themselves,
 * "confirmed" or "declined" for a proof the traveller sent, and "refunded".
 */
export function validateStayPayment(input) {
  if (input?.status === "refunded" || input?.status === "confirmed") return { data: { status: input.status } };
  if (input?.status === "declined") {
    const note = typeof input.note === "string" ? input.note.trim() : "";
    return note && note.length <= 300
      ? { data: { status: "declined", note } }
      : { error: "Tell the traveller what is wrong with the payment, in up to 300 characters." };
  }
  if (input?.status !== "paid") return { error: "Choose to record a payment or a refund." };
  if (!Object.hasOwn(STAY_PAYMENT_METHODS, input.method)) return { error: "Choose cash, Orange Money or Afrimoney." };

  // Saved in one form, so the same ID typed with spaces or small letters is still recognised.
  const reference = typeof input.reference === "string" ? input.reference.replace(/\s+/g, "").toUpperCase() : "";
  if (needsTransactionId(input.method) && !reference) {
    return { error: `Enter the ${STAY_PAYMENT_METHODS[input.method]} transaction ID.` };
  }
  if (reference && !/^[A-Z0-9][A-Z0-9._/-]{3,59}$/.test(reference)) {
    return { error: "Use 4–60 letters, numbers, dots or dashes for the transaction ID or receipt number." };
  }
  return { data: { status: "paid", method: input.method, reference } };
}

/** Checks the payment details a traveller sends with their proof. Cash is recorded by the hotel. */
export function validateSubmittedPayment({ method, reference }) {
  if (!needsTransactionId(method)) return { error: "Choose Orange Money or Afrimoney." };
  return validateStayPayment({ status: "paid", method, reference });
}
