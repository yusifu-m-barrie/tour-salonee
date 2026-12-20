export function formatPrice(amount, currency = "USD") {
  if (!(amount > 0)) return "Rate on request";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(amount);
}
