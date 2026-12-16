"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowUpRight } from "lucide-react";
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
          <div className="h-2 w-2 bg-blue-600 animate-ping" />
          <p className="text-xs font-mono tracking-widest uppercase text-slate-500">
            Loading KADS Digital
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#FFFFFF] text-slate-900">
      {/* Top Editorial Bar */}
      <header className="border-b border-slate-200 px-6 sm:px-10 lg:px-16 py-5 flex items-center justify-between">
        <KadsLogo />
        <div className="flex items-center gap-6">
          <span className="hidden md:inline-block font-mono text-[11px] uppercase tracking-[0.16em] text-slate-500">
            Analytics · SEO · Core Web Vitals
          </span>
          <button
            type="button"
            onClick={handleOneClickLogin}
            disabled={submitting}
            className="inline-flex items-center gap-2 rounded-lg bg-[#0F172A] hover:bg-blue-600 text-white px-4 py-2 text-xs font-semibold transition-colors disabled:opacity-60 cursor-pointer"
          >
            {submitting ? "Opening..." : "Open Dashboard"}
            <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </header>

      {/* Main Awwwards Swiss Editorial Grid */}
      <main className="flex-1 grid lg:grid-cols-12">
        {/* Left Editorial Hero */}
        <div className="lg:col-span-7 p-6 sm:p-10 lg:p-16 flex flex-col justify-between border-b lg:border-b-0 lg:border-r border-slate-200 kads-grid-bg">
          <div className="space-y-6 max-w-2xl">
            <div className="flex items-center gap-3 font-mono text-[11px] uppercase tracking-[0.18em] text-slate-500">
              <span className="inline-block h-2 w-2 bg-emerald-500" />
              KADS Digital Solutions — Client Suite
            </div>

            <h1 className="font-display text-4xl sm:text-5xl lg:text-[58px] font-extrabold tracking-[-0.04em] leading-[0.98] text-slate-900">
              <span className="text-blue-600">Precision</span> web analytics &amp; technical SEO.
            </h1>

            <p className="text-slate-600 text-base sm:text-lg leading-relaxed max-w-xl">
              Monitor live visitor telemetry, lead conversions, Google Search Console, GA4, and per-page Lighthouse speed in one clean workspace.
            </p>

            {error && (
              <div className="rounded-lg bg-red-50 border border-red-200 px-4 py-3 text-xs font-medium text-red-700">
                {error}
              </div>
            )}

            <div className="pt-2 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={handleOneClickLogin}
                disabled={submitting}
                className="inline-flex items-center gap-3 rounded-lg bg-blue-600 hover:bg-[#0F172A] text-white font-semibold px-7 py-4 text-sm transition-colors disabled:opacity-60 cursor-pointer"
              >
                {submitting ? "Opening Workspace..." : "Enter Workspace"}
                <ArrowUpRight className="h-4 w-4" />
              </button>

              <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-slate-500">
                1-Click Instant Access
              </span>
            </div>
          </div>

          {/* Bottom 3-Column Editorial Index */}
          <div className="mt-12 pt-8 border-t border-slate-200 grid sm:grid-cols-3 gap-6">
            <div>
              <div className="font-mono text-[11px] text-blue-600 font-semibold">01 /</div>
              <div className="font-display text-sm font-bold text-slate-900 mt-1">
                Live Telemetry
              </div>
              <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                Real-time visitors, scroll depth &amp; lead funnels.
              </p>
            </div>

            <div>
              <div className="font-mono text-[11px] text-emerald-600 font-semibold">02 /</div>
              <div className="font-display text-sm font-bold text-slate-900 mt-1">
                Google Sync
              </div>
              <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                Official Search Console &amp; GA4 Data API.
              </p>
            </div>

            <div>
              <div className="font-mono text-[11px] text-amber-600 font-semibold">03 /</div>
              <div className="font-display text-sm font-bold text-slate-900 mt-1">
                Speed &amp; Fixes
              </div>
              <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                1-click all-pages Lighthouse &amp; SEO audits.
              </p>
            </div>
          </div>
        </div>

        {/* Right Full-Height Visual Showcase */}
        <div className="lg:col-span-5 p-6 sm:p-10 lg:p-12 bg-[#F8FAFC] flex flex-col justify-between gap-6">
          <div className="flex items-center justify-between font-mono text-[11px] uppercase tracking-[0.14em] text-slate-500">
            <span>Visual Preview</span>
            <span>2026 Edition</span>
          </div>

          <div className="rounded-xl overflow-hidden border border-slate-200 bg-white">
            <div className="aspect-[16/11] w-full overflow-hidden">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/images/awwwards-hero.jpg"
                alt="KADS Digital Analytics & SEO Platform"
                className="h-full w-full object-cover object-center"
              />
            </div>
            <div className="p-4 border-t border-slate-200 flex items-center justify-between">
              <span className="font-display text-xs font-bold text-slate-900">
                Multi-Client Command Center
              </span>
              <span className="font-mono text-[11px] text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                Live Ready
              </span>
            </div>
          </div>

          <div className="flex items-center justify-between font-mono text-[11px] text-slate-500 border-t border-slate-200 pt-4">
            <span>© {new Date().getFullYear()} KADS Digital</span>
            <span>Privacy-First · SSRF/CSP Hardened</span>
          </div>
        </div>
      </main>
    </div>
  );
}
