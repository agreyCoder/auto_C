import { Users, CalendarDays, CheckCircle2, Clock3 } from "lucide-react";
import { useAdminList } from "../lib/queries";
import { Card } from "./ui";
function StatusMetric({
  kind,
  status,
  label,
  search,
  index,
}: {
  kind: string;
  status: string;
  label: string;
  search: string;
  index: number;
}) {
  const q = useAdminList(kind, search, status, 0),
    Icon = [Users, CheckCircle2, Clock3, CalendarDays][index % 4];
  return (
    <Card className="metric">
      <div className={"metric-icon tone-" + index}>
        <Icon size={21} />
      </div>
      <span>{label}</span>
      <strong>
        {q.error || !q.data ? "—" : q.data.total.toLocaleString()}
      </strong>
      <small>
        {q.error
          ? "Could not load summary"
          : search
            ? "Matching search"
            : "All records"}
      </small>
    </Card>
  );
}
export function StatusMetrics({
  kind,
  search = "",
  items,
}: {
  kind: string;
  search?: string;
  items: { status: string; label: string; kind?: string }[];
}) {
  return (
    <div className="metrics">
      {items.map((item, index) => (
        <StatusMetric
          key={(item.kind || kind) + item.status}
          kind={item.kind || kind}
          search={search}
          index={index}
          {...item}
        />
      ))}
    </div>
  );
}
