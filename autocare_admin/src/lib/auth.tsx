import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useRef,
} from "react";
import type { ReactNode } from "react";
import { Session } from "@supabase/supabase-js";
import { useQueryClient } from "@tanstack/react-query";
import { db, rpc, channelName } from "./backend";
export type Admin = {
  id: string;
  role: string;
  name: string;
  permissions: string[];
  mfa_required: boolean;
};
type State = {
  session: Session | null;
  admin: Admin | null;
  ready: boolean;
  error: string;
  reload: () => Promise<void>;
  can: (permission: string) => boolean;
};
const Context = createContext<State>({
  session: null,
  admin: null,
  ready: false,
  error: "",
  reload: async () => {},
  can: () => false,
});
export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null),
    [admin, setAdmin] = useState<Admin | null>(null),
    [ready, setReady] = useState(false),
    [error, setError] = useState("");
  const cache = useQueryClient(),
    uid = useRef<string | null>(null);
  const reload = useCallback(async () => {
    const user = uid.current;
    if (!user) {
      setAdmin(null);
      setReady(true);
      return;
    }
    try {
      const a = await rpc<Admin | null>("admin_session");
      if (uid.current === user) {
        setAdmin(a);
        setError("");
      }
    } catch (e) {
      if (uid.current === user) setError((e as Error).message);
    } finally {
      if (uid.current === user) setReady(true);
    }
  }, []);
  useEffect(() => {
    let alive = true;
    db.auth.getSession().then(({ data, error }) => {
      if (!alive) return;
      uid.current = data.session?.user.id || null;
      setSession(data.session);
      if (error) setError(error.message);
      void reload();
    });
    const { data } = db.auth.onAuthStateChange((event, s) => {
      const next = s?.user.id || null;
      if (uid.current !== next) {
        cache.clear();
        setAdmin(null);
        setReady(false);
      }
      uid.current = next;
      setSession(s);
      queueMicrotask(() => {
        void reload();
        if (event === "SIGNED_IN" && s)
          void rpc("admin_log_security", { p_event: "sign_in" }).catch(
            () => {},
          );
      });
    });
    return () => {
      alive = false;
      data.subscription.unsubscribe();
    };
  }, [reload, cache]);
  useEffect(() => {
    const visibility = () => {
      if (document.visibilityState === "visible") void reload();
    };
    document.addEventListener("visibilitychange", visibility);
    return () => document.removeEventListener("visibilitychange", visibility);
  }, [reload]);
  useEffect(() => {
    if (!session) return;
    const channel = db
      .channel(channelName("admin-access-" + session.user.id))
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "admin_role_assignments",
          filter: "user_id=eq." + session.user.id,
        },
        () => {
          cache.clear();
          void reload();
        },
      )
      .subscribe();
    return () => {
      void db.removeChannel(channel);
    };
  }, [session, cache, reload]);
  return (
    <Context.Provider
      value={{
        session,
        admin,
        ready,
        error,
        reload,
        can: (p) =>
          !!admin &&
          !admin.mfa_required &&
          (admin.permissions.includes("*") || admin.permissions.includes(p)),
      }}
    >
      {children}
    </Context.Provider>
  );
}
export const useAuth = () => useContext(Context);
