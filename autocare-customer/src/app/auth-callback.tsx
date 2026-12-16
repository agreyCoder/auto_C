import React, { useEffect, useState } from "react";
import * as Linking from "expo-linking";
import { router } from "expo-router";
import { db } from "../lib/backend";
import { Screen, Primary } from "../components/design";
import { Busy, Notice } from "../components/ui";
export default function AuthCallback() {
  const url = Linking.useLinkingURL();
  const [error, setError] = useState("");
  useEffect(() => {
    if (!url) return;
    let active = true;
    async function complete() {
      try {
        const parsed = new URL(url!);
        const hash = new URLSearchParams(parsed.hash.slice(1));
        if (
          parsed.searchParams.get("error_description") ||
          hash.get("error_description")
        )
          throw Error(
            parsed.searchParams.get("error_description") ||
              hash.get("error_description") ||
              "Sign in failed",
          );
        const code = parsed.searchParams.get("code");
        const access_token = hash.get("access_token");
        const refresh_token = hash.get("refresh_token");
        if (code) {
          const { error } = await db.auth.exchangeCodeForSession(code);
          if (error) throw error;
        } else if (access_token && refresh_token) {
          const { error } = await db.auth.setSession({
            access_token,
            refresh_token,
          });
          if (error) throw error;
        } else
          throw Error(
            "No sign-in credentials were returned. Try signing in again.",
          );
        if (active) router.replace("/home");
      } catch (e) {
        if (active) setError((e as Error).message);
      }
    }
    void complete();
    return () => {
      active = false;
    };
  }, [url]);
  return (
    <Screen title="Signing in">
      {error ? (
        <>
          <Notice text={error} />
          <Primary
            title="Back to sign in"
            onPress={() => router.replace("/")}
          />
        </>
      ) : (
        <Busy />
      )}
    </Screen>
  );
}
