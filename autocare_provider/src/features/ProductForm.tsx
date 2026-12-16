import * as Crypto from "expo-crypto";
import * as ImagePicker from "expo-image-picker";
import { useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Image, Switch } from "react-native";
import {
  Body,
  Button,
  Card,
  Field,
  Heading,
  Notice,
  Page,
} from "../components/ui";
import { useAction } from "../lib/actions";
import { Product } from "../lib/models";
import { minor } from "../lib/money";
import { useSession } from "../lib/session";
import { query, rpc, signed, upload } from "../lib/supabase";
import { useList } from "../lib/useList";
export default function ProductForm() {
  const { id: existing } = useLocalSearchParams<{ id: string }>(),
    s = useSession(),
    a = useAction();
  const { run } = a;
  const [id] = useState(existing || Crypto.randomUUID()),
    [saved, setSaved] = useState(!!existing),
    [f, setF] = useState({
      name: "",
      brand: "",
      part: "",
      oem: "",
      description: "",
      price: "0",
      stock: "0",
      condition: "new",
      threshold: "5",
      make: "",
      model: "",
      year_from: "",
      year_to: "",
    }),
    [published, setPublished] = useState(false),
    [delta, setDelta] = useState(""),
    [adjustKey, setAdjustKey] = useState(Crypto.randomUUID),
    [reason, setReason] = useState(""),
    [images, setImages] = useState<string[]>([]);
  const moves = useList<{
    id: string;
    delta: number;
    reason: string;
    created_at: string;
  }>("inventory_movements", { product_id: id });
  const load = useCallback(async () => {
    const r = await query<Product>("products", { id }, 0, 1, "");
    if (r[0]) {
      const x = r[0],
        c = (
          await query<{
            make: string;
            model: string;
            year_from: number;
            year_to: number;
          }>("product_vehicle_compatibility", { product_id: id }, 0, 30, "")
        )[0];
      setF({
        name: x.name,
        brand: x.brand || "",
        part: x.part_number || "",
        oem: x.oem_reference || "",
        description: x.description || "",
        price: String(Number(x.price_minor) / 100),
        stock: String(x.stock_quantity),
        condition: x.condition,
        threshold: String(x.low_stock_at),
        make: c?.make || "",
        model: c?.model || "",
        year_from: c?.year_from ? String(c.year_from) : "",
        year_to: c?.year_to ? String(c.year_to) : "",
      });
      setPublished(x.status === "published");
    }
    const im = await query<{ object_path: string }>(
      "product_images",
      { product_id: id },
      0,
      10,
      "",
    );
    setImages(
      await Promise.all(
        im.map((x) => signed("provider-products", x.object_path)),
      ),
    );
  }, [id]);
  useEffect(() => {
    if (existing) void Promise.resolve().then(() => run(load, ""));
  }, [existing, run, load]);
  return (
    <Page title={existing ? "Edit product" : "Add product"}>
      <Body>
        Stock is adjusted through the inventory ledger after creation.
        Compatibility claims require administrator verification.
      </Body>
      {Object.entries(f).map(([k, v]) => (
        <Field
          key={k}
          label={
            k === "price"
              ? "Price (TSh)"
              : k === "stock" && saved
                ? "Current stock (read only; use adjustment below)"
                : k
          }
          value={v}
          onChange={(v) => {
            if (k !== "stock" || !saved) setF({ ...f, [k]: v });
          }}
        />
      ))}
      <Body>Publish product</Body>
      <Switch value={published} onValueChange={setPublished} />
      <Notice message={a.message || moves.error} />
      <Button
        title="Save product"
        disabled={a.busy}
        onPress={() =>
          run(async () => {
            await rpc("provider_save_product", {
              p_id: id,
              p_business: s.business!.id,
              p_name: f.name,
              p_brand: f.brand,
              p_part: f.part,
              p_oem: f.oem,
              p_description: f.description,
              p_price: minor(f.price),
              p_stock: Number(f.stock),
              p_condition: f.condition,
              p_threshold: Number(f.threshold),
              p_publish: published,
              p_compatibility:
                f.make && f.model
                  ? [
                      {
                        make: f.make,
                        model: f.model,
                        year_from: f.year_from ? Number(f.year_from) : null,
                        year_to: f.year_to ? Number(f.year_to) : null,
                      },
                    ]
                  : [],
            });
            setSaved(true);
            await load();
            await moves.refresh();
          })
        }
      />
      {saved && (
        <>
          <Button
            title="Add product image"
            secondary
            disabled={a.busy}
            onPress={() =>
              run(async () => {
                const result = await ImagePicker.launchImageLibraryAsync({
                  mediaTypes: ["images"],
                  quality: 1,
                });
                if (result.canceled) return;
                const x = result.assets[0],
                  path =
                    s.business!.id +
                    "/" +
                    id +
                    "/" +
                    Crypto.randomUUID() +
                    ".jpg";
                await upload(
                  "provider-products",
                  path,
                  x.uri,
                  x.mimeType || "image/jpeg",
                );
                await rpc("provider_add_product_image", {
                  p_product: id,
                  p_path: path,
                });
                await load();
              })
            }
          />
          {images.map((uri) => (
            <Image
              key={uri}
              source={{ uri }}
              style={{ width: "100%", height: 200, borderRadius: 20 }}
            />
          ))}
          <Heading>Stock adjustment</Heading>
          <Field
            label="Signed quantity, e.g. 5 or -2"
            value={delta}
            onChange={setDelta}
          />
          <Field
            label="Adjustment reason"
            value={reason}
            onChange={setReason}
          />
          <Button
            title="Record stock adjustment"
            disabled={a.busy || !s.can("inventory")}
            onPress={() =>
              run(async () => {
                await rpc("provider_inventory_adjust", {
                  p_id: adjustKey,
                  p_product: id,
                  p_delta: Number(delta),
                  p_reason: reason,
                });
                await load();
                await moves.refresh();
                setDelta("");
                setAdjustKey(Crypto.randomUUID());
              })
            }
          />
          {moves.data.map((m) => (
            <Card key={m.id}>
              <Heading>
                {m.delta > 0 ? "+" : ""}
                {m.delta}
              </Heading>
              <Body>
                {m.reason} · {new Date(m.created_at).toLocaleString()}
              </Body>
            </Card>
          ))}
          {moves.more && (
            <Button title="More stock movements" onPress={moves.loadMore} />
          )}
        </>
      )}
    </Page>
  );
}
