import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "../lib/auth";
import { useAction, useAdminList } from "../lib/queries";
import { db, Row, text, when } from "../lib/backend";
import {
  Page,
  Card,
  Alert,
  Table,
  Pagination,
  Modal,
  RecordCard,
  Loading,
} from "../components/ui";
import { ActionForm } from "../components/ActionForm";
import { Filters } from "../components/Filters";
import { DateRange, useRange } from "./Overview";
export default function Settings() {
  const [params] = useSearchParams();
  const a = useAuth(),
    m = useAction(),
    [tab, setTab] = useState(
      params.get("tab") === "audit" && a.can("audit")
        ? "audit"
        : a.can("settings")
          ? "general"
          : "audit",
    ),
    [search, setSearch] = useState(""),
    [offset, setOffset] = useState(0),
    [selected, setSelected] = useState<Row | null>(null),
    range = useRange(),
    audit = useAdminList(
      "audit",
      search,
      "",
      offset,
      range.args.p_from,
      range.args.p_to,
    );
  const settings = useQuery({
    queryKey: ["platform-settings"],
    queryFn: async () => {
      const { data, error } = await db.from("platform_settings").select("*");
      if (error) throw error;
      return data as Row[];
    },
    enabled: a.can("settings"),
  });
  const categories = useQuery({
    queryKey: ["service-categories"],
    queryFn: async () => {
      const { data, error } = await db
        .from("service_categories")
        .select("*")
        .order("name");
      if (error) throw error;
      return data as Row[];
    },
    enabled: a.can("settings"),
  });
  const business = useQuery({
    queryKey: ["commission-businesses"],
    queryFn: async () => {
      const { data, error } = await db
        .from("businesses")
        .select("id,name,commission_bps")
        .limit(200);
      if (error) throw error;
      return data as Row[];
    },
    enabled: a.can("settings"),
  });
  const value = (key: string) =>
    (settings.data?.find((x) => x.key === key)?.value || {}) as Row;
  return (
    <Page
      title="Settings & Audit Logs"
      subtitle="Manage platform configuration, access control and monitor admin activity."
    >
      <div className="tabs settings-tabs">
        {(a.can("settings")
          ? [
              "general",
              "categories",
              "commissions",
              "notifications",
              "integrations",
              "security",
            ]
          : []
        )
          .concat(a.can("audit") ? ["audit"] : [])
          .map((t) => (
            <button
              key={t}
              className={"tab " + (tab === t ? "active" : "")}
              onClick={() => setTab(t)}
            >
              {t}
            </button>
          ))}
      </div>
      <Alert error={settings.error || categories.error || business.error} />
      {tab === "general" && (
        <div className="settings-grid">
          <Card>
            <h2>Platform information</h2>
            {settings.isLoading ? (
              <Loading />
            ) : (
              <ActionForm
                key={JSON.stringify(value("general"))}
                danger
                fields={[
                  {
                    key: "name",
                    label: "Platform name",
                    value: String(value("general").name || ""),
                    required: true,
                  },
                  {
                    key: "email",
                    label: "Contact email",
                    type: "email",
                    value: String(value("general").email || ""),
                  },
                  {
                    key: "phone",
                    label: "Support phone",
                    value: String(value("general").phone || ""),
                  },
                  { key: "reason", label: "Reason for change", required: true },
                ]}
                label="Update platform information"
                onSubmit={async (v) => {
                  await m.mutateAsync({
                    name: "setting",
                    args: {
                      key: "general",
                      value: { name: v.name, email: v.email, phone: v.phone },
                      reason: v.reason,
                    },
                  });
                }}
              />
            )}
          </Card>
          <Card>
            <h2>Provider Commissions</h2>
            <p>Manage commission rates for future verified earnings.</p>
            {(business.data || []).slice(0, 4).map((b) => (
              <div className="activity" key={text(b.id)}>
                <strong>{text(b.name)}</strong>
                <span style={{ marginLeft: "auto" }}>
                  {Number(b.commission_bps) / 100}%
                </span>
              </div>
            ))}
            <button
              className="btn btn-primary"
              onClick={() => setTab("commissions")}
            >
              Update Commission Settings
            </button>
          </Card>
          {a.can("admins.manage") && (
            <Card>
              <h2>Role Access Management</h2>
              <p>Manage administrator roles and permissions.</p>
              <Link className="btn btn-secondary" to="/users">
                Manage Roles & Access
              </Link>
            </Card>
          )}
          {a.can("audit") && (
            <Card>
              <div className="card-heading">
                <h2>Recent Audit Logs</h2>
                <button className="text-button" onClick={() => setTab("audit")}>
                  View all
                </button>
              </div>
              <Table
                rows={(audit.data?.rows || []).slice(0, 5)}
                columns={[
                  {
                    key: "created_at",
                    title: "Date & Time",
                    render: (r) => when(r.created_at),
                  },
                  { key: "actor_name", title: "Admin" },
                  { key: "action", title: "Action" },
                ]}
              />
            </Card>
          )}
        </div>
      )}
      {tab === "categories" && (
        <Card>
          <h2>Service categories</h2>
          <Table
            rows={categories.data || []}
            columns={[{ key: "name", title: "Category" }]}
            onSelect={setSelected}
          />
          <h3>Add category</h3>
          <ActionForm
            fields={[
              { key: "name", label: "Category name", required: true },
              { key: "reason", label: "Reason", required: true },
            ]}
            label="Add service category"
            onSubmit={async (v) => {
              await m.mutateAsync({ name: "category", args: v });
            }}
          />
          {selected && (
            <Modal title="Rename category" onClose={() => setSelected(null)}>
              <ActionForm
                fields={[
                  {
                    key: "name",
                    label: "Category name",
                    value: String(selected.name),
                    required: true,
                  },
                  { key: "reason", label: "Reason", required: true },
                ]}
                label="Save category"
                onSubmit={async (v) => {
                  await m.mutateAsync({
                    name: "category",
                    args: { id: selected.id, ...v },
                  });
                  setSelected(null);
                }}
              />
            </Modal>
          )}
        </Card>
      )}
      {tab === "commissions" && (
        <Card>
          <h2>Provider commission</h2>
          <p>
            Changes apply to future verified earnings. Historical fee snapshots
            remain intact.
          </p>
          {!!business.data?.length && (
            <ActionForm
              danger
              fields={[
                {
                  key: "id",
                  label: "Provider business",
                  type: "select",
                  value: String(business.data[0].id),
                  options: business.data.map((b) => ({
                    value: String(b.id),
                    label:
                      text(b.name) +
                      " · " +
                      Number(b.commission_bps) / 100 +
                      "%",
                  })),
                },
                { key: "percent", label: "New commission (%)", required: true },
                {
                  key: "reason",
                  label: "Reason for commission change",
                  type: "textarea",
                  required: true,
                },
              ]}
              label="Update future commission rate"
              onSubmit={async (v) => {
                const bps = Number(v.percent) * 100;
                if (!Number.isInteger(bps) || bps < 0 || bps > 10000)
                  throw Error("Commission must be 0–100%.");
                await m.mutateAsync({
                  name: "commission",
                  args: { id: v.id, bps, reason: v.reason },
                });
              }}
            />
          )}
        </Card>
      )}
      {tab === "notifications" && (
        <Card>
          <h2>Notification templates</h2>
          <p>
            These templates are stored for future delivery adapters. Current
            legacy notifications keep their existing messages.
          </p>
          <ActionForm
            key={JSON.stringify(value("notification_templates"))}
            fields={[
              {
                key: "verification",
                label: "Verification message",
                type: "textarea",
                value: String(
                  value("notification_templates").verification || "",
                ),
                required: true,
              },
              {
                key: "booking",
                label: "Booking message",
                type: "textarea",
                value: String(value("notification_templates").booking || ""),
                required: true,
              },
              { key: "reason", label: "Reason for change", required: true },
            ]}
            label="Save templates"
            onSubmit={async (v) => {
              await m.mutateAsync({
                name: "setting",
                args: {
                  key: "notification_templates",
                  value: { verification: v.verification, booking: v.booking },
                  reason: v.reason,
                },
              });
            }}
          />
        </Card>
      )}
      {tab === "integrations" && (
        <Card>
          <h2>Integration status</h2>
          <RecordCard row={value("integrations")} />
          <p>
            Integration names are public configuration, not proof of live
            connectivity. Gateway secrets are configured only in the server
            environment; they are never edited or returned here.
          </p>
        </Card>
      )}
      {tab === "security" && (
        <Card>
          <h2>Multi-factor authentication</h2>
          <Link className="btn btn-secondary" to="/mfa">
            Set up / verify authenticator
          </Link>
          <p>
            Verify an authenticator first before enabling platform-wide admin
            MFA enforcement.
          </p>
          <ActionForm
            danger
            fields={[
              {
                key: "enforce",
                label: "Require MFA for administrator operations",
                type: "checkbox",
                value: String(value("security").enforce_mfa || false),
              },
              {
                key: "reason",
                label: "Reason for security policy change",
                type: "textarea",
                required: true,
              },
            ]}
            label="Update admin MFA policy"
            onSubmit={async (v) => {
              await m.mutateAsync({
                name: "setting",
                args: {
                  key: "security",
                  value: { enforce_mfa: v.enforce === "true" },
                  reason: v.reason,
                },
              });
              await a.reload();
            }}
          />
        </Card>
      )}
      {tab === "audit" && (
        <Card>
          <DateRange {...range} />
          <Filters
            search={search}
            setSearch={(s) => {
              setSearch(s);
              setOffset(0);
            }}
            status=""
            setStatus={() => {}}
            statuses={[]}
            refresh={() => {
              void audit.refetch();
            }}
          />
          <Alert error={audit.error} />
          {audit.isLoading ? (
            <Loading />
          ) : (
            <Table
              rows={audit.data?.rows || []}
              columns={[
                {
                  key: "created_at",
                  title: "Date",
                  render: (r) => when(r.created_at),
                },
                { key: "actor_name", title: "Actor" },
                { key: "action", title: "Action" },
                { key: "entity_id", title: "Entity" },
                {
                  key: "detail",
                  title: "Details",
                  render: (r) => (
                    <span className="truncate">{text(r.detail)}</span>
                  ),
                },
              ]}
              onSelect={setSelected}
            />
          )}
          <Pagination
            offset={offset}
            total={audit.data?.total || 0}
            onChange={setOffset}
          />
          {selected && (
            <Modal
              title="Recorded audit event"
              onClose={() => setSelected(null)}
            >
              <RecordCard row={selected} />
              <p>
                Audit events cannot be edited or deleted through the dashboard.
              </p>
            </Modal>
          )}
        </Card>
      )}
    </Page>
  );
}
