import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useAdminList } from "./queries";
export function useGrid(kind: string) {
  const [params, setParams] = useSearchParams(),
    [status, setStatusValue] = useState(""),
    [offset, setOffset] = useState(0);
  const search = params.get("q") || "",
    q = useAdminList(kind, search, status, offset);
  const setSearch = (s: string) => {
    setOffset(0);
    setParams(s ? { q: s } : {}, { replace: true });
  };
  const setStatus = (s: string) => {
    setOffset(0);
    setStatusValue(s);
  };
  return {
    search,
    setSearch,
    status,
    setStatus,
    offset,
    setOffset,
    q,
    filter: {
      search,
      setSearch,
      status,
      setStatus,
      refresh: () => {
        void q.refetch();
      },
    },
  };
}
