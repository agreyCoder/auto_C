import { useCallback, useEffect, useState } from "react";
import { Text } from "react-native";
import {
  Badge,
  Body,
  Button,
  Card,
  Heading,
  Notice,
  Page,
  styles,
} from "../components/ui";
import { useAction } from "../lib/actions";
import { Summary } from "../lib/models";
import { money } from "../lib/money";
import { useSession } from "../lib/session";
import { rpc } from "../lib/supabase";
import { useList } from "../lib/useList";
export default function Analytics() {
  const s = useSession(),
    a = useAction(),
    { run } = a,
    [stats, setStats] = useState<Summary | null>(null);
  const earnings = useList<{
      id: string;
      gross_minor: number;
      fee_minor: number;
      net_minor: number;
      created_at: string;
    }>("business_earnings", { business_id: s.business!.id }),
    payouts = useList<{
      id: string;
      amount_minor: number;
      status: string;
      reference: string;
      created_at: string;
    }>("business_payouts", { business_id: s.business!.id });
  const reload = useCallback(async () => {
    try {
      setStats(await rpc("provider_summary", { p_business: s.business!.id }));
    } catch (e) {
      run(async () => {
        throw e;
      });
    }
  }, [s.business, run]);
  useEffect(() => {
    void Promise.resolve().then(reload);
  }, [reload]);
  return (
    <Page
      title="Analytics & earnings"
      onRefresh={() => {
        void reload();
        void earnings.refresh();
        void payouts.refresh();
      }}
    >
      <Notice message={a.message || earnings.error || payouts.error} />
      <Body>
        Month to date · Africa/Dar_es_Salaam. Only verified payments count
        toward current earnings. Refunds are shown separately.
      </Body>
      {(
        [
          "gross",
          "fees",
          "net",
          "pending_payouts",
          "paid_payouts",
          "refunds",
        ] as const
      ).map((k) => (
        <Card key={k}>
          <Body>{k.replaceAll("_", " ")}</Body>
          <Text style={styles.stat}>
            {stats?.[k] == null ? "—" : money(Number(stats[k]))}
          </Text>
        </Card>
      ))}
      <Heading>Most completed services</Heading>
      {stats?.top_services.map((x, i) => (
        <Card key={i}>
          <Heading>{x.name}</Heading>
          <Body>{x.jobs} completed bookings</Body>
        </Card>
      ))}
      <Heading>Earnings ledger</Heading>
      {earnings.data.map((e) => (
        <Card key={e.id}>
          <Body>{new Date(e.created_at).toLocaleString()}</Body>
          <Heading>{money(Number(e.net_minor))} net</Heading>
          <Body>
            {money(Number(e.gross_minor))} gross · {money(Number(e.fee_minor))}{" "}
            fee
          </Body>
        </Card>
      ))}
      {earnings.more && (
        <Button title="More earnings" onPress={earnings.loadMore} />
      )}
      <Heading>Payout history</Heading>
      {payouts.data.map((p) => (
        <Card key={p.id}>
          <Badge status={p.status} />
          <Heading>{money(Number(p.amount_minor))}</Heading>
          <Body>{p.reference}</Body>
        </Card>
      ))}
      {payouts.more && (
        <Button title="More payouts" onPress={payouts.loadMore} />
      )}
      <Body>
        Settlement is performed by the platform administrator after external
        reconciliation. The app cannot mark payments verified.
      </Body>
    </Page>
  );
}
