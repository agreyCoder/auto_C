import React from "react";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SessionProvider,useSession } from "../lib/session";
import { C } from "../components/ui";
export default function Layout(){return <SessionProvider><Routes/></SessionProvider>}
function Routes(){
 const {session,ready,workerLoaded}=useSession();

  return (
    <>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerShown: false,
          headerTintColor: C.primary,
          headerShadowVisible: false,
          headerStyle: { backgroundColor: C.bg },
          contentStyle: { backgroundColor: C.bg },
        }}
      >
        <Stack.Screen name="index" />
        <Stack.Screen name="auth" />
        <Stack.Screen name="reset" />
        <Stack.Protected guard={ready && !!session && workerLoaded}>
          {['(tabs)','register','documents','approval','notifications','job/[id]','offer/[id]','charges/[id]','chat/[id]'].map(name => <Stack.Screen key={name} name={name} options={{headerShown:false}} />)}
        </Stack.Protected>
      </Stack>
    </>
  );
}
