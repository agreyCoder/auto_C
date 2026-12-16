import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useState } from "react";
import { Button, Alert } from "./ui";
export type FormField = {
  key: string;
  label: string;
  type?:
    | "text"
    | "number"
    | "textarea"
    | "select"
    | "checkbox"
    | "password"
    | "email";
  options?: { value: string; label: string }[];
  value?: string;
  required?: boolean;
};
export function ActionForm({
  fields,
  onSubmit,
  label = "Save changes",
  danger = false,
}: {
  fields: FormField[];
  onSubmit: (v: Record<string, string>) => Promise<unknown>;
  label?: string;
  danger?: boolean;
}) {
  const [error, setError] = useState<unknown>(null);
  const schema = z.record(z.string(), z.string()).superRefine((v, ctx) => {
    for (const f of fields) {
      if (f.required && !v[f.key]?.trim())
        ctx.addIssue({
          code: "custom",
          path: [f.key],
          message: "This field is required.",
        });
      if (
        f.type === "email" &&
        v[f.key] &&
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v[f.key])
      )
        ctx.addIssue({
          code: "custom",
          path: [f.key],
          message: "Enter a valid email.",
        });
    }
    if (danger && v.confirm !== "yes")
      ctx.addIssue({
        code: "custom",
        path: ["confirm"],
        message: "Confirm this action to continue.",
      });
  });
  const form = useForm<Record<string, string>>({
    resolver: zodResolver(schema),
    defaultValues: Object.fromEntries(
      fields.map((f) => [f.key, f.value || ""]),
    ),
  });
  return (
    <form
      onSubmit={form.handleSubmit(async (v) => {
        setError(null);
        try {
          await onSubmit(v);
        } catch (e) {
          setError(e);
        }
      })}
      className="form-grid"
    >
      {fields.map((f) => (
        <label key={f.key} className={f.type === "textarea" ? "full" : ""}>
          <span>
            {f.label}
            {f.required ? " *" : ""}
          </span>
          {f.type === "select" ? (
            <select {...form.register(f.key)}>
              {f.options?.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          ) : f.type === "textarea" ? (
            <textarea rows={4} {...form.register(f.key)} />
          ) : f.type === "checkbox" ? (
            <select {...form.register(f.key)}>
              <option value="false">No</option>
              <option value="true">Yes</option>
            </select>
          ) : (
            <input type={f.type || "text"} {...form.register(f.key)} />
          )}{" "}
          {form.formState.errors[f.key] && (
            <small className="field-error">
              {String(form.formState.errors[f.key]?.message)}
            </small>
          )}
        </label>
      ))}
      {danger && (
        <label className="full">
          <span>Confirmation</span>
          <select {...form.register("confirm")}>
            <option value="">Review before confirming</option>
            <option value="yes">I confirm this change</option>
          </select>
          <small className="field-error">
            {String(form.formState.errors.confirm?.message || "")}
          </small>
        </label>
      )}
      <div className="full">
        <Alert error={error} />
      </div>
      <div className="full actions">
        <Button
          type="submit"
          danger={danger}
          disabled={form.formState.isSubmitting}
        >
          {form.formState.isSubmitting ? "Saving…" : label}
        </Button>
      </div>
    </form>
  );
}
