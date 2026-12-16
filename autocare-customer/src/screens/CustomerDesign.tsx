import React, { useRef, useState } from "react";
import {
  Image,
  Text,
  TextInput,
  View,
  StyleSheet,
  Share,
  useWindowDimensions,
} from "react-native";
import { router, Redirect, useLocalSearchParams } from "expo-router";
import * as Linking from "expo-linking";
import * as Location from "expo-location";
import { distanceKm, openingHours, useProductPhotos } from "../lib/designData";
import { durableKey, completeKey, customerRequest } from "../lib/customer";
import {
  PhotoPicker,
  PickedPhoto,
  uploadPhoto,
} from "../components/PhotoUpload";
import { useStateStore } from "../lib/state";
import { useData } from "../lib/useData";
import { db, Row, rpc, future } from "../lib/backend";
import {
  art,
  Chips,
  d,
  Empty,
  Icon,
  IconName,
  Primary,
  Screen,
  Search,
  Section,
  Tap,
  theme,
  VehicleCard,
} from "../components/design";
import { Busy, Notice } from "../components/ui";
import DateTimePickerField from "../components/DateTimePickerField";
import EmergencyLocationPicker, {
  MapCoordinates,
} from "../components/EmergencyLocationPicker";
import ProviderMap from "../components/ProviderMap";
export const sh = (n: number) =>
  "TSh " +
  (Number(n || 0) / 100).toLocaleString("en-TZ", { maximumFractionDigits: 2 });
const categories: { name: string; icon: IconName; match: string }[] = [
  { name: "Engine Repair", icon: "cog-outline", match: "engine" },
  { name: "Brake Service", icon: "disc-outline", match: "brake" },
  { name: "Suspension", icon: "construct-outline", match: "suspension" },
  { name: "Electrical", icon: "flash-outline", match: "electrical" },
  { name: "AC Service", icon: "snow-outline", match: "ac" },
  { name: "Transmission", icon: "settings-outline", match: "transmission" },
  { name: "Diagnostics", icon: "pulse-outline", match: "diagnos" },
  { name: "Tyres & Wheels", icon: "disc-outline", match: "tyre" },
];
const partsCategories: { name: string; icon: IconName; match: string }[] = [
  { name: "Engine Parts", icon: "cog-outline", match: "engine" },
  { name: "Brake Parts", icon: "disc-outline", match: "brake" },
  { name: "Filters", icon: "funnel-outline", match: "filter" },
  { name: "Batteries", icon: "battery-charging-outline", match: "battery" },
  { name: "Suspension", icon: "construct-outline", match: "suspension" },
  { name: "Body Parts", icon: "car-sport-outline", match: "body" },
  { name: "Electrical", icon: "flash-outline", match: "electrical" },
  { name: "More", icon: "ellipsis-horizontal", match: "" },
];
const emergencyTypes: { name: string; icon: IconName }[] = [
  { name: "Flat Tyre", icon: "disc-outline" },
  { name: "Dead Battery", icon: "battery-charging-outline" },
  { name: "Fuel Delivery", icon: "water-outline" },
  { name: "Breakdown", icon: "warning-outline" },
  { name: "Accident", icon: "car-sport-outline" },
  { name: "Lockout", icon: "lock-closed-outline" },
  { name: "Towing", icon: "car-outline" },
];
export function Rating({ reviews }: { reviews: Row[] }) {
  return reviews.length ? (
    <View style={d.row}>
      <Icon name="star" size={13} />
      <Text style={d.small}>
        {(reviews.reduce((s, r) => s + r.rating, 0) / reviews.length).toFixed(
          1,
        )}{" "}
        ({reviews.length} reviews)
      </Text>
    </View>
  ) : (
    <Text style={d.small}>No reviews yet</Text>
  );
}
function ProviderCard({
  business,
  reviews,
  onPress,
}: {
  business: Row;
  reviews: Row[];
  onPress: () => void;
}) {
  return (
    <Tap
      label={`View ${business.name}`}
      onPress={onPress}
      style={[
        d.card,
        {
          flexDirection: "row",
          backgroundColor: "#FAFAFA",
          borderWidth: 1,
          borderColor: theme.line,
        },
      ]}
    >
      <View
        style={{
          width: 80,
          height: 67,
          backgroundColor: "#FFF0E5",
          alignItems: "center",
          justifyContent: "center",
          borderRadius: 7,
        }}
      >
        {business.image_url ? (
          <Image
            source={{ uri: business.image_url }}
            style={{ width: 80, height: 67 }}
          />
        ) : (
          <>
            <Image
              source={art.garageThumb}
              style={{ width: 80, height: 67, borderRadius: 7 }}
              resizeMode="cover"
            />
            <Text
              style={{
                position: "absolute",
                bottom: 2,
                fontSize: 8,
                color: "white",
                backgroundColor: "rgba(0,0,0,.5)",
              }}
            >
              Reference image
            </Text>
          </>
        )}
      </View>
      <View style={{ flex: 1, gap: 5 }}>
        <Text style={d.bold}>{business.name}</Text>
        <Rating reviews={reviews} />
        <Text style={d.small}>
          {business.city}
          {business.verification_status === "approved" ? " · Verified" : ""}
        </Text>
      </View>
      <Icon name="chevron-forward" size={16} color={theme.muted} />
    </Tap>
  );
}
export default function CustomerDesign({
  kind,
}: {
  kind: "vehicles" | "services" | "parts" | "cart" | "emergency";
}) {
  const {
    session,
    ready,
    cart,
    add,
    quantity,
    clear,
    refreshCart,
    activeVehicleId: vehicleId,
    setActiveVehicle: setVehicleId,
  } = useStateStore();
  const uid = session?.user.id;
  const { width } = useWindowDimensions();
  const headerPhotoHeight = (Math.min(width, 480) * 104) / 215;
  const providerFavorites = useData(
    "favorites",
    {
      customer_id: uid ?? "00000000-0000-0000-0000-000000000000",
      kind: "business",
    },
    "",
    kind === "services",
  );
  const params = useLocalSearchParams<{
    business?: string;
    category?: string;
    search?: string;
  }>();
  const [stage, setStage] = useState<
    "categories" | "list" | "provider" | "booking"
  >(params.business ? "provider" : params.category ? "list" : "categories");
  const [search, setSearch] = useState(params.search ?? "");
  const [category, setCategory] = useState(params.category ?? "");
  const [businessId, setBusinessId] = useState(params.business ?? "");
  const vehicles = useData("customer_vehicles", {
    owner_id: uid ?? "00000000-0000-0000-0000-000000000000",
    archived: false,
  });
  const services = useData(
    "services",
    {
      active: true,
      ...(businessId
        ? { business_id: businessId }
        : { __search: search || category }),
    },
    "created_at",
    ["services", "vehicles"].includes(kind),
  );
  const businesses = useData(
    "businesses",
    {
      is_published: true,
      verification_status: "approved",
      ...(businessId
        ? { id: businessId }
        : kind === "services"
          ? { __search: search || category }
          : {}),
    },
    "created_at",
    ["services", "parts"].includes(kind),
  );
  const products = useData(
    "products",
    { status: "published", __search: search },
    "created_at",
    kind === "parts",
  );
  const hours = useData("business_hours", {}, "", kind === "services");
  const compatibility = useData(
    "product_vehicle_compatibility",
    {},
    "",
    kind === "parts",
  );
  const productPhotos = useProductPhotos(kind === "parts");
  const [sort, setSort] = useState("Distance");
  const [nearbyLocation, setNearbyLocation] = useState<MapCoordinates | null>(
    null,
  );
  const [openOnly, setOpenOnly] = useState(false);
  const [manualNearby, setManualNearby] = useState(false);
  const [manualCity, setManualCity] = useState("");
  const reviews = useData("reviews", {}, "created_at", kind === "services");
  const bookings = useData(
    "bookings",
    { customer_id: uid ?? "00000000-0000-0000-0000-000000000000" },
    "created_at",
    kind === "vehicles",
  );
  const emergencies = useData(
    "emergency_requests",
    { customer_id: uid ?? "00000000-0000-0000-0000-000000000000" },
    "created_at",
    kind === "emergency",
  );
  const [chooseVehicle, setChooseVehicle] = useState(false);
  const vehicle =
    vehicles.data.find((v) => v.id === vehicleId) ?? vehicles.data[0];
  const [serviceId, setServiceId] = useState("");
  const [showServices, setShowServices] = useState(false);
  const [tab, setTab] = useState("Overview");
  const [filter, setFilter] = useState("All");
  const [time, setTime] = useState(future());
  const [notes, setNotes] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const actionLock = useRef(false);
  const [photo, setPhoto] = useState<PickedPhoto | null>(null);
  const [partsList, setPartsList] = useState(!!params.category);
  const [partsMode, setPartsMode] = useState("Search");
  const [brand, setBrand] = useState("All Brands");
  const [priceSort, setPriceSort] = useState("Price");
  const [stockFilter, setStockFilter] = useState("Availability");
  const [emergencyType, setEmergencyType] = useState("Flat Tyre");
  const [location, setLocation] = useState("");
  const [coordinates, setCoordinates] = useState<MapCoordinates | null>(null);
  const [editLocation, setEditLocation] = useState(false);
  const [delivery, setDelivery] = useState("collection");
  const [address, setAddress] = useState("");
  const provider = businesses.data.find((b) => b.id === businessId);
  const providerServices = services.data.filter(
    (s) => s.business_id === businessId,
  );
  const service =
    providerServices.find((s) => s.id === serviceId) ?? providerServices[0];
  async function action(fn: () => Promise<unknown>, message: string) {
    if (actionLock.current) return;
    actionLock.current = true;
    setBusy(true);
    setNotice("");
    try {
      await fn();
      setNotice(message);
    } catch (e) {
      setNotice((e as Error).message);
    } finally {
      actionLock.current = false;
      setBusy(false);
    }
  }
  if (!ready) return <Busy />;
  if (!session) return <Redirect href="/" />;
  const selectVehicle = (
    <>
      {chooseVehicle && (
        <View style={d.card}>
          {vehicles.data.map((v) => (
            <Tap
              key={v.id}
              label={`${v.make} ${v.model}`}
              onPress={() => {
                setVehicleId(v.id);
                setChooseVehicle(false);
              }}
              style={d.listRow}
            >
              <Icon name="car-outline" />
              <Text style={d.bold}>
                {v.make} {v.model} · {v.registration}
              </Text>
            </Tap>
          ))}
          <Primary
            title="Add Another Vehicle"
            onPress={() => router.push("/vehicle-edit")}
          />
        </View>
      )}
    </>
  );
  const vehicleCard = (
    <>
      <VehicleCard
        vehicle={vehicle}
        onPress={() => setChooseVehicle(!chooseVehicle)}
      />
      {selectVehicle}
    </>
  );
  const datasets =
    kind === "parts"
      ? [products, businesses]
      : kind === "services"
        ? [businesses, services, hours, reviews]
        : kind === "vehicles"
          ? [vehicles, bookings]
          : kind === "emergency"
            ? [emergencies]
            : [];
  const feedback = (
    <>
      <Notice text={notice || datasets.find((x) => x.error)?.error || ""} />
      {datasets.some((x) => x.cachedAt) && (
        <Text style={d.small}>
          Offline copy — reconnect and refresh before requesting a service.
        </Text>
      )}
      {datasets.some((x) => x.hasMore) && (
        <Primary
          title="Load more results"
          onPress={() =>
            void Promise.all(
              datasets.filter((x) => x.hasMore).map((x) => x.loadMore()),
            )
          }
        />
      )}
      {busy && <Busy />}
    </>
  );
  const selectProvider = (b: Row) => {
    setBusinessId(b.id);
    setServiceId(
      matchingServices.find((s) => s.business_id === b.id)?.id ?? "",
    );
    setStage("provider");
    setTab("Overview");
  };
  const matchingServices = services.data.filter(
    (s) =>
      (!category ||
        `${s.name} ${s.description ?? ""}`
          .toLowerCase()
          .includes(category.toLowerCase())) &&
      `${s.name} ${s.description ?? ""}`
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  const matchingBusinesses = businesses.data.filter(
    (b) =>
      services.data.some(
        (s) =>
          s.business_id === b.id &&
          (!category ||
            `${s.name} ${s.description ?? ""}`
              .toLowerCase()
              .includes(category.toLowerCase())),
      ) &&
      (!search ||
        `${b.name} ${b.city}`.toLowerCase().includes(search.toLowerCase()) ||
        matchingServices.some((s) => s.business_id === b.id)) &&
      (!manualCity ||
        b.city.toLowerCase().includes(manualCity.toLowerCase())) &&
      (filter !== "Verified" || b.verification_status === "approved"),
  );
  const visibleBusinesses = matchingBusinesses
    .filter((b) => !openOnly || openingHours(hours.data, b.id)?.isOpen)
    .sort((a, b) =>
      sort === "Price"
        ? minimumPrice(a.id) - minimumPrice(b.id)
        : sort === "Rating"
          ? averageRating(b.id) - averageRating(a.id)
          : (distanceKm(nearbyLocation, a) ?? Infinity) -
            (distanceKm(nearbyLocation, b) ?? Infinity),
    );
  function minimumPrice(id: string) {
    return Math.min(
      ...services.data
        .filter((s) => s.business_id === id)
        .map((s) => s.base_price_minor),
    );
  }
  function averageRating(id: string) {
    const rs = reviews.data.filter((r) => r.business_id === id);
    return rs.length ? rs.reduce((n, r) => n + r.rating, 0) / rs.length : 0;
  }
  async function sortDistance() {
    setSort("Distance");
    await action(async () => {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== "granted")
        throw Error("Allow location access to sort garages by distance.");
      const p = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      setNearbyLocation({
        latitude: p.coords.latitude,
        longitude: p.coords.longitude,
      });
    }, "");
  }
  async function messageProvider() {
    await action(async () => {
      const id = await rpc("get_or_create_conversation", {
        p_business: businessId,
      });
      router.push({ pathname: "/chat", params: { id } });
    }, "");
  }
  function openBooking() {
    if (!service) {
      setNotice("This provider has no active services.");
      return;
    }
    setServiceId(service.id);
    setStage("booking");
  }
  async function saveFavorite(product: Row) {
    await action(async () => {
      const { error } = await db
        .from("favorites")
        .upsert({ customer_id: uid, kind: "product", target_id: product.id });
      if (error) throw error;
    }, "Added to favorites");
  }
  if (kind === "vehicles")
    return (
      <Screen title="My Vehicles">
        {feedback}
        <Notice text={vehicles.error} />
        {vehicles.loading ? (
          <Busy />
        ) : (
          <>
            {vehicleCard}
            <Tap
              label="Add Another Vehicle"
              onPress={() => router.push("/vehicle-edit")}
              style={[d.card, d.row]}
            >
              <Icon name="add" />
              <Text style={d.bold}>Add Another Vehicle</Text>
            </Tap>
            {vehicle && (
              <View style={d.card}>
                {[
                  {
                    name: "Service History",
                    icon: "receipt-outline",
                    route: "/history",
                  },
                  {
                    name: "Maintenance Schedule",
                    icon: "calendar-outline",
                    route: "/maintenance",
                  },
                  {
                    name: "Expenses",
                    icon: "wallet-outline",
                    route: "/expenses",
                  },
                  {
                    name: "Vehicle Details",
                    icon: "car-outline",
                    route: "/vehicle-edit",
                  },
                ].map((item) => (
                  <Tap
                    key={item.name}
                    label={item.name}
                    onPress={() =>
                      router.push({
                        pathname: item.route as "/history",
                        params: { id: vehicle.id },
                      })
                    }
                    style={d.listRow}
                  >
                    <Icon name={item.icon as IconName} size={20} />
                    <Text style={[d.bold, { flex: 1, fontWeight: "500" }]}>
                      {item.name}
                    </Text>
                    <Icon
                      name="chevron-forward"
                      size={17}
                      color={theme.muted}
                    />
                  </Tap>
                ))}
              </View>
            )}
            <Section title="Upcoming Service" />
            {bookings.data
              .filter(
                (b) =>
                  b.vehicle_id === vehicle?.id &&
                  !["completed", "cancelled", "rejected"].includes(b.status),
              )
              .slice(0, 3)
              .map((b) => (
                <View key={b.id} style={[d.card, d.row]}>
                  <Icon name="construct-outline" />
                  <View style={{ flex: 1, gap: 4 }}>
                    <Text style={d.bold}>
                      {services.data.find((s) => s.id === b.service_id)?.name ??
                        "Service booking"}
                    </Text>
                    <Text style={d.small}>
                      {new Date(b.requested_at).toLocaleDateString()} ·{" "}
                      {b.status}
                    </Text>
                  </View>
                  <Primary
                    title="View"
                    onPress={() =>
                      router.push({
                        pathname: "/transaction",
                        params: { id: b.id, kind: "booking" },
                      })
                    }
                  />
                </View>
              ))}
            {!bookings.data.some(
              (b) =>
                b.vehicle_id === vehicle?.id &&
                !["completed", "cancelled", "rejected"].includes(b.status),
            ) && (
              <Empty text="No upcoming service. Find a garage to book your next appointment." />
            )}
            <Tap label="Find services" onPress={() => router.push("/services")}>
              <Text style={d.link}>Find services →</Text>
            </Tap>
          </>
        )}
      </Screen>
    );
  if (kind === "services") {
    if (stage === "categories")
      return (
        <Screen title="Find Services">
          {vehicleCard}
          <Search
            value={search}
            onChange={setSearch}
            placeholder="Search for services..."
          />
          <Chips
            items={["All", "Nearby", "Verified"]}
            value={filter}
            onChange={(v) => {
              setFilter(v);
              if (v === "Nearby") setStage("list");
            }}
          />
          <View>
            {categories
              .filter((c) =>
                c.name.toLowerCase().includes(search.toLowerCase()),
              )
              .map((c) => (
                <Tap
                  key={c.name}
                  label={c.name}
                  onPress={() => {
                    setCategory(c.match);
                    setSearch("");
                    setStage("list");
                  }}
                  style={d.listRow}
                >
                  <Icon name={c.icon} />
                  <Text style={[d.bold, { flex: 1, fontWeight: "500" }]}>
                    {c.name}
                  </Text>
                  <Icon name="chevron-forward" size={18} color={theme.muted} />
                </Tap>
              ))}
          </View>
          <Tap
            label="See all garages"
            onPress={() => {
              setCategory("");
              setStage("list");
            }}
          >
            <Text style={d.link}>See all garages →</Text>
          </Tap>
        </Screen>
      );
    if (stage === "list")
      return (
        <Screen
          title="Mechanics Near You"
          onBack={() => setStage("categories")}
        >
          <View style={[d.row, { justifyContent: "space-between" }]}>
            <Tap
              label="Sort by distance"
              onPress={() => void sortDistance()}
              style={d.chip}
            >
              <Text style={d.small}>Distance ⌄</Text>
            </Tap>
            <Tap
              label="Sort by rating"
              onPress={() => setSort("Rating")}
              style={d.chip}
            >
              <Text style={d.small}>Rating ⌄</Text>
            </Tap>
            <Tap
              label="Open now"
              onPress={() => {
                setOpenOnly(!openOnly);
                if (!hours.data.length)
                  setNotice("No opening hours available from these providers.");
              }}
              style={[d.chip, openOnly && d.chipActive]}
            >
              <Text style={[d.small, openOnly && { color: "white" }]}>
                Open Now
              </Text>
            </Tap>
          </View>
          {feedback}
          <Tap label="Sort by price" onPress={() => setSort("Price")}>
            <Text style={d.link}>Sort by starting price</Text>
          </Tap>
          <TextInput
            accessibilityLabel="Search city"
            placeholder="City (optional)"
            value={manualCity}
            onChangeText={setManualCity}
            style={d.input}
          />
          <Primary
            title="Set search location"
            onPress={() => setManualNearby(!manualNearby)}
          />
          {manualNearby && (
            <EmergencyLocationPicker
              onPick={(point) => {
                setNearbyLocation(point);
                setSort("Distance");
                setManualNearby(false);
              }}
            />
          )}
          <Notice text={hours.error} />

          <Search
            value={search}
            onChange={setSearch}
            placeholder="Search garages and services..."
          />
          <ProviderMap
            businesses={visibleBusinesses}
            onSelect={selectProvider}
          />
          <Notice text={businesses.error || services.error} />
          {businesses.loading || services.loading ? (
            <Busy />
          ) : (
            visibleBusinesses.map((b) => (
              <ProviderCard
                key={b.id}
                business={b}
                reviews={reviews.data.filter((r) => r.business_id === b.id)}
                onPress={() => selectProvider(b)}
              />
            ))
          )}
          {!businesses.loading && !visibleBusinesses.length && (
            <Empty text="No providers match this service. Try another category." />
          )}
        </Screen>
      );
    if (!provider)
      return (
        <Screen title="Provider Details" onBack={() => setStage("list")}>
          <Notice text={businesses.error} />
          {businesses.loading ? (
            <Busy />
          ) : (
            <Empty text="This provider is no longer available." />
          )}
        </Screen>
      );
    if (stage === "booking")
      return (
        <Screen title="Book Service" onBack={() => setStage("provider")}>
          <View style={[d.card, d.row]}>
            <Image
              accessibilityLabel="Reference garage image"
              source={art.garageThumb}
              style={{ width: 60, height: 56, borderRadius: 6 }}
            />
            <View>
              <Text style={d.bold}>{provider.name}</Text>
              <Rating
                reviews={reviews.data.filter(
                  (r) => r.business_id === provider.id,
                )}
              />
            </View>
          </View>
          <View>
            <Text style={d.label}>Select Service</Text>
            {(showServices ? providerServices : [service].filter(Boolean)).map(
              (s) => (
                <Tap
                  key={s.id}
                  label={s.name}
                  onPress={() => {
                    setServiceId(s.id);
                    setShowServices(!showServices);
                  }}
                  style={[
                    d.card,
                    d.row,
                    {
                      marginBottom: 7,
                      borderWidth: 1,
                      borderColor:
                        service?.id === s.id ? theme.orange : theme.line,
                    },
                  ]}
                >
                  <Icon name="construct-outline" />
                  <View style={{ flex: 1 }}>
                    <Text style={d.bold}>{s.name}</Text>
                    <Text style={d.small}>From {sh(s.base_price_minor)}</Text>
                  </View>
                  <Icon name="chevron-down" size={17} color={theme.muted} />
                </Tap>
              ),
            )}
          </View>
          <Tap
            label="Select booking vehicle"
            onPress={() => setChooseVehicle(!chooseVehicle)}
            style={d.row}
          >
            <Icon name="car-outline" size={17} />
            <Text style={d.small}>
              {vehicle
                ? `${vehicle.make} ${vehicle.model} · ${vehicle.registration}`
                : "Select your vehicle"}
            </Text>
            <Icon name="chevron-down" size={15} />
          </Tap>
          {selectVehicle}
          <DateTimePickerField
            compact
            label="Preferred Date & Time"
            value={time}
            onChange={setTime}
          />
          <View>
            <Text style={d.label}>Notes (Optional)</Text>
            <TextInput
              accessibilityLabel="Notes"
              placeholder="Describe your issue..."
              value={notes}
              onChangeText={setNotes}
              multiline
              style={[d.input, { height: 105, textAlignVertical: "top" }]}
            />
          </View>
          <PhotoPicker photo={photo} onChange={setPhoto} onError={setNotice} />
          {feedback}
          <View style={{ flex: 1, minHeight: 12 }} />
          <Text style={d.small}>Estimated Price</Text>
          <Text style={{ fontSize: 21, fontWeight: "700" }}>
            {sh(service?.base_price_minor)}
          </Text>
          <Text style={d.small}>Final price confirmed by your provider.</Text>
          <Primary
            title="Confirm Booking"
            disabled={busy || !service || !vehicle}
            onPress={() =>
              action(async () => {
                if (new Date(time).getTime() <= Date.now())
                  throw Error("Choose a future appointment time.");
                const payload = {
                  vehicle: vehicle.id,
                  service: service!.id,
                  time,
                  notes,
                };
                const bookingId = await rpc("request_booking", {
                  p_vehicle: vehicle.id,
                  p_service: service!.id,
                  p_time: new Date(time).toISOString(),
                  p_note: notes,
                  p_request_key: await durableKey(uid!, "booking", payload),
                });
                if (photo) await uploadPhoto(uid!, "booking", bookingId, photo);
                await completeKey(uid!, "booking", payload);
                setPhoto(null);
                setStage("provider");
                void bookings.reload();
              }, "Booking requested. Track it in Bookings.")
            }
          />
        </Screen>
      );
    return (
      <Screen scroll={false}>
        <View
          style={{
            height: headerPhotoHeight,
            backgroundColor: "#FFF0E5",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          {provider.image_url ? (
            <Image
              source={{ uri: provider.image_url }}
              style={StyleSheet.absoluteFill}
              resizeMode="cover"
            />
          ) : (
            <>
              <Image
                source={art.garage}
                style={{ width: "100%", height: headerPhotoHeight }}
                resizeMode="cover"
              />
              <Text
                style={{
                  position: "absolute",
                  bottom: 8,
                  right: 12,
                  fontSize: 10,
                  color: "white",
                  backgroundColor: "rgba(0,0,0,.5)",
                  padding: 3,
                }}
              >
                Reference image
              </Text>
            </>
          )}
          <View
            style={{
              position: "absolute",
              top: 12,
              left: 18,
              right: 18,
              flexDirection: "row",
              justifyContent: "space-between",
            }}
          >
            <Tap
              label="Back to providers"
              onPress={() => setStage("list")}
              style={styles.circle}
            >
              <Icon name="chevron-back" color={theme.ink} />
            </Tap>
            <View style={d.row}>
              <Tap
                label="Save provider"
                onPress={() =>
                  action(async () => {
                    const saved = providerFavorites.data.some(
                      (f) => f.target_id === provider.id,
                    );
                    const { error } = saved
                      ? await db
                          .from("favorites")
                          .delete()
                          .eq("customer_id", uid)
                          .eq("kind", "business")
                          .eq("target_id", provider.id)
                      : await db.from("favorites").upsert({
                          customer_id: uid,
                          kind: "business",
                          target_id: provider.id,
                        });
                    if (error) throw error;
                    await providerFavorites.reload();
                  }, "Favorites updated")
                }
                style={styles.circle}
              >
                <Icon
                  name={
                    providerFavorites.data.some(
                      (f) => f.target_id === provider.id,
                    )
                      ? "heart"
                      : "heart-outline"
                  }
                  color={theme.ink}
                />
              </Tap>
              <Tap
                label="Share provider"
                onPress={() =>
                  void Share.share({
                    message: `${provider.name} · ${provider.city} — Find this provider on AutoCare Tanzania.`,
                  }).catch((e) => setNotice(e.message))
                }
                style={styles.circle}
              >
                <Icon name="share-outline" color={theme.ink} />
              </Tap>
            </View>
          </View>
        </View>
        <Screen safeArea={false}>
          <View
            style={{
              marginTop: -18,
              backgroundColor: "white",
              borderTopLeftRadius: 16,
              borderTopRightRadius: 16,
              paddingTop: 15,
              gap: 14,
            }}
          >
            <Text style={{ fontSize: 25, fontWeight: "700" }}>
              {provider.name}
            </Text>
            <View style={[d.row, { justifyContent: "space-between" }]}>
              <Rating
                reviews={reviews.data.filter(
                  (r) => r.business_id === provider.id,
                )}
              />
              {provider.verification_status === "approved" && (
                <Text
                  style={{
                    color: "#179540",
                    backgroundColor: "#EAF8EE",
                    padding: 5,
                    borderRadius: 5,
                    fontSize: 12,
                  }}
                >
                  ✓ Verified
                </Text>
              )}
            </View>
            <View style={d.row}>
              <Icon name="location-outline" color={theme.muted} size={16} />
              <Text style={d.small}>{provider.address ?? provider.city}</Text>
            </View>
            {openingHours(hours.data, provider.id) && (
              <Text
                style={{
                  fontSize: 12,
                  color: openingHours(hours.data, provider.id)?.isOpen
                    ? "#159337"
                    : "#777",
                }}
              >
                {openingHours(hours.data, provider.id)?.isOpen
                  ? "◉ Open Now"
                  : "Closed"}{" "}
                {!openingHours(hours.data, provider.id)?.closed &&
                  `(${openingHours(hours.data, provider.id)?.opens} – ${openingHours(hours.data, provider.id)?.closes})`}
              </Text>
            )}
            <View
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                borderBottomWidth: 1,
                borderColor: theme.line,
              }}
            >
              {["Overview", "Services", "Reviews", "Photos"].map((x) => (
                <Tap
                  key={x}
                  label={x}
                  onPress={() => setTab(x)}
                  style={{
                    paddingVertical: 12,
                    borderBottomWidth: x === tab ? 2 : 0,
                    borderColor: theme.orange,
                  }}
                >
                  <Text
                    style={{
                      fontSize: 13,
                      color: x === tab ? theme.orange : theme.ink,
                    }}
                  >
                    {x}
                  </Text>
                </Tap>
              ))}
            </View>
            {feedback}
            {tab === "Overview" && (
              <>
                <Section title="About" />
                <Text
                  style={{ fontSize: 14, lineHeight: 22, color: "#50555B" }}
                >
                  {provider.description ||
                    "Contact this provider for more information about their automotive services."}
                </Text>
              </>
            )}
            {["Overview", "Services"].includes(tab) && (
              <>
                <Section
                  title="Services"
                  action="See All"
                  onPress={() => setTab("Services")}
                />
                {providerServices
                  .slice(0, tab === "Overview" ? 2 : undefined)
                  .map((s) => (
                    <Tap
                      key={s.id}
                      label={`Book ${s.name}`}
                      onPress={() => {
                        setServiceId(s.id);
                        setStage("booking");
                      }}
                      style={[d.card, d.row]}
                    >
                      <Icon name="cog-outline" size={27} />
                      <View>
                        <Text style={d.bold}>{s.name}</Text>
                        <Text style={d.small}>
                          From {sh(s.base_price_minor)}
                        </Text>
                      </View>
                    </Tap>
                  ))}
                {!providerServices.length && (
                  <Empty text="No active services available." />
                )}
              </>
            )}
            {tab === "Reviews" && (
              <>
                {reviews.data
                  .filter((r) => r.business_id === provider.id)
                  .map((r) => (
                    <View key={r.id} style={d.card}>
                      <Text style={d.bold}>★ {r.rating}/5</Text>
                      <Text style={d.small}>{r.body}</Text>
                    </View>
                  ))}
                {!reviews.data.some((r) => r.business_id === provider.id) && (
                  <Empty text="No reviews yet." />
                )}
                <Notice text={reviews.error} />
              </>
            )}
            {tab === "Photos" &&
              (provider.image_url ? (
                <Image
                  source={{ uri: provider.image_url }}
                  style={{ width: "100%", height: 180, borderRadius: 12 }}
                />
              ) : (
                <Empty text="This provider has not published photos." />
              ))}
            <Tap
              label="Message provider"
              onPress={() => void messageProvider()}
            >
              <Text style={d.link}>Message provider</Text>
            </Tap>
          </View>
        </Screen>
        <View
          style={{
            flexDirection: "row",
            gap: 12,
            padding: 16,
            borderTopWidth: 1,
            borderColor: theme.line,
          }}
        >
          <Tap
            label="Call provider"
            onPress={() =>
              provider.contact_phone
                ? void Linking.openURL(
                    `tel:${String(provider.contact_phone).replace(/[^+0-9]/g, "")}`,
                  ).catch((e) => setNotice(e.message))
                : setNotice("This provider has not published a phone number.")
            }
            style={[styles.call, { flex: 1 }]}
          >
            <Icon name="call-outline" size={17} />
            <Text style={d.link}>Call</Text>
          </Tap>
          <View style={{ flex: 2 }}>
            <Primary
              title="Request quotation"
              disabled={busy || !vehicle}
              onPress={() =>
                action(
                  () =>
                    customerRequest(uid!, "quote", {
                      business_id: provider.id,
                      vehicle_id: vehicle!.id,
                      note: notes,
                    }),
                  "Quotation requested. Check Quotes for the response.",
                )
              }
            />
            <Primary title="Book Service" onPress={openBooking} />
          </View>
        </View>
      </Screen>
    );
  }
  if (kind === "parts") {
    let result = products.data.filter(
      (p) =>
        (!category ||
          `${p.name} ${p.description ?? ""}`
            .toLowerCase()
            .includes(category.toLowerCase())) &&
        (brand === "All Brands" || p.brand === brand) &&
        (stockFilter !== "In Stock" || p.stock_quantity > 0),
    );
    if (partsMode === "VIN/Chassis" && search.trim()) {
      const match = vehicles.data.find((v) =>
        [v.vin, v.registration].some(
          (x) => x && String(x).toLowerCase() === search.toLowerCase().trim(),
        ),
      );
      result = match
        ? result.filter((p) =>
            compatibility.data.some(
              (c) =>
                c.verified === true &&
                c.product_id === p.id &&
                c.make.toLowerCase() === match.make.toLowerCase() &&
                c.model.toLowerCase() === match.model.toLowerCase() &&
                (!c.year_from || match.year >= c.year_from) &&
                (!c.year_to || match.year <= c.year_to),
            ),
          )
        : [];
    }
    result = result.filter(
      (p) =>
        partsMode === "VIN/Chassis" ||
        (partsMode === "Part Number"
          ? `${p.part_number ?? ""} ${p.oem_reference ?? ""}`
          : partsMode === "VIN/Chassis"
            ? `${p.name} ${p.description ?? ""}`
            : `${p.name} ${p.brand ?? ""} ${p.part_number ?? ""} ${p.oem_reference ?? ""}`
        )
          .toLowerCase()
          .includes(search.toLowerCase()),
    );
    if (priceSort !== "Price")
      result = [...result].sort((a, b) =>
        priceSort === "Low to High"
          ? a.price_minor - b.price_minor
          : b.price_minor - a.price_minor,
      );
    const brands = [
      "All Brands",
      ...new Set(products.data.map((p) => p.brand).filter(Boolean)),
    ];
    const cycle = (xs: string[], value: string) =>
      xs[(xs.indexOf(value) + 1) % xs.length];
    return (
      <Screen
        title={
          partsList
            ? ((category === "brake"
                ? "Brake Pads"
                : partsCategories.find((c) => c.match === category)?.name) ??
              "Parts Listing")
            : "Spare Parts"
        }
        onBack={() =>
          partsList
            ? (setPartsList(false), setCategory(""), setSearch(""))
            : router.replace("/home")
        }
      >
        {!partsList && vehicleCard}
        {partsList ? (
          <View style={[d.row, { justifyContent: "space-between" }]}>
            {[
              {
                value: brand,
                label: "Brand",
                press: () => setBrand(cycle(brands, brand)),
              },
              {
                value: priceSort,
                label: "Price sort",
                press: () =>
                  setPriceSort(
                    cycle(["Price", "Low to High", "High to Low"], priceSort),
                  ),
              },
              {
                value: stockFilter,
                label: "Stock filter",
                press: () =>
                  setStockFilter(
                    cycle(["Availability", "In Stock"], stockFilter),
                  ),
              },
            ].map((f) => (
              <Tap
                key={f.label}
                label={f.label}
                onPress={f.press}
                style={d.chip}
              >
                <Text style={d.small}>{f.value} ⌄</Text>
              </Tap>
            ))}
          </View>
        ) : (
          <Chips
            items={["Search", "VIN/Chassis", "Part Number", "Photo"]}
            value={partsMode}
            onChange={setPartsMode}
          />
        )}
        {partsMode === "VIN/Chassis" && (
          <Text style={d.small}>
            Enter a VIN or registration saved in My Vehicles. Supplier
            confirmation is required for compatibility.
          </Text>
        )}
        {partsMode === "Photo" && (
          <View style={d.card}>
            <Text style={d.small}>
              Open a product below and attach your photo to a seller inquiry.
              The seller can identify it and confirm compatibility.
            </Text>
            <Primary
              title="Browse parts for photo inquiry"
              onPress={() => {
                setPartsMode("Search");
                setPartsList(true);
              }}
            />
          </View>
        )}
        <Search
          value={search}
          onChange={setSearch}
          placeholder={
            partsMode === "Part Number"
              ? "Search by part number..."
              : "Search for parts (e.g. oil filter, brake pad...)"
          }
        />
        {feedback}
        <Notice text={products.error} />
        {!partsList && !search && (
          <>
            <Section title="Popular Categories" />
            <View style={styles.grid}>
              {partsCategories.map((c) => (
                <Tap
                  key={c.name}
                  label={c.name}
                  onPress={() => {
                    setCategory(c.match);
                    setPartsList(true);
                  }}
                  style={styles.partTile}
                >
                  <View style={[d.tile, { width: "100%", minHeight: 73 }]}>
                    <Icon
                      name={c.icon}
                      size={31}
                      color={c.name === "Batteries" ? "#EAAE00" : theme.orange}
                    />
                  </View>
                  <Text
                    style={{
                      fontSize: 10,
                      textAlign: "center",
                      color: theme.ink,
                    }}
                  >
                    {c.name}
                  </Text>
                </Tap>
              ))}
            </View>
            <Section
              title="Featured Parts"
              action="See All"
              onPress={() => {
                setCategory("");
                setPartsList(true);
              }}
            />
          </>
        )}
        {products.loading ? (
          <Busy />
        ) : !partsList && !search ? (
          <View style={styles.grid}>
            {result.slice(0, 3).map((p) => (
              <Tap
                key={p.id}
                label={`Browse ${p.name}`}
                onPress={() => {
                  router.push({ pathname: "/product", params: { id: p.id } });
                }}
                style={{ width: "30%", flexGrow: 1, gap: 8 }}
              >
                <View style={[d.tile, { height: 90 }]}>
                  <Image
                    source={
                      p.name.toLowerCase().includes("filter")
                        ? art.oil
                        : art.brake
                    }
                    style={{ width: 70, height: 65 }}
                    resizeMode="contain"
                  />
                </View>
                <Text style={[d.bold, { fontSize: 11 }]}>{p.name}</Text>
                <Text style={d.small}>{sh(p.price_minor)}</Text>
              </Tap>
            ))}
          </View>
        ) : (
          result.slice(0, partsList || search ? undefined : 4).map((p) => (
            <View key={p.id} style={[d.card, d.row, { padding: 12 }]}>
              <View
                style={{
                  width: 78,
                  height: 72,
                  backgroundColor: "#EEE",
                  borderRadius: 8,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                {p.image_url || productPhotos[p.id] ? (
                  <Image
                    source={{ uri: p.image_url || productPhotos[p.id] }}
                    style={{ width: 78, height: 72 }}
                    resizeMode="contain"
                  />
                ) : (
                  <Image
                    accessibilityLabel="Illustrative part photo"
                    source={
                      p.name.toLowerCase().includes("filter")
                        ? art.oil
                        : art.brake
                    }
                    style={{ width: 75, height: 65 }}
                    resizeMode="contain"
                  />
                )}
              </View>
              <View style={{ flex: 1, gap: 5 }}>
                <Tap
                  label={`View ${p.name}`}
                  onPress={() =>
                    router.push({ pathname: "/product", params: { id: p.id } })
                  }
                >
                  <Text style={d.bold}>{p.name}</Text>
                </Tap>
                <Text style={d.small}>
                  {p.brand ?? ""} {p.part_number ?? ""}
                </Text>
                <Text style={d.bold}>{sh(p.price_minor)}</Text>
                <Text
                  style={{
                    fontSize: 11,
                    color: p.stock_quantity > 0 ? "#288144" : "#888",
                  }}
                >
                  {p.stock_quantity > 0 ? "● In Stock" : "Out of Stock"}
                </Text>
              </View>
              <View style={{ gap: 16 }}>
                <Tap
                  label={`Save ${p.name}`}
                  onPress={() => void saveFavorite(p)}
                >
                  <Icon name="heart-outline" color={theme.muted} size={19} />
                </Tap>
                <Tap
                  label={`Add ${p.name} to cart`}
                  onPress={() => {
                    if (p.stock_quantity > 0) {
                      add(p);
                      setNotice("Added to cart");
                    } else setNotice("This part is out of stock.");
                  }}
                  style={{
                    backgroundColor:
                      p.stock_quantity > 0 ? theme.orange : "#AAA",
                    padding: 8,
                    borderRadius: 6,
                  }}
                >
                  <Icon name="cart-outline" color="white" size={19} />
                </Tap>
              </View>
            </View>
          ))
        )}
        {!products.loading && !result.length && (
          <Empty text="No parts match your search." />
        )}
        <Primary
          title={`View Cart${cart.length ? " (" + cart.reduce((n, x) => n + x.quantity, 0) + ")" : ""}`}
          onPress={() => router.push("/cart")}
        />
      </Screen>
    );
  }
  if (kind === "cart") {
    const subtotal = cart.reduce(
      (n, x) => n + x.product.price_minor * x.quantity,
      0,
    );
    return (
      <Screen title="Cart">
        {cart.map((x) => (
          <View key={x.product.id} style={[d.card, d.row]}>
            <Image
              accessibilityLabel="Illustrative part photo"
              source={
                x.product.name.toLowerCase().includes("filter")
                  ? art.oil
                  : art.brake
              }
              style={{ width: 72, height: 67 }}
              resizeMode="contain"
            />
            <View style={{ flex: 1, gap: 8 }}>
              <Text style={d.bold}>{x.product.name}</Text>
              <Text style={d.small}>{x.product.brand ?? ""}</Text>
              <Text style={d.bold}>{sh(x.product.price_minor)}</Text>
              <View style={d.row}>
                <Tap
                  label={`Decrease ${x.product.name}`}
                  onPress={() => quantity(x.product.id, x.quantity - 1)}
                  style={d.subtle}
                >
                  <Text style={d.link}>−</Text>
                </Tap>
                <Text>{x.quantity}</Text>
                <Tap
                  label={`Increase ${x.product.name}`}
                  onPress={() => quantity(x.product.id, x.quantity + 1)}
                  style={d.subtle}
                >
                  <Text style={d.link}>+</Text>
                </Tap>
              </View>
            </View>
            <Tap
              label={`Remove ${x.product.name}`}
              onPress={() => quantity(x.product.id, 0)}
            >
              <Icon name="trash-outline" size={18} />
            </Tap>
          </View>
        ))}
        {!cart.length && (
          <Empty text="Your cart is empty. Explore spare parts to add an item." />
        )}
        <View style={{ flex: 1, minHeight: 30 }} />
        {feedback}
        <View style={[d.row, { justifyContent: "space-between" }]}>
          <Text style={d.small}>
            Items ({cart.reduce((n, x) => n + x.quantity, 0)})
          </Text>
          <Text style={d.bold}>{sh(subtotal)}</Text>
        </View>
        <Chips
          items={["Collection", "Delivery"]}
          value={delivery === "collection" ? "Collection" : "Delivery"}
          onChange={(v) =>
            setDelivery(v === "Collection" ? "collection" : "delivery")
          }
        />
        {delivery === "delivery" && (
          <TextInput
            accessibilityLabel="Delivery address"
            placeholder="Delivery address"
            value={address}
            onChangeText={setAddress}
            style={d.input}
          />
        )}
        <View style={[d.row, { justifyContent: "space-between" }]}>
          <Text style={d.small}>Delivery</Text>
          <Text style={d.small}>
            {delivery === "collection"
              ? "Collection at supplier"
              : "Confirmed by supplier"}
          </Text>
        </View>
        <View style={d.divider} />
        <View style={[d.row, { justifyContent: "space-between" }]}>
          <Text style={d.bold}>
            Total{delivery === "delivery" ? " (before delivery)" : ""}
          </Text>
          <Text style={{ fontSize: 19, fontWeight: "700" }}>
            {sh(subtotal)}
          </Text>
        </View>
        <Primary
          title="Refresh stock and prices"
          disabled={busy || !cart.length}
          onPress={() =>
            action(async () => {
              const { data, error } = await db
                .from("products")
                .select("*")
                .in(
                  "id",
                  cart.map((x) => x.product.id),
                )
                .eq("status", "published");
              if (error) throw error;
              refreshCart(data ?? []);
            }, "Cart updated. Review the current stock and total before checkout.")
          }
        />
        <Primary
          title="Proceed to Checkout"
          disabled={busy || !cart.length}
          onPress={() =>
            action(async () => {
              if (delivery === "delivery" && !address.trim())
                throw Error("Enter your delivery address.");
              const payload = {
                items: cart.map((x) => ({
                  product_id: x.product.id,
                  quantity: x.quantity,
                })),
                delivery,
                address,
                total: subtotal,
              };
              const orderId = await rpc("ac_customer_checkout", {
                p_items: payload.items,
                p_delivery: delivery,
                p_address: address,
                p_key: await durableKey(uid!, "checkout", payload),
                p_expected: subtotal,
              });
              await completeKey(uid!, "checkout", payload);
              router.push({
                pathname: "/transaction",
                params: { id: orderId, kind: "order" },
              });
              clear();
            }, "Order placed. Track it in Bookings. Payment awaits provider confirmation.")
          }
        />
        <Tap label="Continue shopping" onPress={() => router.push("/parts")}>
          <Text style={[d.link, { textAlign: "center" }]}>
            Continue shopping
          </Text>
        </Tap>
      </Screen>
    );
  }
  return (
    <Screen title="Emergency Assistance">
      <Text style={[d.small, { textAlign: "center", marginTop: -10 }]}>
        Get help fast, 24/7
      </Text>
      <View style={styles.emergencyGrid}>
        {emergencyTypes.map((t) => (
          <Tap
            key={t.name}
            label={t.name}
            onPress={() => setEmergencyType(t.name)}
            style={[
              styles.emergencyTile,
              t.name === "Towing" && { width: "100%", minHeight: 90 },
              emergencyType === t.name && { backgroundColor: theme.orange },
            ]}
          >
            <Icon
              name={t.icon}
              color={emergencyType === t.name ? "white" : theme.orange}
              size={31}
            />
            <Text
              style={{
                fontSize: 11,
                textAlign: "center",
                color: emergencyType === t.name ? "white" : theme.ink,
              }}
            >
              {t.name}
            </Text>
          </Tap>
        ))}
      </View>
      <View style={{ flex: 1, minHeight: 35 }} />
      {vehicleCard}
      <View style={d.row}>
        <Icon name="location-outline" />
        <View style={{ flex: 1 }}>
          <Text style={d.bold}>Your Location</Text>
          <Text style={d.small}>
            {location || "Select your location or landmark"}
          </Text>
        </View>
        <Tap
          label="Change location"
          onPress={() => setEditLocation(!editLocation)}
        >
          <Text style={d.link}>Change</Text>
        </Tap>
      </View>
      {editLocation && (
        <>
          <EmergencyLocationPicker
            onPick={(point) => {
              setCoordinates(point);
              setLocation(
                `${point.latitude.toFixed(5)}, ${point.longitude.toFixed(5)}`,
              );
            }}
          />
          <TextInput
            accessibilityLabel="Your location or landmark"
            placeholder="Landmark / address"
            value={location}
            onChangeText={(v) => {
              setLocation(v);
              setCoordinates(null);
            }}
            style={d.input}
          />
          <TextInput
            accessibilityLabel="Additional details"
            placeholder="Additional details (optional)"
            value={notes}
            onChangeText={setNotes}
            style={d.input}
          />
        </>
      )}
      {feedback}
      <PhotoPicker photo={photo} onChange={setPhoto} onError={setNotice} />
      <Primary
        title="Request Assistance"
        disabled={busy}
        onPress={() =>
          action(async () => {
            if (!vehicle || !location.trim())
              throw Error("Select your vehicle and location first.");
            const payload = {
              vehicle_id: vehicle.id,
              type: emergencyType,
              location_text: location,
              note: notes,
              latitude: coordinates?.latitude ?? null,
              longitude: coordinates?.longitude ?? null,
            };
            const emergencyId = await customerRequest(
              uid!,
              "emergency",
              payload,
              true,
            );
            if (photo) await uploadPhoto(uid!, "emergency", emergencyId, photo);
            await completeKey(uid!, "emergency", payload);
            setPhoto(null);
            void emergencies.reload();
            router.push({
              pathname: "/transaction",
              params: { id: emergencyId, kind: "emergency" },
            });
          }, "Help requested. Waiting for provider assignment.")
        }
      />
      <Text style={[d.small, { fontSize: 10 }]}>
        For immediate danger or injury, contact local emergency services.
      </Text>
      {emergencies.data
        .filter((e) => !["completed", "cancelled"].includes(e.status))
        .map((e) => (
          <View style={d.card} key={e.id}>
            <Text style={d.bold}>
              {e.type} · {e.status}
            </Text>
            <Text style={d.small}>{e.location_text}</Text>
            <Primary
              title="Track request"
              onPress={() =>
                router.push({
                  pathname: "/transaction",
                  params: { id: e.id, kind: "emergency" },
                })
              }
            />
            {["requested", "accepted"].includes(e.status) && (
              <Tap
                label="Cancel request"
                onPress={() =>
                  action(async () => {
                    await rpc("cancel_emergency", { p_request: e.id });
                    void emergencies.reload();
                  }, "Request cancelled")
                }
              >
                <Text style={d.link}>Cancel request</Text>
              </Tap>
            )}
          </View>
        ))}
    </Screen>
  );
}
const styles = StyleSheet.create({
  circle: {
    height: 37,
    width: 37,
    borderRadius: 20,
    backgroundColor: "white",
    alignItems: "center",
    justifyContent: "center",
  },
  call: {
    minHeight: 48,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: theme.orange,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
  },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  partTile: { width: "22%", flexGrow: 1, gap: 6 },
  emergencyGrid: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  emergencyTile: {
    width: "30%",
    flexGrow: 1,
    minHeight: 109,
    borderRadius: 13,
    backgroundColor: "#F7F7F7",
    borderWidth: 1,
    borderColor: theme.line,
    alignItems: "center",
    justifyContent: "center",
    gap: 14,
  },
});
