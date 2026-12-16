import AsyncStorage from "@react-native-async-storage/async-storage";
import { Session } from "@supabase/supabase-js";
import * as Linking from "expo-linking";
import { router } from "expo-router";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { AppState } from "react-native";
import en from "../locales/en";
import sw from "../locales/sw";
import { configured, query, supabase } from "./supabase";
export type Business = {
  id: string;
  name: string;
  city: string;
  description: string;
  contact_phone: string;
  contact_email: string;
  address: string;
  service_area: string;
  service_radius_km: number;
  notifications_enabled: boolean;
  verification_status: string;
  is_published: boolean;
};
const NO_PERMISSIONS: string[] = [];
type Member = { business_id: string; user_id: string; member_role: string };
type State = {
  session: Session | null;
  ready: boolean;
  loaded: boolean;
  business: Business | null;
  businesses: Business[];
  role: string;
  capabilities: string[];
  permissions: string[];
  error: string;
  reload: () => Promise<void>;
  select: (id: string) => void;
  can: (p: string) => boolean;
  lang: "en" | "sw";
  setLang: (l: "en" | "sw") => void;
  t: (key: keyof typeof en) => string;
};
const Context = createContext<State>({
  session: null,
  ready: false,
  loaded: false,
  business: null,
  businesses: [],
  role: "",
  capabilities: [],
  permissions: [],
  error: "",
  reload: async () => {},
  select: () => {},
  can: () => false,
  lang: "en",
  setLang: () => {},
  t: (k) => en[k],
});
export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null),
    [ready, setReady] = useState(false),
    [loaded, setLoaded] = useState(false),
    [businesses, setBusinesses] = useState<Business[]>([]),
    [selected, setSelected] = useState(""),
    [members, setMembers] = useState<Member[]>([]),
    [caps, setCaps] = useState<{ business_id: string; capability: string }[]>(
      [],
    ),
    [perms, setPerms] = useState<
      { business_id: string; permissions: string[] }[]
    >([]),
    [error, setError] = useState(""),
    [lang, setLanguage] = useState<"en" | "sw">("en");
  const authUser = useRef<string | null>(null);
  const uid = session?.user.id;
  const reload = useCallback(async () => {
    if (!uid) return;
    try {
      const m = await query<Member>(
        "business_members",
        { user_id: uid },
        0,
        100,
        "",
      );
      if (authUser.current !== uid) return;
      setMembers(m);
      const ids = m.map((x) => x.business_id);
      if (!ids.length) {
        setBusinesses([]);
        setCaps([]);
        setPerms([]);
        return;
      }
      const [b, c, s] = await Promise.all([
        supabase.from("businesses").select("*").in("id", ids),
        supabase
          .from("business_capabilities")
          .select("*")
          .in("business_id", ids),
        supabase
          .from("business_staff_permissions")
          .select("*")
          .eq("user_id", uid),
      ]);
      if (authUser.current !== uid) return;
      for (const r of [b, c, s]) if (r.error) throw r.error;
      setBusinesses(b.data || []);
      setCaps(c.data || []);
      setPerms(s.data || []);
      setError("");
    } catch (e) {
      if (authUser.current === uid) setError((e as Error).message);
    } finally {
      if (authUser.current === uid) setLoaded(true);
    }
  }, [uid]);
  useEffect(() => {
    let alive = true;
    supabase.auth.getSession().then(({ data, error }) => {
      if (alive) {
        authUser.current = data.session?.user.id || null;
        setSession(data.session);
        setReady(true);
        if (error) setError(error.message);
      }
    });
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      const changed = authUser.current !== (s?.user.id || null);
      authUser.current = s?.user.id || null;
      setSession(s);
      if (!s || changed) {
        setBusinesses([]);
        setLoaded(false);
        setMembers([]);
        setCaps([]);
        setPerms([]);
      }
      if (event === "PASSWORD_RECOVERY") router.replace("/reset");
    });
    AsyncStorage.multiGet(["provider-business", "language"]).then((v) => {
      setSelected(v[0][1] || "");
      if (v[1][1] === "sw") setLanguage("sw");
    });
    return () => {
      alive = false;
      data.subscription.unsubscribe();
    };
  }, []);
  useEffect(() => {
    void Promise.resolve().then(reload);
    if (!uid) return;
    const app = AppState.addEventListener("change", (s) => {
      if (s === "active") void reload();
    });
    let c = supabase.channel("provider-members-" + uid);
    for (const table of [
      "businesses",
      "business_members",
      "business_capabilities",
      "business_staff_permissions",
    ])
      c = c.on(
        "postgres_changes",
        { event: "*", schema: "public", table },
        () => {
          void reload();
        },
      );
    c.subscribe((s) => {
      if (s === "SUBSCRIBED") void reload();
    });
    return () => {
      app.remove();
      void supabase.removeChannel(c);
    };
  }, [uid, reload]);
  useEffect(() => {
    async function handle(url: string) {
      try {
        const u = new URL(url.replace("#", "?"));
        const access = u.searchParams.get("access_token"),
          refresh = u.searchParams.get("refresh_token");
        if (access && refresh) {
          const { error } = await supabase.auth.setSession({
            access_token: access,
            refresh_token: refresh,
          });
          if (error) throw error;
          router.replace("/reset");
        } else if (u.searchParams.get("code")) {
          const { error } = await supabase.auth.exchangeCodeForSession(
            u.searchParams.get("code")!,
          );
          if (error) throw error;
        } else if (u.searchParams.get("token_hash")) {
          const { error } = await supabase.auth.verifyOtp({
            token_hash: u.searchParams.get("token_hash")!,
            type: "recovery",
          });
          if (error) throw error;
          router.replace("/reset");
        }
      } catch (e) {
        setError((e as Error).message);
      }
    }
    Linking.getInitialURL().then((u) => {
      if (u) void handle(u);
    });
    const s = Linking.addEventListener("url", (e) => {
      void handle(e.url);
    });
    return () => s.remove();
  }, []);
  const business =
      businesses.find((b) => b.id === selected) || businesses[0] || null,
    role =
      members.find((m) => m.business_id === business?.id)?.member_role || "",
    permissions =
      perms.find((m) => m.business_id === business?.id)?.permissions ||
      NO_PERMISSIONS;
  const select = (id: string) => {
    setSelected(id);
    void AsyncStorage.setItem("provider-business", id);
  };
  const setLang = (l: "en" | "sw") => {
    setLanguage(l);
    void AsyncStorage.setItem("language", l);
  };
  const can = useCallback(
    (p: string) =>
      !!business &&
      business.verification_status === "approved" &&
      business.is_published &&
      (["owner", "manager"].includes(role) || permissions.includes(p)),
    [business, role, permissions],
  );
  return (
    <Context.Provider
      value={{
        session,
        ready,
        loaded,
        business,
        businesses,
        role,
        capabilities: caps
          .filter((c) => c.business_id === business?.id)
          .map((c) => c.capability),
        permissions,
        error: configured ? error : "",
        reload,
        select,
        can,
        lang,
        setLang,
        t: (k) => (lang === "sw" ? sw : en)[k],
      }}
    >
      {children}
    </Context.Provider>
  );
}
export const useSession = () => useContext(Context);
