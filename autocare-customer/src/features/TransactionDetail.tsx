import React, { useState, useEffect } from "react";
import { Text, View } from "react-native";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import * as Linking from "expo-linking";
import { useStateStore } from "../lib/state";
import { useRpc, useAction, contact, customerRequest } from "../lib/customer";
import { rpc, db } from "../lib/backend";
import { useData } from "../lib/useData";
import { d, Screen, Primary, Section, Empty } from "../components/design";
import { Busy, Field, Notice } from "../components/ui";
import { PrivatePhoto } from "../components/PhotoUpload";
import { sh } from "../screens/CustomerDesign";
export default function TransactionDetail() {
  const { id, kind = "booking" } = useLocalSearchParams<{
    id: string;
    kind: string;
  }>();
  const { session, ready, language } = useStateStore();
  const detail = useRpc(
    "ac_customer_detail",
    { p_kind: kind, p_id: id },
    !!id && !!session,
  );
  const media = useData(
    "ac_customer_media",
    { scope: kind, target_id: id },
    "created_at",
    ["booking", "emergency"].includes(kind),
  );
  const payments = useData(
    "payments",
    { [kind === "order" ? "order_id" : "booking_id"]: id },
    "created_at",
    ["booking", "order"].includes(kind),
  );
  const reviews = useData(
    "reviews",
    { booking_id: id },
    "created_at",
    kind === "booking",
  );
  const reloadDetail = detail.reload;
  const jobId = detail.data?.job?.id;
  useEffect(() => {
    if (!session || !id) return;
    const table = {
      booking: "bookings",
      order: "orders",
      emergency: "emergency_requests",
      quote: "quotations",
    }[kind];
    if (!table) return;
    const channel = db
      .channel(`customer-detail-${kind}-${id}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table, filter: `id=eq.${id}` },
        () => void reloadDetail(),
      );
    if (kind === "booking")
      channel.on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "booking_reschedule_proposals",
          filter: `booking_id=eq.${id}`,
        },
        () => void reloadDetail(),
      );
    if (kind === "quote")
      channel.on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "quotation_items",
          filter: `quotation_id=eq.${id}`,
        },
        () => void reloadDetail(),
      );
    if (kind === "order")
      channel.on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "provider_order_fulfillments",
          filter: `order_id=eq.${id}`,
        },
        () => void reloadDetail(),
      );
    if (kind === "emergency" && jobId)
      channel.on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "location_updates",
          filter: `job_id=eq.${jobId}`,
        },
        () => void reloadDetail(),
      );
    channel.subscribe();
    return () => {
      void db.removeChannel(channel);
    };
  }, [id, kind, session, jobId, reloadDetail]);
  const [rating, setRating] = useState("5"),
    [review, setReview] = useState("");
  const { busy, notice, run } = useAction();
  if (!ready) return <Busy />;
  if (!session) return <Redirect href="/" />;
  const data = detail.data,
    r = data?.record;
  async function perform(
    fn: () => Promise<unknown>,
    message = "Updated successfully",
  ) {
    await run(async () => {
      await fn();
      await detail.reload();
    }, message);
  }
  const label = (x: string) => x.replaceAll("_", " ");
  return (
    <Screen title="Transaction Details">
      <Notice text={notice || detail.error} />
      {detail.loading ? (
        <Busy />
      ) : r ? (
        <>
          <View style={d.card}>
            <Text style={d.bold}>
              {data?.service?.name ?? data?.provider?.name ?? label(kind)}
            </Text>
            <Text style={{ fontSize: 23, fontWeight: "700" }}>
              {label(r.status)}
            </Text>
            <Text style={d.small}>Reference {r.id}</Text>
            <Text style={d.small}>
              {new Date(r.requested_at ?? r.created_at).toLocaleString(
                language === "sw" ? "sw-TZ" : "en-TZ",
              )}
            </Text>
            {r.note && <Text style={d.small}>{r.note}</Text>}
            {kind === "emergency" && (
              <>
                <Text style={d.small}>{r.location_text}</Text>
                <Text style={d.small}>
                  {data?.worker
                    ? `Assigned technician: ${data.worker.name}`
                    : "Waiting for provider assignment. Help is not yet dispatched."}
                </Text>
                {data?.location && (
                  <Text style={d.small}>
                    Last reported worker location: {data.location.latitude},{" "}
                    {data.location.longitude}
                    {"\n"}Updated{" "}
                    {new Date(data.location.updated_at).toLocaleString()} — no
                    ETA is calculated.
                  </Text>
                )}
                {data?.worker?.phone && (
                  <Primary
                    title="Call technician"
                    onPress={() =>
                      void run(
                        () => Linking.openURL("tel:" + data.worker.phone),
                        "",
                      )
                    }
                  />
                )}
              </>
            )}
            {r.agreed_minor != null && (
              <Text style={d.bold}>Agreed price {sh(r.agreed_minor)}</Text>
            )}
          </View>
          {kind === "order" && (
            <>
              <Section title="Order Items" />
              {data?.items?.map((i: any) => (
                <View style={d.card} key={i.id}>
                  <Text style={d.bold}>{i.name}</Text>
                  <Text style={d.small}>
                    {i.quantity} × {sh(i.unit_price_minor)}
                  </Text>
                </View>
              ))}
              <View style={d.card}>
                <Text style={d.small}>Subtotal {sh(r.subtotal_minor)}</Text>
                <Text style={d.small}>
                  Delivery {sh(r.delivery_minor)}
                  {r.status === "requested" && r.delivery_method === "delivery"
                    ? " (awaiting supplier confirmation)"
                    : ""}
                </Text>
                <Text style={d.bold}>Total {sh(r.total_minor)}</Text>
                <Text style={d.small}>Payment: {r.payment_status}</Text>
              </View>
              {data?.fulfillments?.map((f: any) => (
                <View style={d.card} key={f.business_id}>
                  <Text style={d.small}>
                    Supplier {f.business_id.slice(0, 8)} · {label(f.status)}
                  </Text>
                  <Primary
                    title="Message supplier"
                    onPress={() =>
                      perform(async () => {
                        const conversation = await contact(
                          f.business_id,
                          "order",
                          r.id,
                        );
                        router.push({
                          pathname: "/chat",
                          params: { id: conversation },
                        });
                      }, "")
                    }
                  />
                </View>
              ))}
            </>
          )}
          {kind === "quote" && (
            <>
              <Section title="Quotation Line Items" />
              {data?.items?.map((i: any) => (
                <View style={d.card} key={i.id}>
                  <Text style={d.bold}>{i.description}</Text>
                  <Text style={d.small}>
                    {i.quantity} × {sh(i.unit_price_minor)}
                  </Text>
                </View>
              ))}
              <Text style={d.bold}>Total {sh(r.total_minor)}</Text>
              <Text style={d.small}>
                Valid until {new Date(r.valid_until).toLocaleString()}
              </Text>
              <Text style={d.small}>
                This price is agreed only after you explicitly accept it.
              </Text>
              {r.status === "sent" &&
                ["Accept", "Decline"].map((x) => (
                  <Primary
                    key={x}
                    title={x}
                    disabled={busy}
                    onPress={() =>
                      perform(
                        () =>
                          rpc("ac_customer_decide_quote", {
                            p_id: id,
                            p_revision: data?.revision,
                            p_accept: x === "Accept",
                          }),
                        "Quotation decision saved",
                      )
                    }
                  />
                ))}
            </>
          )}
          {kind === "booking" && (
            <>
              {data?.proposals
                ?.filter((p: any) => p.status === "pending")
                .map((p: any) => (
                  <View style={d.card} key={p.id}>
                    <Text style={d.bold}>Proposed reschedule</Text>
                    <Text style={d.small}>
                      {new Date(p.proposed_at).toLocaleString()} · {p.reason}
                    </Text>
                    {["Accept", "Decline"].map((x) => (
                      <Primary
                        key={x}
                        title={x}
                        disabled={busy}
                        onPress={() =>
                          perform(() =>
                            rpc("customer_decide_reschedule", {
                              p_proposal: p.id,
                              p_accept: x === "Accept",
                            }),
                          )
                        }
                      />
                    ))}
                  </View>
                ))}
              {r.status === "completion_pending" && (
                <Primary
                  title="Confirm completed work"
                  disabled={busy}
                  onPress={() =>
                    perform(() =>
                      rpc("customer_confirm_booking", { p_booking: id }),
                    )
                  }
                />
              )}
              <Primary
                title="Request quotation"
                disabled={busy}
                onPress={() =>
                  perform(async () => {
                    await customerRequest(session.user.id, "quote", {
                      business_id: r.business_id,
                      vehicle_id: r.vehicle_id,
                      note: `Booking ${r.id}: ${r.note}`,
                    });
                  }, "Quotation requested. Open Quotes to review the provider response.")
                }
              />
              {r.status === "completed" && !reviews.data.length && (
                <View style={d.card}>
                  <Field
                    label="Rating 1–5"
                    value={rating}
                    onChange={setRating}
                    keyboard="numeric"
                  />
                  <Field
                    label="Your review"
                    value={review}
                    onChange={setReview}
                  />
                  <Primary
                    title="Submit review"
                    disabled={busy}
                    onPress={() =>
                      perform(async () => {
                        await rpc("submit_review", {
                          p_booking: id,
                          p_rating: Number(rating),
                          p_body: review,
                        });
                        await reviews.reload();
                      })
                    }
                  />
                </View>
              )}
              {["requested", "accepted", "rescheduled"].includes(r.status) && (
                <Primary
                  title="Cancel booking"
                  disabled={busy}
                  onPress={() =>
                    perform(() => rpc("cancel_booking", { p_booking: id }))
                  }
                />
              )}
            </>
          )}
          {kind === "emergency" &&
            ["requested", "accepted"].includes(r.status) && (
              <Primary
                title="Cancel request"
                disabled={busy}
                onPress={() =>
                  perform(() => rpc("cancel_emergency", { p_request: id }))
                }
              />
            )}
          {["booking", "order"].includes(kind) && (
            <>
              <Section title="Payment Status" />
              {payments.data.map((p) => (
                <Text style={d.small} key={p.id}>
                  {sh(p.amount_minor)} · {p.status} ·{" "}
                  {new Date(p.created_at).toLocaleString()}
                </Text>
              ))}
              {!payments.data.length && (
                <Text style={d.small}>No verified payment recorded.</Text>
              )}
              {((kind === "booking" && r.status === "completed") ||
                (kind === "order" &&
                  ["ready", "completed"].includes(r.status))) && (
                <Primary
                  title="Payment"
                  onPress={() =>
                    router.push({ pathname: "/payment", params: { id, kind } })
                  }
                />
              )}
            </>
          )}
          {(data?.provider?.id ?? r.business_id) && (
            <Primary
              title="Message provider"
              onPress={() =>
                perform(async () => {
                  const c = await contact(
                    data?.provider?.id ?? r.business_id,
                    kind === "emergency" ? undefined : kind,
                    kind === "emergency" ? undefined : id,
                  );
                  router.push({ pathname: "/chat", params: { id: c } });
                }, "")
              }
            />
          )}
          {media.data.map((m) => (
            <PrivatePhoto key={m.id} path={m.object_path} />
          ))}
          <Section title="Status History" />
          {data?.events?.map((e: any) => (
            <View style={[d.row, { paddingVertical: 9 }]} key={e.id}>
              <Text style={{ color: "#FF6900" }}>●</Text>
              <View>
                <Text style={d.bold}>{label(e.status)}</Text>
                <Text style={d.small}>
                  {new Date(e.created_at).toLocaleString()} {e.reason}
                </Text>
              </View>
            </View>
          ))}
          {!data?.events?.length && (
            <Empty text="No additional status events yet." />
          )}
        </>
      ) : null}
      <Primary title="Refresh" onPress={() => void detail.reload()} />
    </Screen>
  );
}
