import {
  NavLink,
  Outlet,
  Navigate,
  useNavigate,
  useLocation,
} from "react-router-dom";
import { useState, useEffect, useRef } from "react";
import {
  LayoutDashboard,
  ShieldCheck,
  Users,
  CalendarDays,
  Siren,
  Package,
  Wallet,
  Headphones,
  ChartColumn,
  Settings,
  LogOut,
  Bell,
  Menu,
  Search,
} from "lucide-react";
import { Brand } from "../components/Brand";
import { useAuth } from "../lib/auth";
import { db, rpc, Row, when, text } from "../lib/backend";
import { useRealtime } from "../lib/queries";
import { Modal, Loading, Alert, Button } from "../components/ui";
const links = [
  {
    path: "/overview",
    label: "Dashboard",
    permission: "overview",
    icon: LayoutDashboard,
  },
  {
    path: "/verification",
    label: "Verification",
    permission: "verification",
    icon: ShieldCheck,
  },
  {
    path: "/users",
    label: "Users & Roles",
    permission: "users.read",
    icon: Users,
  },
  {
    path: "/bookings",
    label: "Bookings",
    permission: "bookings",
    icon: CalendarDays,
  },
  {
    path: "/dispatch",
    label: "Emergency Dispatch",
    permission: "dispatch",
    icon: Siren,
  },
  {
    path: "/marketplace",
    label: "Marketplace",
    permission: "moderation",
    icon: Package,
  },
  {
    path: "/finance",
    label: "Finance",
    permission: "finance",
    icon: Wallet,
  },
  {
    path: "/support",
    label: "Support",
    permission: "support",
    icon: Headphones,
  },
  {
    path: "/reports",
    label: "Reports",
    permission: "reports",
    icon: ChartColumn,
  },
  {
    path: "/settings",
    label: "Settings",
    permission: "settings",
    icon: Settings,
  },
];
export function Protected({ permission }: { permission?: string }) {
  const a = useAuth();
  if (!a.ready) return <Loading />;
  if (!a.session || !a.admin) return <Navigate to="/sign-in" replace />;
  if (a.admin.mfa_required) return <Navigate to="/mfa" replace />;
  if (permission && !a.can(permission))
    return (
      <div className="auth-centered">
        <Alert error="Your administrator role does not permit this module." />
      </div>
    );
  return <Outlet />;
}
export default function Layout() {
  const a = useAuth(),
    nav = useNavigate(),
    loc = useLocation(),
    [mobile, setMobile] = useState(false),
    [compact, setCompact] = useState(() => window.innerWidth <= 900),
    [search, setSearch] = useState(""),
    [notifications, setNotifications] = useState<Row[] | null>(null),
    [error, setError] = useState<unknown>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const resize = () => setCompact(window.innerWidth <= 900);
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);
  useEffect(() => {
    if (!mobile) return;
    const toggle = toggleRef.current;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const sidebar = document.getElementById("admin-navigation");
    const focusable = () =>
      Array.from(
        sidebar?.querySelectorAll<HTMLElement>(
          "a[href],button:not([disabled])",
        ) || [],
      );
    focusable()[0]?.focus();
    const keyboard = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMobile(false);
        return;
      }
      if (event.key !== "Tab") return;
      const nodes = focusable(),
        first = nodes[0],
        last = nodes[nodes.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    };
    const resize = () => {
      if (window.innerWidth > 900) setMobile(false);
    };
    document.addEventListener("keydown", keyboard);
    window.addEventListener("resize", resize);
    return () => {
      document.body.style.overflow = previous;
      document.removeEventListener("keydown", keyboard);
      window.removeEventListener("resize", resize);
      toggle?.focus();
    };
  }, [mobile]);
  useRealtime();
  return (
    <div className="workspace">
      <a href="#admin-content" className="skip-link">
        Skip to content
      </a>
      {mobile && (
        <button
          className="nav-backdrop"
          aria-label="Close navigation"
          onClick={() => setMobile(false)}
        />
      )}
      <aside
        id="admin-navigation"
        inert={compact && !mobile}
        role={mobile ? "dialog" : undefined}
        aria-modal={mobile || undefined}
        aria-label="Admin navigation menu"
        className={"sidebar " + (mobile ? "sidebar-open" : "")}
      >
        <NavLink to="/overview" className="logo">
          <Brand />
        </NavLink>

        <nav aria-label="Admin navigation">
          {links
            .filter(
              (l) =>
                a.can(l.permission) ||
                (l.path === "/settings" && a.can("audit")) ||
                (l.path === "/users" && a.can("admins.manage")),
            )
            .map((l) => (
              <NavLink
                to={l.path}
                key={l.path}
                onClick={() => setMobile(false)}
                className={({ isActive }) =>
                  "nav-item " + (isActive ? "nav-active" : "")
                }
              >
                <l.icon size={18} />
                {l.label}
              </NavLink>
            ))}
        </nav>
        <div className="sidebar-bottom">
          <span className="connection-dot" /> Shared AutoCare platform
          <small>Customer · Provider · Driver</small>
        </div>
      </aside>
      <div className="workspace-main">
        <header className="topbar">
          <button
            ref={toggleRef}
            className="icon-button menu-toggle"
            aria-label="Toggle navigation"
            aria-expanded={mobile}
            aria-controls="admin-navigation"
            onClick={() => setMobile(!mobile)}
          >
            <Menu />
          </button>
          <form
            className="global-search"
            onSubmit={(e) => {
              e.preventDefault();
              const path = a.can("users.read") ? "/users" : loc.pathname;
              nav(path + "?q=" + encodeURIComponent(search));
            }}
          >
            <Search size={17} />
            <input
              aria-label="Search records"
              placeholder="Search across AutoCare Tanzania…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </form>
          <div className="topbar-actions">
            <button
              className="icon-button notification-button"
              aria-label="Notifications"
              onClick={async () => {
                setError(null);
                const { data, error } = await db
                  .from("notifications")
                  .select("*")
                  .order("created_at", { ascending: false })
                  .limit(30);
                if (error) setError(error);
                else setNotifications(data);
              }}
            >
              <Bell size={20} />
            </button>
            <span className="avatar">{a.admin?.name?.slice(0, 1) || "A"}</span>
            <div className="admin-name">
              <strong>{a.admin?.name || "Administrator"}</strong>
              <small>{a.admin?.role.replaceAll("_", " ")}</small>
            </div>
            <button
              className="icon-button"
              aria-label="Sign out"
              onClick={async () => {
                await rpc("admin_log_security", { p_event: "sign_out" }).catch(
                  () => {},
                );
                await db.auth.signOut();
                nav("/sign-in");
              }}
            >
              <LogOut size={19} />
            </button>
          </div>
        </header>
        <main id="admin-content" tabIndex={-1}>
          <Alert error={error} />
          <Outlet />
        </main>
        <footer>
          AutoCare Tanzania <span>All times · Africa/Dar_es_Salaam</span>
        </footer>
      </div>
      {notifications && (
        <Modal
          title="Your notifications"
          onClose={() => setNotifications(null)}
        >
          {!notifications.length && <p>No notifications yet.</p>}
          {notifications.map((n) => (
            <div className="notification-row" key={text(n.id)}>
              <strong>{text(n.title)}</strong>
              <p>{text(n.body)}</p>
              <small>{when(n.created_at)}</small>
              {!n.read_at && (
                <Button
                  secondary
                  onClick={async () => {
                    const { error } = await db
                      .from("notifications")
                      .update({ read_at: new Date().toISOString() })
                      .eq("id", n.id);
                    if (error) setError(error);
                    else
                      setNotifications(
                        notifications.map((x) =>
                          x.id === n.id
                            ? { ...x, read_at: new Date().toISOString() }
                            : x,
                        ),
                      );
                  }}
                >
                  Mark read
                </Button>
              )}
            </div>
          ))}
        </Modal>
      )}
    </div>
  );
}
