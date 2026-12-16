import { Search, RefreshCw } from "lucide-react";
import { Button } from "./ui";
export function Filters({
  search,
  setSearch,
  status,
  setStatus,
  statuses,
  refresh,
}: {
  search: string;
  setSearch: (s: string) => void;
  status: string;
  setStatus: (s: string) => void;
  statuses: string[];
  refresh: () => void;
}) {
  return (
    <div className="filters">
      <label className="search-input">
        <Search size={17} />
        <input
          aria-label="Search table"
          placeholder="Search name, reference or details…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </label>
      <select
        aria-label="Filter status"
        value={status}
        onChange={(e) => setStatus(e.target.value)}
      >
        <option value="">All statuses</option>
        {statuses.map((s) => (
          <option key={s} value={s}>
            {s.replaceAll("_", " ")}
          </option>
        ))}
      </select>
      <Button secondary onClick={refresh}>
        <RefreshCw size={15} /> Refresh
      </Button>
    </div>
  );
}
