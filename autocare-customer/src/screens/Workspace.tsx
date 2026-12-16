import { contact, customerRequest, signOutCustomer } from "../lib/customer";
import React, { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { randomUUID } from "expo-crypto";
import {
  Page,
  Card,
  Heading,
  Body,
  Field,
  Button,
  Notice,
  Busy,
  s,
} from "../components/ui";
import { useStateStore } from "../lib/state";
import {
  db,
  insert,
  update,
  rpc,
  money,
  future,
  date,
  Row,
} from "../lib/backend";
import { useData } from "../lib/useData";
import EmergencyLocationPicker, {
  type MapCoordinates,
} from "../components/EmergencyLocationPicker";
import DateTimePickerField from "../components/DateTimePickerField";
export default function Workspace({ kind }: { kind: string }) {
  const { session, ready, cart, add, quantity, clear } = useStateStore();
  const uid = session?.user.id;
  const params = useLocalSearchParams<{ id: string }>();
  const [values, setValues] = useState<Record<string, string>>(() => ({
    time: future(),
    start: future(),
    end: new Date(Date.now() + 172800000).toISOString(),
    year: "2020",
    mileage: "0",
    delivery: "collection",
    type: "Breakdown",
    rating: "5",
  }));
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<Row | null>(null);
  const [vehicle, setVehicle] = useState("");
  const [emergencyLocation, setEmergencyLocation] =
    useState<MapCoordinates | null>(null);
  const [mode, setMode] = useState("bookings");
  const key = useRef(randomUUID());
  const actionLock = useRef(false);
  const tables: Record<string, string> = {
    vehicles: "customer_vehicles",
    services: "services",
    parts: "products",
    activity: mode,
    messages: "conversations",
    chat: "messages",
    quotes: "quotations",
    notifications: "notifications",
    profile: "profiles",
    cars: "car_listings",
    rentals: "rental_vehicles",
    drivers: "driver_offers",
    emergency: "emergency_requests",
    history: "vehicle_service_records",
    maintenance: "maintenance_schedules",
    favorites: "favorites",
  };
  const table = tables[kind] || "customer_vehicles";
  const filters: Record<string, unknown> =
    kind === "rentals"
      ? { __search: search, __start: values.start, __end: values.end }
      : ["cars", "drivers"].includes(kind)
        ? { status: "published", __search: search }
        : ["activity", "quotes", "favorites", "messages"].includes(kind)
          ? { customer_id: uid }
          : kind === "vehicles"
            ? { owner_id: uid, archived: false }
            : kind === "profile"
              ? { id: uid }
              : kind === "notifications"
                ? {
                    recipient_id: uid || "00000000-0000-0000-0000-000000000000",
                  }
                : kind === "chat"
                  ? { conversation_id: params.id }
                  : ["history", "maintenance"].includes(kind)
                    ? { vehicle_id: params.id }
                    : {};
  const list = useData(
    table,
    filters,
    kind === "maintenance"
      ? "due_at"
      : kind === "favorites"
        ? ""
        : kind === "messages"
          ? "updated_at"
          : "created_at",
  );
  const vehicles = useData("customer_vehicles", {
    owner_id: uid,
    archived: false,
  });
  useEffect(() => {
    if (kind !== "vehicles" || !params.id) return;
    let active = true;
    db.from("customer_vehicles")
      .select("*")
      .eq("id", params.id)
      .single()
      .then(({ data: v, error }) => {
        if (!active) return;
        if (error) {
          setNote(error.message);
          return;
        }
        if (v) {
          setSelected(v);
          setValues((x) => ({
            ...x,
            make: v.make,
            model: v.model,
            year: String(v.year),
            registration: v.registration,
            vin: v.vin || "",
            mileage: String(v.mileage_km),
          }));
        }
      });
    return () => {
      active = false;
    };
  }, [kind, params.id]);
  const reloadMessages = list.reload;
  useEffect(() => {
    if (kind !== "chat" || !params.id) return;
    const channel = db
      .channel("chat-" + params.id)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "messages",
          filter: "conversation_id=eq." + params.id,
        },
        () => {
          void reloadMessages();
        },
      )
      .subscribe();
    return () => {
      void db.removeChannel(channel);
    };
  }, [kind, params.id, reloadMessages]);
  const reloadNotifications = list.reload;
  useEffect(() => {
    if (kind !== "notifications" || !uid) return;
    const channel = db
      .channel(`notifications-screen-${uid}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "notifications",
          filter: `recipient_id=eq.${uid}`,
        },
        () => {
          void reloadNotifications();
        },
      )
      .subscribe();
    return () => {
      void db.removeChannel(channel);
    };
  }, [kind, uid, reloadNotifications]);
  if (!ready) return <Busy />;
  if (!session) return <Redirect href="/" />;
  const val = (name: string) =>
    values[name] ??
    (kind === "profile"
      ? list.data[0]?.[name === "name" ? "full_name" : name] || ""
      : "");
  const field = (
    name: string,
    label: string,
    keyboard: "default" | "numeric" = "default",
  ) => (
    <Field
      key={name}
      label={label}
      value={val(name)}
      onChange={(v) => setValues((old) => ({ ...old, [name]: v }))}
      keyboard={keyboard}
    />
  );
  async function action(
    fn: () => Promise<unknown>,
    success = "Saved successfully",
  ) {
    if (actionLock.current) return;
    actionLock.current = true;
    setBusy(true);
    setNote("");
    try {
      await fn();
      setNote(success);
      await list.reload();
    } catch (e) {
      setNote((e as Error).message);
    } finally {
      actionLock.current = false;
      setBusy(false);
    }
  }
  function chooseVehicle() {
    return (
      <Card>
        <Heading>Select your vehicle</Heading>
        {vehicles.data.map((v) => (
          <Button
            key={v.id}
            secondary
            title={`${vehicle === v.id ? "✓ " : ""}${v.make} ${v.model} · ${v.registration}`}
            onPress={() => setVehicle(v.id)}
          />
        ))}
        {vehicles.data.length === 0 && (
          <Button
            title="Add a vehicle first"
            onPress={() => router.push("/vehicles")}
          />
        )}
      </Card>
    );
  }
  function favorite(item: Row) {
    const type =
      kind === "parts" ? "product" : kind === "cars" ? "car" : "rental";
    void action(async () => {
      const { error } = await db
        .from("favorites")
        .upsert(
          { customer_id: uid, kind: type, target_id: item.id },
          { onConflict: "customer_id,kind,target_id", ignoreDuplicates: true },
        );
      if (error) throw error;
    }, "Added to favorites");
  }
  let content: React.ReactNode;
  if (kind === "vehicles")
    content = (
      <>
        <Card>
          <Heading>{selected ? "Edit vehicle" : "Add your vehicle"}</Heading>
          {field("make", "Make")}
          {field("model", "Model")}
          {field("year", "Year", "numeric")}
          {field("registration", "Registration")}
          {field("vin", "VIN (optional)")}
          {field("mileage", "Mileage (km)", "numeric")}
          <Button
            title="Save vehicle"
            disabled={busy}
            onPress={() =>
              action(async () => {
                if (
                  !val("make").trim() ||
                  !val("model").trim() ||
                  !val("registration").trim()
                )
                  throw new Error("Make, model and registration are required");
                const payload = {
                  owner_id: uid,
                  make: val("make").trim(),
                  model: val("model").trim(),
                  year: Number(val("year")),
                  registration: val("registration").trim(),
                  vin: val("vin") || null,
                  mileage_km: Number(val("mileage")),
                };
                if (selected)
                  await update("customer_vehicles", selected.id, payload);
                else await insert("customer_vehicles", payload);
                setSelected(null);
              })
            }
          />
        </Card>
        {list.data.map((v) => (
          <Card key={v.id}>
            <Heading>
              {v.make} {v.model}
            </Heading>
            <Body>
              {v.registration} · {v.year} · {v.mileage_km} km
            </Body>
            <Button
              title="Edit"
              secondary
              onPress={() => {
                setSelected(v);
                setValues((x) => ({
                  ...x,
                  make: v.make,
                  model: v.model,
                  year: String(v.year),
                  registration: v.registration,
                  vin: v.vin || "",
                  mileage: String(v.mileage_km),
                }));
              }}
            />
            <Button
              title="Service history"
              secondary
              onPress={() =>
                router.push({ pathname: "/history", params: { id: v.id } })
              }
            />
            <Button
              title="Maintenance"
              secondary
              onPress={() =>
                router.push({ pathname: "/maintenance", params: { id: v.id } })
              }
            />
            <Button
              title="Archive vehicle"
              secondary
              onPress={() =>
                action(() =>
                  update("customer_vehicles", v.id, { archived: true }),
                )
              }
            />
          </Card>
        ))}
      </>
    );
  else if (kind === "services")
    content = (
      <>
        {selected ? (
          <>
            <Card>
              <Heading>{selected.name}</Heading>
              <Body>
                {selected.description} · from {money(selected.base_price_minor)}
              </Body>
              <DateTimePickerField
                label="Appointment"
                value={val("time")}
                onChange={(time) =>
                  setValues((values) => ({ ...values, time }))
                }
              />
              {field("details", "Describe your request")}
              <Button
                title="Send booking request"
                disabled={busy}
                onPress={() =>
                  action(async () => {
                    if (!vehicle) throw new Error("Select a vehicle");
                    await rpc("request_booking", {
                      p_vehicle: vehicle,
                      p_service: selected.id,
                      p_time: date(val("time")),
                      p_note: val("details"),
                      p_request_key: key.current,
                    });
                    key.current = randomUUID();
                    setSelected(null);
                  }, "Booking requested. Track it in My activity.")
                }
              />
              <Button
                title="Request quotation"
                secondary
                disabled={busy}
                onPress={() =>
                  action(async () => {
                    if (!vehicle) throw new Error("Select a vehicle");
                    await insert("quotation_requests", {
                      customer_id: uid,
                      business_id: selected.business_id,
                      vehicle_id: vehicle,
                      note: val("details"),
                    });
                  }, "Quotation requested")
                }
              />
              <Button
                title="Message provider"
                secondary
                onPress={() =>
                  action(async () => {
                    const id = await rpc("get_or_create_conversation", {
                      p_business: selected.business_id,
                    });
                    router.push({ pathname: "/chat", params: { id } });
                  })
                }
              />
              <Button
                title="Back to services"
                secondary
                onPress={() => setSelected(null)}
              />
            </Card>
            {chooseVehicle()}
          </>
        ) : (
          list.data
            .filter((x) => x.name.toLowerCase().includes(search.toLowerCase()))
            .map((v) => (
              <Card key={v.id}>
                <Heading>{v.name}</Heading>
                <Body>{v.description}</Body>
                <Heading>{money(v.base_price_minor)}</Heading>
                <Button title="View and book" onPress={() => setSelected(v)} />
              </Card>
            ))
        )}
      </>
    );
  else if (kind === "parts")
    content = list.data
      .filter((x) => x.name.toLowerCase().includes(search.toLowerCase()))
      .map((v) => (
        <Card key={v.id}>
          <Heading>{v.name}</Heading>
          <Body>
            {v.brand} · {v.part_number}
            {v.description}
          </Body>
          <Heading>{money(v.price_minor)}</Heading>
          <Body>
            {v.stock_quantity} available · Ask the supplier to confirm vehicle
            compatibility.
          </Body>
          <Button
            title="Add to cart"
            disabled={!v.stock_quantity}
            onPress={() => {
              add(v);
              setNote("Added to cart");
            }}
          />
          <Button title="Save favorite" secondary onPress={() => favorite(v)} />
          <Button
            title="View cart"
            secondary
            onPress={() => router.push("/cart")}
          />
        </Card>
      ));
  else if (kind === "cart")
    content = (
      <>
        {cart.map((x) => (
          <Card key={x.product.id}>
            <Heading>{x.product.name}</Heading>
            <Body>
              {money(x.product.price_minor)} × {x.quantity}
            </Body>
            <View style={s.row}>
              <Button
                title="−"
                secondary
                onPress={() => quantity(x.product.id, x.quantity - 1)}
              />
              <Button
                title="+"
                secondary
                onPress={() => quantity(x.product.id, x.quantity + 1)}
              />
            </View>
          </Card>
        ))}
        <Card>
          <Heading>
            Subtotal{" "}
            {money(
              cart.reduce((n, x) => n + x.product.price_minor * x.quantity, 0),
            )}
          </Heading>
          <Button
            title={`Method: ${val("delivery")}`}
            secondary
            onPress={() =>
              setValues((v) => ({
                ...v,
                delivery:
                  v.delivery === "collection" ? "delivery" : "collection",
              }))
            }
          />
          {val("delivery") === "delivery" &&
            field("address", "Delivery address")}
          <Body>
            Delivery fees require supplier confirmation. Payment remains pending
            until verified by your provider.
          </Body>
          <Button
            title="Place order"
            disabled={busy || !cart.length}
            onPress={() =>
              action(async () => {
                await rpc("place_order", {
                  p_items: cart.map((x) => ({
                    product_id: x.product.id,
                    quantity: x.quantity,
                  })),
                  p_delivery: val("delivery"),
                  p_address: val("address"),
                  p_request_key: key.current,
                });
                key.current = randomUUID();
                clear();
              }, "Order placed. Track it in My activity.")
            }
          />
        </Card>
      </>
    );
  else if (kind === "emergency")
    content = (
      <>
        {chooseVehicle()}
        <Card>
          <Heading>Request roadside help</Heading>
          <Body>
            For immediate danger or injury, contact local emergency services.
          </Body>
          {[
            "Flat Tyre",
            "Dead Battery",
            "Fuel Delivery",
            "Breakdown",
            "Accident",
            "Lockout",
            "Towing",
          ].map((t) => (
            <Button
              key={t}
              title={`${val("type") === t ? "✓ " : ""}${t}`}
              secondary
              onPress={() => setValues((v) => ({ ...v, type: t }))}
            />
          ))}
          <EmergencyLocationPicker
            onPick={(coordinates) => {
              setEmergencyLocation(coordinates);
              setValues((old) => ({
                ...old,
                location: `${coordinates.latitude.toFixed(5)}, ${coordinates.longitude.toFixed(5)}`,
              }));
            }}
          />
          {field("location", "Your location / landmark")}
          {field("details", "Additional details")}
          <Button
            title="Request help"
            disabled={busy}
            onPress={() =>
              action(async () => {
                if (!vehicle || !val("location").trim())
                  throw new Error("Select a vehicle and enter your location");
                await insert("emergency_requests", {
                  customer_id: uid,
                  vehicle_id: vehicle,
                  type: val("type"),
                  location_text: val("location"),
                  note: val("details"),
                  latitude: emergencyLocation?.latitude ?? null,
                  longitude: emergencyLocation?.longitude ?? null,
                });
              }, "Help requested. Waiting for provider assignment.")
            }
          />
        </Card>
        {list.data.map((v) => (
          <Card key={v.id}>
            <Heading>{v.type}</Heading>
            <Body>
              {v.location_text} · {v.status}
            </Body>
            {["requested", "accepted"].includes(v.status) && (
              <Button
                title="Cancel request"
                secondary
                onPress={() =>
                  action(() => rpc("cancel_emergency", { p_request: v.id }))
                }
              />
            )}
          </Card>
        ))}
      </>
    );
  else if (kind === "activity")
    content = (
      <>
        <View style={s.row}>
          {["bookings", "orders", "rental_reservations", "driver_requests"].map(
            (t) => (
              <Button
                key={t}
                title={t.replaceAll("_", " ")}
                secondary
                onPress={() => setMode(t)}
              />
            ),
          )}
        </View>
        {list.data.map((v) => (
          <Card key={v.id}>
            <Heading>{v.status.replaceAll("_", " ")}</Heading>
            <Body>
              Ref {v.id.slice(0, 8)}
              {v.requested_at || v.created_at}
              {v.total_minor != null
                ? "\n" + money(v.total_minor) + " · Payment " + v.payment_status
                : ""}
            </Body>
            {["bookings", "orders"].includes(mode) && (
              <Button
                title="View details and history"
                onPress={() =>
                  router.push({
                    pathname: "/transaction",
                    params: {
                      id: v.id,
                      kind: mode === "bookings" ? "booking" : "order",
                    },
                  })
                }
              />
            )}
            {mode === "bookings" &&
              ["requested", "accepted", "rescheduled"].includes(v.status) && (
                <Button
                  title="Cancel booking"
                  secondary
                  onPress={() =>
                    action(() => rpc("cancel_booking", { p_booking: v.id }))
                  }
                />
              )}
            {mode === "bookings" && v.status === "completed" && (
              <>
                <Field
                  label="Rating 1–5"
                  value={val("rating")}
                  onChange={(n) => setValues((x) => ({ ...x, rating: n }))}
                  keyboard="numeric"
                />
                {field("review", "Your review")}
                <Button
                  title="Submit review"
                  secondary
                  onPress={() =>
                    action(() =>
                      rpc("submit_review", {
                        p_booking: v.id,
                        p_rating: Number(val("rating")),
                        p_body: val("review"),
                      }),
                    )
                  }
                />
              </>
            )}
          </Card>
        ))}
      </>
    );
  else if (kind === "messages")
    content = list.data.map((v) => (
      <Card key={v.id}>
        <Heading>Provider conversation</Heading>
        <Body>Updated {new Date(v.updated_at).toLocaleString()}</Body>
        <Button
          title="Open conversation"
          onPress={() =>
            router.push({ pathname: "/chat", params: { id: v.id } })
          }
        />
      </Card>
    ));
  else if (kind === "chat")
    content = (
      <>
        {[...list.data].reverse().map((v) => (
          <Card key={v.id}>
            <Heading>{v.sender_id === uid ? "You" : "Provider"}</Heading>
            <Body>{v.body}</Body>
            <Body>{new Date(v.created_at).toLocaleString()}</Body>
          </Card>
        ))}
        <Card>
          {field("message", "Message")}
          <Button
            title="Send"
            disabled={busy || !val("message").trim()}
            onPress={() =>
              action(async () => {
                await insert("messages", {
                  conversation_id: params.id,
                  sender_id: uid,
                  body: val("message").trim(),
                });
                setValues((v) => ({ ...v, message: "" }));
              }, "Message sent")
            }
          />
        </Card>
      </>
    );
  else if (kind === "quotes")
    content = list.data.map((v) => (
      <Card key={v.id}>
        <Heading>{money(v.total_minor)}</Heading>
        <Body>
          {v.status} · Valid until {new Date(v.valid_until).toLocaleString()}
        </Body>
        <Button
          title="Review line items and price"
          onPress={() =>
            router.push({
              pathname: "/transaction",
              params: { id: v.id, kind: "quote" },
            })
          }
        />
      </Card>
    ));
  else if (kind === "notifications")
    content = list.data.map((v) => (
      <Card key={v.id}>
        <Heading>
          {v.read_at ? "" : "● "}
          {v.title}
        </Heading>
        <Body>{v.body}</Body>
        {!v.read_at && (
          <Button
            title="Mark read"
            secondary
            onPress={() =>
              action(() =>
                update("notifications", v.id, {
                  read_at: new Date().toISOString(),
                }),
              )
            }
          />
        )}
      </Card>
    ));
  else if (kind === "profile")
    content = (
      <Card>
        {field("name", "Full name")}
        {field("phone", "Phone")}
        <Button
          title="Save profile"
          disabled={busy}
          onPress={() =>
            action(() =>
              update("profiles", uid!, {
                full_name: val("name"),
                phone: val("phone"),
              }),
            )
          }
        />
        <Button
          title="Favorites"
          secondary
          onPress={() => router.push("/favorites")}
        />
        <Button
          title="Settings"
          secondary
          onPress={() => router.push("/settings")}
        />
        <Button
          title="Sign out"
          secondary
          onPress={() => action(() => signOutCustomer())}
        />
      </Card>
    );
  else if (["cars", "rentals", "drivers"].includes(kind))
    content = (
      <>
        {kind === "rentals" && !selected && (
          <Card>
            <Heading>Search rental dates</Heading>
            <DateTimePickerField
              compact
              label="Start"
              value={val("start")}
              onChange={(start) => setValues((v) => ({ ...v, start }))}
            />
            <DateTimePickerField
              compact
              label="End"
              value={val("end")}
              onChange={(end) => setValues((v) => ({ ...v, end }))}
            />
            <Body>
              Dates are checked against confirmed reservations. Your request
              still needs provider confirmation.
            </Body>
          </Card>
        )}
        {selected ? (
          <Card>
            <Heading>{selected.title}</Heading>
            <Body>
              {selected.description} · {selected.city} ·{" "}
              {money(selected.price_minor || 0)}
            </Body>
            <Button
              title="Contact provider"
              secondary
              onPress={() =>
                action(async () => {
                  const id = await contact(selected.business_id);
                  router.push({ pathname: "/chat", params: { id } });
                })
              }
            />
            {field("details", "Notes")}
            {kind === "drivers" && (
              <Button
                title={`Trip type: ${val("trip_type") || "one_way"}`}
                secondary
                onPress={() =>
                  setValues((v) => ({
                    ...v,
                    trip_type:
                      v.trip_type === "return"
                        ? "hourly"
                        : v.trip_type === "hourly"
                          ? "one_way"
                          : "return",
                  }))
                }
              />
            )}
            {kind === "rentals" && (
              <>
                <DateTimePickerField
                  compact
                  label="Start"
                  value={val("start")}
                  onChange={(start) => setValues((v) => ({ ...v, start }))}
                />
                <DateTimePickerField
                  compact
                  label="End"
                  value={val("end")}
                  onChange={(end) => setValues((v) => ({ ...v, end }))}
                />
              </>
            )}
            {kind === "drivers" && (
              <>
                {field("pickup", "Pickup")}
                {field("destination", "Destination")}
                <DateTimePickerField
                  label="Trip"
                  value={val("time")}
                  onChange={(time) =>
                    setValues((values) => ({ ...values, time }))
                  }
                />
              </>
            )}
            <Button
              title="Send request"
              disabled={busy}
              onPress={() =>
                action(async () => {
                  if (kind === "rentals")
                    await customerRequest(uid!, "rental", {
                      vehicle_id: selected!.id,
                      starts_at: date(val("start")),
                      ends_at: date(val("end")),
                    });
                  else if (kind === "drivers")
                    await customerRequest(uid!, "driver", {
                      offer_id: selected!.id,
                      pickup: val("pickup"),
                      destination: val("destination"),
                      requested_at: date(val("time")),
                      trip_type: val("trip_type") || "one_way",
                    });
                  else
                    await customerRequest(uid!, "inquiry", {
                      listing_id: selected!.id,
                      note: val("details"),
                    });
                  setSelected(null);
                }, "Request sent. Availability requires provider confirmation.")
              }
            />
            <Button title="Back" secondary onPress={() => setSelected(null)} />
          </Card>
        ) : (
          list.data
            .filter((x) =>
              `${x.title} ${x.city ?? ""} ${x.description ?? ""}`
                .toLowerCase()
                .includes(search.toLowerCase()),
            )
            .map((v) => (
              <Card key={v.id}>
                <Heading>{v.title}</Heading>
                <Body>
                  {v.city} · {v.description}
                </Body>
                <Heading>
                  {money(v.price_minor || 0)}
                  {kind === "rentals" ? " / day" : ""}
                </Heading>
                {kind === "rentals" && (
                  <Body>
                    {v.is_reserved
                      ? "Reserved for the selected dates"
                      : "No confirmed overlap — provider confirmation required"}
                  </Body>
                )}
                <Button
                  disabled={kind === "rentals" && v.is_reserved}
                  title={
                    kind === "cars"
                      ? "Enquire"
                      : kind === "rentals"
                        ? "Request rental"
                        : "Request driver"
                  }
                  onPress={() => setSelected(v)}
                />
                {kind !== "drivers" && (
                  <Button
                    title="Save favorite"
                    secondary
                    onPress={() => favorite(v)}
                  />
                )}
              </Card>
            ))
        )}
      </>
    );
  else if (kind === "favorites")
    content = list.data.map((v) => (
      <Card key={v.target_id}>
        <Heading>{v.kind}</Heading>
        <Button
          title="Open saved item"
          onPress={() =>
            router.push(
              v.kind === "business"
                ? { pathname: "/services", params: { business: v.target_id } }
                : v.kind === "product"
                  ? { pathname: "/product", params: { id: v.target_id } }
                  : v.kind === "car"
                    ? "/cars"
                    : "/rentals",
            )
          }
        />
        <Button
          title="Remove"
          secondary
          onPress={() =>
            action(async () => {
              const { error } = await db
                .from("favorites")
                .delete()
                .eq("customer_id", uid)
                .eq("kind", v.kind)
                .eq("target_id", v.target_id);
              if (error) throw error;
            })
          }
        />
      </Card>
    ));
  else
    content = list.data.map((v) => (
      <Card key={v.id}>
        <Heading>{v.title}</Heading>
        <Body>
          {v.notes}
          {new Date(v.serviced_at || v.due_at).toLocaleString()}
          {v.cost_minor != null ? " · " + money(v.cost_minor) : ""}
        </Body>
      </Card>
    ));
  return (
    <Page title={kind[0].toUpperCase() + kind.slice(1)}>
      <Button
        title="← Home"
        secondary
        onPress={() => router.replace("/home")}
      />
      {["services", "parts", "cars", "rentals", "drivers"].includes(kind) && (
        <Field label="Search" value={search} onChange={setSearch} />
      )}
      <Notice text={note || list.error} />
      {busy && <Busy />}
      {list.loading ? <Busy /> : content}
      {!list.loading &&
        !list.data.length &&
        (kind === "notifications" ? (
          <Body>You’re all caught up. New updates will appear here.</Body>
        ) : !["cart", "profile", "vehicles", "emergency"].includes(kind) ? (
          <Body>No records yet. Pull the latest data with Refresh.</Body>
        ) : null)}
      {list.cachedAt && (
        <Body>Offline copy · {new Date(list.cachedAt).toLocaleString()}</Body>
      )}
      {list.hasMore && (
        <Button
          title="Load more"
          secondary
          onPress={() => void list.loadMore()}
        />
      )}
      <Button title="Refresh" secondary onPress={() => list.reload()} />
    </Page>
  );
}
