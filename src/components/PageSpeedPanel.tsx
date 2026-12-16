"use client";

import React, { useState } from "react";
import {
  Activity,
  ChevronDown,
  ChevronUp,
  Globe,
  Info,
  Layers,
  Monitor,
  Smartphone,
  Wrench,
  Zap,
} from "lucide-react";

export interface PsiDiagnosticItem {
  url?: string;
  totalBytes?: number | null;
  wastedBytes?: number | null;
  wastedMs?: number | null;
  snippet?: string;
  nodeLabel?: string;
  selector?: string;
}

export interface PsiDiagnostic {
  id: string;
  title: string;
  description: string;
  score: number | null;
  displayValue?: string;
  items?: PsiDiagnosticItem[];
}

export interface PsiReport {
  id: string;
  page_path?: string;
  strategy: "mobile" | "desktop" | string;
  performance_score: number | null;
  seo_score: number | null;
  accessibility_score: number | null;
  best_practices_score: number | null;
  lcp_ms: number | null;
  inp_ms: number | null;
  cls: number | null;
  fcp_ms: number | null;
  tbt_ms: number | null;
  speed_index_ms: number | null;
  diagnostics?: PsiDiagnostic[];
  created_at: string;
}

type ViewMode = "compare" | "desktop" | "mobile";

function getScoreMeta(score: number | null) {
  if (score === null || Number.isNaN(score)) {
    return {
      stroke: "#94A3B8",
      track: "#E2E8F0",
      text: "text-slate-500",
      badge: "bg-slate-100 text-slate-600",
      label: "N/A",
    };
  }
  if (score >= 90) {
    return {
      stroke: "#10B981",
      track: "#D1FAE5",
      text: "text-emerald-700",
      badge: "bg-emerald-50 text-emerald-700 border-emerald-200",
      label: "Good",
    };
  }
  if (score >= 50) {
    return {
      stroke: "#F59E0B",
      track: "#FEF3C7",
      text: "text-amber-700",
      badge: "bg-amber-50 text-amber-700 border-amber-200",
      label: "Needs Work",
    };
  }
  return {
    stroke: "#EF4444",
    track: "#FEE2E2",
    text: "text-red-700",
    badge: "bg-red-50 text-red-700 border-red-200",
    label: "Poor",
  };
}

function RadialGauge({
  label,
  score,
}: {
  label: string;
  score: number | null;
}) {
  const val = score ?? 0;
  const meta = getScoreMeta(score);
  const radius = 28;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (Math.min(100, Math.max(0, val)) / 100) * circumference;

  return (
    <div className="group flex flex-col items-center rounded-xl border border-slate-200 bg-slate-50/70 hover:bg-white hover:border-slate-300 p-3 transition-colors">
      <div className="relative h-16 w-16 flex items-center justify-center">
        <svg className="h-16 w-16 -rotate-90" viewBox="0 0 68 68">
          <circle
            cx="34"
            cy="34"
            r={radius}
            fill="none"
            stroke={meta.track}
            strokeWidth="5.5"
          />
          <circle
            cx="34"
            cy="34"
            r={radius}
            fill="none"
            stroke={meta.stroke}
            strokeWidth="5.5"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={score === null ? circumference : offset}
            className="transition-all duration-700 ease-out"
          />
        </svg>
        <span
          className={`absolute text-base font-bold tabular-nums ${meta.text}`}
        >
          {score !== null ? score : "—"}
        </span>
      </div>
      <span className="mt-1.5 text-[11px] font-semibold text-slate-700">
        {label}
      </span>
      <span
        className={`mt-1 px-2 py-0.5 rounded-full text-[10px] font-medium border ${meta.badge}`}
      >
        {meta.label}
      </span>
    </div>
  );
}

interface VitalMetricConfig {
  key: string;
  abbr: string;
  name: string;
  value: number | null;
  formatted: string;
  target: string;
  hint: string;
  goodMax: number;
  poorMin: number;
}

function getVitalStatus(val: number | null, goodMax: number, poorMin: number) {
  if (val === null) {
    return {
      label: "No data",
      pill: "bg-slate-100 text-slate-500 border-slate-200",
      bar: "bg-slate-300",
      pct: 0,
    };
  }
  if (val <= goodMax) {
    return {
      label: "Good",
      pill: "bg-emerald-50 text-emerald-700 border-emerald-200",
      bar: "bg-emerald-500",
      pct: Math.max(18, Math.min(45, (val / goodMax) * 45)),
    };
  }
  if (val < poorMin) {
    return {
      label: "Needs Work",
      pill: "bg-amber-50 text-amber-700 border-amber-200",
      bar: "bg-amber-500",
      pct: 68,
    };
  }
  return {
    label: "Poor",
    pill: "bg-red-50 text-red-700 border-red-200",
    bar: "bg-red-500",
    pct: 92,
  };
}

function formatMs(ms: number | null) {
  if (ms === null || Number.isNaN(ms)) return "—";
  if (ms >= 1000) return `${(ms / 1000).toFixed(2)} s`;
  return `${Math.round(ms)} ms`;
}

function ReportCard({ report }: { report: PsiReport }) {
  const [showDiagnostics, setShowDiagnostics] = useState(true);
  const [activeHint, setActiveHint] = useState<string | null>(null);

  const isMobile = report.strategy === "mobile";
  const vitals: VitalMetricConfig[] = [
    {
      key: "lcp",
      abbr: "LCP",
      name: "Largest Contentful Paint",
      value: report.lcp_ms,
      formatted: formatMs(report.lcp_ms),
      target: "≤ 2.5 s",
      hint: "Measures when the main above-the-fold content finishes rendering.",
      goodMax: 2500,
      poorMin: 4000,
    },
    {
      key: "inp",
      abbr: "INP",
      name: "Interaction to Next Paint",
      value: report.inp_ms,
      formatted: formatMs(report.inp_ms),
      target: "≤ 200 ms",
      hint: "Measures page responsiveness to clicks, taps, and keyboard input.",
      goodMax: 200,
      poorMin: 500,
    },
    {
      key: "cls",
      abbr: "CLS",
      name: "Cumulative Layout Shift",
      value: report.cls,
      formatted: report.cls !== null ? String(report.cls) : "—",
      target: "≤ 0.1",
      hint: "Measures unexpected visual movement of elements while loading.",
      goodMax: 0.1,
      poorMin: 0.25,
    },
    {
      key: "fcp",
      abbr: "FCP",
      name: "First Contentful Paint",
      value: report.fcp_ms,
      formatted: formatMs(report.fcp_ms),
      target: "≤ 1.8 s",
      hint: "Time until the first text or image becomes visible to the user.",
      goodMax: 1800,
      poorMin: 3000,
    },
    {
      key: "tbt",
      abbr: "TBT",
      name: "Total Blocking Time",
      value: report.tbt_ms,
      formatted: formatMs(report.tbt_ms),
      target: "≤ 200 ms",
      hint: "Total time the main thread was blocked from responding to input.",
      goodMax: 200,
      poorMin: 600,
    },
    {
      key: "si",
      abbr: "SI",
      name: "Speed Index",
      value: report.speed_index_ms,
      formatted: formatMs(report.speed_index_ms),
      target: "≤ 3.4 s",
      hint: "How quickly the contents of a page are visibly populated.",
      goodMax: 3400,
      poorMin: 5800,
    },
  ];

  const diagnostics = report.diagnostics || [];

  return (
    <div className="rounded-2xl kads-card overflow-hidden">
      {/* Card Header */}
      <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/60">
        <div className="flex items-center gap-2.5">
          <div
            className={`h-9 w-9 rounded-xl flex items-center justify-center border ${
              isMobile
                ? "bg-blue-50 text-blue-600 border-blue-200"
                : "bg-slate-900 text-white border-slate-800"
            }`}
          >
            {isMobile ? (
              <Smartphone className="h-4 w-4" />
            ) : (
              <Monitor className="h-4 w-4" />
            )}
          </div>
          <div>
            <h4 className="text-sm font-semibold text-slate-900 capitalize">
              {report.strategy} Lighthouse Audit
            </h4>
            <p className="text-[11px] text-slate-500">
              Captured {String(report.created_at).slice(0, 16)}
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full bg-white border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-600">
          <Zap className="h-3 w-3 text-blue-600" />
          Lighthouse v5
        </span>
      </div>

      <div className="p-5 space-y-5">
        {/* 4 Radial Category Gauges */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <RadialGauge label="Performance" score={report.performance_score} />
          <RadialGauge label="SEO" score={report.seo_score} />
          <RadialGauge label="Accessibility" score={report.accessibility_score} />
          <RadialGauge
            label="Best Practices"
            score={report.best_practices_score}
          />
        </div>

        {/* Core Web Vitals & Speed Metrics */}
        <div>
          <div className="flex items-center justify-between mb-2.5">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Activity className="h-3.5 w-3.5 text-blue-600" />
              Core Web Vitals &amp; Timings
            </span>
            <span className="text-[11px] text-slate-400">
              Click any metric for UX guidance
            </span>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {vitals.map((v) => {
              const status = getVitalStatus(v.value, v.goodMax, v.poorMin);
              const isOpen = activeHint === v.key;
              return (
                <button
                  key={v.key}
                  type="button"
                  onClick={() => setActiveHint(isOpen ? null : v.key)}
                  className={`text-left rounded-xl border p-3 transition-all cursor-pointer ${
                    isOpen
                      ? "border-blue-400 bg-blue-50/50"
                      : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-slate-500 flex items-center gap-1">
                      {v.abbr}
                      <Info className="h-3 w-3 text-slate-400" />
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-medium border ${status.pill}`}
                    >
                      {status.label}
                    </span>
                  </div>

                  <div className="mt-1.5 flex items-baseline justify-between gap-2">
                    <span className="text-base font-bold text-slate-900 tabular-nums">
                      {v.formatted}
                    </span>
                    <span className="text-[10px] text-slate-400">
                      Target {v.target}
                    </span>
                  </div>

                  {/* Visual progress bar */}
                  <div className="mt-2 h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${status.bar}`}
                      style={{ width: `${status.pct}%` }}
                    />
                  </div>

                  {isOpen && (
                    <div className="mt-2 pt-2 border-t border-slate-200/70 text-[11px] text-slate-600 leading-relaxed">
                      <span className="font-semibold text-slate-800">
                        {v.name}:
                      </span>{" "}
                      {v.hint}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Expandable Diagnostics */}
        {diagnostics.length > 0 && (
          <div className="rounded-xl border border-slate-200/80 overflow-hidden">
            <button
              type="button"
              onClick={() => setShowDiagnostics((prev) => !prev)}
              className="w-full px-4 py-3 bg-slate-50/70 hover:bg-slate-100/70 flex items-center justify-between text-xs font-semibold text-slate-800 transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <Wrench className="h-3.5 w-3.5 text-amber-600" />
                Fixes &amp; Optimization Opportunities ({diagnostics.length})
              </span>
              {showDiagnostics ? (
                <ChevronUp className="h-4 w-4 text-slate-500" />
              ) : (
                <ChevronDown className="h-4 w-4 text-slate-500" />
              )}
            </button>

            {showDiagnostics && (
              <div className="divide-y divide-slate-100 bg-white">
                {diagnostics.map((d) => {
                  const items = d.items || [];
                  const isImageAudit = [
                    "uses-optimized-images",
                    "modern-image-formats",
                    "uses-responsive-images",
                    "offscreen-images",
                    "unsized-images",
                  ].includes(d.id);

                  return (
                    <div key={d.id} className="p-3.5 text-xs space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-900">
                          {d.title}
                        </span>
                        {d.displayValue && (
                          <span className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-700 border border-amber-200 text-[10px] font-medium shrink-0">
                            {d.displayValue}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 leading-relaxed">
                        {d.description.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")}
                      </p>

                      {items.length > 0 && (
                        <div className="mt-2 space-y-1.5 rounded-lg border border-slate-200 bg-slate-50/70 p-2.5">
                          {items.map((it, idx) => {
                            const safeUrl =
                              it.url && /^https?:\/\//i.test(it.url)
                                ? it.url
                                : undefined;
                            const hasImgUrl =
                              safeUrl &&
                              (isImageAudit ||
                                /\.(png|jpe?g|webp|avif|gif|svg)(\?|$)/i.test(safeUrl));
                            return (
                              <div
                                key={idx}
                                className="flex items-start justify-between gap-2.5 rounded-md bg-white border border-slate-200/80 px-2.5 py-2 text-[11px]"
                              >
                                <div className="flex items-start gap-2.5 min-w-0 flex-1">
                                  {hasImgUrl && safeUrl && (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img
                                      src={safeUrl}
                                      alt=""
                                      className="h-8 w-8 rounded object-cover border border-slate-200 shrink-0 bg-slate-100"
                                    />
                                  )}
                                  <div className="min-w-0 flex-1 space-y-0.5">
                                    {safeUrl && (
                                      <a
                                        href={safeUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="block font-mono text-[11px] text-blue-600 hover:underline truncate"
                                        title={safeUrl}
                                      >
                                        {safeUrl}
                                      </a>
                                    )}
                                    {it.nodeLabel && (
                                      <div className="text-[11px] font-medium text-slate-800 truncate">
                                        {it.nodeLabel}
                                      </div>
                                    )}
                                    {it.snippet && (
                                      <code className="block font-mono text-[10px] text-rose-700 bg-rose-50 border border-rose-200 rounded px-1.5 py-0.5 overflow-x-auto">
                                        {it.snippet}
                                      </code>
                                    )}
                                  </div>
                                </div>

                                <div className="flex flex-col items-end gap-0.5 shrink-0 font-mono text-[10px]">
                                  {it.totalBytes != null && (
                                    <span className="text-slate-600">
                                      {Math.round(it.totalBytes / 1024)} KB
                                    </span>
                                  )}
                                  {it.wastedBytes != null && it.wastedBytes > 0 && (
                                    <span className="text-amber-700 font-semibold">
                                      Save {Math.round(it.wastedBytes / 1024)} KB
                                    </span>
                                  )}
                                  {it.wastedMs != null && it.wastedMs > 0 && (
                                    <span className="text-rose-700 font-semibold">
                                      -{it.wastedMs} ms
                                    </span>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export function PageSpeedPanel({
  reports,
  discoveredPages = ["/"],
  selectedPage,
  onSelectPage,
  onRunPageTest,
  onRunAllPages,
  onRunCustomUrl,
  customUrlResults,
  customUrlTested,
  runningPsi,
}: {
  reports: PsiReport[];
  discoveredPages?: string[];
  selectedPage: string;
  onSelectPage: (pagePath: string) => void;
  onRunPageTest: (pagePath: string) => void;
  onRunAllPages: () => void;
  onRunCustomUrl: (url: string) => void;
  customUrlResults: PsiReport[];
  customUrlTested: string;
  runningPsi: boolean;
}) {
  const [viewMode, setViewMode] = useState<ViewMode>("compare");
  const [customPath, setCustomPath] = useState("");
  const [checkMode, setCheckMode] = useState<"site" | "external">("site");
  const [externalUrl, setExternalUrl] = useState("");

  const allPages = Array.from(
    new Set([
      "/",
      ...discoveredPages,
      ...(selectedPage !== "__all__" ? [selectedPage] : []),
    ])
  );

  const pageReports =
    selectedPage === "__all__"
      ? reports
      : reports.filter((r) => (r.page_path || "/") === selectedPage);

  function handleCustomSubmit(e: React.FormEvent) {
    e.preventDefault();
    const raw = customPath.trim();
    if (!raw) return;
    const normalized = raw.startsWith("/") ? raw : `/${raw}`;
    setCustomPath("");
    onSelectPage(normalized);
    onRunPageTest(normalized);
  }

  function handleExternalSubmit(e: React.FormEvent) {
    e.preventDefault();
    const raw = externalUrl.trim();
    if (!raw) return;
    const normalized =
      raw.startsWith("http://") || raw.startsWith("https://")
        ? raw
        : `https://${raw}`;
    onRunCustomUrl(normalized);
  }

  const latestDesktop = pageReports.find((r) => r.strategy === "desktop");
  const latestMobile = pageReports.find((r) => r.strategy === "mobile");

  const visibleReports =
    viewMode === "desktop"
      ? latestDesktop
        ? [latestDesktop]
        : []
      : viewMode === "mobile"
      ? latestMobile
        ? [latestMobile]
        : []
      : [latestDesktop, latestMobile].filter((r): r is PsiReport => Boolean(r));

  const perfDiff =
    latestDesktop?.performance_score != null &&
    latestMobile?.performance_score != null
      ? latestDesktop.performance_score - latestMobile.performance_score
      : null;

  return (
    <div className="space-y-4">
      {/* Mode Switcher: Client Site Pages vs Normal Website Check */}
      <div className="rounded-2xl kads-card p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-slate-100">
          <div className="inline-flex rounded-xl bg-slate-100 p-1 self-start">
            <button
              type="button"
              onClick={() => setCheckMode("site")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                checkMode === "site"
                  ? "bg-[#0F172A] text-white"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              Client Site Pages
            </button>
            <button
              type="button"
              onClick={() => setCheckMode("external")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                checkMode === "external"
                  ? "bg-[#0F172A] text-white"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Globe className="h-3.5 w-3.5" />
              Normal Website Check
            </button>
          </div>

          {checkMode === "site" && (
            <button
              type="button"
              onClick={onRunAllPages}
              disabled={runningPsi}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer transition-colors self-start sm:self-auto"
            >
              <Zap className="h-3.5 w-3.5" />
              {runningPsi ? "Checking All Pages..." : "Check All Pages (1-Click)"}
            </button>
          )}
        </div>

        {checkMode === "external" ? (
          <form
            onSubmit={handleExternalSubmit}
            className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5"
          >
            <input
              type="text"
              value={externalUrl}
              onChange={(e) => setExternalUrl(e.target.value)}
              placeholder="Enter any website URL (e.g. https://example.com)"
              className="flex-1 rounded-xl border border-slate-300 bg-slate-50/60 px-3.5 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            />
            <button
              type="submit"
              disabled={runningPsi || !externalUrl.trim()}
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer transition-colors shrink-0"
            >
              {runningPsi ? "Checking Website..." : "Run Normal Website Check"}
            </button>
          </form>
        ) : (
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => onSelectPage("__all__")}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer border ${
                  selectedPage === "__all__"
                    ? "bg-blue-600 text-white border-blue-600"
                    : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                }`}
              >
                All Pages ({allPages.length})
              </button>

              {allPages.map((p) => {
                const hasReport = reports.some(
                  (r) => (r.page_path || "/") === p
                );
                const deskScore = reports.find(
                  (r) => (r.page_path || "/") === p && r.strategy === "desktop"
                )?.performance_score;
                const active = selectedPage === p;
                return (
                  <button
                    key={p}
                    type="button"
                    onClick={() => onSelectPage(p)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium transition-colors cursor-pointer border ${
                      active
                        ? "bg-[#0F172A] text-white border-[#0F172A]"
                        : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    <span>{p === "/" ? "/ (Home)" : p}</span>
                    {hasReport && deskScore !== null && deskScore !== undefined && (
                      <span
                        className={`px-1.5 py-0.5 rounded-md text-[10px] font-semibold tabular-nums ${
                          active
                            ? "bg-white/15 text-white"
                            : deskScore >= 90
                            ? "bg-emerald-100 text-emerald-700"
                            : deskScore >= 50
                            ? "bg-amber-100 text-amber-700"
                            : "bg-red-100 text-red-700"
                        }`}
                      >
                        {deskScore}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <form
              onSubmit={handleCustomSubmit}
              className="flex items-center gap-2 shrink-0"
            >
              <input
                type="text"
                value={customPath}
                onChange={(e) => setCustomPath(e.target.value)}
                placeholder="/about or /contact"
                className="w-40 rounded-xl border border-slate-300 bg-slate-50/60 px-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
              <button
                type="submit"
                disabled={runningPsi || !customPath.trim()}
                className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer transition-colors"
              >
                {runningPsi ? "Testing..." : "Test Page"}
              </button>
            </form>
          </div>
        )}
      </div>

      {/* Mode: Normal Website Check Results */}
      {checkMode === "external" ? (
        customUrlResults.length === 0 ? (
          <div className="rounded-2xl kads-card p-10 text-center">
            <p className="text-sm font-semibold text-slate-800">
              Check any normal website URL
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Enter any URL above (like <code className="font-mono bg-slate-100 px-1.5 py-0.5 rounded">https://example.com</code>) to run a live Desktop &amp; Mobile PageSpeed check with fixes.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="rounded-xl bg-white border border-slate-200 px-4 py-3 flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-800">
                Live Check Results for{" "}
                <span className="text-blue-600 font-mono">{customUrlTested}</span>
              </span>
              <span className="text-slate-500">Desktop &amp; Mobile + Fixes</span>
            </div>
            <div className="grid lg:grid-cols-2 gap-6">
              {customUrlResults.map((report) => (
                <ReportCard key={report.id} report={report} />
              ))}
            </div>
          </div>
        )
      ) : selectedPage === "__all__" ? (
        /* All Pages Summary Table */
        <div className="rounded-2xl kads-card overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h4 className="text-sm font-semibold text-slate-900">
                All Pages Speed &amp; Fixes Summary
              </h4>
              <p className="text-xs text-slate-500 mt-0.5">
                Click any page row to view its full Desktop/Mobile gauges, Core Web Vitals, and fixes.
              </p>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                  <th className="py-3 px-4 font-semibold">Page</th>
                  <th className="py-3 px-4 font-semibold text-right">Desktop Perf</th>
                  <th className="py-3 px-4 font-semibold text-right">Mobile Perf</th>
                  <th className="py-3 px-4 font-semibold text-right">SEO</th>
                  <th className="py-3 px-4 font-semibold text-right">Mobile LCP</th>
                  <th className="py-3 px-4 font-semibold text-right">Fixes</th>
                  <th className="py-3 px-4 font-semibold text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {allPages.map((p) => {
                  const desk = reports.find(
                    (r) => (r.page_path || "/") === p && r.strategy === "desktop"
                  );
                  const mob = reports.find(
                    (r) => (r.page_path || "/") === p && r.strategy === "mobile"
                  );
                  const fixCount =
                    (desk?.diagnostics?.length || 0) +
                    (mob?.diagnostics?.length || 0);
                  return (
                    <tr
                      key={p}
                      onClick={() => onSelectPage(p)}
                      className="hover:bg-slate-50 cursor-pointer transition-colors"
                    >
                      <td className="py-3 px-4 font-mono font-semibold text-slate-900">
                        {p === "/" ? "/ (Home)" : p}
                      </td>
                      <td className="py-3 px-4 text-right font-semibold tabular-nums">
                        {desk?.performance_score != null ? (
                          <span
                            className={`px-2 py-0.5 rounded-md ${
                              desk.performance_score >= 90
                                ? "bg-emerald-50 text-emerald-700"
                                : desk.performance_score >= 50
                                ? "bg-amber-50 text-amber-700"
                                : "bg-red-50 text-red-700"
                            }`}
                          >
                            {desk.performance_score}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-semibold tabular-nums">
                        {mob?.performance_score != null ? (
                          <span
                            className={`px-2 py-0.5 rounded-md ${
                              mob.performance_score >= 90
                                ? "bg-emerald-50 text-emerald-700"
                                : mob.performance_score >= 50
                                ? "bg-amber-50 text-amber-700"
                                : "bg-red-50 text-red-700"
                            }`}
                          >
                            {mob.performance_score}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums text-slate-700">
                        {desk?.seo_score ?? mob?.seo_score ?? "—"}
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums text-slate-700">
                        {mob?.lcp_ms ? formatMs(mob.lcp_ms) : "—"}
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums">
                        {fixCount > 0 ? (
                          <span className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-700 font-semibold">
                            {fixCount} fixes
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectPage(p);
                          }}
                          className="text-blue-600 hover:underline font-semibold cursor-pointer"
                        >
                          View Details
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : pageReports.length === 0 ? (
        <div className="rounded-2xl kads-card p-10 text-center">
          <div className="mx-auto mb-4 w-44 h-32 rounded-2xl overflow-hidden border border-slate-200 bg-slate-50">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/empty-analytics.jpg"
              alt="No PageSpeed Insights reports yet"
              className="h-full w-full object-cover"
            />
          </div>
          <p className="text-sm font-semibold text-slate-800">
            No PageSpeed report for{" "}
            <code className="font-mono bg-slate-100 px-1.5 py-0.5 rounded">
              {selectedPage}
            </code>{" "}
            yet
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Run a live Lighthouse test for this page to inspect mobile &amp; desktop Core Web Vitals.
          </p>
          <button
            type="button"
            onClick={() => onRunPageTest(selectedPage)}
            disabled={runningPsi}
            className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#060B16] hover:bg-slate-800 text-white text-xs font-medium disabled:opacity-50 cursor-pointer transition-colors"
          >
            <Zap className="h-3.5 w-3.5 text-blue-400" />
            {runningPsi ? "Running PageSpeed..." : `Run Test for ${selectedPage}`}
          </button>
        </div>
      ) : (
        <>
          {/* Interactive Toolbar */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-2xl kads-card px-4 py-3">
            <div className="inline-flex rounded-xl bg-slate-100 p-1 self-start">
              <button
                type="button"
                onClick={() => setViewMode("compare")}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  viewMode === "compare"
                    ? "bg-[#0F172A] text-white"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Side-by-Side
              </button>
              <button
                type="button"
                onClick={() => setViewMode("desktop")}
                disabled={!latestDesktop}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer disabled:opacity-40 ${
                  viewMode === "desktop"
                    ? "bg-[#0F172A] text-white"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Monitor className="h-3.5 w-3.5" />
                Desktop ({latestDesktop?.performance_score ?? "—"})
              </button>
              <button
                type="button"
                onClick={() => setViewMode("mobile")}
                disabled={!latestMobile}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer disabled:opacity-40 ${
                  viewMode === "mobile"
                    ? "bg-[#0F172A] text-white"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Smartphone className="h-3.5 w-3.5" />
                Mobile ({latestMobile?.performance_score ?? "—"})
              </button>
            </div>

            {perfDiff !== null && (
              <div className="text-xs text-slate-600">
                {perfDiff > 0 ? (
                  <span>
                    Desktop leads Mobile by{" "}
                    <strong className="text-slate-900">+{perfDiff} pts</strong> on{" "}
                    <code className="font-mono text-[11px] bg-slate-100 px-1 py-0.5 rounded">
                      {selectedPage}
                    </code>
                  </span>
                ) : perfDiff < 0 ? (
                  <span>
                    Mobile leads Desktop by{" "}
                    <strong className="text-emerald-700">+{Math.abs(perfDiff)} pts</strong> on{" "}
                    <code className="font-mono text-[11px] bg-slate-100 px-1 py-0.5 rounded">
                      {selectedPage}
                    </code>
                  </span>
                ) : (
                  <span>Desktop &amp; Mobile Performance are tied</span>
                )}
              </div>
            )}
          </div>

          {/* Report Grid */}
          <div
            className={`grid gap-6 ${
              viewMode === "compare" && visibleReports.length > 1
                ? "lg:grid-cols-2"
                : "grid-cols-1"
            }`}
          >
            {visibleReports.map((report) => (
              <ReportCard key={report.id} report={report} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
