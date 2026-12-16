import { Stack } from "expo-router";
import { C } from "../components/ui";
import { SessionProvider } from "../lib/session";
export default function Layout() {
  return (
    <SessionProvider>
      <Stack
        screenOptions={{
          headerTintColor: C.primary,
          headerTitle: "AutoCare Provider",
          headerBackButtonDisplayMode: "minimal",
        }}
      >
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      </Stack>
    </SessionProvider>
  );
}
