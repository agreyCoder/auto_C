import { router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import {
  Badge,
  Body,
  Busy,
  Button,
  Card,
  Empty,
  Heading,
  Notice,
  Page,
  styles,
} from "../components/ui";
import { Booking } from "../lib/models";
import { useSession } from "../lib/session";
import { useList } from "../lib/useList";
export default function Bookings() {
  const s = useSession(),
    list = useList<Booking>("bookings", { business_id: s.business!.id }),
    [filter, setFilter] = useState("all");
  return (
    <Page title="Bookings" onRefresh={list.refresh}>
      <View style={styles.row}>
        {[
          "all",
          "requested",
          "accepted",
          "in_progress",
          "completion_pending",
          "completed",
        ].map((f) => (
          <Button
            key={f}
            title={f.replaceAll("_", " ")}
            secondary={filter !== f}
            onPress={() => setFilter(f)}
          />
        ))}
      </View>
      <Notice message={list.error} />
      {list.loading && <Busy />}
      {!list.data.length && !list.loading && <Empty />}
      {list.data
        .filter((b) => filter === "all" || b.status === filter)
        .map((b) => (
          <Card key={b.id}>
            <Badge status={b.status} />
            <Heading>{new Date(b.requested_at).toLocaleString()}</Heading>
            <Body>{b.note || "Service booking"}</Body>
            <Button
              title="View booking"
              secondary
              onPress={() =>
                router.push({ pathname: "/booking", params: { id: b.id } })
              }
            />
          </Card>
        ))}
      {list.more && <Button title="Load more" onPress={list.loadMore} />}
    </Page>
  );
}
