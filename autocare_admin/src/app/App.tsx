import { lazy, Suspense } from "react";
import { Loading } from "../components/ui";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthProvider } from "../lib/auth";
import Layout, { Protected } from "./Layout";
import { SignIn, ResetPassword, AcceptInvite, MFA } from "../features/Auth";
const Overview = lazy(() => import("../features/Overview"));
const Verification = lazy(() => import("../features/Verification"));
const Users = lazy(() => import("../features/Users"));
const Bookings = lazy(() => import("../features/Bookings"));
const Dispatch = lazy(() => import("../features/Dispatch"));
const Marketplace = lazy(() => import("../features/Marketplace"));
const Finance = lazy(() => import("../features/Finance"));
const Support = lazy(() => import("../features/Support"));
const Reports = lazy(() => import("../features/Reports"));
const Settings = lazy(() => import("../features/Settings"));
const query = new QueryClient();
export default function App() {
  return (
    <QueryClientProvider client={query}>
      <AuthProvider>
        <BrowserRouter>
          <Suspense fallback={<Loading />}>
            <Routes>
              <Route path="/sign-in" element={<SignIn />} />
              <Route path="/reset" element={<ResetPassword />} />
              <Route path="/invite" element={<AcceptInvite />} />
              <Route path="/mfa" element={<MFA />} />
              <Route element={<Protected />}>
                <Route element={<Layout />}>
                  <Route index element={<Navigate to="/overview" replace />} />
                  {[
                    {
                      path: "overview",
                      permission: "overview",
                      page: <Overview />,
                    },
                    {
                      path: "verification",
                      permission: "verification",
                      page: <Verification />,
                    },
                    {
                      path: "users",
                      permission: "users.read",
                      page: <Users />,
                    },
                    {
                      path: "bookings",
                      permission: "bookings",
                      page: <Bookings />,
                    },
                    {
                      path: "dispatch",
                      permission: "dispatch",
                      page: <Dispatch />,
                    },
                    {
                      path: "marketplace",
                      permission: "moderation",
                      page: <Marketplace />,
                    },
                    {
                      path: "finance",
                      permission: "finance",
                      page: <Finance />,
                    },
                    {
                      path: "support",
                      permission: "support",
                      page: <Support />,
                    },
                    {
                      path: "reports",
                      permission: "reports",
                      page: <Reports />,
                    },
                  ].map((r) => (
                    <Route
                      key={r.path}
                      element={<Protected permission={r.permission} />}
                    >
                      <Route path={r.path} element={r.page} />
                    </Route>
                  ))}
                  <Route path="settings" element={<Settings />} />
                </Route>
              </Route>
              <Route path="*" element={<Navigate to="/overview" replace />} />
            </Routes>
          </Suspense>
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}
