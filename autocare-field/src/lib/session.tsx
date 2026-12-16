import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  useRef,
} from "react";
import { Session } from "@supabase/supabase-js";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { AppState } from "react-native";
import * as Linking from "expo-linking";
import { router } from "expo-router";
import { freshChannelName } from "./realtime";
import { supabase, query, configured } from "./supabase";
import { Profile, Worker, Role, Availability } from "./models";
import en from "../locales/en";
import sw from "../locales/sw";
type State = {
  session: Session | null;
  ready: boolean;
  workerLoaded: boolean;
  profile: Profile | null;
  worker: Worker | null;
  roles: Role[];
  online: boolean;
  error: string;
  reload: () => Promise<void>;
  lang: "en" | "sw";
  setLang: (l: "en" | "sw") => void;
  t: (key: keyof typeof en) => string;
};
const Context = createContext<State>({
  session: null,
  ready: false,
  workerLoaded: false,
  profile: null,
  worker: null,
  roles: [],
  online: false,
  error: "",
  reload: async () => {},
  lang: "en",
  setLang: () => {},
  t: (k) => en[k],
});
export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [workerLoaded, setWorkerLoaded] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [worker, setWorker] = useState<Worker | null>(null);
  const [roles, setRoles] = useState<Role[]>([]);
  const [online, setOnline] = useState(false);
  const [error, setError] = useState("");
  const [lang, setLanguage] = useState<"en" | "sw">("en");
  const uid = session?.user.id;
  const latestUid=useRef<string|undefined>(undefined);
  const [loadedFor,setLoadedFor]=useState<string|undefined>(undefined);
  const reload = useCallback(async () => {
    if (!uid) return;
    try {
      const [p, w, r, a] = await Promise.all([
        query<Profile>("profiles", { id: uid }, 0, 1, ""),
        query<Worker>("field_worker_profiles", { worker_id: uid }, 0, 1, ""),
        query<Role>("field_worker_roles", { worker_id: uid }, 0, 10, ""),
        query<Availability>(
          "worker_availability",
          { worker_id: uid },
          0,
          1,
          "",
        ),
      ]);
      if(latestUid.current!==uid)return;
      setProfile(p[0] || null);
      setWorker(w[0] || null);
      setRoles(r);
      setOnline(a[0]?.online || false);
      setError("");
    } catch (e) {
      if(latestUid.current===uid)setError((e as Error).message);
    } finally {
      if(latestUid.current===uid){setWorkerLoaded(true);setLoadedFor(uid);}
    }
  }, [uid]);
  useEffect(() => {
    let alive = true;
    let authRevision=0;
    function acceptSession(s:Session|null){
      if(!alive)return;
      const next=s?.user.id;
      if(latestUid.current!==next){setWorkerLoaded(false);setLoadedFor(undefined);setWorker(null);setProfile(null);setRoles([]);setOnline(false);setError("");}
      latestUid.current=next;setSession(s);setReady(true);
    }
    void supabase.auth.getSession().then(({data,error})=>{if(alive&&authRevision===0){acceptSession(data.session);if(error)setError(error.message)}}).catch(e=>{if(alive){setError(e.message);setReady(true)}});
    const {data}=supabase.auth.onAuthStateChange((event,s)=>{
      authRevision++;acceptSession(s);
      if (event === "PASSWORD_RECOVERY") router.replace("/reset");
    });
    AsyncStorage.getItem("language").then((l) => {
      if (l === "sw") setLanguage("sw");
    });
    return () => {
      alive = false;
      data.subscription.unsubscribe();
    };
  }, []);
  useEffect(() => {
    void Promise.resolve().then(reload);
    if (!uid) return;
    const subscription = AppState.addEventListener("change", (s) => {
      if (s === "active") void reload();
    });
    let alive=true,connected=false;
    const channel=supabase.channel(freshChannelName("session"));
    for(const table of ["field_worker_profiles","field_worker_roles","worker_availability","worker_business_memberships","worker_service_areas"]){channel.on("postgres_changes",{event:"*",schema:"public",table,filter:"worker_id=eq."+uid},()=>{if(alive)void reload()})}
    channel.subscribe(status=>{if(!alive)return;connected=status==="SUBSCRIBED";if(connected)void reload()});
    const timer=setInterval(()=>{if(!connected&&AppState.currentState==="active")void reload()},15000);
    return()=>{alive=false;clearInterval(timer);subscription.remove();void supabase.removeChannel(channel)};
  },[uid,reload]);
  useEffect(() => {
    async function handle(url: string) {
      try {
        const u = new URL(url);
        const hash=new URLSearchParams(u.hash.slice(1));
        hash.forEach((value,key)=>u.searchParams.set(key,value));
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
          const {error}=await supabase.auth.exchangeCodeForSession(u.searchParams.get("code")!);
          if(error)throw error;router.replace("/reset");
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
    const sub = Linking.addEventListener("url", (e) => {
      void handle(e.url);
    });
    return () => sub.remove();
  }, []);
  const setLang = (l: "en" | "sw") => {
    setLanguage(l);
    void AsyncStorage.setItem("language", l);
  };
  return (
    <Context.Provider
      value={{
        session,
        ready,
        workerLoaded:workerLoaded&&loadedFor===uid,
        profile:loadedFor===uid?profile:null,
        worker:loadedFor===uid?worker:null,
        roles:loadedFor===uid?roles:[],
        online:loadedFor===uid&&online,
        error: configured ? error : "",
        reload,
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
