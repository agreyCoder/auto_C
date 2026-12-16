import { Redirect } from "expo-router";
import React from "react";
import { useSession } from "../lib/session";
import { Busy } from "./ui";
export function guard(Screen: React.ComponentType, needsBusiness = true) {
  return function Guard() {
    const s = useSession();
    if (!s.ready || (s.session && !s.loaded)) return <Busy />;
    if (!s.session || (needsBusiness && !s.business))
      return <Redirect href="/" />;
    return <Screen key={s.business?.id || s.session.user.id} />;
  };
}
