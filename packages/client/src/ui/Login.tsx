import { useEffect, useState } from "react";
import { useStore, type CharacterSummary } from "../store";
import { DrakBrand, EntranceBackdrop, EntranceServerStatus, useEntranceServerStatus, useSlowConnection } from "./Entrance";
import { entranceFetch } from "./entranceResponse";
import { AccountRecovery } from "./AccountRecovery";
import { useT } from "../locales/useT";

/** Compute strength 0-3 from password string. */
function passwordStrength(password: string): number {
  if (password.length === 0) return 0;
  let score = 0;
  if (password.length >= 8) score++;
  if (/[A-Z]/.test(password)) score++;
  if (/[a-z]/.test(password)) score++;
  if (/[0-9]/.test(password)) score++;
  return Math.min(3, score);
}

function PasswordStrength({ password }: { password: string }) {
  const score = passwordStrength(password);
  const labels = ["", "Weak", "Fair", "Strong"];
  if (!password) return null;
  return <div className="entrance-strength">
    <div className="entrance-strength-track" aria-hidden="true">
      {[0,1,2].map(i => <i key={i} className={i < score ? "active" : ""}/>)}
    </div>
    Password strength: {labels[score]}
  </div>;
}

export function Login() {
  const t = useT();
  const setAuth = useStore((s) => s.setAuth);
  // Username remembered (low risk), password is NEVER stored — JWT in localStorage
  // already keeps the session, and storing plaintext password was a security hole.
  // Wipe any legacy savedCreds blob on every mount so old installs heal themselves.
  if (typeof window !== "undefined") {
    try { localStorage.removeItem("savedCreds"); } catch {}
  }
  const savedUsername = (() => {
    try { return localStorage.getItem("savedUsername") ?? ""; } catch { return ""; }
  })();
  const [username, setU] = useState(savedUsername);
  const [password, setP] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  const [remember, setRemember] = useState(!!savedUsername);
  const [mode, setMode] = useState<"login" | "register">("login");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showRecovery, setShowRecovery] = useState(false);
  const status = useEntranceServerStatus();
  const slow = useSlowConnection(busy);
  const captchaSiteKey = (import.meta as any).env?.VITE_CAPTCHA_SITE_KEY as string | undefined;
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);

  // Lazy-load hCaptcha script + render widget when register mode is shown.
  useEffect(() => {
    if (mode !== "register" || !captchaSiteKey) return;
    if (!document.getElementById("hcaptcha-script")) {
      const s = document.createElement("script");
      s.id = "hcaptcha-script";
      s.src = "https://js.hcaptcha.com/1/api.js";
      s.async = true; s.defer = true;
      document.head.appendChild(s);
    }
    (window as any).onCaptchaVerified = (tok: string) => setCaptchaToken(tok);
    (window as any).onCaptchaExpired = () => setCaptchaToken(null);
    return () => { setCaptchaToken(null); };
  }, [mode, captchaSiteKey]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setErr(null);
    if (mode === "register" && captchaSiteKey && !captchaToken) {
      setErr("Please complete the captcha");
      return;
    }
    setBusy(true);
    try {
      const data = await entranceFetch(`/api/auth/${mode}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password, captchaToken, ...(mode === "register" ? { inviteCode } : {}) }),
      });
      if (typeof data.token !== "string" || !data.token || typeof data.username !== "string") {
        throw new Error("The realm did not return a valid session. Please try again.");
      }
      // Persist username only (so the login form is pre-filled next visit).
      try {
        if (remember) localStorage.setItem("savedUsername", username);
        else localStorage.removeItem("savedUsername");
      } catch { /* authentication still works when storage is unavailable */ }
      setAuth(data.token, data.username, Array.isArray(data.characters) ? data.characters as CharacterSummary[] : []);
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Authentication failed. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  if (showRecovery) return <AccountRecovery onBack={() => setShowRecovery(false)} />;

  function changeMode(next: "login" | "register") {
    if (busy) return;
    setErr(null);
    setMode(next);
  }

  return (
    <main className="entrance-shell">
      <EntranceBackdrop />
      <div className="entrance-layout">
        <DrakBrand />
        <section className="entrance-panel" aria-label={mode === "login" ? "Sign in" : "Register"}>
          <h2>{mode === "login" ? "Enter the realm" : "Begin your journey"}</h2>
          <p className="entrance-intro">{mode === "login" ? "Sign in to continue your adventure." : "Create your Tales of Drak account."}</p>
          <div className="entrance-tabs" role="group" aria-label="Account mode">
            <button type="button" aria-pressed={mode === "login"} disabled={busy} onClick={() => changeMode("login")}>{t("auth.signIn")}</button>
            <button type="button" aria-pressed={mode === "register"} disabled={busy} onClick={() => changeMode("register")}>{t("auth.signUp")}</button>
          </div>
          <form className="entrance-fields" onSubmit={submit} aria-busy={busy}>
            <div className="entrance-field">
              <label htmlFor="entrance-username">{t("auth.username")}</label>
              <input id="entrance-username" placeholder="username" autoComplete="username" autoCapitalize="none" spellCheck={false}
                value={username} onChange={e => setU(e.target.value)} required disabled={busy} />
            </div>
            <div className="entrance-field">
              <label htmlFor="entrance-password">{t("auth.password")}</label>
              <input id="entrance-password" placeholder="••••••" type="password" autoComplete={mode === "login" ? "current-password" : "new-password"}
                value={password} onChange={e => setP(e.target.value)} required disabled={busy}/>
              {mode === "register" && <PasswordStrength password={password}/>}
            </div>
            {mode === "register" && captchaSiteKey && (
              <div className="h-captcha" data-sitekey={captchaSiteKey} data-callback="onCaptchaVerified"
                data-expired-callback="onCaptchaExpired" data-theme="dark"/>
            )}
            {mode === "register" && !captchaSiteKey && (
              <div className="entrance-field">
                <label htmlFor="preview-invite">Private preview invite (if required)</label>
                <input id="preview-invite" type="password" autoComplete="off" maxLength={256}
                  value={inviteCode} onChange={e => setInviteCode(e.target.value)} disabled={busy}/>
              </div>
            )}
            <label className="entrance-remember">
              <input type="checkbox" checked={remember} onChange={e => setRemember(e.target.checked)} disabled={busy}/>
              {t("auth.rememberMe")}
            </label>
            {err && <div className="entrance-error" role="alert">{err}</div>}
            <button type="submit" className="entrance-primary" disabled={busy}>
              {busy ? t("auth.connecting") : mode === "login" ? t("auth.loginButton") : t("auth.registerButton")}
            </button>
            {busy && <p className="entrance-progress" role="status">
              {slow ? "Still waiting for the realm. The server may be waking up; please keep this page open." : "Contacting the realm securely…"}
            </p>}
            {mode === "login" && <button type="button" className="entrance-link" disabled={busy}
              onClick={() => setShowRecovery(true)}>{t("auth.forgotPassword")}</button>}
          </form>
          <EntranceServerStatus status={status}/>
        </section>
      </div>
    </main>
  );
}

