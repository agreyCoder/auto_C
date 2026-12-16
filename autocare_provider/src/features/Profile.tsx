import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Switch } from "react-native";
import {
  Badge,
  Body,
  Button,
  Card,
  Field,
  Heading,
  Notice,
  Page,
} from "../components/ui";
import { useAction } from "../lib/actions";
import { useSession } from "../lib/session";
import { query, rpc, supabase } from "../lib/supabase";
export default function Profile() {
  const s = useSession(),
    a = useAction(),
    { run } = a,
    b = s.business!;
  const [f, setF] = useState({
      name: b.name,
      phone: b.contact_phone || "",
      email: b.contact_email || "",
      address: b.address || "",
      city: b.city,
      description: b.description || "",
      area: b.service_area || "",
      radius: String(b.service_radius_km || 20),
    }),
    [hours, setHours] = useState(
      Array.from({ length: 7 }, (_, day) => ({
        day,
        opens: "08:00",
        closes: "18:00",
        closed: day === 0,
      })),
    ),
    [notify, setNotify] = useState(b.notifications_enabled);
  useEffect(() => {
    query<{ day: number; opens: string; closes: string; closed: boolean }>(
      "business_hours",
      { business_id: b.id },
      0,
      7,
      "day",
    )
      .then((h) => {
        if (h.length === 7) setHours(h.sort((a, b) => a.day - b.day));
      })
      .catch((e) =>
        run(async () => {
          throw e;
        }),
      );
  }, [b.id, run]);
  return (
    <Page title="Business profile">
      <Badge status={b.verification_status} />
      <Card>
        <Heading>Switch business</Heading>
        {s.businesses.map((x) => (
          <Button
            key={x.id}
            title={x.name}
            secondary={x.id !== b.id}
            onPress={() => s.select(x.id)}
          />
        ))}
        <Button
          title="Register another business"
          secondary
          onPress={() => router.push("/register")}
        />
        <Button
          title="Accept staff invitation"
          secondary
          onPress={() => router.push("/invite")}
        />
      </Card>
      {Object.entries(f).map(([k, v]) => (
        <Field
          key={k}
          label={k}
          value={v}
          onChange={(v) => setF({ ...f, [k]: v })}
        />
      ))}
      <Heading>Opening hours</Heading>
      {hours.map((h, i) => (
        <Card key={h.day}>
          <Heading>
            {
              [
                "Sunday",
                "Monday",
                "Tuesday",
                "Wednesday",
                "Thursday",
                "Friday",
                "Saturday",
              ][h.day]
            }
          </Heading>
          <Body>Closed</Body>
          <Switch
            value={h.closed}
            onValueChange={(v) =>
              setHours(hours.map((x, n) => (n === i ? { ...x, closed: v } : x)))
            }
          />
          <Field
            label="Opens HH:mm"
            value={h.opens}
            onChange={(v) =>
              setHours(hours.map((x, n) => (n === i ? { ...x, opens: v } : x)))
            }
          />
          <Field
            label="Closes HH:mm"
            value={h.closes}
            onChange={(v) =>
              setHours(hours.map((x, n) => (n === i ? { ...x, closes: v } : x)))
            }
          />
        </Card>
      ))}
      <Body>In-app notifications</Body>
      <Switch value={notify} onValueChange={setNotify} />
      <Notice message={a.message} />
      <Button
        title="Save business details"
        disabled={a.busy || s.role !== "owner"}
        onPress={() =>
          run(async () => {
            await rpc("provider_update_profile", {
              p_business: b.id,
              p_name: f.name,
              p_phone: f.phone,
              p_email: f.email,
              p_address: f.address,
              p_city: f.city,
              p_description: f.description,
              p_area: f.area,
              p_radius: Number(f.radius),
              p_notifications: notify,
              p_hours: hours,
            });
            await s.reload();
          })
        }
      />
      <Button
        title="Verification documents"
        secondary
        onPress={() => router.push("/verification")}
      />
      <Button
        title="Request more capabilities"
        secondary
        disabled={s.role !== "owner" || a.busy}
        onPress={() => router.push("/listings")}
      />
      <Button
        title={s.lang === "en" ? "Switch to Kiswahili" : "Switch to English"}
        secondary
        onPress={() => s.setLang(s.lang === "en" ? "sw" : "en")}
      />
      <Button
        title="Reset password"
        secondary
        onPress={() =>
          run(async () => {
            const { error } = await supabase.auth.resetPasswordForEmail(
              s.session!.user.email!,
              {
                redirectTo:
                  process.env.EXPO_PUBLIC_AUTH_REDIRECT_URL ||
                  "autocareprovider://reset",
              },
            );
            if (error) throw error;
          }, "Check your email")
        }
      />
      <Button
        title="Sign out"
        secondary
        onPress={() =>
          run(async () => {
            await supabase.auth.signOut();
            router.replace("/");
          }, "")
        }
      />
    </Page>
  );
}
