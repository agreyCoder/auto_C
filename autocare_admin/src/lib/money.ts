export function minor(s: string) {
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(s.trim()))
    throw Error("Enter a TSh amount with at most two decimal places.");
  const [a, b = ""] = s.trim().split(".");
  return Number(a) * 100 + Number(b.padEnd(2, "0"));
}
export function money(value: unknown) {
  if (value == null) return "—";
  const n = Number(value);
  if (!Number.isSafeInteger(n)) return "—";
  const f = Math.abs(n) % 100;
  return (
    "TSh " +
    Math.trunc(n / 100).toLocaleString("en-TZ") +
    (f ? "." + String(f).padStart(2, "0") : "")
  );
}

// Display-only abbreviation. Transaction calculations retain exact minor units.
export function compactMoney(value: unknown) {
  if (value == null || !Number.isSafeInteger(Number(value))) return "—";
  const amount = Number(value) / 100;
  return (
    "TSh " +
    new Intl.NumberFormat("en", {
      notation: "compact",
      maximumFractionDigits: 1,
    }).format(amount)
  );
}
