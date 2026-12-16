"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Gauge,
  Globe,
  KeyRound,
  Layers,
  Play,
  Plus,
  Search,
  ShieldAlert,
  Sparkles,
  Trash2,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { SiteAvatar } from "@/components/SiteAvatar";
import { PageSpeedPanel, type PsiReport } from "@/components/PageSpeedPanel";

type TabKey = "analytics" | "google" | "seo" | "pagespeed" | "keywords";

interface WebsiteDetail {
  id: string;
  name: string;
  url: string;
  domain: string;
  tracking_id: string;
  client_name: string;
  client_company: string;
  ga4_property_id: string | null;
  gsc_site_url: string | null;
}

export default function WebsiteDashboardPage() {
  const params = useParams<{ id: string }>();
  const websiteId = params.id;

  const [tab, setTab] = useState<TabKey>("analytics");
  const [range, setRange] = useState("30d");
  const [website, setWebsite] = useState<WebsiteDetail | null>(null);
  const [analytics, setAnalytics] = useState<Record<string, unknown> | null>(null);
  const [ga4, setGa4] = useState<Record<string, unknown> | null>(null);
  const [gsc, setGsc] = useState<Record<string, unknown> | null>(null);
  const [auditData, setAuditData] = useState<Record<string, unknown> | null>(null);
  const [psiData, setPsiData] = useState<Record<string, unknown> | null>(null);
  const [kwData, setKwData] = useState<Record<string, unknown> | null>(null);
  const [tasks, setTasks] = useState<Array<Record<string, unknown>>>([]);
  const [aiSuggestions, setAiSuggestions] = useState<Record<string, unknown> | null>(null);

  const [loading, setLoading] = useState(true);
  const [copiedScript, setCopiedScript] = useState(false);
  const [runningAudit, setRunningAudit] = useState(false);
  const [runningPsi, setRunningPsi] = useState(false);
  const [runningAi, setRunningAi] = useState(false);
  const [actionError, setActionError] = useState("");

  // Forms
  const [ga4Input, setGa4Input] = useState("");
  const [gscInput, setGscInput] = useState("");
  const [newKw, setNewKw] = useState("");
  const [newKwUrl, setNewKwUrl] = useState("");
  const [psiPagePath, setPsiPagePath] = useState("/");
  const [customUrlResults, setCustomUrlResults] = useState<PsiReport[]>([]);
  const [customUrlTested, setCustomUrlTested] = useState("");

  const loadCore = useCallback(async () => {
    setLoading(true);
    try {
      const [wRes, aRes] = await Promise.all([
        fetch(`/api/websites/${websiteId}`),
        fetch(`/api/analytics/overview?websiteId=${websiteId}&range=${range}`),
      ]);
      const wJson = await wRes.json();
      const aJson = await aRes.json();
      if (wJson.website) {
        setWebsite(wJson.website);
        setGa4Input(wJson.website.ga4_property_id || "");
        setGscInput(wJson.website.gsc_site_url || "");
      }
      setAnalytics(aJson);
    } finally {
      setLoading(false);
    }
  }, [websiteId, range]);

  const loadGoogle = useCallback(async () => {
    const [g4, gs] = await Promise.all([
      fetch(`/api/integrations/ga4?websiteId=${websiteId}&range=${range}`).then((r) => r.json()),
      fetch(`/api/integrations/gsc?websiteId=${websiteId}&range=${range}`).then((r) => r.json()),
    ]);
    setGa4(g4);
    setGsc(gs);
  }, [websiteId, range]);

  const loadSeo = useCallback(async () => {
    const res = await fetch(`/api/seo-audit?websiteId=${websiteId}`);
    setAuditData(await res.json());
  }, [websiteId]);

  const loadPsi = useCallback(async () => {
    const res = await fetch(`/api/pagespeed?websiteId=${websiteId}`);
    setPsiData(await res.json());
  }, [websiteId]);

  const loadKeywordsAndTasks = useCallback(async () => {
    const [kRes, tRes] = await Promise.all([
      fetch(`/api/keywords?websiteId=${websiteId}`).then((r) => r.json()),
      fetch(`/api/seo-tasks?websiteId=${websiteId}`).then((r) => r.json()),
    ]);
    setKwData(kRes);
    setTasks(tRes.tasks || []);
  }, [websiteId]);

  useEffect(() => {
    loadCore();
  }, [loadCore]);

  useEffect(() => {
    if (tab === "google") loadGoogle();
    if (tab === "seo") loadSeo();
    if (tab === "pagespeed") loadPsi();
    if (tab === "keywords") loadKeywordsAndTasks();
  }, [tab, loadGoogle, loadSeo, loadPsi, loadKeywordsAndTasks]);

  function copyScript() {
    if (!website) return;
    const origin = window.location.origin;
    navigator.clipboard.writeText(
      `<script async src="${origin}/tracker.js" data-site-id="${website.tracking_id}"></script>`
    );
    setCopiedScript(true);
    setTimeout(() => setCopiedScript(false), 2000);
  }

  async function startGoogleOAuth() {
    setActionError("");
    const res = await fetch(`/api/integrations/google/auth?websiteId=${websiteId}`);
    const json = await res.json();
    if (!res.ok) {
      setActionError(json.error || "Google OAuth is not configured");
      return;
    }
    window.location.href = json.authUrl;
  }

  async function saveGa4Property(e: React.FormEvent) {
    e.preventDefault();
    await fetch("/api/integrations/ga4", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ websiteId, ga4PropertyId: ga4Input }),
    });
    await loadGoogle();
  }

  async function saveGscSite(e: React.FormEvent) {
    e.preventDefault();
    await fetch("/api/integrations/gsc", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ websiteId, gscSiteUrl: gscInput }),
    });
    await loadGoogle();
  }

  async function handleRunAudit() {
    setRunningAudit(true);
    setActionError("");
    try {
      const res = await fetch("/api/seo-audit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ websiteId }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Audit failed");
      await loadSeo();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Audit failed");
    } finally {
      setRunningAudit(false);
    }
  }

  async function handleToggleIssue(issueId: string, status: string) {
    await fetch("/api/seo-audit", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        issueId,
        status: status === "completed" ? "open" : "completed",
      }),
    });
    await loadSeo();
  }

  async function handleRunPsi(overridePath?: string | React.MouseEvent) {
    const targetPath =
      typeof overridePath === "string"
        ? overridePath
        : psiPagePath === "__all__"
        ? "/"
        : psiPagePath;
    setRunningPsi(true);
    setActionError("");
    try {
      const res = await fetch("/api/pagespeed", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          websiteId,
          strategy: "both",
          pagePath: targetPath,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "PageSpeed request failed");
      await loadPsi();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "PageSpeed failed");
    } finally {
      setRunningPsi(false);
    }
  }

  async function handleRunAllPagesPsi() {
    setRunningPsi(true);
    setActionError("");
    try {
      const res = await fetch("/api/pagespeed", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          websiteId,
          strategy: "both",
          allPages: true,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "All-pages PageSpeed check failed");
      setPsiPagePath("__all__");
      await loadPsi();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "All-pages check failed");
    } finally {
      setRunningPsi(false);
    }
  }

  async function handleRunCustomUrlPsi(url: string) {
    setRunningPsi(true);
    setActionError("");
    try {
      const res = await fetch("/api/pagespeed", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          strategy: "both",
          customUrl: url,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Website check failed");
      setCustomUrlResults((json.results as PsiReport[]) || []);
      setCustomUrlTested(url);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Website check failed");
    } finally {
      setRunningPsi(false);
    }
  }

  async function handleAddKeyword(e: React.FormEvent) {
    e.preventDefault();
    if (!newKw.trim()) return;
    await fetch("/api/keywords", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ websiteId, keyword: newKw, targetUrl: newKwUrl }),
    });
    setNewKw("");
    setNewKwUrl("");
    await loadKeywordsAndTasks();
  }

  async function handleDeleteKeyword(id: string) {
    await fetch(`/api/keywords?id=${id}`, { method: "DELETE" });
    await loadKeywordsAndTasks();
  }

  async function handleGenerateAi() {
    setRunningAi(true);
    setActionError("");
    try {
      const res = await fetch("/api/ai-seo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ websiteId }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to generate suggestions");
      setAiSuggestions(json.suggestions);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "AI SEO failed");
    } finally {
      setRunningAi(false);
    }
  }

  async function saveSuggestionAsTask(title: string, category: string, suggestionText: string) {
    await fetch("/api/seo-tasks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        websiteId,
        title,
        category,
        priority: "medium",
        suggestionText,
        source: "ai_assistant",
      }),
    });
    await loadKeywordsAndTasks();
  }

  async function toggleTask(id: string, status: string) {
    await fetch("/api/seo-tasks", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id,
        status: status === "completed" ? "pending" : "completed",
      }),
    });
    await loadKeywordsAndTasks();
  }

  const kpis = (analytics?.kpis || {}) as Record<string, number | null>;

  return (
    <AppShell>
      {() => (
        <div className="space-y-6">
          {/* Top Breadcrumb & Site Header */}
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div>
              <Link
                href="/dashboard/clients"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 mb-2"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to Clients & Websites
              </Link>
              <div className="flex flex-wrap items-center gap-3.5">
                {website && (
                  <SiteAvatar domain={website.domain} name={website.name} size="lg" />
                )}
                <div>
                  <div className="flex flex-wrap items-center gap-3">
                    <h1 className="text-2xl font-semibold text-slate-900">
                      {website?.name || "Loading..."}
                    </h1>
                    {website && (
                      <a
                        href={website.url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-xs text-blue-600 hover:underline"
                      >
                        {website.domain}
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                    {analytics && (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                        {Number(kpis.realtimeVisitors || 0)} live
                      </span>
                    )}
                  </div>
                  {website && (
                    <p className="text-xs text-slate-500 mt-0.5">
                      Client: {website.client_company} • Tracking ID:{" "}
                      <code className="font-mono bg-slate-100 px-1.5 py-0.5 rounded">
                        {website.tracking_id}
                      </code>
                    </p>
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={copyScript}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium cursor-pointer"
              >
                {copiedScript ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                    Tracking Script Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copy Tracking Script
                  </>
                )}
              </button>

              <select
                value={range}
                onChange={(e) => setRange(e.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium"
              >
                <option value="today">Today</option>
                <option value="yesterday">Yesterday</option>
                <option value="7d">Last 7 days</option>
                <option value="30d">Last 30 days</option>
                <option value="90d">Last 90 days</option>
              </select>
            </div>
          </div>

          {/* Navigation Tabs */}
          <div className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-2">
            {[
              { id: "analytics", label: "Analytics & Funnel", icon: Globe },
              { id: "google", label: "GA4 & Search Console", icon: Search },
              { id: "seo", label: "SEO Audit & Score", icon: ShieldAlert },
              { id: "pagespeed", label: "PageSpeed Insights", icon: Gauge },
              { id: "keywords", label: "Keywords & AI Assistant", icon: Sparkles },
            ].map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  onClick={() => {
                    setActionError("");
                    setTab(t.id as TabKey);
                  }}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                    tab === t.id
                      ? "bg-[#0B162C] text-white"
                      : "text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {t.label}
                </button>
              );
            })}
          </div>

          {actionError && (
            <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs text-red-700 flex items-start justify-between gap-3">
              <div className="leading-relaxed">{actionError}</div>
              <button
                onClick={() => setActionError("")}
                className="text-red-500 hover:text-red-700 font-semibold shrink-0 cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* TAB 1: ANALYTICS & FUNNEL */}
          {tab === "analytics" && (
            <div className="space-y-6">
              {loading ? (
                <div className="h-48 rounded-xl bg-white border border-slate-200 animate-pulse" />
              ) : analytics ? (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-4">
                    <StatBox label="Visitors" value={String(kpis.totalVisitors || 0)} />
                    <StatBox label="Unique Visitors" value={String(kpis.uniqueVisitors || 0)} />
                    <StatBox label="Page Views" value={String(kpis.totalPageviews || 0)} />
                    <StatBox label="Enquiries" value={String(kpis.totalEnquiries || 0)} />
                    <StatBox label="Conversion Rate" value={`${kpis.conversionRate || 0}%`} />
                    <StatBox label="Active Engagement" value={`${kpis.avgEngagementSeconds || 0}s`} />
                  </div>

                  {Number(kpis.totalPageviews || 0) === 0 && (
                    <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-800">
                      No visitor data received yet. Install the tracking script on your website.
                    </div>
                  )}

                  <div className="grid lg:grid-cols-2 gap-6">
                    <div className="rounded-xl bg-white border border-slate-200 p-5">
                      <h3 className="text-sm font-semibold text-slate-900 mb-3">
                        Traffic & Enquiries Trend
                      </h3>
                      <div className="h-60">
                        <ResponsiveContainer width="100%" height="100%">
                          <AreaChart data={(analytics.timeseries as Array<Record<string, unknown>>) || []}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                            <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                            <YAxis tick={{ fontSize: 11 }} />
                            <Tooltip />
                            <Area type="monotone" dataKey="pageviews" stroke="#0EA5E9" fill="#0EA5E9" fillOpacity={0.12} />
                            <Area type="monotone" dataKey="visitors" stroke="#0B162C" fill="#0B162C" fillOpacity={0.15} />
                            <Area type="monotone" dataKey="enquiries" stroke="#10B981" fill="#10B981" fillOpacity={0.2} />
                          </AreaChart>
                        </ResponsiveContainer>
                      </div>
                    </div>

                    <div className="rounded-xl bg-white border border-slate-200 p-5">
                      <h3 className="text-sm font-semibold text-slate-900 mb-3">
                        Conversion Funnel
                      </h3>
                      <div className="h-60">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={(analytics.funnel as Array<Record<string, unknown>>) || []} layout="vertical">
                            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                            <XAxis type="number" tick={{ fontSize: 11 }} />
                            <YAxis dataKey="stage" type="category" width={115} tick={{ fontSize: 11 }} />
                            <Tooltip />
                            <Bar dataKey="count" fill="#2563EB" radius={[0, 4, 4, 0]} />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </div>
                  </div>

                  {/* Pages & Section Performance */}
                  <div className="grid lg:grid-cols-2 gap-6">
                    <div className="rounded-xl bg-white border border-slate-200 p-5 overflow-x-auto">
                      <h3 className="text-sm font-semibold text-slate-900 mb-3">
                        Page-Level Performance
                      </h3>
                      <table className="w-full text-xs text-left">
                        <thead>
                          <tr className="border-b border-slate-200 text-slate-500">
                            <th className="py-2">Page Path</th>
                            <th className="py-2 text-right">Views</th>
                            <th className="py-2 text-right">Avg Active</th>
                            <th className="py-2 text-right">Scroll</th>
                            <th className="py-2 text-right">Exit %</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {((analytics.topPages as Array<Record<string, unknown>>) || []).map((p, i) => (
                            <tr key={i}>
                              <td className="py-2 font-mono text-[11px]">{String(p.path)}</td>
                              <td className="py-2 text-right">{String(p.views)}</td>
                              <td className="py-2 text-right">{String(p.avgTime)}s</td>
                              <td className="py-2 text-right">{String(p.avgScroll)}%</td>
                              <td className="py-2 text-right">{String(p.exitRate)}%</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    <div className="rounded-xl bg-white border border-slate-200 p-5 overflow-x-auto">
                      <div className="flex items-center gap-2 mb-3">
                        <Layers className="h-4 w-4 text-blue-600" />
                        <h3 className="text-sm font-semibold text-slate-900">
                          Section-Level Performance (data-track-section)
                        </h3>
                      </div>
                      <table className="w-full text-xs text-left">
                        <thead>
                          <tr className="border-b border-slate-200 text-slate-500">
                            <th className="py-2">Section</th>
                            <th className="py-2 text-right">Section Views</th>
                            <th className="py-2 text-right">Interactions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {((analytics.sections as Array<Record<string, unknown>>) || []).map((s, i) => (
                            <tr key={i}>
                              <td className="py-2 font-medium">{String(s.sectionName)}</td>
                              <td className="py-2 text-right">{String(s.views)}</td>
                              <td className="py-2 text-right">{String(s.clicks)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Lead Breakdown, Geo & Devices */}
                  <div className="grid md:grid-cols-3 gap-6">
                    <div className="rounded-xl bg-white border border-slate-200 p-5">
                      <h3 className="text-sm font-semibold text-slate-900 mb-3">
                        Lead & Click Breakdown
                      </h3>
                      <div className="space-y-2 text-xs">
                        {((analytics.leadBreakdown as Array<Record<string, unknown>>) || []).map((l, i) => (
                          <div key={i} className="flex justify-between py-1 border-b border-slate-100">
                            <span className="font-mono text-slate-700">{String(l.type)}</span>
                            <span className="font-semibold">{String(l.count)}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="rounded-xl bg-white border border-slate-200 p-5">
                      <h3 className="text-sm font-semibold text-slate-900 mb-3">
                        Devices & Browsers
                      </h3>
                      <div className="space-y-2 text-xs">
                        {((analytics.devices as Array<Record<string, unknown>>) || []).map((d, i) => (
                          <div key={i} className="flex justify-between py-1 border-b border-slate-100">
                            <span className="capitalize">{String(d.name)}</span>
                            <span className="font-semibold">{String(d.value)}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="rounded-xl bg-white border border-slate-200 p-5">
                      <h3 className="text-sm font-semibold text-slate-900 mb-3">
                        Locations (Country / City)
                      </h3>
                      <div className="space-y-2 text-xs">
                        {((analytics.countries as Array<Record<string, unknown>>) || []).map((c, i) => (
                          <div key={i} className="flex justify-between py-1 border-b border-slate-100">
                            <span>{String(c.country)} — {String(c.city)}</span>
                            <span className="font-semibold">{String(c.visitors)}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </>
              ) : null}
            </div>
          )}

          {/* TAB 2: GA4 & SEARCH CONSOLE */}
          {tab === "google" && (
            <div className="space-y-6">
              <div className="rounded-xl bg-white border border-slate-200 p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    Official Google OAuth Connection
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Connect Google Analytics 4 and Google Search Console via official OAuth2. Tokens are encrypted with AES-256-GCM.
                  </p>
                </div>
                <button
                  onClick={startGoogleOAuth}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0B162C] text-white text-xs font-medium hover:bg-slate-800 cursor-pointer shrink-0"
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  Connect Google Account
                </button>
              </div>

              <div className="grid lg:grid-cols-2 gap-6">
                {/* GA4 Card */}
                <div className="rounded-xl bg-white border border-slate-200 p-5 space-y-4">
                  <h3 className="text-sm font-semibold text-slate-900">
                    Google Analytics 4 (GA4)
                  </h3>
                  <form onSubmit={saveGa4Property} className="flex gap-2">
                    <input
                      value={ga4Input}
                      onChange={(e) => setGa4Input(e.target.value)}
                      placeholder="GA4 Property ID (e.g. 123456789)"
                      className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                    />
                    <button
                      type="submit"
                      className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-medium cursor-pointer"
                    >
                      Save
                    </button>
                  </form>

                  {ga4 && !ga4.connected ? (
                    <div className="rounded-lg bg-slate-50 border border-slate-200 p-4 text-xs text-slate-600">
                      {String(ga4.message || "Connect your Google Analytics account to view this data.")}
                    </div>
                  ) : ga4?.summary ? (
                    <div className="grid grid-cols-2 gap-3 text-xs">
                      {Object.entries(ga4.summary as Record<string, unknown>).map(([k, v]) => (
                        <div key={k} className="rounded-lg bg-slate-50 p-3">
                          <div className="text-slate-500 capitalize">{k}</div>
                          <div className="text-base font-semibold text-slate-900 mt-0.5">{String(v)}</div>
                        </div>
                      ))}
                    </div>
                  ) : null}
                </div>

                {/* Search Console Card */}
                <div className="rounded-xl bg-white border border-slate-200 p-5 space-y-4">
                  <h3 className="text-sm font-semibold text-slate-900">
                    Google Search Console
                  </h3>
                  <form onSubmit={saveGscSite} className="flex gap-2">
                    <input
                      value={gscInput}
                      onChange={(e) => setGscInput(e.target.value)}
                      placeholder="Property URL (e.g. https://example.com/ or sc-domain:example.com)"
                      className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                    />
                    <button
                      type="submit"
                      className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-medium cursor-pointer"
                    >
                      Save
                    </button>
                  </form>

                  {gsc && !gsc.connected ? (
                    <div className="rounded-lg bg-slate-50 border border-slate-200 p-4 text-xs text-slate-600">
                      {String(gsc.message)}
                    </div>
                  ) : gsc?.summary ? (
                    <div className="space-y-4">
                      <p className="text-[11px] text-slate-500">{String(gsc.note || "")}</p>
                      <div className="grid grid-cols-2 gap-3 text-xs">
                        <StatBox label="Total Clicks" value={String((gsc.summary as Record<string, unknown>).totalClicks)} />
                        <StatBox label="Total Impressions" value={String((gsc.summary as Record<string, unknown>).totalImpressions)} />
                        <StatBox label="Average CTR" value={`${String((gsc.summary as Record<string, unknown>).avgCtr)}%`} />
                        <StatBox label="Average Position" value={String((gsc.summary as Record<string, unknown>).avgPosition)} />
                      </div>
                    </div>
                  ) : null}
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: SEO AUDIT & SCORE */}
          {tab === "seo" && (
            <div className="space-y-6">
              <div className="rounded-2xl overflow-hidden bg-white border border-slate-200 grid lg:grid-cols-12">
                <div className="lg:col-span-8 p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                  <div>
                    <h3 className="text-base font-bold text-slate-900">
                      Technical &amp; On-Page SEO Audit
                    </h3>
                    <p className="text-xs text-slate-600 mt-1 max-w-xl">
                      Crawls {website?.url} in real time to inspect metadata, headings, robots.txt, sitemap.xml, links, and structured data.
                    </p>
                  </div>
                  <button
                    onClick={handleRunAudit}
                    disabled={runningAudit}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer shrink-0 transition-colors"
                  >
                    <Play className="h-3.5 w-3.5" />
                    {runningAudit ? "Auditing Website..." : "Run Live SEO Audit"}
                  </button>
                </div>
                <div className="lg:col-span-4 border-t lg:border-t-0 lg:border-l border-slate-200 bg-[#F1F5F9] min-h-[110px] overflow-hidden">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/images/awwwards-banner.jpg"
                    alt="SEO Audit Visual"
                    className="h-full w-full object-cover object-center"
                  />
                </div>
              </div>

              {auditData?.latestAudit ? (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
                    <StatBox label="Overall SEO" value={`${String((auditData.latestAudit as Record<string, unknown>).overall_score)}/100`} />
                    <StatBox label="Technical" value={`${String((auditData.latestAudit as Record<string, unknown>).technical_score)}/100`} />
                    <StatBox label="On-Page" value={`${String((auditData.latestAudit as Record<string, unknown>).onpage_score)}/100`} />
                    <StatBox label="Performance" value={`${String((auditData.latestAudit as Record<string, unknown>).performance_score)}/100`} />
                    <StatBox label="Mobile" value={`${String((auditData.latestAudit as Record<string, unknown>).mobile_score)}/100`} />
                    <StatBox label="Content" value={`${String((auditData.latestAudit as Record<string, unknown>).content_score)}/100`} />
                    <StatBox label="Schema" value={`${String((auditData.latestAudit as Record<string, unknown>).structured_data_score)}/100`} />
                  </div>

                  <div className="space-y-3">
                    {((auditData.issues as Array<Record<string, unknown>>) || []).map((iss) => (
                      <div
                        key={String(iss.id)}
                        className="rounded-xl bg-white border border-slate-200 p-4 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[11px] font-semibold uppercase ${
                                iss.severity === "critical"
                                  ? "bg-red-100 text-red-700"
                                  : iss.severity === "high"
                                  ? "bg-amber-100 text-amber-800"
                                  : iss.severity === "medium"
                                  ? "bg-blue-100 text-blue-700"
                                  : "bg-emerald-100 text-emerald-700"
                              }`}
                            >
                              {String(iss.severity)}
                            </span>
                            <span className="font-semibold text-sm text-slate-900">
                              {String(iss.title)}
                            </span>
                          </div>
                          {iss.severity !== "passed" && (
                            <button
                              onClick={() =>
                                handleToggleIssue(String(iss.id), String(iss.status))
                              }
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer ${
                                iss.status === "completed"
                                  ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                              }`}
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              {iss.status === "completed" ? "Completed" : "Mark Fixed"}
                            </button>
                          )}
                        </div>
                        {iss.severity !== "passed" && (
                          <div className="grid md:grid-cols-2 gap-3 text-xs text-slate-600 pt-1">
                            <div><strong>What is wrong:</strong> {String(iss.what_is_wrong)}</div>
                            <div><strong>Why it matters:</strong> {String(iss.why_it_matters)}</div>
                            <div><strong>How to fix:</strong> {String(iss.how_to_fix)}</div>
                            <div><strong>Expected benefit:</strong> {String(iss.expected_benefit)}</div>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <div className="rounded-xl bg-white border border-slate-200 p-10 text-center text-sm text-slate-500">
                  No SEO audit run yet. Click &ldquo;Run Live SEO Audit&rdquo; above to inspect this website.
                </div>
              )}
            </div>
          )}

          {/* TAB 4: PAGESPEED INSIGHTS */}
          {tab === "pagespeed" && (
            <div className="space-y-6">
              <div className="rounded-2xl overflow-hidden bg-white border border-slate-200 grid lg:grid-cols-12">
                <div className="lg:col-span-8 p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <h3 className="text-base font-bold text-slate-900">
                        Google PageSpeed Insights &amp; Core Web Vitals
                      </h3>
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                          psiData?.apiKeyConfigured
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : "bg-amber-50 text-amber-700 border-amber-200"
                        }`}
                      >
                        {psiData?.apiKeyConfigured
                          ? "API Key Active"
                          : "Shared Free Quota (No API Key)"}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 mt-1 max-w-xl">
                      Fetches official Lighthouse mobile &amp; desktop metrics (LCP, INP, CLS, FCP, TBT, Speed Index).
                    </p>
                  </div>
                  <button
                    onClick={() => handleRunPsi(psiPagePath)}
                    disabled={runningPsi}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer shrink-0 transition-colors"
                  >
                    <Gauge className="h-3.5 w-3.5" />
                    {runningPsi ? "Running PageSpeed..." : `Run Test (${psiPagePath})`}
                  </button>
                </div>
                <div className="lg:col-span-4 border-t lg:border-t-0 lg:border-l border-slate-200 bg-[#F1F5F9] min-h-[110px] overflow-hidden">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/images/awwwards-banner.jpg"
                    alt="PageSpeed Insights Visual"
                    className="h-full w-full object-cover object-center"
                  />
                </div>
              </div>

              <PageSpeedPanel
                reports={(psiData?.reports as PsiReport[]) || []}
                discoveredPages={(psiData?.discoveredPages as string[]) || ["/"]}
                selectedPage={psiPagePath}
                onSelectPage={setPsiPagePath}
                onRunPageTest={(path) => handleRunPsi(path)}
                onRunAllPages={handleRunAllPagesPsi}
                onRunCustomUrl={handleRunCustomUrlPsi}
                customUrlResults={customUrlResults}
                customUrlTested={customUrlTested}
                runningPsi={runningPsi}
              />
            </div>
          )}

          {/* TAB 5: KEYWORDS & AI SEO ASSISTANT */}
          {tab === "keywords" && (
            <div className="space-y-6">
              <div className="grid lg:grid-cols-2 gap-6">
                {/* Target Keywords */}
                <div className="rounded-xl bg-white border border-slate-200 p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-slate-900">
                      Target Keywords
                    </h3>
                    <span className="text-[11px] text-slate-500">
                      External Rank Provider:{" "}
                      {(kwData?.externalRankProvider as Record<string, unknown>)?.connected
                        ? String((kwData?.externalRankProvider as Record<string, unknown>).providerName)
                        : "Not connected"}
                    </span>
                  </div>

                  <form onSubmit={handleAddKeyword} className="flex gap-2">
                    <input
                      required
                      value={newKw}
                      onChange={(e) => setNewKw(e.target.value)}
                      placeholder="Target keyword..."
                      className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                    />
                    <input
                      value={newKwUrl}
                      onChange={(e) => setNewKwUrl(e.target.value)}
                      placeholder="Target landing URL"
                      className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                    />
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0B162C] text-white text-xs font-medium cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add
                    </button>
                  </form>

                  <div className="divide-y divide-slate-100 text-xs">
                    {((kwData?.keywords as Array<Record<string, unknown>>) || []).map((kw) => (
                      <div key={String(kw.id)} className="py-2 flex items-center justify-between gap-2">
                        <div>
                          <div className="font-medium text-slate-900">{String(kw.keyword)}</div>
                          <div className="text-[11px] text-slate-400">
                            {kw.target_url ? String(kw.target_url) : "No target URL"} • Source: {String(kw.provider)}
                          </div>
                        </div>
                        <button
                          onClick={() => handleDeleteKeyword(String(kw.id))}
                          className="text-slate-400 hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                {/* SEO Task Checklist */}
                <div className="rounded-xl bg-white border border-slate-200 p-5 space-y-3">
                  <h3 className="text-sm font-semibold text-slate-900">
                    SEO Improvement Checklist ({tasks.length})
                  </h3>
                  {tasks.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      Generate AI SEO recommendations below and save items to your checklist.
                    </p>
                  ) : (
                    <div className="space-y-2 text-xs">
                      {tasks.map((t) => (
                        <div
                          key={String(t.id)}
                          className="p-3 rounded-lg border border-slate-200 flex items-start justify-between gap-3"
                        >
                          <div>
                            <div className={`font-medium ${t.status === "completed" ? "line-through text-slate-400" : "text-slate-900"}`}>
                              {String(t.title)}
                            </div>
                            <div className="text-[11px] text-slate-500 mt-0.5">
                              {String(t.suggestion_text)}
                            </div>
                          </div>
                          <button
                            onClick={() => toggleTask(String(t.id), String(t.status))}
                            className="px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 text-[11px] font-medium shrink-0 cursor-pointer"
                          >
                            {t.status === "completed" ? "Reopen" : "Complete"}
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* AI SEO Assistant */}
              <div className="rounded-xl bg-white border border-slate-200 p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      AI SEO Assistant
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Generates meta title, meta description, heading, content, and technical recommendations from actual audit & PageSpeed data.
                    </p>
                  </div>
                  <button
                    onClick={handleGenerateAi}
                    disabled={runningAi}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium disabled:opacity-50 cursor-pointer"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    {runningAi ? "Analyzing..." : "Generate Recommendations"}
                  </button>
                </div>

                {aiSuggestions && (
                  <div className="space-y-4">
                    <div className="rounded-lg bg-slate-50 border border-slate-200 px-3.5 py-2 text-xs text-slate-600">
                      {String(aiSuggestions.disclaimer)}
                    </div>
                    <div className="grid md:grid-cols-2 gap-4 text-xs">
                      {[
                        ["Meta Title Suggestions", "metaTitles"],
                        ["Meta Description Suggestions", "metaDescriptions"],
                        ["Heading Improvements", "headingImprovements"],
                        ["Content Optimization Ideas", "contentIdeas"],
                        ["Internal Linking", "internalLinking"],
                        ["Blog Topic Ideas", "blogTopics"],
                      ].map(([label, key]) => (
                        <div key={key} className="rounded-lg border border-slate-200 p-3.5 space-y-2">
                          <div className="font-semibold text-slate-900">{label}</div>
                          <ul className="space-y-2">
                            {((aiSuggestions[key] as string[]) || []).map((item, idx) => (
                              <li key={idx} className="flex items-start justify-between gap-2 text-slate-700">
                                <span>• {item}</span>
                                <button
                                  onClick={() =>
                                    saveSuggestionAsTask(`${label}: ${item.slice(0, 40)}`, key, item)
                                  }
                                  className="text-[11px] text-blue-600 hover:underline shrink-0 cursor-pointer"
                                >
                                  + Task
                                </button>
                              </li>
                            ))}
                          </ul>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </AppShell>
  );
}

function StatBox({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-white border border-slate-200 p-3.5">
      <div className="text-[11px] font-medium text-slate-500">{label}</div>
      <div className="text-lg font-semibold text-slate-900 mt-1">{value}</div>
    </div>
  );
}
