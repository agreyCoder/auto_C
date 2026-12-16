import { StatusMetrics } from "../components/StatusMetrics";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "../lib/auth";
import { useGrid } from "../lib/grid";
import { useAdminQuery, useAction } from "../lib/queries";
import { db, Row, text, when } from "../lib/backend";
import {
  Page,
  Card,
  Table,
  Pagination,
  Modal,
  Alert,
  Badge,
  Loading,
  Button,
  RecordCard,
} from "../components/ui";
import { ActionForm } from "../components/ActionForm";
import { Filters } from "../components/Filters";
const roles = [
  "super_admin",
  "administrator",
  "verification_officer",
  "finance_administrator",
  "customer_support",
  "marketplace_moderator",
];
export default function Users() {
  const a = useAuth(),
    [kind, setKind] = useState("users"),
    [selected, setSelected] = useState<Row | null>(null),
    [invite, setInvite] = useState(false),
    grid = useGrid(kind);
  return (
    <Page
      title="Users & Roles"
      subtitle="Manage platform users, roles and permissions."
      actions={
        a.can("admins.manage") && (
          <Button onClick={() => setInvite(true)}>Invite administrator</Button>
        )
      }
    >
      <div className="tabs">
        <button
          className={"tab " + (kind === "users" ? "active" : "")}
          onClick={() => {
            setKind("users");
            grid.setOffset(0);
          }}
        >
          Platform accounts
        </button>
        {a.can("admins.manage") && (
          <button
            className={"tab " + (kind === "admins" ? "active" : "")}
            onClick={() => {
              setKind("admins");
              grid.setOffset(0);
            }}
          >
            Administrators
          </button>
        )}
      </div>
      <StatusMetrics
        kind={kind}
        search={grid.search}
        items={
          kind === "users"
            ? [
                { status: "", label: "Total Users" },
                { status: "active", label: "Active Users" },
                { status: "suspended", label: "Suspended Users" },
                ...(a.can("admins.manage")
                  ? [{ kind: "admins", status: "", label: "Administrators" }]
                  : []),
              ]
            : [
                { status: "", label: "Administrators" },
                { status: "active", label: "Active" },
                { status: "inactive", label: "Inactive" },
              ]
        }
      />
      <Card>
        <Filters
          {...grid.filter}
          statuses={
            kind === "admins" ? ["active", "inactive"] : ["active", "suspended"]
          }
        />
        <Alert error={grid.q.error} />
        {grid.q.isLoading ? (
          <Loading />
        ) : (
          <Table
            rows={grid.q.data?.rows || []}
            columns={[
              {
                key: "full_name",
                title: "Name",
                render: (r) => text(r.full_name || r.name),
              },
              { key: "email", title: "Email" },
              {
                key: "phone",
                title: kind === "users" ? "Phone" : "Role",
                render: (r) => text(kind === "users" ? r.phone : r.role),
              },
              {
                key: "status",
                title: "Access",
                render: (r) => <Badge value={r.status} />,
              },
              {
                key: "created_at",
                title: "Joined",
                render: (r) => when(r.created_at),
              },
            ]}
            onSelect={setSelected}
          />
        )}
        <Pagination
          offset={grid.offset}
          total={grid.q.data?.total || 0}
          onChange={grid.setOffset}
        />
      </Card>
      {selected &&
        (kind === "admins" ? (
          <AdminEditor row={selected} onClose={() => setSelected(null)} />
        ) : (
          <UserDetail
            id={String(selected.id)}
            onClose={() => setSelected(null)}
          />
        ))}
      {invite && <AdminEditor onClose={() => setInvite(false)} />}
    </Page>
  );
}
function UserDetail({ id, onClose }: { id: string; onClose: () => void }) {
  const a = useAuth(),
    q = useAdminQuery<Row>("admin_detail", { p_kind: "user", p_id: id }),
    m = useAction(),
    s = q.data?.suspension as Row | undefined;
  return (
    <Modal title="Account details" onClose={onClose}>
      <Alert error={q.error} />
      {q.isLoading ? (
        <Loading />
      ) : (
        <>
          <RecordCard row={q.data?.record as Row} />
          <RecordCard row={s} />
          <h3>Business memberships</h3>
          <Table
            rows={(q.data?.memberships || []) as Row[]}
            columns={[
              { key: "business_name", title: "Business" },
              { key: "member_role", title: "Role" },
            ]}
          />
          {a.can("users.manage") && (
            <ActionForm
              danger
              fields={[
                {
                  key: "reason",
                  label:
                    "Reason for " +
                    (s?.suspended ? "reinstatement" : "suspension"),
                  type: "textarea",
                  required: true,
                },
              ]}
              label={s?.suspended ? "Reinstate account" : "Suspend account"}
              onSubmit={async (v) => {
                await m.mutateAsync({
                  name: "suspend",
                  args: { id, suspended: !s?.suspended, reason: v.reason },
                });
                onClose();
              }}
            />
          )}
        </>
      )}
    </Modal>
  );
}
function AdminEditor({ row, onClose }: { row?: Row; onClose: () => void }) {
  const m = useAction(),
    [role, setRole] = useState(
      text(row?.role) === "—" ? "administrator" : String(row?.role),
    ),
    [token, setToken] = useState("");
  const templates = useQuery({
    queryKey: ["role-templates"],
    queryFn: async () => {
      const { data, error } = await db.from("admin_role_templates").select("*");
      if (error) throw error;
      return data as { role: string; permissions: string[] }[];
    },
  });
  const perms = templates.data?.find((t) => t.role === role)?.permissions || [];
  return (
    <Modal
      title={row ? "Administrator permissions" : "Invite administrator"}
      onClose={onClose}
    >
      <Alert error={templates.error} />
      <label className="field-label">
        Platform role
        <select value={role} onChange={(e) => setRole(e.target.value)}>
          {roles.map((r) => (
            <option key={r} value={r}>
              {r.replaceAll("_", " ")}
            </option>
          ))}
        </select>
      </label>
      <p>
        Allowed permissions: {perms.join(", ")}. Invitation tokens are bound to
        the recipient email and expire in seven days.
      </p>
      <ActionForm
        key={role}
        danger
        fields={[
          ...(!row
            ? [
                {
                  key: "email",
                  label: "Administrator email",
                  type: "email" as const,
                  required: true,
                },
              ]
            : [
                {
                  key: "active",
                  label: "Active administrator access",
                  type: "checkbox" as const,
                  value: String(row.active),
                },
              ]),
          {
            key: "permissions",
            label: "Granted permissions (comma-separated)",
            value:
              row?.role === role
                ? (row.permissions as string[]).join(",")
                : perms.join(","),
            required: true,
          },
          {
            key: "reason",
            label: "Reason for access change",
            type: "textarea",
            required: true,
          },
        ]}
        label={row ? "Update administrator" : "Create secure invitation"}
        onSubmit={async (v) => {
          const result = await m.mutateAsync({
            name: row ? "admin_role" : "admin_invite",
            args: {
              id: row?.id,
              email: v.email,
              role,
              permissions: v.permissions
                .split(",")
                .map((p) => p.trim())
                .filter(Boolean),
              active: v.active === "true",
              reason: v.reason,
            },
          });
          if (row) onClose();
          else setToken(String(result.token));
        }}
      />
      {token && (
        <Card>
          <h3>Invitation ready</h3>
          <p>
            Share this token with the intended email recipient. They must sign
            in with that email and use Accept invitation.
          </p>
          <code className="token">{token}</code>
          <Button
            secondary
            onClick={() => navigator.clipboard.writeText(token)}
          >
            Copy invitation token
          </Button>
        </Card>
      )}
    </Modal>
  );
}
