import React, { useEffect, useState } from "react";
import {
  Image,
  Text,
  TextInput,
  View,
  StyleSheet,
  useWindowDimensions,
} from "react-native";
import { Redirect, router } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import {
  art,
  d,
  Icon,
  IconName,
  Screen,
  Search,
  Section,
  Tap,
  theme,
} from "../components/design";
import { useStateStore } from "../lib/state";
import { useData } from "../lib/useData";
import { db } from "../lib/backend";
import { Rating } from "../screens/CustomerDesign";
import { Notice, Busy } from "../components/ui";
const actions: {
  name: string;
  icon: IconName;
  href:
    | "/parts"
    | "/services"
    | "/emergency"
    | "/cars"
    | "/rentals"
    | "/drivers"
    | "/profile";
  category?: string;
}[] = [
  { name: "Spare Parts", icon: "cog-outline", href: "/parts" },
  {
    name: "Repair &\nMaintenance",
    icon: "construct-outline",
    href: "/services",
  },
  { name: "Emergency", icon: "lock-closed-outline", href: "/emergency" },
  { name: "Car Sales", icon: "car-sport-outline", href: "/cars" },
  { name: "Car Rental", icon: "car-outline", href: "/rentals" },
  { name: "Hire Driver", icon: "person", href: "/drivers" },
  {
    name: "Car Wash",
    icon: "water-outline",
    href: "/services",
    category: "wash",
  },
  { name: "More", icon: "grid-outline", href: "/profile" },
];
export default function Home() {
  const { session, ready } = useStateStore();
  const { width } = useWindowDimensions();
  const [search, setSearch] = useState("");
  const [city, setCity] = useState("Dar es Salaam");
  const [editCity, setEditCity] = useState(false);
  const [more, setMore] = useState(false);
  const businesses = useData("businesses", {
    is_published: true,
    verification_status: "approved",
  });
  const reviews = useData("reviews");
  const notifications = useData("notifications", {
    recipient_id: session?.user.id ?? "00000000-0000-0000-0000-000000000000",
  });
  const reload = notifications.reload;
  useEffect(() => {
    if (!session) return;
    const channel = db
      .channel(`customer-home-notifications-${session.user.id}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "notifications",
          filter: `recipient_id=eq.${session.user.id}`,
        },
        () => void reload(),
      )
      .subscribe();
    return () => {
      void db.removeChannel(channel);
    };
  }, [session, reload]);
  if (!ready) return <Busy />;
  if (!session) return <Redirect href="/" />;
  const recommended = businesses.data.filter(
    (b) =>
      `${b.city ?? ""}`.toLowerCase().includes(city.toLowerCase()) &&
      `${b.name} ${b.description ?? ""}`
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  const unread = notifications.data.filter((n) => !n.read_at).length;
  return (
    <Screen>
      <LinearGradient
        colors={["#FF8A23", "#FFD99E"]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.top}
      >
        <View style={[d.row, { justifyContent: "space-between" }]}>
          <Tap
            label="Change city"
            onPress={() => setEditCity(!editCity)}
            style={d.row}
          >
            <Icon name="location" color={theme.ink} size={19} />
            <Text style={[d.bold, { fontSize: 13 }]}>{city}</Text>
            <Icon name="chevron-down" color={theme.ink} size={15} />
          </Tap>
          <View style={d.row}>
            <Tap label="Favorites" onPress={() => router.push("/favorites")}>
              <Icon name="heart-outline" color={theme.ink} />
            </Tap>
            <Tap
              label={`Notifications${unread ? ", " + unread + " unread" : ""}`}
              onPress={() => router.push("/notifications")}
            >
              <Icon name="notifications-outline" color={theme.ink} />
              {unread > 0 && <View style={styles.badge} />}
            </Tap>
            <Tap
              label="Profile"
              onPress={() => router.push("/profile")}
              style={styles.avatar}
            >
              <Icon name="person" color="#305575" size={19} />
            </Tap>
          </View>
        </View>
        {editCity && (
          <TextInput
            accessibilityLabel="City"
            value={city}
            onChangeText={setCity}
            onSubmitEditing={() => setEditCity(false)}
            style={d.input}
          />
        )}
        <Search
          value={search}
          onChange={setSearch}
          placeholder="Search for services, parts, vehicles..."
        />
      </LinearGradient>
      <Tap
        label="Explore automotive services"
        onPress={() =>
          router.push({ pathname: "/services", params: { search } })
        }
      >
        <Image
          source={art.banner}
          style={{
            width: "100%",
            height: ((Math.min(width, 480) - 40) * 94) / 200,
            borderRadius: 17,
          }}
          resizeMode="cover"
        />
      </Tap>
      <View style={styles.grid}>
        {actions
          .filter(
            (a) =>
              !search || a.name.toLowerCase().includes(search.toLowerCase()),
          )
          .map((a) => (
            <Tap
              key={a.name}
              label={a.name.replace("\n", " ")}
              onPress={() =>
                a.name === "More"
                  ? setMore(!more)
                  : router.push({
                      pathname: a.href,
                      params: a.category ? { category: a.category } : {},
                    })
              }
              style={styles.action}
            >
              <View style={styles.iconTile}>
                <Icon name={a.icon} size={29} />
              </View>
              <Text style={styles.actionLabel}>{a.name}</Text>
            </Tap>
          ))}
      </View>
      {more && (
        <View style={d.card}>
          {[
            { name: "Quotations", href: "/quotes" },
            { name: "Notifications", href: "/notifications" },
            { name: "My Cart", href: "/cart" },
            { name: "My Activity", href: "/activity" },
          ].map((a) => (
            <Tap
              key={a.name}
              label={a.name}
              onPress={() => router.push(a.href as "/quotes")}
              style={d.listRow}
            >
              <Text style={d.bold}>{a.name}</Text>
              <Icon name="chevron-forward" />
            </Tap>
          ))}
        </View>
      )}
      <Section
        title="Recommended Near You"
        action="See All"
        onPress={() =>
          router.push({ pathname: "/services", params: { search } })
        }
      />
      <Notice text={businesses.error} />
      {businesses.loading ? (
        <Busy />
      ) : (
        recommended.slice(0, 3).map((b) => (
          <Tap
            key={b.id}
            label={`View ${b.name}`}
            onPress={() =>
              router.push({ pathname: "/services", params: { business: b.id } })
            }
            style={[d.card, d.row]}
          >
            <View
              style={{
                width: 85,
                height: 67,
                backgroundColor: "#FFF0E5",
                borderRadius: 8,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <>
                <Image
                  source={b.image_url ? { uri: b.image_url } : art.garageThumb}
                  style={{ width: 85, height: 67, borderRadius: 8 }}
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
            </View>
            <View style={{ flex: 1, gap: 5 }}>
              <Text style={d.bold}>{b.name}</Text>
              <Rating
                reviews={reviews.data.filter((r) => r.business_id === b.id)}
              />
              <Text style={d.small}>
                {b.verification_status === "approved"
                  ? "✓ Verified provider"
                  : "Automotive provider"}
              </Text>
              <Text style={d.small}>{b.city}</Text>
            </View>
            <Icon name="chevron-forward" size={17} color={theme.muted} />
          </Tap>
        ))
      )}
      {!businesses.loading && !recommended.length && (
        <Text style={d.small}>
          No providers found for this city. Change your city or search.
        </Text>
      )}
      {!!search && (
        <View style={d.row}>
          <Tap
            label="Search services"
            onPress={() =>
              router.push({ pathname: "/services", params: { search } })
            }
          >
            <Text style={d.link}>Search Services →</Text>
          </Tap>
          <Tap
            label="Search parts"
            onPress={() =>
              router.push({ pathname: "/parts", params: { search } })
            }
          >
            <Text style={d.link}>Search Parts →</Text>
          </Tap>
        </View>
      )}
    </Screen>
  );
}
const styles = StyleSheet.create({
  top: {
    marginHorizontal: -20,
    marginTop: -4,
    padding: 20,
    paddingBottom: 15,
    gap: 17,
    borderBottomLeftRadius: 22,
    borderBottomRightRadius: 22,
  },
  avatar: {
    width: 29,
    height: 29,
    borderRadius: 15,
    backgroundColor: "#B9D6EB",
    alignItems: "center",
    justifyContent: "center",
  },
  badge: {
    position: "absolute",
    right: 0,
    top: 0,
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: "#E13128",
  },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  action: { width: "22%", flexGrow: 1, alignItems: "center", gap: 8 },
  iconTile: {
    width: "100%",
    height: 64,
    borderRadius: 13,
    backgroundColor: "#FCFCFC",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#EEE",
    boxShadow: "0px 3px 8px rgba(0,0,0,0.04)",
  },
  actionLabel: {
    fontSize: 10,
    lineHeight: 15,
    textAlign: "center",
    color: theme.ink,
    minHeight: 31,
  },
});
