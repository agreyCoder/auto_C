import { useEffect, useState } from "react";
import { Navigate, useNavigate, Link } from "react-router-dom";
import { Brand } from "../components/Brand";
import { useAuth } from "../lib/auth";
import { configured, db, rpc } from "../lib/backend";
import { ActionForm } from "../components/ActionForm";
import { Alert, Button, Card, Loading } from "../components/ui";
export function SignIn() {
  const a = useAuth(),
    [mode, setMode] = useState("sign_in"),
    [message, setMessage] = useState("");
  if (!a.ready) return <Loading />;
  if (a.admin)
    return (
      <Navigate to={a.admin.mfa_required ? "/mfa" : "/overview"} replace />
    );
  return (
    <div className="login">
      <Brand hero />
      <Card className="login-card">
        <h2>{mode === "sign_in" ? "Admin Sign In" : "Reset your password"}</h2>
        <p>Access the AutoCare Tanzania admin dashboard</p>
        <Alert
          error={
            !configured
              ? "Add the existing shared Supabase URL and publishable key to .env."
              : a.error
          }
        />
        {a.session && !a.admin && (
          <Alert error="This account has no active administrator role. Accept your invitation or contact a Super Admin." />
        )}
        <ActionForm
          key={mode}
          fields={[
            {
              key: "email",
              label: "Email address",
              type: "email",
              required: true,
            },
            ...(mode === "sign_in"
              ? [
                  {
                    key: "password",
                    label: "Password",
                    type: "password" as const,
                    required: true,
                  },
                ]
              : []),
          ]}
          label={mode === "sign_in" ? "Sign in" : "Send recovery email"}
          onSubmit={async (v) => {
            if (!configured) throw Error("Supabase is not configured.");
            const { error } =
              mode === "sign_in"
                ? await db.auth.signInWithPassword({
                    email: v.email.trim(),
                    password: v.password,
                  })
                : await db.auth.resetPasswordForEmail(v.email.trim(), {
                    redirectTo: window.location.origin + "/reset",
                  });
            if (error) throw error;
            if (mode === "sign_in") await a.reload();
            else setMessage("Check your email for the recovery link.");
          }}
        />
        <p role="status">{message}</p>
        <button
          className="text-button"
          onClick={() => setMode(mode === "sign_in" ? "reset" : "sign_in")}
        >
          {mode === "sign_in" ? "Forgot password?" : "Back to sign in"}
        </button>
        <Link className="text-button" to="/invite">
          Accept administrator invitation
        </Link>
        {a.session && (
          <Button
            secondary
            onClick={() => {
              void db.auth.signOut();
            }}
          >
            Sign out of this account
          </Button>
        )}
      </Card>
      <div className="login-footer">
        <strong>AutoCare Tanzania</strong>
        <p>Powering a safer, smarter automotive ecosystem.</p>
      </div>
    </div>
  );
}
export function ResetPassword() {
  const a = useAuth(),
    nav = useNavigate();
  return (
    <div className="auth-centered">
      <Card>
        <h1>Set a new password</h1>
        <ActionForm
          fields={[
            {
              key: "password",
              label: "New password (12+ characters)",
              type: "password",
              required: true,
            },
          ]}
          label="Update password"
          onSubmit={async (v) => {
            if (v.password.length < 12)
              throw Error("Use at least 12 characters.");
            const { error } = await db.auth.updateUser({
              password: v.password,
            });
            if (error) throw error;
            await rpc("admin_log_security", {
              p_event: "password_changed",
            }).catch(() => {});
            await a.reload();
            nav("/overview");
          }}
        />
      </Card>
    </div>
  );
}
export function AcceptInvite() {
  const a = useAuth(),
    nav = useNavigate();
  if (!a.ready) return <Loading />;
  return (
    <div className="auth-centered">
      <Card>
        <h1>Accept invitation</h1>
        <p>
          Sign in with the email named in your invitation, then enter your
          token.
        </p>
        {!a.session ? (
          <Link to="/sign-in">Sign in first</Link>
        ) : (
          <ActionForm
            fields={[
              { key: "token", label: "Invitation token", required: true },
            ]}
            label="Join the admin workspace"
            onSubmit={async (v) => {
              await rpc("admin_accept_invite", { p_token: v.token.trim() });
              await a.reload();
              nav("/overview");
            }}
          />
        )}
      </Card>
    </div>
  );
}
export function MFA() {
  const a = useAuth(),
    nav = useNavigate(),
    [factors, setFactors] = useState<{ id: string; friendly_name?: string }[]>(
      [],
    ),
    [factor, setFactor] = useState(""),
    [qr, setQR] = useState(""),
    [error, setError] = useState<unknown>(null);
  useEffect(() => {
    db.auth.mfa.listFactors().then(({ data, error }) => {
      if (error) setError(error);
      else {
        setFactors(data.totp);
        setFactor(data.totp[0]?.id || "");
      }
    });
  }, []);
  if (!a.ready) return <Loading />;
  if (!a.session || !a.admin) return <Navigate to="/sign-in" />;
  return (
    <div className="auth-centered">
      <Card>
        <h1>Secure your admin account</h1>
        <p>
          Use your authenticator app to verify a six-digit code.{" "}
          {a.admin.mfa_required
            ? "MFA is required before accessing this workspace."
            : "MFA adds protection for sensitive operations."}
        </p>
        <Alert error={error} />
        {!factor && (
          <Button
            onClick={async () => {
              setError(null);
              const { data, error } = await db.auth.mfa.enroll({
                factorType: "totp",
                friendlyName: "AutoCare Admin",
              });
              if (error) setError(error);
              else {
                setFactor(data.id);
                setQR(data.totp.qr_code);
              }
            }}
          >
            Set up authenticator
          </Button>
        )}
        {qr && (
          <img className="qr" src={qr} alt="Authenticator enrollment QR code" />
        )}
        {factors.length > 1 && (
          <select
            aria-label="Authenticator factor"
            value={factor}
            onChange={(e) => setFactor(e.target.value)}
          >
            {factors.map((f) => (
              <option key={f.id} value={f.id}>
                {f.friendly_name || "Authenticator"}
              </option>
            ))}
          </select>
        )}
        {factor && (
          <ActionForm
            fields={[{ key: "code", label: "Six-digit code", required: true }]}
            label="Verify code"
            onSubmit={async (v) => {
              if (!/^\d{6}$/.test(v.code)) throw Error("Enter six digits.");
              const { error } = await db.auth.mfa.challengeAndVerify({
                factorId: factor,
                code: v.code,
              });
              if (error) throw error;
              await a.reload();
              await rpc("admin_log_security", { p_event: "mfa_verified" });
              nav("/overview");
            }}
          />
        )}
        <Button
          secondary
          onClick={() => {
            void db.auth.signOut();
            nav("/sign-in");
          }}
        >
          Sign out
        </Button>
      </Card>
    </div>
  );
}
