import { useState } from "react";
import { Link } from "react-router-dom";
import {
  Users,
  ShieldCheck,
  CalendarDays,
  Wallet,
  ArrowUpRight,
} from "lucide-react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import { useAdminQuery } from "../lib/queries";
import { Row, text, when } from "../lib/backend";
import { compactMoney } from "../lib/money";
import { useAuth } from "../lib/auth";
import { Page, Card, Alert, Loading } from "../components/ui";
export function DateRange({
  from,
  to,
  setFrom,
  setTo,
}: {
  from: string;
  to: string;
  setFrom: (s: string) => void;
  setTo: (s: string) => void;
}) {
  return (
    <div className="date-range">
      <label>
        From
        <input
          aria-label="From date"
          type="date"
          value={from}
          onChange={(e) => setFrom(e.target.value)}
        />
      </label>
      <label>
        To
        <input
          aria-label="To date"
          type="date"
          value={to}
          onChange={(e) => setTo(e.target.value)}
        />
      </label>
    </div>
  );
}
export function useRange() {
  const [from, setFrom] = useState(() =>
      new Date(Date.now() - 29 * 86400000).toISOString().slice(0, 10),
    ),
    [to, setTo] = useState(() => new Date().toISOString().slice(0, 10));
  return {
    from,
    to,
    setFrom,
    setTo,
    args: { p_from: from + "T00:00:00+03:00", p_to: to + "T23:59:59+03:00" },
  };
}
export default function Overview() {
  const a = useAuth(),
    range = useRange(),
    q = useAdminQuery<Row>("admin_overview", range.args),
    d = q.data;
  const metrics = [
    {
      key: "customers",
      label: "Users",
      icon: Users,
      path: "/users",
      perm: "users.read",
    },
    {
      key: "providers",
      label: "Providers",
      icon: ShieldCheck,
      path: "/verification",
      perm: "verification",
    },
    {
      key: "bookings",
      label: "Bookings",
      icon: CalendarDays,
      path: "/bookings",
      perm: "bookings",
    },
    {
      key: "revenue",
      label: "Revenue",
      icon: Wallet,
      path: "/finance",
      perm: "finance",
    },
  ];
  return (
    <Page
      title="Overview"
      subtitle="Welcome back, Admin. Here’s what’s happening on AutoCare Tanzania."
      actions={<DateRange {...range} />}
    >
      <Alert error={q.error} />
      {q.isLoading && <Loading />}
      <div className="metrics">
        {metrics
          .filter(
            (m) =>
              !["revenue", "commissions"].includes(m.key) || a.can("finance"),
          )
          .map((m, i) => (
            <Card key={m.key} className="metric">
              <div className={"metric-icon tone-" + (i % 4)}>
                <m.icon size={21} />
              </div>
              <span>{m.label}</span>
              <strong>
                {!d
                  ? "—"
                  : ["revenue", "commissions"].includes(m.key)
                    ? compactMoney(d[m.key])
                    : Number(d[m.key]).toLocaleString("en-TZ")}
              </strong>
              {a.can(m.perm) && (
                <Link to={m.path}>
                  View records <ArrowUpRight size={13} />
                </Link>
              )}
            </Card>
          ))}
      </div>
      <div className="two-columns">
        <Card>
          <h2>Booking Trend</h2>
          <p>Bookings created in the selected period</p>
          <div className="chart">
            <ResponsiveContainer width="100%" height={270}>
              <AreaChart data={(d?.trend || []) as Row[]}>
                <defs>
                  <linearGradient id="trend" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#F97316" stopOpacity={0.22} />
                    <stop offset="100%" stopColor="#F97316" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Area
                  type="monotone"
                  dataKey="bookings"
                  stroke="#F97316"
                  fill="url(#trend)"
                  strokeWidth={2}
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          {Array.isArray(d?.trend) && !d.trend.length && (
            <p>No bookings in this date range.</p>
          )}
        </Card>
        <Card>
          <div className="card-heading">
            <h2>Recent Activity</h2>
            {a.can("audit") && (
              <Link className="text-button" to="/settings?tab=audit">
                View all
              </Link>
            )}
          </div>
          {((d?.recent || []) as Row[]).map((r, i) => (
            <div className="activity" key={i}>
              <span className="activity-icon">
                <ShieldCheck size={17} />
              </span>
              <div>
                <strong>{text(r.action).replaceAll("_", " ")}</strong>
                <small>{when(r.created_at)}</small>
              </div>
            </div>
          ))}
          {!a.can("audit") && (
            <p>Your role can access activity in its permitted modules.</p>
          )}
        </Card>
      </div>
    </Page>
  );
}
