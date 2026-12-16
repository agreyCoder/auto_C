export function csvCell(v: unknown) {
  let s =
    v == null ? "" : typeof v === "object" ? JSON.stringify(v) : String(v);
  if (/^[\s]*[=+@-]/.test(s)) s = "'" + s;
  return '"' + s.replaceAll('"', '""') + '"';
}
export function csv(rows: Record<string, unknown>[]) {
  const keys = [...new Set(rows.flatMap((r) => Object.keys(r)))];
  return (
    "\uFEFF" +
    keys.map(csvCell).join(",") +
    "\r\n" +
    rows.map((r) => keys.map((k) => csvCell(r[k])).join(",")).join("\r\n")
  );
}
export function downloadCSV(rows: Record<string, unknown>[], filename: string) {
  const url = URL.createObjectURL(
    new Blob([csv(rows)], { type: "text/csv;charset=utf-8" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
