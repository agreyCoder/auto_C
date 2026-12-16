import React, { createContext, useContext, useEffect, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Session } from "@supabase/supabase-js";
import { db, Row } from "./backend";
type CartItem = { product: Row; quantity: number };
type Store = {
  session: Session | null;
  ready: boolean;
  cart: CartItem[];
  activeVehicleId: string;
  language: "en" | "sw";
  setActiveVehicle: (id: string) => void;
  setLanguage: (language: "en" | "sw") => void;
  add: (p: Row) => void;
  quantity: (id: string, n: number) => void;
  clear: () => void;
  refreshCart: (products: Row[]) => void;
};
const Context = createContext<Store>({
  session: null,
  ready: false,
  cart: [],
  activeVehicleId: "",
  language: "en",
  setActiveVehicle: () => {},
  setLanguage: () => {},
  add: () => {},
  quantity: () => {},
  clear: () => {},
  refreshCart: () => {},
});
export function State({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null),
    [ready, setReady] = useState(false),
    [cart, setCart] = useState<CartItem[]>([]),
    [activeVehicleId, setActiveVehicleId] = useState(""),
    [language, setLanguageState] = useState<"en" | "sw">("en");
  useEffect(() => {
    let active = true;
    let generation = 0;
    async function restore(s: Session | null) {
      const current = ++generation;
      setReady(false);
      try {
        const raw = s
          ? await AsyncStorage.getItem("ac-customer-state:" + s.user.id)
          : null;
        const stored = raw ? JSON.parse(raw) : {};
        if (active && current === generation) {
          setSession(s);
          setCart(Array.isArray(stored.cart) ? stored.cart : []);
          setActiveVehicleId(stored.activeVehicleId ?? "");
          setLanguageState(stored.language === "sw" ? "sw" : "en");
          setReady(true);
        }
      } catch {
        if (active && current === generation) {
          setSession(s);
          setCart([]);
          setActiveVehicleId("");
          setReady(true);
        }
      }
    }
    void db.auth.getSession().then(({ data }) => restore(data.session));
    const { data } = db.auth.onAuthStateChange((_event, s) => {
      if (_event === "TOKEN_REFRESHED") setSession(s);
      else void restore(s);
    });
    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, []);
  useEffect(() => {
    if (ready && session)
      void AsyncStorage.setItem(
        "ac-customer-state:" + session.user.id,
        JSON.stringify({ cart, activeVehicleId, language }),
      );
  }, [session, ready, cart, activeVehicleId, language]);
  return (
    <Context.Provider
      value={{
        session,
        ready,
        cart,
        activeVehicleId,
        language,
        setActiveVehicle: setActiveVehicleId,
        setLanguage: setLanguageState,
        add: (p) => {
          if (p.stock_quantity < 1) return;
          setCart((c) => {
            const item = c.find((x) => x.product.id === p.id);
            return item
              ? c.map((x) =>
                  x === item
                    ? {
                        product: p,
                        quantity: Math.min(x.quantity + 1, p.stock_quantity),
                      }
                    : x,
                )
              : [...c, { product: p, quantity: 1 }];
          });
        },
        quantity: (id, n) =>
          setCart((c) =>
            c
              .map((x) =>
                x.product.id === id
                  ? {
                      ...x,
                      quantity: Math.min(
                        Math.max(0, n),
                        x.product.stock_quantity,
                      ),
                    }
                  : x,
              )
              .filter((x) => x.quantity > 0),
          ),
        clear: () => setCart([]),
        refreshCart: (products) =>
          setCart((c) =>
            c.flatMap((item) => {
              const product = products.find((p) => p.id === item.product.id);
              return product && product.stock_quantity > 0
                ? [
                    {
                      product,
                      quantity: Math.min(item.quantity, product.stock_quantity),
                    },
                  ]
                : [];
            }),
          ),
      }}
    >
      {children}
    </Context.Provider>
  );
}
export const useStateStore = () => useContext(Context);
