import React, { useState, useEffect } from "react";
import { router, useLocalSearchParams } from "expo-router";
import {
  Page,
  Card,
  Heading,
  Body,
  SectionRow,
  IconTile,
  Button,
  Notice,
  Busy,
} from "../../components/ui";
import { useSession } from "../../lib/session";
import { useList } from "../../lib/useList";
import { Offer } from "../../lib/models";
import { rpc } from "../../lib/supabase";
import { money } from "../../lib/money";
export default function OfferScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useSession();
  const offers = useList<Offer>("job_offers", { id });
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const offer = offers.data[0];
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  async function respond(accept: boolean) {
    setBusy(true);
    try {
      if (accept) {
        const job = await rpc<string>("accept_job_offer", { p_offer: id });
        router.replace({ pathname: "/job/[id]", params: { id: job } });
      } else {
        await rpc("decline_job_offer", { p_offer: id });
        router.back();
      }
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Page title="Incoming Job">
      <Notice message={message || offers.error} />
      {offers.loading ? (
        <Busy />
      ) : (
        offer && (
          <Card>
            <Notice
              message={
                new Date(offer.deadline).getTime() > now
                  ? `Request expires in ${Math.max(0, Math.ceil((new Date(offer.deadline).getTime() - now) / 1000))} seconds`
                  : "This request has expired"
              }
            />
            <IconTile name="car-sport" size={32} />
            <Heading>{offer.title}</Heading>
            <SectionRow icon="car-outline" title={offer.vehicle_summary} />
            <SectionRow
              icon="location-outline"
              title={offer.approx_location}
              detail="Approximate location"
            />
            <Heading>{money(offer.proposed_minor)}</Heading>
            <Body>
              {t("deadline")} {new Date(offer.deadline).toLocaleString()}
            </Body>
            <Button
              title={t("accept")}
              disabled={
                busy ||
                offer.status !== "offered" ||
                new Date(offer.deadline).getTime() <= now
              }
              onPress={() => respond(true)}
            />
            <Button
              title={t("decline")}
              secondary
              disabled={busy}
              onPress={() => respond(false)}
            />
          </Card>
        )
      )}
    </Page>
  );
}
