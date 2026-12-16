import * as Crypto from "expo-crypto";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Switch } from "react-native";
import { Body, Button, Field, Heading, Notice, Page } from "../components/ui";
import { useAction } from "../lib/actions";
import { Service } from "../lib/models";
import { minor } from "../lib/money";
import { useSession } from "../lib/session";
import { query, rpc } from "../lib/supabase";
import { useList } from "../lib/useList";
export default function ServiceForm() {
  const { id: existing } = useLocalSearchParams<{ id: string }>(),
    s = useSession(),
    a = useAction();
  const { run } = a;
  const [id] = useState(existing || Crypto.randomUUID()),
    [f, setF] = useState({
      name: "",
      description: "",
      price: "0",
      duration: "60",
      area: s.business!.service_area || "",
    }),
    [active, setActive] = useState(true),
    [category, setCategory] = useState<string | null>(null);
  const categories = useList<{ id: string; name: string }>(
    "service_categories",
    {},
    "name",
  );
  useEffect(() => {
    if (existing)
      query<Service>("services", { id: existing }, 0, 1, "")
        .then((r) => {
          if (!r[0]) throw Error("Service unavailable");
          const x = r[0];
          setF({
            name: x.name,
            description: x.description || "",
            price: String(Number(x.base_price_minor) / 100),
            duration: String(x.duration_minutes),
            area: x.service_area || "",
          });
          setActive(x.active);
          setCategory(x.category_id);
        })
        .catch((e) =>
          run(async () => {
            throw e;
          }),
        );
  }, [existing, run]);
  return (
    <Page title={existing ? "Edit service" : "Add service"}>
      {Object.entries(f).map(([k, v]) => (
        <Field
          key={k}
          label={k === "price" ? "Price (TSh)" : k}
          value={v}
          onChange={(v) => setF({ ...f, [k]: v })}
        />
      ))}
      <Heading>Category</Heading>
      {categories.data.map((c) => (
        <Button
          key={c.id}
          title={c.name}
          secondary={category !== c.id}
          onPress={() => setCategory(c.id)}
        />
      ))}
      <Body>Active</Body>
      <Switch value={active} onValueChange={setActive} />
      <Notice message={a.message || categories.error} />
      <Button
        title="Save service"
        disabled={a.busy}
        onPress={() =>
          run(async () => {
            await rpc("provider_save_service", {
              p_id: id,
              p_business: s.business!.id,
              p_name: f.name,
              p_description: f.description,
              p_price: minor(f.price),
              p_duration: Number(f.duration),
              p_category: category,
              p_area: f.area,
              p_active: active,
            });
            router.back();
          })
        }
      />
    </Page>
  );
}
