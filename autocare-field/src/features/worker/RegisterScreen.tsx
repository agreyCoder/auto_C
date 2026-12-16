import React, { useState } from "react";
import { router, Redirect } from "expo-router";
import {
  Page,
  Card,
  Field,
  Button,
  Heading,
  Notice,
  styles,
  C,
} from "../../components/ui";
import { Ionicons } from "@expo/vector-icons";
import { Pressable, Text, View } from "react-native";
import { useSession } from "../../lib/session";
import { rpc } from "../../lib/supabase";
import { useList } from "../../lib/useList";
import { defaultFieldRoles, FieldRoleDefinition } from "../../lib/roles";
import { WorkerRole } from "../../lib/models";
export default function RegisterScreen() {
  const { session, profile, worker, roles, reload, t } = useSession();
  const catalog=useList<FieldRoleDefinition>("field_role_catalog",{},"role");
  const definitions=catalog.data.length?catalog.data:defaultFieldRoles;
  const choices=definitions.filter(c=>c.enabled).map(c=>c.role);
  const orderedChoices=[...defaultFieldRoles.map(c=>c.role).filter(r=>choices.includes(r)),...choices.filter(r=>!defaultFieldRoles.some(c=>c.role===r))];
  const [values, setValues] = useState({
    name: profile?.full_name || "",
    phone: profile?.phone || "",
    city: worker?.city || "Dar es Salaam",
    area: worker?.service_area || "",
    vehicle: "",
    registration: "",
  });
  const [selected, setSelected] = useState<WorkerRole[]>(
    roles.length ? roles.map((x) => x.role) : ["Mechanic"],
  );
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  if (!session) return <Redirect href="/auth" />;
  const field = (k: keyof typeof values, label: string) => (
    <Field
      key={k}
      label={label}
      value={values[k]}
      onChange={(v) => setValues((x) => ({ ...x, [k]: v }))}
    />
  );
  async function save() {
    setBusy(true);
    try {
      await rpc("register_worker", {
        p_name: values.name,
        p_phone: values.phone,
        p_city: values.city,
        p_area: values.area,
        p_roles: selected,
        p_vehicle: values.vehicle,
        p_registration: values.registration,
      });
      await reload();
      router.replace("/documents");
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Page
      title={t("register")}
      subtitle="Join Tanzania’s trusted roadside support network."
    >
      <Card>
        {field("name", t("name"))}
        {field("phone", t("phone"))}
        <Heading>{t("role")}</Heading>
        <View style={styles.row}>
          {orderedChoices.map(
            (role) => (
              <Pressable
                key={role}
                accessibilityRole="button"
                accessibilityState={{ selected: selected.includes(role) }}
                onPress={() =>
                  setSelected((r) =>
                    r.includes(role)
                      ? r.filter((x) => x !== role)
                      : [...r, role],
                  )
                }
                style={{
                  flex: 1,
                  minWidth: 85,
                  borderWidth: 1,
                  borderColor: selected.includes(role) ? C.primary : C.line,
                  backgroundColor: selected.includes(role)
                    ? "#F8ECEB"
                    : "white",
                  borderRadius: 12,
                  paddingVertical: 18,
                  alignItems: "center",
                  gap: 8,
                }}
              >
                <Ionicons
                  name={
                    role === "Mechanic"
                      ? "construct"
                      : role === "Driver"
                        ? "car-sport"
                        : "bus"
                  }
                  size={30}
                  color={C.primary}
                />
                <Text style={{ fontSize: 12, fontWeight: "600", color: C.ink }}>
                  {role}
                </Text>
              </Pressable>
            ),
          )}
        </View>
        {field("city", t("city"))}
        {field("area", t("area"))}
        {selected.some(x=>definitions.some(c=>c.role===x&&c.requires_vehicle)) && (
          <>
            {field("vehicle", t("vehicleDescription"))}
            {field("registration", t("registration"))}
          </>
        )}
        <Notice message={message || catalog.error} />
        <Button
          title={t("continue")}
          disabled={busy || !selected.length}
          onPress={save}
        />
      </Card>
    </Page>
  );
}
