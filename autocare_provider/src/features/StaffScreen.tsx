import { useCallback, useEffect, useState } from "react";
import { Share, View } from "react-native";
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
import { Staff } from "../lib/models";
import { useSession } from "../lib/session";
import { rpc } from "../lib/supabase";
export default function StaffScreen() {
  const s = useSession(),
    a = useAction(),
    { run } = a,
    [staff, setStaff] = useState<Staff[]>([]),
    [email, setEmail] = useState(""),
    [role, setRole] = useState("staff"),
    [perms, setPerms] = useState<string[]>(["view", "bookings", "messages"]);
  const reload = useCallback(async () => {
    try {
      setStaff(
        await rpc("provider_staff_list", { p_business: s.business!.id }),
      );
    } catch (e) {
      run(async () => {
        throw e;
      });
    }
  }, [s.business, run]);
  useEffect(() => {
    void Promise.resolve().then(reload);
  }, [reload]);
  return (
    <Page
      title="Your team"
      onRefresh={() => {
        void reload();
      }}
    >
      <Notice message={a.message} />
      {staff.map((x) => (
        <Card key={x.id}>
          <Heading>{x.name || x.id.slice(0, 8)}</Heading>
          <Badge status={x.role} />

          <Body>
            {x.available ? "Available" : "Unavailable"} ·{" "}
            {x.permissions.join(", ")}
          </Body>
          {s.role === "owner" && x.role !== "owner" && (
            <>
              <Button
                title={x.available ? "Set unavailable" : "Set available"}
                secondary
                disabled={a.busy}
                onPress={() =>
                  run(async () => {
                    await rpc("provider_manage_staff", {
                      p_business: s.business!.id,
                      p_user: x.id,
                      p_available: !x.available,
                      p_remove: false,
                    });
                    await reload();
                  })
                }
              />
              <Button
                title="Remove staff access"
                secondary
                disabled={a.busy}
                onPress={() =>
                  run(async () => {
                    await rpc("provider_manage_staff", {
                      p_business: s.business!.id,
                      p_user: x.id,
                      p_available: false,
                      p_remove: true,
                    });
                    await reload();
                  })
                }
              />
            </>
          )}
        </Card>
      ))}
      {s.role === "owner" && (
        <Card>
          <Heading>Invite a colleague</Heading>
          <Field label="Colleague email" value={email} onChange={setEmail} />
          <View style={styles.row}>
            {["staff", "manager"].map((r) => (
              <Button
                key={r}
                title={r}
                secondary={r !== role}
                onPress={() => setRole(r)}
              />
            ))}
          </View>
          <Body>
            Managers receive all operational permissions. Staff receive only the
            permissions below.
          </Body>
          {[
            "view",
            "bookings",
            "services",
            "products",
            "inventory",
            "orders",
            "quotes",
            "messages",
            "staff",
            "dispatch",
            "finance",
          ].map((p) => (
            <Button
              key={p}
              title={(perms.includes(p) ? "✓ " : "") + p}
              secondary={!perms.includes(p)}
              onPress={() =>
                setPerms(
                  perms.includes(p)
                    ? perms.filter((x) => x !== p)
                    : [...perms, p],
                )
              }
            />
          ))}
          <Button
            title="Create & share invitation"
            disabled={a.busy}
            onPress={() =>
              run(async () => {
                const token = await rpc<string>("provider_staff_invite", {
                  p_business: s.business!.id,
                  p_email: email,
                  p_role: role,
                  p_permissions: perms,
                });
                await Share.share({
                  message:
                    "AutoCare Provider invitation for " +
                    email +
                    ". Sign in with that email, then enter this token in Accept invitation: " +
                    token +
                    ". Expires in 7 days.",
                });
              }, "Invitation created")
            }
          />
        </Card>
      )}
    </Page>
  );
}
