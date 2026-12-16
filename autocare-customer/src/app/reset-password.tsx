import React, { useEffect, useRef, useState } from "react";
import { router } from "expo-router";
import * as Linking from "expo-linking";
import { Body, Button, Card, Field, Heading, Notice, Page } from "../components/ui";
import { db } from "../lib/backend";

export default function ResetPassword() {
  const url = Linking.useLinkingURL();
  const handledUrl = useRef<string | null>(null);
  const [ready, setReady] = useState(false);
  const [note, setNote] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const recoveryUrl = url;
    if (!recoveryUrl || handledUrl.current === recoveryUrl) return;
    handledUrl.current = recoveryUrl;
    let active = true;

    async function establishRecoverySession(recoveryUrl: string) {
      try {
        const parsedUrl = new URL(recoveryUrl);
        const query = new URLSearchParams(parsedUrl.search);
        const fragment = new URLSearchParams(parsedUrl.hash.replace(/^#/, ""));
        const getParam = (key: string) =>
          fragment.get(key) ?? query.get(key);
        const errorDescription = getParam("error_description");
        if (errorDescription) throw new Error(errorDescription);

        const code = getParam("code");
        if (code) {
          const { error } = await db.auth.exchangeCodeForSession(code);
          if (error) throw error;
        } else {
          if (getParam("type") !== "recovery")
            throw new Error("This password reset link is invalid or expired.");
          const accessToken = getParam("access_token");
          const refreshToken = getParam("refresh_token");
          if (!accessToken || !refreshToken)
            throw new Error("This password reset link is invalid or expired.");
          const { error } = await db.auth.setSession({
            access_token: accessToken,
            refresh_token: refreshToken,
          });
          if (error) throw error;
        }
        if (active) setNote("");
      } catch (error) {
        if (active)
          setNote(
            error instanceof Error
              ? error.message
              : "Unable to verify this password reset link.",
          );
      } finally {
        if (active) setReady(true);
      }
    }

    void establishRecoverySession(recoveryUrl);
    return () => {
      active = false;
    };
  }, [url]);

  async function savePassword() {
    if (busy) return;
    setNote("");
    if (password.length < 6) {
      setNote("Use a password with at least 6 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setNote("The passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      const { error } = await db.auth.updateUser({ password });
      if (error) throw error;
      router.replace("/home");
    } catch (error) {
      setNote(
        error instanceof Error ? error.message : "Unable to update password.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <Page title="Reset your password">
      <Card>
        <Heading>Choose a new password</Heading>
        <Body>Enter and confirm your new account password.</Body>
        {!ready ? (
          <Body>Verifying your reset link...</Body>
        ) : (
          <>
            <Notice text={note} />
            {!note && (
              <>
                <Field
                  label="New password"
                  value={password}
                  onChange={setPassword}
                  secure
                  passwordVisible={showPassword}
                  onPasswordVisibilityChange={() =>
                    setShowPassword((visible) => !visible)
                  }
                />
                <Field
                  label="Confirm new password"
                  value={confirmPassword}
                  onChange={setConfirmPassword}
                  secure
                  passwordVisible={showPassword}
                  onPasswordVisibilityChange={() =>
                    setShowPassword((visible) => !visible)
                  }
                />
                <Button
                  title="Save new password"
                  disabled={busy}
                  onPress={savePassword}
                />
              </>
            )}
            {note && (
              <Button
                title="Return to sign in"
                secondary
                onPress={() => router.replace("/")}
              />
            )}
          </>
        )}
      </Card>
    </Page>
  );
}
