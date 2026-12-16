// All arithmetic uses integer minor units. Never parse currency with floating point.
export function minor(text: string): number {
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(text.trim()))
    throw new Error("Enter a positive amount with at most two decimals");
  const [whole, fraction = ""] = text.trim().split(".");
  return Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
}
export function total(
  items: { quantity: number; unit_minor: number }[],
): number {
  return items.reduce((sum, i) => {
    if (
      !Number.isSafeInteger(i.quantity) ||
      i.quantity < 1 ||
      !Number.isSafeInteger(i.unit_minor) ||
      i.unit_minor < 0
    )
      throw new Error("Invalid charge");
    const next = sum + i.quantity * i.unit_minor;
    if (!Number.isSafeInteger(next)) throw new Error("Amount too large");
    return next;
  }, 0);
}
export function money(n: number): string {
  if (!Number.isSafeInteger(Number(n))) return "—";
  const whole = Math.floor(Number(n) / 100);
  const fraction = Number(n) % 100;
  return (
    "TSh " +
    whole.toLocaleString("en-TZ") +
    (fraction ? "." + String(fraction).padStart(2, "0") : "")
  );
}
