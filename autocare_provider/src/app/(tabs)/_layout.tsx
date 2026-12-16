import { Ionicons } from "@expo/vector-icons";
import { Redirect, Tabs } from "expo-router";
import { Busy, C } from "../../components/ui";
import { useSession } from "../../lib/session";
export default function Layout() {
  const s = useSession();
  if (!s.ready || (s.session && !s.loaded)) return <Busy />;
  if (!s.session || !s.business) return <Redirect href="/" />;
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: C.primary,
        tabBarStyle: { height: 70, paddingBottom: 12 },
        tabBarIcon: ({ color, size }) => (
          <Ionicons name="grid-outline" color={color} size={size} />
        ),
      }}
    >
      <Tabs.Screen name="dashboard" options={{ title: "Dashboard" }} />
      <Tabs.Screen name="bookings" options={{ title: "Bookings" }} />
      <Tabs.Screen name="inventory" options={{ title: "Inventory" }} />
      <Tabs.Screen name="profile" options={{ title: "Profile" }} />
    </Tabs>
  );
}
