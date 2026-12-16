/** Tanzania local date entry; accepts an explicit ISO offset when supplied. */
export function dateInput(value: string) {
  const local = /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}$/;
  const normalized = local.test(value.trim())
    ? value.trim().replace(" ", "T") + ":00+03:00"
    : value.trim();
  const d = new Date(normalized);
  if (!Number.isFinite(d.getTime()))
    throw Error("Enter a valid date and time, for example 2026-10-10 10:00");
  return d.toISOString();
}
export function toTanzaniaInput(d: Date) {
  return new Date(d.getTime() + 3 * 3600000)
    .toISOString()
    .slice(0, 16)
    .replace("T", " ");
}
