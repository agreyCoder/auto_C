import {
  PieChart,
  Pie,
  Cell,
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import { CalendarDays, Wallet, Percent, Users } from "lucide-react";
import { useAdminQuery } from "../lib/queries";
import { Row, text } from "../lib/backend";
import { money, compactMoney } from "../lib/money";
import { downloadCSV } from "../lib/csv";
import { Page, Card, Table, Alert, Loading, Button } from "../components/ui";
import { DateRange, useRange } from "./Overview";
export default function Reports() {
  const range = useRange(),
    q = useAdminQuery<Row>("admin_report", range.args),
    d = q.data;
  function exportReport() {
    const rows = [
      "booking_status",
      "orders",
      "services",
      "providers",
      "response",
      "payments",
    ].flatMap((section) =>
      Array.isArray(d?.[section])
        ? (d[section] as Row[]).map((r) => ({ section, ...r }))
        : [],
    );
    if (rows.length > 5000)
      throw Error("Export limit is 5,000 summary records.");
    downloadCSV(
      rows,
      "autocare-report-" + range.from + "-" + range.to + ".csv",
    );
  }
  return (
    <Page
      title="Reports & Analytics"
      subtitle="Insights into bookings, revenue, providers and platform performance."
      actions={
        <>
          <DateRange {...range} />
          <Button disabled={!d} onClick={exportReport}>
            Export CSV
          </Button>
        </>
      }
    >
      <Alert error={q.error} />
      {q.isLoading && <Loading />}
      <div className="metrics">
        {[
          {
            label: "Total Bookings",
            value: Array.isArray(d?.booking_status)
              ? (d.booking_status as Row[])
                  .reduce((n, r) => n + Number(r.count), 0)
                  .toLocaleString()
              : "—",
            icon: CalendarDays,
          },
          {
            label: "Recorded Payments",
            value: Array.isArray(d?.payments)
              ? compactMoney(
                  (d.payments as Row[]).reduce(
                    (n, r) => n + Number(r.amount_minor),
                    0,
                  ),
                )
              : "—",
            icon: Wallet,
          },
          {
            label: "Service Categories",
            value: Array.isArray(d?.services)
              ? d.services.length.toLocaleString()
              : "—",
            icon: Percent,
          },
          {
            label: "Providers in Report",
            value: Array.isArray(d?.providers)
              ? d.providers.length.toLocaleString()
              : "—",
            icon: Users,
          },
        ].map((metric, i) => (
          <Card className="metric" key={metric.label}>
            <div className={"metric-icon tone-" + i}>
              <metric.icon size={21} />
            </div>
            <span>{metric.label}</span>
            <strong>{metric.value}</strong>
            <small>Selected date range</small>
          </Card>
        ))}
      </div>
      <div className="two-columns">
        <Card>
          <h2>Bookings by status</h2>
          <ResponsiveContainer width="100%" height={280}>
            <BarChart data={(d?.booking_status || []) as Row[]}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="status" tick={{ fontSize: 10 }} />
              <YAxis allowDecimals={false} />
              <Tooltip />
              <Bar dataKey="count" fill="#287dff" radius={[5, 5, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
          <Table
            rows={(d?.booking_status || []) as Row[]}
            columns={[
              { key: "status", title: "Booking status" },
              { key: "count", title: "Count" },
            ]}
          />
        </Card>
        <Card>
          <h2>Service categories</h2>
          <div className="report-donut">
            <ResponsiveContainer width="100%" height={260}>
              <PieChart>
                <Pie
                  data={(d?.services || []) as Row[]}
                  dataKey="count"
                  nameKey="name"
                  innerRadius="58%"
                  outerRadius="85%"
                  paddingAngle={2}
                  isAnimationActive={false}
                >
                  {((d?.services || []) as Row[]).map((r, i) => (
                    <Cell
                      key={text(r.name)}
                      fill={
                        [
                          "#287dff",
                          "#ff6b00",
                          "#21bd60",
                          "#9255ed",
                          "#ff5555",
                          "#93a0b0",
                        ][i % 6]
                      }
                    />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
            <div className="report-legend">
              {((d?.services || []) as Row[]).map((r, i) => (
                <span key={text(r.name)}>
                  <i
                    className="legend-dot"
                    style={{
                      background: [
                        "#287dff",
                        "#ff6b00",
                        "#21bd60",
                        "#9255ed",
                        "#ff5555",
                        "#93a0b0",
                      ][i % 6],
                    }}
                  />
                  {text(r.name)} <strong>{text(r.count)}</strong>
                </span>
              ))}
            </div>
          </div>
          <Table
            rows={(d?.services || []) as Row[]}
            columns={[
              { key: "name", title: "Category" },
              { key: "count", title: "Bookings" },
            ]}
          />
        </Card>
      </div>
      <div className="two-columns">
        <Card>
          <h2>Provider performance</h2>
          <Table
            rows={(d?.providers || []) as Row[]}
            columns={[
              { key: "name", title: "Provider" },
              { key: "bookings", title: "Bookings" },
              { key: "completed", title: "Completed" },
            ]}
          />
        </Card>
        <Card>
          <h2>Emergency response</h2>
          <p>
            Measured from assignment creation to accepted offer, in minutes.
          </p>
          <Table
            rows={(d?.response || []) as Row[]}
            columns={[
              { key: "service_role", title: "Worker type" },
              { key: "jobs", title: "Accepted jobs" },
              {
                key: "response_minutes",
                title: "Average minutes",
                render: (r) =>
                  r.response_minutes == null
                    ? "—"
                    : Number(r.response_minutes).toFixed(1),
              },
            ]}
          />
          <p>
            Provider verification turnaround:{" "}
            {d?.turnaround_minutes == null
              ? "—"
              : Number(d.turnaround_minutes).toFixed(1) + " minutes"}
          </p>
        </Card>
      </div>
      {Array.isArray(d?.payments) && (
        <Card>
          <h2>Payment outcomes</h2>
          <Table
            rows={d.payments as Row[]}
            columns={[
              { key: "status", title: "Outcome" },
              { key: "count", title: "Transactions" },
              {
                key: "amount_minor",
                title: "Amount",
                render: (r) => money(r.amount_minor),
              },
            ]}
          />
        </Card>
      )}
      <Card>
        <h2>Orders by status</h2>
        <Table
          rows={(d?.orders || []) as Row[]}
          columns={[
            { key: "status", title: "Status" },
            { key: "count", title: "Count", render: (r) => text(r.count) },
          ]}
        />
      </Card>
    </Page>
  );
}
