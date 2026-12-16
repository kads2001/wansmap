"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, LayoutDashboard } from "lucide-react";
import { KadsLogo } from "@/components/KadsLogo";

export default function HomePage() {
  const router = useRouter();
  const [checking, setChecking] = useState(true);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((data) => {
        if (data.user) {
          router.replace("/dashboard");
        }
      })
      .catch(() => {
        // ignore initial check error
      })
      .finally(() => setChecking(false));
  }, [router]);

  async function handleOneClickLogin() {
    setError("");
    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not enter workspace");
        return;
      }
      router.replace("/dashboard");
    } catch {
      setError("Network error while opening workspace.");
    } finally {
      setSubmitting(false);
    }
  }

  if (checking) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC] text-slate-900">
        <div className="flex items-center gap-3">
          <div className="h-2 w-2 rounded-full bg-blue-600 animate-ping" />
          <p className="text-xs font-mono tracking-wider uppercase text-slate-500">
            Loading KADS Digital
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
          <span>Analytics · SEO · PageSpeed</span>
        </div>
      </div>

      {/* Right 1-Click Access Card */}
      <div className="lg:col-span-5 flex items-center justify-center p-6 sm:p-10 lg:p-14 kads-grid-bg">
        <div className="w-full max-w-[420px] bg-white rounded-xl border border-slate-200 p-8 sm:p-9">
          <div className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-blue-600 mb-3">
            <LayoutDashboard className="h-3.5 w-3.5" />
            Instant Access
          </div>

          <h2 className="text-2xl font-semibold text-slate-900 tracking-tight">
            KADS Digital Workspace
          </h2>
          <p className="text-sm text-slate-500 mt-1.5">
            Open your agency dashboard, client websites, SEO audits, and PageSpeed reports in one click.
          </p>

          {error && (
            <div className="mt-5 rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-medium text-red-700">
              {error}
            </div>
          )}

          <button
            type="button"
            onClick={handleOneClickLogin}
            disabled={submitting}
            className="w-full mt-6 inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold py-3.5 text-sm transition-colors disabled:opacity-60 cursor-pointer"
          >
            {submitting ? "Opening Workspace..." : "Click to Login & Open Dashboard"}
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
