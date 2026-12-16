import { router } from "expo-router";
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
} from "../components/ui";
import { Quote, QuoteRequest } from "../lib/models";
import { money } from "../lib/money";
import { useSession } from "../lib/session";
import { useList } from "../lib/useList";
export default function Quotes() {
  const s = useSession(),
    requests = useList<QuoteRequest>("quotation_requests", {
      business_id: s.business!.id,
    }),
    quotes = useList<Quote>("quotations", { business_id: s.business!.id });
  return (
    <Page
      title="Quotations"
      onRefresh={() => {
        void requests.refresh();
        void quotes.refresh();
      }}
    >
      <Notice message={requests.error || quotes.error} />
      <Heading>Customer requests</Heading>
      {requests.loading && <Busy />}
      {!requests.data.length && !requests.loading && <Empty />}
      {requests.data.map((r) => (
        <Card key={r.id}>
          <Heading>{r.note || "Quote request"}</Heading>
          <Body>{new Date(r.created_at).toLocaleString()}</Body>
          <Button
            title="Prepare quotation"
            onPress={() =>
              router.push({ pathname: "/quote", params: { request: r.id } })
            }
          />
        </Card>
      ))}
      {requests.more && (
        <Button title="More requests" onPress={requests.loadMore} />
      )}
      <Heading>Sent quotations</Heading>
      {quotes.data.map((q) => (
        <Card key={q.id}>
          <Badge status={q.status} />
          <Heading>{money(Number(q.total_minor))}</Heading>
          <Body>
            {q.note} · Valid until {new Date(q.valid_until).toLocaleString()}
          </Body>
        </Card>
      ))}
      {quotes.more && (
        <Button title="More quotations" onPress={quotes.loadMore} />
      )}
    </Page>
  );
}
