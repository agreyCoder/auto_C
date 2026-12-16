import React, { useEffect, useState } from "react";
import { Redirect } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  Image,
  Pressable,
  Text,
  TextInput,
  Platform,
  StyleSheet,
  View,
} from "react-native";
import * as Linking from "expo-linking";
import { art, d, Icon, Screen, theme } from "../components/design";
import { Field, Button, Notice, Busy } from "../components/ui";
import { useStateStore } from "../lib/state";
import { db, configured, insert } from "../lib/backend";

const SPLASH_DURATION_MS = 2800;

export default function Auth() {
  const { session, ready } = useStateStore();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [signup, setSignup] = useState(false);
  const [forgotPassword, setForgotPassword] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showSplash, setShowSplash] = useState(true);
  const [onboarding, setOnboarding] = useState(false);
  const [slide, setSlide] = useState(0);
  useEffect(() => {
    AsyncStorage.getItem("autocare-onboarding-v1").then((v) =>
      setOnboarding(!v),
    );
    const timeout = setTimeout(() => setShowSplash(false), SPLASH_DURATION_MS);
    return () => clearTimeout(timeout);
  }, []);

  if (showSplash) {
    return (
      <View style={styles.splashWrap}>
        <Image
          source={art.splash}
          style={styles.splashVideo}
          resizeMode="cover"
        />
      </View>
    );
  }

  if (!showSplash && onboarding && !session)
    return (
      <Screen>
        <Pressable
          accessibilityRole="button"
          onPress={finishOnboarding}
          style={{ alignSelf: "flex-end", padding: 12 }}
        >
          <Text style={d.link}>Skip</Text>
        </Pressable>
        <View style={{ flex: 1, justifyContent: "center", gap: 18 }}>
          <Text
            style={{
              fontSize: 27,
              lineHeight: 34,
              fontWeight: "700",
              textAlign: "center",
              paddingHorizontal: 15,
            }}
          >
            {
              [
                "Find Trusted Automotive Services Near You",
                "Quality Parts for Every Journey",
                "Get Roadside Help When You Need It",
                "Your Car. Our Care.",
              ][slide]
            }
          </Text>
          <Text
            style={{
              textAlign: "center",
              fontSize: 15,
              lineHeight: 23,
              paddingHorizontal: 25,
              color: theme.ink,
            }}
          >
            {
              [
                "Book garages, buy spare parts, get roadside assistance, rent cars and more.",
                "Find spare parts, check availability and order from local suppliers.",
                "Request emergency assistance and share your location with your provider.",
                "Manage your vehicles, bookings and conversations in one app.",
              ][slide]
            }
          </Text>
          <Image
            source={art.onboarding}
            style={{ width: "100%", height: 290 }}
            resizeMode="cover"
          />
          <View
            style={{ flexDirection: "row", justifyContent: "center", gap: 9 }}
          >
            {[0, 1, 2, 3].map((x) => (
              <View
                key={x}
                style={{
                  width: 7,
                  height: 7,
                  borderRadius: 4,
                  backgroundColor: x === slide ? theme.orange : "#D6D6D6",
                }}
              />
            ))}
          </View>
        </View>
        <Button
          title={slide === 3 ? "Get Started" : "Next"}
          onPress={() =>
            slide === 3 ? finishOnboarding() : setSlide(slide + 1)
          }
        />
      </Screen>
    );
  function finishOnboarding() {
    void AsyncStorage.setItem("autocare-onboarding-v1", "seen");
    setOnboarding(false);
  }
  if (!ready) return <Busy />;
  if (session) return <Redirect href="/home" />;
  async function social(provider: "google" | "apple") {
    setNote("");
    try {
      if (!configured)
        throw new Error("Set your existing Supabase configuration in .env.");
      const redirectTo = Linking.createURL("auth-callback");
      const { data, error } = await db.auth.signInWithOAuth({
        provider,
        options: { redirectTo, skipBrowserRedirect: Platform.OS !== "web" },
      });
      if (error) throw error;
      if (Platform.OS !== "web" && data.url) await Linking.openURL(data.url);
    } catch (e) {
      setNote((e as Error).message);
    }
  }
  async function submit() {
    setBusy(true);
    setNote("");
    try {
      if (!configured)
        throw new Error("Set Supabase keys in .env and restart Expo.");
      if (!email.trim()) throw new Error("Enter your email address.");
      if (forgotPassword) {
        const { error } = await db.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: "autocare://reset-password",
        });
        if (error) throw error;
        setNote(
          "If an account exists for this email, a reset link is on its way.",
        );
      } else if (signup) {
        const { error } = await db.auth.signUp({
          email: email.trim(),
          password,
          options: { data: { full_name: name } },
        });
        if (error) throw error;
        setNote(
          "Account created. Confirm your email if required, then sign in.",
        );
      } else {
        const { data, error } = await db.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error) throw error;
        if (data.user)
          await insert("notifications", {
            recipient_id: data.user.id,
            title: "Signed in",
            body: "You signed in to your AutoCare account.",
          });
      }
    } catch (e) {
      setNote((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Screen>
      <View
        style={{
          flex: 1,
          justifyContent: "center",
          gap: 14,
          paddingBottom: 20,
        }}
      >
        <Image
          source={art.logo}
          style={{
            width: 175,
            height: 107,
            alignSelf: "center",
            marginBottom: 8,
          }}
          resizeMode="contain"
        />
        <Text style={{ fontSize: 25, fontWeight: "700", textAlign: "center" }}>
          {forgotPassword
            ? "Reset Password"
            : signup
              ? "Create Account"
              : "Welcome Back"}
        </Text>
        <Text
          style={{
            fontSize: 14,
            textAlign: "center",
            color: theme.ink,
            marginBottom: 15,
          }}
        >
          {signup ? "Start your AutoCare journey" : "Sign in to your account"}
        </Text>
        {signup && <Field label="Full name" value={name} onChange={setName} />}
        <View style={[d.input, d.row]}>
          <Icon name="call-outline" color={theme.muted} size={20} />
          <TextInput
            accessibilityLabel="Email address"
            placeholder="Email address"
            placeholderTextColor={theme.muted}
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            style={{ flex: 1, fontSize: 14, color: theme.ink }}
          />
        </View>
        {!forgotPassword && (
          <View style={[d.input, d.row]}>
            <Icon name="lock-closed-outline" color={theme.muted} size={20} />
            <TextInput
              accessibilityLabel="Password"
              placeholder="Password"
              value={password}
              onChangeText={setPassword}
              secureTextEntry={!showPassword}
              style={{ flex: 1, fontSize: 14, color: theme.ink }}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                showPassword ? "Hide password" : "Show password"
              }
              onPress={() => setShowPassword(!showPassword)}
            >
              <Icon
                name={showPassword ? "eye-off-outline" : "eye-outline"}
                color={theme.muted}
                size={20}
              />
            </Pressable>
          </View>
        )}
        {!forgotPassword && !signup && (
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              setForgotPassword(true);
              setNote("");
            }}
            style={{ alignSelf: "flex-end" }}
          >
            <Text style={{ fontSize: 13, fontWeight: "600" }}>
              Forgot password?
            </Text>
          </Pressable>
        )}
        <Notice text={note} />
        <Button
          title={
            forgotPassword
              ? "Send reset link"
              : signup
                ? "Create account"
                : "Sign in"
          }
          disabled={busy}
          onPress={submit}
        />
        {forgotPassword ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => setForgotPassword(false)}
          >
            <Text style={[d.link, { textAlign: "center" }]}>
              Back to sign in
            </Text>
          </Pressable>
        ) : (
          <>
            {!signup && (
              <>
                <Text
                  style={{ fontSize: 14, textAlign: "center", marginTop: 14 }}
                >
                  Or continue with
                </Text>
                <View
                  style={{
                    flexDirection: "row",
                    justifyContent: "center",
                    gap: 18,
                  }}
                >
                  {(["google", "apple"] as const).map((provider) => (
                    <Pressable
                      key={provider}
                      accessibilityRole="button"
                      accessibilityLabel={`Sign in with ${provider}`}
                      onPress={() => void social(provider)}
                      style={{
                        height: 55,
                        width: 64,
                        borderWidth: 1,
                        borderColor: "#DDD",
                        borderRadius: 13,
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      {provider === "apple" ? (
                        <Icon name="logo-apple" color="black" size={28} />
                      ) : (
                        <Text
                          style={{
                            fontSize: 29,
                            fontWeight: "700",
                            color: "#4285F4",
                          }}
                        >
                          G
                        </Text>
                      )}
                    </Pressable>
                  ))}
                </View>
              </>
            )}
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setSignup(!signup);
                setNote("");
              }}
              style={{ marginTop: 20 }}
            >
              <Text style={{ fontSize: 13, textAlign: "center" }}>
                {signup
                  ? "Already have an account? "
                  : "Don’t have an account? "}
                <Text style={d.link}>{signup ? "Sign In" : "Sign Up"}</Text>
              </Text>
            </Pressable>
          </>
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  splashWrap: {
    flex: 1,
    backgroundColor: "#FF6900",
  },
  splashVideo: {
    width: "100%",
    height: "100%",
    backgroundColor: "#FF6900",
  },
});
