import React, { useState } from "react";

import { router } from "expo-router";
import {
  Page,
  Card,
  Heading,
  Badge,
  Button,
  Field,
  Notice,
  Busy,
  Empty,
  Segments,
  SectionRow,
} from "../../components/ui";
import { useSession } from "../../lib/session";
import { useList } from "../../lib/useList";
import { Job } from "../../lib/models";
import { money } from "../../lib/money";
export default function HistoryScreen() {
  const { session, t } = useSession();
  const [status, setStatus] = useState<
    "all" | "closed" | "cancelled" | "disputed"
  >("all");
  const [search, setSearch] = useState("");
  const jobs = useList<Job>("job_assignments", {
    worker_id: session?.user.id,
    ...(status === "all" ? {} : { status }),
  });
  const result = jobs.data.filter((j) =>
    (j.title + " " + j.city + " " + j.id)
      .toLowerCase()
      .includes(search.toLowerCase()),
  );
  return (
    <Page title={t("history")} variant="brand" onRefresh={jobs.refresh}>
      <Field label={t("search")} value={search} onChange={setSearch} />
      <Segments
        values={["all", "closed", "cancelled", "disputed"] as const}
        value={status}
        onChange={setStatus}
        label={(v) => t(v)}
      />
      <Notice message={jobs.error} />
      {jobs.loading ? (
        <Busy />
      ) : !result.length ? (
        <Empty />
      ) : (
        result.map((j) => (
          <Card key={j.id}>
            <SectionRow
              icon="car-sport-outline"
              title={j.title}
              detail={`${j.city} • ${new Date(j.created_at).toLocaleDateString()}`}
              onPress={() =>
                router.push({ pathname: "/job/[id]", params: { id: j.id } })
              }
              trailing={
                <Heading>
                  {money(Number(j.base_minor) + Number(j.approved_extra_minor))}
                </Heading>
              }
            />
            <Badge status={j.status} />
          </Card>
        ))
      )}
      {jobs.more && (
        <Button
          secondary
          title={t("loadMore")}
          onPress={() => jobs.loadMore()}
        />
      )}
    </Page>
  );
}
