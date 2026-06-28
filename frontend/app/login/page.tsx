"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import ShaderBackground from "@/components/ShaderBackground";
import { ApiError } from "@/lib/api";

type Tab = "login" | "register";

export default function LoginPage() {
  const { token, ready, login, register } = useAuth();
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("login");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  // already authed -> straight to the terminal
  useEffect(() => {
    if (ready && token) router.replace("/trade");
  }, [ready, token, router]);

  // login fields
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);

  // register fields
  const [rUser, setRUser] = useState("");
  const [rEmail, setREmail] = useState("");
  const [rPw, setRPw] = useState("");
  const [showRPw, setShowRPw] = useState(false);

  const checks = useMemo(() => {
    const lengthOk = rPw.length >= 8 && rPw.length <= 20;
    const caseOk = /[a-z]/.test(rPw) && /[A-Z]/.test(rPw);
    const numSpecialOk = /\d/.test(rPw) && /[@$!%*?&]/.test(rPw);
    return { lengthOk, caseOk, numSpecialOk, all: lengthOk && caseOk && numSpecialOk };
  }, [rPw]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setPending(true);
    try {
      if (tab === "login") {
        await login(email.trim(), password);
      } else {
        if (!checks.all) {
          setError("Password does not meet the requirements.");
          setPending(false);
          return;
        }
        if (rUser.trim().length < 3 || rUser.trim().length > 20) {
          setError("Handle must be 3–20 characters.");
          setPending(false);
          return;
        }
        await register(rEmail.trim(), rPw, rUser.trim());
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong.");
      setPending(false);
    }
  }

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden px-4">
      <ShaderBackground />

      <section className="glass-modal relative z-10 w-full max-w-[420px] overflow-hidden rounded-xl">
        {/* Header */}
        <header className="flex flex-col items-center gap-2 border-b border-outline-variant/30 p-6 text-center">
          <div className="mb-1 flex items-center gap-2">
            <span className="material-symbols-outlined text-[32px] text-primary">
              speed
            </span>
            <h1 className="display-lg m-0 text-primary">Velocity</h1>
          </div>
          <p className="text-sm text-on-surface-variant">
            The Next Generation of Prediction Markets.
          </p>
          <div className="mt-2 inline-flex items-center gap-1 rounded-full border border-outline-variant/50 bg-surface-high/50 px-3 py-1">
            <span className="material-symbols-outlined text-[14px] text-primary">
              payments
            </span>
            <span className="label-xs text-on-surface-variant">
              Fixed Payout: <span className="font-bold text-primary">₹100</span> per
              contract
            </span>
          </div>
        </header>

        {/* Tabs */}
        <div className="flex w-full border-b border-outline-variant/30">
          {(["login", "register"] as Tab[]).map((t) => (
            <button
              key={t}
              onClick={() => {
                setTab(t);
                setError(null);
              }}
              className={`flex-1 border-b-2 py-3 text-sm transition-all ${
                tab === t
                  ? "border-primary font-semibold text-primary"
                  : "border-transparent text-on-surface-variant hover:text-on-surface"
              }`}
            >
              {t === "login" ? "Login" : "Register"}
            </button>
          ))}
        </div>

        <form onSubmit={onSubmit} className="flex flex-col gap-4 p-6">
          {tab === "login" ? (
            <>
              <Field label="Email Address" icon="mail">
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="trader@velocity.exchange"
                  className={inputCls}
                />
              </Field>
              <Field label="Password" icon="lock" trailing={
                <PwToggle shown={showPw} onClick={() => setShowPw((v) => !v)} />
              }>
                <input
                  type={showPw ? "text" : "password"}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className={`${inputCls} pr-10`}
                />
              </Field>
            </>
          ) : (
            <>
              <Field label="Trader Handle" icon="person">
                <input
                  type="text"
                  required
                  value={rUser}
                  onChange={(e) => setRUser(e.target.value)}
                  placeholder="quant_king"
                  className={inputCls}
                />
              </Field>
              <Field label="Email Address" icon="mail">
                <input
                  type="email"
                  required
                  value={rEmail}
                  onChange={(e) => setREmail(e.target.value)}
                  placeholder="trader@velocity.exchange"
                  className={inputCls}
                />
              </Field>
              <Field label="Master Password" icon="vpn_key" trailing={
                <PwToggle shown={showRPw} onClick={() => setShowRPw((v) => !v)} />
              }>
                <input
                  type={showRPw ? "text" : "password"}
                  required
                  value={rPw}
                  onChange={(e) => setRPw(e.target.value)}
                  placeholder="Create strong password"
                  className={`${inputCls} pr-10`}
                />
              </Field>
              <div className="-mt-2 flex flex-col gap-1 rounded border border-outline-variant/30 bg-surface-lowest/80 p-2">
                <Req ok={checks.lengthOk}>8-20 Characters</Req>
                <Req ok={checks.caseOk}>1 Uppercase &amp; 1 Lowercase</Req>
                <Req ok={checks.numSpecialOk}>1 Number &amp; 1 Special Char</Req>
              </div>
            </>
          )}

          {error && (
            <p className="rounded border border-error/40 bg-error/10 px-3 py-2 text-sm text-error">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={pending}
            className="mt-2 flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-primary font-semibold text-[#002113] transition-all hover:bg-primary-fixed active:scale-[0.98] disabled:opacity-60"
          >
            {pending ? (
              <span className="material-symbols-outlined animate-spin text-[20px]">
                progress_activity
              </span>
            ) : (
              <>
                {tab === "login" ? "Enter Terminal" : "Initialize Account"}
                <span className="material-symbols-outlined text-[18px]">
                  {tab === "login" ? "arrow_forward" : "check_circle"}
                </span>
              </>
            )}
          </button>

          {tab === "login" && (
            <>
              <div className="mt-2 flex items-center gap-3">
                <div className="h-px flex-1 bg-outline-variant/50" />
                <span className="label-xs text-outline">OR</span>
                <div className="h-px flex-1 bg-outline-variant/50" />
              </div>
              <button
                type="button"
                disabled
                title="Google sign-in coming soon"
                className="flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-outline-variant/50 bg-surface-low text-sm text-on-surface opacity-60"
              >
                <svg className="h-4 w-4" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M12.545,10.239v3.821h5.445c-0.712,2.315-2.647,3.972-5.445,3.972c-3.332,0-6.033-2.701-6.033-6.032s2.701-6.032,6.033-6.032c1.498,0,2.866,0.549,3.921,1.453l2.814-2.814C17.503,2.988,15.139,2,12.545,2C7.021,2,2.543,6.477,2.543,12s4.478,10,10.002,10c8.396,0,10.249-7.85,9.426-11.748L12.545,10.239z" />
                </svg>
                Continue with Google
              </button>
            </>
          )}
        </form>

        <footer className="border-t border-outline-variant/30 bg-surface-low/30 p-4 text-center">
          <p className="label-xs-n text-outline">
            By authenticating, you agree to Velocity&apos;s{" "}
            <span className="text-primary">Terms of Trade</span> &amp;{" "}
            <span className="text-primary">Risk Disclosures</span>.
          </p>
        </footer>
      </section>
    </main>
  );
}

const inputCls =
  "h-10 w-full rounded-lg border border-outline/30 bg-surface-low/50 pl-9 pr-3 text-sm text-on-surface outline-none transition-all focus:border-primary focus:ring-1 focus:ring-primary mono";

function Field({
  label,
  icon,
  trailing,
  children,
}: {
  label: string;
  icon: string;
  trailing?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1">
      <label className="label-xs text-on-surface-variant">{label}</label>
      <div className="relative">
        <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-[18px] text-outline">
          {icon}
        </span>
        {children}
        {trailing}
      </div>
    </div>
  );
}

function PwToggle({ shown, onClick }: { shown: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="absolute right-3 top-1/2 -translate-y-1/2 text-outline transition-colors hover:text-primary"
    >
      <span className="material-symbols-outlined text-[18px]">
        {shown ? "visibility" : "visibility_off"}
      </span>
    </button>
  );
}

function Req({ ok, children }: { ok: boolean; children: React.ReactNode }) {
  return (
    <div
      className={`label-xs flex items-center gap-2 normal-case ${
        ok ? "text-primary" : "text-on-surface-variant"
      }`}
    >
      <span className="material-symbols-outlined text-[14px]">
        {ok ? "check_circle" : "radio_button_unchecked"}
      </span>
      {children}
    </div>
  );
}
