import { Redirect, router } from "expo-router";
import { useState } from "react";
import {
  Busy,
  Button,
  Card,
  Field,
  Hero,
  Notice,
  Page,
} from "../components/ui";
import { useSession } from "../lib/session";
import { configured, supabase } from "../lib/supabase";
export default function AuthScreen({ reset = false }: { reset?: boolean }) {
  const { session, ready, t } = useSession();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [signup, setSignup] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  if (!ready) return <Busy />;
  if (session && !reset) return <Redirect href="/" />;
  async function submit(forgot = false) {
    setBusy(true);
    setMessage("");
    try {
      if (!configured) throw new Error(t("configure"));
      if (reset) {
        if (password.length < 8) throw new Error("Use at least 8 characters");
        const { error } = await supabase.auth.updateUser({ password });
        if (error) throw error;
        router.replace("/");
      } else if (forgot) {
        const { error } = await supabase.auth.resetPasswordForEmail(
          email.trim(),
          {
            redirectTo:
              process.env.EXPO_PUBLIC_AUTH_REDIRECT_URL ||
              "autocareprovider://reset",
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
    <Page title={reset ? t("changePassword") : t("app")}>
      <Hero title={t("tagline")} subtitle={t("welcomeBody")} />
      <Card>
        {signup && <Field label={t("name")} value={name} onChange={setName} />}{" "}
        {!reset && (
          <Field label={t("email")} value={email} onChange={setEmail} />
        )}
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
            <Button
              secondary
              title={signup ? t("signIn") : t("signUp")}
              onPress={() => setSignup(!signup)}
            />
            <Button
              secondary
              title={t("resetPassword")}
              onPress={() => submit(true)}
            />
          </>
        )}
      </Card>
    </Page>
  );
}
