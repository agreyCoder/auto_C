import { useEffect, useRef, useId } from "react";
import type { ReactNode } from "react";
import { LoaderCircle, X, ArrowLeft, ArrowRight } from "lucide-react";
import { text, when, Row } from "../lib/backend";
export function Button({
  children,
  onClick,
  secondary = false,
  danger = false,
  disabled = false,
  type = "button",
}: {
  children: ReactNode;
  onClick?: () => void;
  secondary?: boolean;
  danger?: boolean;
  disabled?: boolean;
  type?: "button" | "submit";
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={
        "btn " +
        (danger ? "btn-danger" : secondary ? "btn-secondary" : "btn-primary")
      }
    >
      {children}
    </button>
  );
}
export function Badge({ value }: { value: unknown }) {
  const s = text(value);
  return (
    <span
      className={
        "badge " +
        ([
          "approved",
          "verified",
          "published",
          "active",
          "completed",
          "closed",
          "paid",
          "resolved",
        ].includes(s)
          ? "badge-green"
          : [
                "rejected",
                "removed",
                "suspended",
                "failed",
                "disputed",
                "urgent",
              ].includes(s)
            ? "badge-red"
            : "badge-orange")
      }
    >
      {s.replaceAll("_", " ")}
    </span>
  );
}
export function Alert({ error }: { error: unknown }) {
  return error ? (
    <div role="alert" className="alert">
      {error instanceof Error ? error.message : text(error)}
    </div>
  ) : null;
}
export function Loading() {
  return (
    <div className="loading" role="status">
      <LoaderCircle className="spin" size={20} /> Loading records…
    </div>
  );
}
export function Page({
  title,
  subtitle,
  children,
  actions,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>{title}</h1>
          <p>{subtitle}</p>
        </div>
        <div className="actions">{actions}</div>
      </div>
      {children}
    </>
  );
}
export function Card({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return <section className={"card " + className}>{children}</section>;
}
export function Modal({
  title,
  children,
  onClose,
  variant = "modal",
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  variant?: "modal" | "drawer" | "panel";
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const headingId = useId();
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
    return () => {
      d?.close();
    };
  }, []);
  if (variant === "panel")
    return (
      <section className="detail-panel" aria-labelledby={headingId}>
        <div className="modal-header">
          <h2 id={headingId}>{title}</h2>
          <button
            className="icon-button"
            aria-label="Close details"
            onClick={onClose}
          >
            <X />
          </button>
        </div>
        <div className="modal-body">{children}</div>
      </section>
    );
  return (
    <dialog
      ref={ref}
      className={"modal " + (variant === "drawer" ? "modal-drawer" : "")}
      aria-labelledby={headingId}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <div className="modal-header">
        <h2 id={headingId}>{title}</h2>
        <button
          className="icon-button"
          aria-label="Close dialog"
          onClick={onClose}
        >
          <X />
        </button>
      </div>
      <div className="modal-body">{children}</div>
    </dialog>
  );
}
export type Column = {
  key: string;
  title: string;
  render?: (row: Row) => ReactNode;
};
export function Table({
  rows,
  columns,
  onSelect,
  actionLabel = "View details",
}: {
  rows: Row[];
  columns: Column[];
  onSelect?: (row: Row) => void;
  actionLabel?: string;
}) {
  return (
    <div className="table-wrap" tabIndex={0} aria-label="Records">
      <table>
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c.key} scope="col">
                {c.title}
              </th>
            ))}
            {onSelect && <th scope="col">Action</th>}
          </tr>
        </thead>
        <tbody>
          {!rows.length && (
            <tr>
              <td
                colSpan={columns.length + (onSelect ? 1 : 0)}
                className="empty"
              >
                No records match these filters.
              </td>
            </tr>
          )}
          {rows.map((r, i) => (
            <tr key={text(r.id || r.worker_id || i)}>
              {columns.map((c) => (
                <td key={c.key} data-label={c.title}>
                  {c.render ? c.render(r) : text(r[c.key])}
                </td>
              ))}
              {onSelect && (
                <td data-label="Action">
                  <button
                    className={
                      actionLabel === "Review"
                        ? "btn btn-primary"
                        : "text-button"
                    }
                    onClick={() => onSelect(r)}
                  >
                    {actionLabel}
                  </button>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
export function Pagination({
  offset,
  total,
  onChange,
}: {
  offset: number;
  total: number;
  onChange: (n: number) => void;
}) {
  return (
    <div className="pagination">
      <span>
        {total
          ? `${offset + 1}–${Math.min(offset + 25, total)} of ${total}`
          : "0 records"}
      </span>
      <div className="actions">
        <Button
          secondary
          disabled={offset === 0}
          onClick={() => onChange(Math.max(0, offset - 25))}
        >
          <ArrowLeft size={16} /> Previous
        </Button>
        <Button
          secondary
          disabled={offset + 25 >= total}
          onClick={() => onChange(offset + 25)}
        >
          Next <ArrowRight size={16} />
        </Button>
      </div>
    </div>
  );
}
export function RecordCard({
  row,
  omit = [],
}: {
  row: Row | undefined;
  omit?: string[];
}) {
  if (!row) return null;
  return (
    <dl className="record-grid">
      {Object.entries(row)
        .filter(([k, v]) => v != null && !omit.includes(k))
        .map(([k, v]) => (
          <div key={k}>
            <dt>{k.replaceAll("_", " ")}</dt>
            <dd>{k.endsWith("_at") ? when(v) : text(v)}</dd>
          </div>
        ))}
    </dl>
  );
}
