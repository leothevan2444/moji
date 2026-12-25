import { useEffect, useRef, useState, type PropsWithChildren } from "react";
import { useTranslation } from "react-i18next";
import { AUTH_REQUIRED_EVENT, AuthError, login, sessionStatus, type AuthErrorCode, type SessionStatus } from "../../services/auth";
import { useTheme } from "../../hooks/useTheme";
import { LoadingIndicator } from "../common/LoadingIndicator";
import { MojiAppIcon } from "../common/MojiLogo";
import { SecretInput } from "../settings/SettingsTabCommon";
import "../../styles/auth.scss";

function LoginSurface({ children }: PropsWithChildren) {
  const { t } = useTranslation();
  useTheme();
  useEffect(() => {
    const original = document.title;
    document.title = t("access.loginTitle");
    return () => { document.title = original; };
  }, [t]);
  return <main className="auth-page"><section className="auth-card" aria-labelledby="auth-heading">
    <div className="auth-brand"><MojiAppIcon size={40} className="auth-brand__icon" /><span>Moji</span></div>
    <h1 id="auth-heading">{t("access.login")}</h1>
    {children}
  </section></main>;
}

const errorKeys: Record<AuthErrorCode, string> = {
  INVALID_CREDENTIALS: "invalidCredentials", ORIGIN_NOT_ALLOWED: "originDenied", LOGIN_RATE_LIMITED: "rateLimited", SESSION_LIMIT: "sessionLimit", UNAVAILABLE: "unavailable"
};

export function AuthGate({ children }: PropsWithChildren) {
  const { t } = useTranslation();
  const [session, setSession] = useState<SessionStatus | null>(null);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<AuthErrorCode | null>(null);
  const [pending, setPending] = useState(false);
  const [retry, setRetry] = useState(0);
  const [capsLock, setCapsLock] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    let active = true;
    void sessionStatus().then(value => { if (active) { setSession(value); setError(null); } }).catch(() => { if (active) setError("UNAVAILABLE"); });
    return () => { active = false; };
  }, [retry]);
  useEffect(() => {
    const expired = () => { setSession({ required: true, authenticated: false }); setPassword(""); setPending(false); setError(null); };
    window.addEventListener(AUTH_REQUIRED_EVENT, expired);
    return () => window.removeEventListener(AUTH_REQUIRED_EVENT, expired);
  }, []);
  if (session?.authenticated) return children;
  return <LoginSurface>
    {!session && !error ? <LoadingIndicator label={t("common.loading")} /> : !session ? <div className="auth-retry"><p className="auth-error" role="alert">{t("access.unavailable")}</p><button type="button" onClick={() => { setError(null); setRetry(v => v + 1); }}>{t("common.retry")}</button></div> :
      <form ref={form} className="auth-form" onSubmit={async event => {
        event.preventDefault(); if (pending) return;
        setPending(true); setError(null);
        try { await login(username.trim(), password); window.location.reload(); }
        catch (cause) {
          const code = cause instanceof AuthError ? cause.code : "UNAVAILABLE";
          setError(code); setPending(false);
          if (code === "INVALID_CREDENTIALS") (form.current?.elements.namedItem("password") as HTMLInputElement | null)?.focus();
        }
      }}>
        <div className="settings-field"><label htmlFor="auth-username">{t("access.username")}</label><input id="auth-username" name="username" autoComplete="username" autoCapitalize="none" spellCheck={false} autoFocus required disabled={pending} value={username} aria-invalid={error === "INVALID_CREDENTIALS" || undefined} aria-describedby={error ? "auth-error" : undefined} onChange={e => { setUsername(e.target.value); setError(null); }} /></div>
        <div className="settings-field"><label htmlFor="auth-password">{t("access.password")}</label><SecretInput id="auth-password" name="password" autoComplete="current-password" required disabled={pending} value={password} aria-invalid={error === "INVALID_CREDENTIALS" || undefined} aria-describedby={[error ? "auth-error" : "", capsLock ? "auth-caps-lock" : ""].filter(Boolean).join(" ") || undefined} onChange={value => { setPassword(value); setError(null); }} onKeyUp={e => setCapsLock(e.getModifierState("CapsLock"))} onBlur={() => setCapsLock(false)} />
          {capsLock ? <small id="auth-caps-lock" className="auth-caps-lock" role="status">{t("access.capsLock")}</small> : null}
        </div>
        {error ? <p id="auth-error" role="alert" className="auth-error">{t(`access.${errorKeys[error]}`)}</p> : null}
        <button className="primary-button auth-submit" type="submit" disabled={pending || !username.trim() || !password} aria-busy={pending}>{t(pending ? "access.signingIn" : "access.login")}</button>
      </form>}
  </LoginSurface>;
}
