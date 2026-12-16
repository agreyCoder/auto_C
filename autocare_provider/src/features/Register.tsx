import * as Crypto from "expo-crypto";
import { router } from "expo-router";
import { useState } from "react";
import { Body, Button, Card, Field, Notice, Page } from "../components/ui";
import { useAction } from "../lib/actions";
import { useSession } from "../lib/session";
import { rpc } from "../lib/supabase";
export default function Register() {
  const s = useSession(),
    a = useAction();
  const { run } = a;
  const [id] = useState(Crypto.randomUUID),
    [validationError, setValidationError] = useState(""),
    [f, setF] = useState({
      name: "",
      owner: "",
      phone: "",
      email: s.session?.user.email || "",
      city: "Dar es Salaam",
      address: "",
      description: "",
      area: "",
    }),
    [caps, setCaps] = useState<string[]>(["garage"]);
  const createBusiness = () => {
    const required = [
      ["Business name", f.name, 2],
      ["Owner name", f.owner, 2],
      ["Phone number", f.phone, 7],
      ["City", f.city, 2],
      ["Address", f.address, 5],
    ] as const;
    const invalid = required.find(([, value, min]) => value.trim().length < min);
    if (invalid) {
      setValidationError(`${invalid[0]} must be at least ${invalid[2]} characters.`);
      return;
    }
    if (!caps.length) {
      setValidationError("Select at least one business capability.");
      return;
    }
    setValidationError("");
    void run(async () => {
      const b = await rpc<string>("provider_register", {
        p_id: id,
        p_name: f.name,
        p_owner: f.owner,
        p_phone: f.phone,
        p_email: f.email,
        p_city: f.city,
        p_address: f.address,
        p_description: f.description,
        p_area: f.area,
        p_capabilities: caps,
      });
      await s.reload();
      s.select(b);
      router.replace("/verification");
    });
  };
  return (
    <Page title="Register your business">
      <Body>
        Select the services you provide. An administrator approves each
        capability.
      </Body>
      {Object.entries(f).map(([k, v]) => (
        <Field
          key={k}
          label={k.replaceAll("_", " ")}
          value={v}
          onChange={(v) => setF({ ...f, [k]: v })}
        />
      ))}
      <Card>
        {[
          "garage",
          "parts",
          "dealer",
          "rental",
          "towing",
          "driver",
          "wash",
        ].map((c) => (
          <Button
            key={c}
            title={(caps.includes(c) ? "✓ " : "") + c}
            secondary={!caps.includes(c)}
            onPress={() =>
              setCaps(
                caps.includes(c) ? caps.filter((x) => x !== c) : [...caps, c],
              )
            }
          />
        ))}
      </Card>
      <Notice message={a.message} />
      <Notice message={validationError} />
      <Button
        title="Create business"
        disabled={a.busy}
        onPress={createBusiness}
      />
    </Page>
  );
}
