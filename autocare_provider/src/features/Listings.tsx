import * as Crypto from "expo-crypto";
import { useState } from "react";
import { Switch, View } from "react-native";
import {
  Badge,
  Body,
  Button,
  Card,
  Field,
  Heading,
  Notice,
  Page,
  styles,
} from "../components/ui";
import { useAction } from "../lib/actions";
import { minor, money } from "../lib/money";
import { useSession } from "../lib/session";
import { rpc } from "../lib/supabase";
import { useList } from "../lib/useList";
type Listing = {
  id: string;
  title: string;
  description: string;
  city: string;
  price_minor: number;
  status: string;
};
export default function Listings() {
  const s = useSession(),
    a = useAction(),
    { run } = a,
    [kind, setKind] = useState("car"),
    [id, setId] = useState(Crypto.randomUUID()),
    [f, setF] = useState({
      title: "",
      description: "",
      city: s.business!.city,
      price: "0",
    }),
    [published, setPublished] = useState(false),
    [requested, setRequested] = useState(s.capabilities);
  const table =
    kind === "car"
      ? "car_listings"
      : kind === "rental"
        ? "rental_vehicles"
        : "driver_offers";
  const list = useList<Listing>(table, { business_id: s.business!.id });
  const reservations = useList<{
    id: string;
    status: string;
    vehicle_id: string;
    offer_id: string;
    starts_at: string;
    ends_at: string;
  }>("rental_reservations", {});
  const drivers = useList<{ id: string; status: string; offer_id: string }>(
    "driver_requests",
    {},
  );
  return (
    <Page title="Business capabilities & listings" onRefresh={list.refresh}>
      <Notice message={a.message || list.error} />
      <Card>
        <Heading>Request additional business types</Heading>
        {[
          "garage",
          "parts",
          "dealer",
          "rental",
          "towing",
          "driver",
          "wash",
        ].map((c) => (
          <Button
            key={c}
            title={(requested.includes(c) ? "✓ " : "") + c}
            secondary={!requested.includes(c)}
            onPress={() =>
              setRequested(
                requested.includes(c)
                  ? requested.filter((x) => x !== c)
                  : [...requested, c],
              )
            }
          />
        ))}
        <Button
          title="Request administrator approval"
          disabled={a.busy || s.role !== "owner"}
          onPress={() =>
            run(
              () =>
                rpc("provider_request_capabilities", {
                  p_business: s.business!.id,
                  p_capabilities: requested,
                }),
              "Request sent for review",
            )
          }
        />
      </Card>
      <View style={styles.row}>
        {[
          ["car", "dealer"],
          ["rental", "rental"],
          ["driver", "driver"],
        ]
          .filter(([, cap]) => s.capabilities.includes(cap))
          .map(([k]) => (
            <Button
              key={k}
              title={k}
              secondary={kind !== k}
              onPress={() => {
                setKind(k);
                setId(Crypto.randomUUID());
              }}
            />
          ))}
      </View>
      {list.data.map((x) => (
        <Card key={x.id}>
          <Heading>{x.title}</Heading>
          <Badge status={x.status} />
          <Body>{money(Number(x.price_minor))}</Body>
          <Button
            title="Edit listing"
            secondary
            onPress={() => {
              setId(x.id);
              setF({
                title: x.title,
                description: x.description || "",
                city: x.city,
                price: String(Number(x.price_minor) / 100),
              });
              setPublished(x.status === "published");
            }}
          />
        </Card>
      ))}
      {list.more && <Button title="More listings" onPress={list.loadMore} />}
      <Heading>Listing details</Heading>
      {Object.entries(f).map(([k, v]) => (
        <Field
          key={k}
          label={k === "price" ? "Price / daily rate (TSh)" : k}
          value={v}
          onChange={(v) => setF({ ...f, [k]: v })}
        />
      ))}
      <Body>Publish</Body>
      <Switch value={published} onValueChange={setPublished} />
      <Button
        title="Save listing"
        disabled={a.busy || !s.can("products")}
        onPress={() =>
          run(async () => {
            await rpc("provider_save_listing", {
              p_id: id,
              p_business: s.business!.id,
              p_kind: kind,
              p_title: f.title,
              p_description: f.description,
              p_city: f.city,
              p_price: minor(f.price),
              p_publish: published,
            });
            await list.refresh();
          })
        }
      />
      <Button
        title="New listing"
        secondary
        onPress={() => {
          setId(Crypto.randomUUID());
          setF({
            title: "",
            description: "",
            city: s.business!.city,
            price: "0",
          });
        }}
      />
      <Heading>Rental / driver requests</Heading>
      {(kind === "rental"
        ? reservations.data
        : kind === "driver"
          ? drivers.data
          : []
      )
        .filter((x) =>
          list.data.some(
            (l) => l.id === ("vehicle_id" in x ? x.vehicle_id : x.offer_id),
          ),
        )
        .map((x) => (
          <Card key={x.id}>
            <Badge status={x.status} />
            <Body>{x.id}</Body>
            {(x.status === "requested"
              ? ["accepted", "cancelled"]
              : x.status === "accepted"
                ? ["completed", "cancelled"]
                : []
            ).map((status) => (
              <Button
                key={status}
                title={status}
                disabled={a.busy}
                onPress={() =>
                  run(async () => {
                    await rpc("provider_market_action", {
                      p_target: x.id,
                      p_kind: kind,
                      p_status: status,
                    });
                    await reservations.refresh();
                    await drivers.refresh();
                  })
                }
              />
            ))}
          </Card>
        ))}
    </Page>
  );
}
