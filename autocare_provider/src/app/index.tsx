import { Redirect, router } from "expo-router";
import { useState } from "react";
import { Body, Busy, Button, Card, Hero, Notice, Page } from "../components/ui";
import AuthScreen from "../features/AuthScreen";
import { useSession } from "../lib/session";
export default function Index() {
  const s = useSession();
  const [start, setStart] = useState(false);
  if (!s.ready) return <Busy />;
  if (!s.session)
    return start ? (
      <AuthScreen />
    ) : (
      <Page title="AutoCare Provider">
        <Hero
          title="Grow your business"
          subtitle="Serve drivers. Manage your team. Keep Tanzania moving."
        />
        <Card>
          <Body>Bookings, parts, quotes and earnings in one place.</Body>
          <Button title="Get started" onPress={() => setStart(true)} />
        </Card>
      </Page>
    );
  if (!s.loaded) return <Busy />;
  if (s.business) return <Redirect href="/(tabs)/dashboard" />;
  return (
    <Page title="Welcome, partner">
      <Notice message={s.error} />
      <Body>Register a business or accept your staff invitation.</Body>
      <Button
        title="Register business"
        onPress={() => router.push("/register")}
      />
      <Button
        title="Accept invitation"
        onPress={() => router.push("/invite")}
      />
      <Button
        title="Sign out"
        secondary
        onPress={() => {
          void import("../lib/supabase").then((x) => x.supabase.auth.signOut());
        }}
      />
    </Page>
  );
}
