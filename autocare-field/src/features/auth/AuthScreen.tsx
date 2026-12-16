import { Pressable, Text } from "react-native";
import React, { useState } from "react";
import { Redirect, router } from "expo-router";
import { Page, Field, Button, Notice, Busy, C } from "../../components/ui";
import { useSession } from "../../lib/session";
import { configured, supabase } from "../../lib/supabase";
export default function AuthScreen({ reset = false }: { reset?: boolean }) {
  const { session, ready, t } = useSession();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [signup, setSignup] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  if (!ready) return <Busy />;
  if (session && !reset) return <Redirect href="/(tabs)/home" />;
  async function submit(forgot = false) {
    setBusy(true);
    setMessage("");
    try {
      if (!configured) throw new Error(t("configure"));
      if (reset) {
        if (password.length < 8) throw new Error("Use at least 8 characters");
        const { error } = await supabase.auth.updateUser({ password });
        if (error) throw error;
        router.replace("/(tabs)/home");
      } else if (forgot) {
        const { error } = await supabase.auth.resetPasswordForEmail(
          email.trim(),
          {
            redirectTo:
              process.env.EXPO_PUBLIC_AUTH_REDIRECT_URL ||
              "autocarefield://reset",
          },
        );
        if (error) throw error;
        setMessage(t("checkEmail"));
      } else {
        if (!/^\S+@\S+\.\S+$/.test(email))
          throw new Error("Enter a valid email");
        if (password.length < 8) throw new Error("Use at least 8 characters");
        const result = signup
          ? await supabase.auth.signUp({
              email: email.trim(),
              password,
              options: { data: { full_name: name } },
            })
          : await supabase.auth.signInWithPassword({
              email: email.trim(),
              password,
            });
        if (result.error) throw result.error;
        if (signup) setMessage(t("checkEmail"));
      }
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Page
      variant="auth"
      title={reset ? t("changePassword") : signup ? t("signUp") : t("signIn")}
      subtitle="Welcome back. Sign in to your field account."
    >
      {signup && <Field label={t("name")} value={name} onChange={setName} />}
      {!reset && <Field label={t("email")} value={email} onChange={setEmail} />}
      <Field
        label={reset ? t("newPassword") : t("password")}
        value={password}
        onChange={setPassword}
        secure
      />
      <Notice message={message} />
      <Button
        title={reset ? t("save") : signup ? t("signUp") : t("signIn")}
        disabled={busy}
        onPress={() => submit()}
      />
      {!reset && (
        <>
          <Pressable
            accessibilityRole="button"
            onPress={() => setSignup(!signup)}
            style={{ alignItems: "center", padding: 12 }}
          >
            <Text style={{ color: C.primary, fontWeight: "600" }}>
              {signup ? t("signIn") : "Don’t have an account? Sign up"}
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            disabled={busy}
            onPress={() => submit(true)}
            style={{ alignItems: "center", padding: 10 }}
          >
            <Text style={{ color: C.primary }}>{t("resetPassword")}</Text>
          </Pressable>
        </>
      )}
    </Page>
  );
}
