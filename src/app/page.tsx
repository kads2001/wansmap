"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Lock } from "lucide-react";
import { KadsLogo } from "@/components/KadsLogo";

export default function HomePage() {
  const router = useRouter();
  const [checking, setChecking] = useState(true);
  const [initialized, setInitialized] = useState(true);
  const [mode, setMode] = useState<"login" | "register" | "forgot">("login");

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [resetCode, setResetCode] = useState("");
  const [resetSent, setResetSent] = useState(false);
  const [infoMsg, setInfoMsg] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((data) => {
        if (data.user) {
          router.replace("/dashboard");
          return;
        }
        setInitialized(Boolean(data.initialized));
        if (!data.initialized) setMode("register");
      })
      .finally(() => setChecking(false));
  }, [router]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setInfoMsg("");
    setSubmitting(true);
    try {
      if (mode === "forgot") {
        if (!resetSent) {
          const res = await fetch("/api/auth/forgot-password", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email }),
          });
          const data = await res.json();
          if (!res.ok) {
            setError(data.error || "Could not send reset code.");
            return;
          }
          setResetSent(true);
          setInfoMsg(
            data.devResetCode
              ? `Reset code (local dev): ${data.devResetCode}`
              : data.message
          );
          return;
        }

        const res = await fetch("/api/auth/reset-password", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email,
            code: resetCode,
            newPassword: password,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setError(data.error || "Password reset failed.");
          return;
        }
        router.replace("/dashboard");
        return;
      }

      const endpoint =
        mode === "login" ? "/api/auth/login" : "/api/auth/register";
      const payload =
        mode === "login" ? { email, password } : { name, email, password };
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Authentication failed");
        return;
      }
      router.replace("/dashboard");
    } catch {
      setError("Network error while authenticating.");
    } finally {
      setSubmitting(false);
    }
  }

  if (checking) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#060B16] text-white">
        <div className="flex items-center gap-3">
          <div className="h-2 w-2 rounded-full bg-blue-500 animate-ping" />
          <p className="text-xs tracking-wider uppercase text-slate-400">
            Initializing KADS Digital
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen grid lg:grid-cols-12 bg-[#F8FAFC] text-slate-900">
      {/* Left Editorial Showcase */}
      <div className="lg:col-span-7 bg-white border-b lg:border-b-0 lg:border-r border-slate-200 p-8 sm:p-12 lg:p-14 flex flex-col justify-between">
        <div className="flex items-center justify-between border-b border-slate-200 pb-5">
          <KadsLogo />
          <span className="hidden sm:inline-block font-mono text-[11px] uppercase tracking-[0.14em] text-slate-500">
            Client Suite · v2.0
          </span>
        </div>

        <div className="my-10 lg:my-0 max-w-2xl space-y-6">
          <div className="flex items-center gap-3 text-[11px] font-mono uppercase tracking-[0.14em] text-blue-600">
            <span className="inline-block h-[2px] w-6 bg-blue-600" />
            KADS Digital Solutions
          </div>

          <h1 className="font-display text-3xl sm:text-4xl lg:text-[44px] font-bold tracking-[-0.03em] leading-[1.08] text-slate-900">
            Client analytics, lead funnels, and SEO in one place.
          </h1>

          <p className="text-slate-600 text-[15px] leading-relaxed max-w-lg">
            Track live visitors, Search Console, GA4, and PageSpeed Insights across every client website.
          </p>

          {/* Clean Hero Image */}
          <div className="rounded-xl overflow-hidden border border-slate-200 bg-[#F8FAFC]">
            <div className="aspect-[16/9] w-full overflow-hidden">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/images/awwwards-hero.jpg"
                alt="KADS Digital Analytics & SEO Platform"
                className="h-full w-full object-cover object-center"
              />
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between font-mono text-[11px] text-slate-500 border-t border-slate-200 pt-5">
          <span>© {new Date().getFullYear()} KADS Digital Solutions</span>
          <span>OAuth2 · Privacy-First</span>
        </div>
      </div>

      {/* Right Auth Card — Flat Crisp Border, Zero Shadow */}
      <div className="lg:col-span-5 flex items-center justify-center p-6 sm:p-10 lg:p-14 kads-grid-bg">
        <div className="w-full max-w-[420px] bg-white rounded-xl border border-slate-200 p-8 sm:p-9">
          <div className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-blue-600 mb-3">
            <Lock className="h-3 w-3" />
            {mode === "register"
              ? "Initial Agency Setup"
              : mode === "forgot"
              ? "Account Recovery"
              : "Workspace Access"}
          </div>

          <h2 className="text-2xl font-semibold text-slate-900 tracking-tight">
            {mode === "register"
              ? "Create Agency Admin"
              : mode === "forgot"
              ? "Reset your password"
              : "Sign in to KADS Digital"}
          </h2>
          <p className="text-sm text-slate-500 mt-1.5">
            {mode === "register"
              ? "Configure your primary administrator account to begin."
              : mode === "forgot"
              ? resetSent
                ? "Enter the 6-digit reset code and choose a new password."
                : "Enter your work email to receive a 6-digit reset code."
              : "Access your agency dashboard, client sites, and SEO reports."}
          </p>

          {error && (
            <div className="mt-5 rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-medium text-red-700">
              {error}
            </div>
          )}

          {infoMsg && (
            <div className="mt-5 rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs font-semibold text-emerald-800">
              {infoMsg}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            {mode === "register" && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Adesh Sharma"
                  className="w-full rounded-xl border border-slate-300 bg-slate-50/50 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 transition-all"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Work Email
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@kadsdigital.com"
                className="w-full rounded-xl border border-slate-300 bg-slate-50/50 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 transition-all"
              />
            </div>

            {mode === "forgot" && resetSent && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  6-Digit Reset Code
                </label>
                <input
                  type="text"
                  required
                  value={resetCode}
                  onChange={(e) => setResetCode(e.target.value)}
                  placeholder="123456"
                  className="w-full rounded-xl border border-slate-300 bg-slate-50/50 px-3.5 py-2.5 text-sm font-mono text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 transition-all"
                />
              </div>
            )}

            {(mode !== "forgot" || resetSent) && (
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-semibold text-slate-700">
                    {mode === "forgot" ? "New Password" : "Password"}
                  </label>
                  {mode === "login" && (
                    <button
                      type="button"
                      onClick={() => {
                        setError("");
                        setInfoMsg("");
                        setResetSent(false);
                        setResetCode("");
                        setPassword("");
                        setMode("forgot");
                      }}
                      className="text-xs font-medium text-blue-600 hover:underline cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                  className="w-full rounded-xl border border-slate-300 bg-slate-50/50 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 transition-all"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full mt-2 inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold py-3 text-sm transition-colors disabled:opacity-60 cursor-pointer"
            >
              {submitting
                ? "Please wait..."
                : mode === "register"
                ? "Initialize Platform"
                : mode === "forgot"
                ? resetSent
                  ? "Reset Password & Sign In"
                  : "Send Reset Code"
                : "Sign In to Workspace"}
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          {mode === "forgot" && (
            <button
              type="button"
              onClick={() => {
                setError("");
                setInfoMsg("");
                setResetSent(false);
                setResetCode("");
                setPassword("");
                setMode("login");
              }}
              className="mt-4 w-full text-center text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              ← Back to Sign In
            </button>
          )}

          {initialized && mode === "login" && (
            <p className="mt-6 text-center text-xs text-slate-400">
              Role-based access managed by KADS Digital administrators.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
