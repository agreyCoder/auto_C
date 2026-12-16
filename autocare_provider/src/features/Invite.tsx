import { router } from "expo-router";
import { useState } from "react";
import { Body, Button, Field, Notice, Page } from "../components/ui";
import { useAction } from "../lib/actions";
import { useSession } from "../lib/session";
import { rpc } from "../lib/supabase";
export default function Invite() {
  const s = useSession(),
    a = useAction(),
    { run } = a,
    [token, setToken] = useState("");
  return (
    <Page title="Accept staff invitation">
      <Body>
        Sign in with the email named in your invitation, then paste your
        invitation token.
      </Body>
      <Field label="Invitation token" value={token} onChange={setToken} />
      <Notice message={a.message} />
      <Button
        title="Join business"
        disabled={a.busy}
        onPress={() =>
          run(async () => {
            await rpc("provider_accept_invite", { p_token: token.trim() });
            await s.reload();
            router.replace("/");
          })
        }
      />
    </Page>
  );
}
