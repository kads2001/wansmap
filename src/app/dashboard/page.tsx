"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Clock,
  Eye,
  Globe,
  MousePointerClick,
  Plus,
  Search,
  ShieldCheck,
  TrendingUp,
  Users,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { SiteAvatar } from "@/components/SiteAvatar";

interface OverviewData {
  hasWebsites: boolean;
  kpis: {
    totalWebsites: number;
    totalVisitors: number;
    uniqueVisitors: number;
    totalPageviews: number;
    totalEnquiries: number;
    organicTraffic: number;
    avgEngagementSeconds: number;
    conversionRate: number;
    avgSeoScore: number | null;
    criticalSeoWebsites: number;
    realtimeVisitors: number;
  };
  timeseries: Array<{
    date: string;
    visitors: number;
    pageviews: number;
    enquiries: number;
  }>;
  trafficSources: Array<{ name: string; value: number }>;
  devices: Array<{ name: string; value: number }>;
  funnel: Array<{ stage: string; count: number; percentage: number }>;
  topPages: Array<{
    path: string;
    views: number;
    avgTime: number;
    avgScroll: number;
    exitRate: number;
  }>;
  websiteComparison: Array<{
    id: string;
    name: string;
    domain: string;
    client_name: string;
    visitors: number;
    uniqueVisitors: number;
    organicVisitors: number;
    pageviews: number;
    enquiries: number;
    seoScore: number | null;
    criticalIssues: number;
  }>;
}

const CHART_COLORS = ["#0B162C", "#2563EB", "#0EA5E9", "#10B981", "#F59E0B", "#64748B"];

const PRESETS = [
  { key: "today", label: "Today" },
  { key: "yesterday", label: "Yesterday" },
  { key: "7d", label: "Last 7 days" },
  { key: "30d", label: "Last 30 days" },
  { key: "90d", label: "Last 90 days" },
  { key: "custom", label: "Custom" },
];

export default function DashboardOverviewPage() {
  const [preset, setPreset] = useState("30d");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");
  const [data, setData] = useState<OverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchOverview = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ range: preset });
      if (preset === "custom" && customFrom && customTo) {
        params.set("from", customFrom);
        params.set("to", customTo);
      }
      const res = await fetch(`/api/analytics/overview?${params.toString()}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load analytics");
      setData(json);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load dashboard");
    } finally {
      setLoading(false);
    }
  }, [preset, customFrom, customTo]);

  useEffect(() => {
    if (preset === "custom" && (!customFrom || !customTo)) return;
    fetchOverview();
  }, [fetchOverview, preset, customFrom, customTo]);

  return (
    <AppShell>
      {() => (
        <div className="space-y-6">
          {/* Awwwards Editorial Header & Date Filter Bar (Flat, Zero Shadow, Zero Gradient) */}
          <div className="rounded-2xl overflow-hidden bg-white border border-slate-200 grid lg:grid-cols-12">
            <div className="lg:col-span-8 p-6 sm:p-7 flex flex-col justify-between gap-5">
              <div>
                <div className="flex flex-wrap items-center gap-3">
                  <h1 className="text-2xl sm:text-[28px] font-bold text-slate-900 tracking-tight">
                    Agency Overview
                  </h1>
                  {data && (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                      {data.kpis.realtimeVisitors} active now
                    </span>
                  )}
                </div>
                <p className="text-sm text-slate-600 mt-1.5 max-w-xl">
                  Live telemetry, enquiries, and SEO health across all managed client websites.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex flex-wrap rounded-xl border border-slate-200 bg-slate-50 p-1">
                  {PRESETS.map((p) => (
                    <button
                      key={p.key}
                      onClick={() => setPreset(p.key)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                        preset === p.key
                          ? "bg-blue-600 text-white"
                          : "text-slate-600 hover:bg-white hover:text-slate-900"
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>

                {preset === "custom" && (
                  <div className="flex items-center gap-2">
                    <input
                      type="date"
                      value={customFrom}
                      onChange={(e) => setCustomFrom(e.target.value)}
                      className="rounded-lg border border-slate-300 bg-white text-slate-900 px-2.5 py-1.5 text-xs"
                    />
                    <span className="text-xs text-slate-400">to</span>
                    <input
                      type="date"
                      value={customTo}
                      onChange={(e) => setCustomTo(e.target.value)}
                      className="rounded-lg border border-slate-300 bg-white text-slate-900 px-2.5 py-1.5 text-xs"
                    />
                  </div>
                )}
              </div>
            </div>

            <div className="lg:col-span-4 border-t lg:border-t-0 lg:border-l border-slate-200 bg-[#F1F5F9] min-h-[150px] overflow-hidden">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/images/awwwards-banner.jpg"
                alt="Agency Analytics Visual"
                className="h-full w-full object-cover object-center"
              />
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
              {error}
            </div>
          )}

          {loading ? (
            <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
              {Array.from({ length: 10 }).map((_, i) => (
                <div
                  key={i}
                  className="h-24 rounded-xl bg-white border border-slate-200 animate-pulse"
                />
              ))}
            </div>
          ) : data && !data.hasWebsites ? (
            <div className="rounded-2xl kads-card p-10 sm:p-14 text-center">
              <div className="mx-auto mb-5 w-52 h-40 rounded-2xl overflow-hidden border border-slate-200/80 shadow-sm bg-slate-50">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/images/empty-analytics.jpg"
                  alt="No client websites yet"
                  className="h-full w-full object-cover"
                />
              </div>
              <h2 className="text-xl font-semibold text-slate-900 tracking-tight">
                No client websites added yet
              </h2>
              <p className="text-sm text-slate-500 mt-1.5 max-w-md mx-auto">
                Add your first client and website to generate a tracking script, run real SEO audits, and connect Google Search Console &amp; GA4.
              </p>
              <Link
                href="/dashboard/clients"
                className="inline-flex items-center gap-2 mt-6 px-5 py-2.5 rounded-xl bg-[#060B16] text-white text-sm font-medium hover:bg-slate-800 shadow-sm transition-all"
              >
                <Plus className="h-4 w-4" />
                Add Client &amp; Website
              </Link>
            </div>
          ) : data ? (
            <>
              {/* 10 KPI Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
                <KpiCard
                  label="Websites Managed"
                  value={String(data.kpis.totalWebsites)}
                  icon={Globe}
                />
                <KpiCard
                  label="Total Visitors"
                  value={data.kpis.totalVisitors.toLocaleString()}
                  icon={Users}
                />
                <KpiCard
                  label="Unique Visitors"
                  value={data.kpis.uniqueVisitors.toLocaleString()}
                  icon={Activity}
                />
                <KpiCard
                  label="Total Page Views"
                  value={data.kpis.totalPageviews.toLocaleString()}
                  icon={Eye}
                />
                <KpiCard
                  label="Enquiries & Forms"
                  value={data.kpis.totalEnquiries.toLocaleString()}
                  icon={MousePointerClick}
                  accent="emerald"
                />
                <KpiCard
                  label="Organic Traffic"
                  value={data.kpis.organicTraffic.toLocaleString()}
                  icon={Search}
                />
                <KpiCard
                  label="Avg Engagement"
                  value={`${data.kpis.avgEngagementSeconds}s`}
                  icon={Clock}
                />
                <KpiCard
                  label="Conversion Rate"
                  value={`${data.kpis.conversionRate}%`}
                  icon={TrendingUp}
                />
                <KpiCard
                  label="Avg SEO Score"
                  value={
                    data.kpis.avgSeoScore !== null
                      ? `${data.kpis.avgSeoScore}/100`
                      : "Not audited"
                  }
                  icon={ShieldCheck}
                />
                <KpiCard
                  label="Critical SEO Issues"
                  value={String(data.kpis.criticalSeoWebsites)}
                  icon={AlertTriangle}
                  accent={data.kpis.criticalSeoWebsites > 0 ? "red" : undefined}
                />
              </div>

              {data.kpis.totalPageviews === 0 && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 flex items-center justify-between gap-4">
                  <span>
                    No visitor data received yet. Install the tracking script on your website.
                  </span>
                  <Link
                    href="/dashboard/clients"
                    className="text-xs font-semibold underline shrink-0"
                  >
                    Get Tracking Script
                  </Link>
                </div>
              )}

              {/* Charts Row */}
              <div className="grid lg:grid-cols-3 gap-6">
                <div className="lg:col-span-2 rounded-xl bg-white border border-slate-200 p-5">
                  <div className="flex items-center justify-between mb-4">
                    <h2 className="text-sm font-semibold text-slate-900">
                      Visitors, Page Views & Enquiries
                    </h2>
                  </div>
                  {data.timeseries.length === 0 ? (
                    <div className="h-64 flex items-center justify-center text-xs text-slate-400">
                      No visitor data received yet for this date range.
                    </div>
                  ) : (
                    <div className="h-64">
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={data.timeseries}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                          <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                          <YAxis tick={{ fontSize: 11 }} />
                          <Tooltip />
                          <Area
                            type="monotone"
                            dataKey="pageviews"
                            stroke="#0EA5E9"
                            fill="#0EA5E9"
                            fillOpacity={0.12}
                            name="Page Views"
                          />
                          <Area
                            type="monotone"
                            dataKey="visitors"
                            stroke="#0B162C"
                            fill="#0B162C"
                            fillOpacity={0.18}
                            name="Visitors"
                          />
                          <Area
                            type="monotone"
                            dataKey="enquiries"
                            stroke="#10B981"
                            fill="#10B981"
                            fillOpacity={0.2}
                            name="Enquiries"
                          />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </div>

                <div className="rounded-xl bg-white border border-slate-200 p-5">
                  <h2 className="text-sm font-semibold text-slate-900 mb-4">
                    Traffic Sources
                  </h2>
                  {data.trafficSources.length === 0 ? (
                    <div className="h-64 flex items-center justify-center text-xs text-slate-400">
                      No traffic source data yet.
                    </div>
                  ) : (
                    <div className="h-64">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={data.trafficSources}
                            dataKey="value"
                            nameKey="name"
                            cx="50%"
                            cy="50%"
                            innerRadius={45}
                            outerRadius={80}
                            paddingAngle={3}
                          >
                            {data.trafficSources.map((_, idx) => (
                              <Cell
                                key={idx}
                                fill={CHART_COLORS[idx % CHART_COLORS.length]}
                              />
                            ))}
                          </Pie>
                          <Tooltip />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </div>
              </div>

              {/* Funnel & Website Comparison */}
              <div className="grid lg:grid-cols-3 gap-6">
                <div className="rounded-xl bg-white border border-slate-200 p-5">
                  <h2 className="text-sm font-semibold text-slate-900 mb-4">
                    Lead Conversion Funnel
                  </h2>
                  <div className="h-60">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={data.funnel} layout="vertical">
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis type="number" tick={{ fontSize: 11 }} />
                        <YAxis
                          dataKey="stage"
                          type="category"
                          width={110}
                          tick={{ fontSize: 11 }}
                        />
                        <Tooltip />
                        <Bar dataKey="count" fill="#2563EB" radius={[0, 4, 4, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="lg:col-span-2 rounded-xl bg-white border border-slate-200 p-5 overflow-x-auto">
                  <div className="flex items-center justify-between mb-4">
                    <h2 className="text-sm font-semibold text-slate-900">
                      Client Website Comparison
                    </h2>
                    <Link
                      href="/dashboard/clients"
                      className="text-xs font-medium text-blue-600 hover:underline"
                    >
                      Manage Websites
                    </Link>
                  </div>
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500">
                        <th className="py-2 font-medium">Website</th>
                        <th className="py-2 font-medium">Client</th>
                        <th className="py-2 font-medium text-right">Visitors</th>
                        <th className="py-2 font-medium text-right">Page Views</th>
                        <th className="py-2 font-medium text-right">Enquiries</th>
                        <th className="py-2 font-medium text-right">SEO Score</th>
                        <th className="py-2 font-medium text-right">Open</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.websiteComparison.map((w) => (
                        <tr key={w.id} className="hover:bg-slate-50">
                          <td className="py-3 font-medium text-slate-900">
                            <div className="flex items-center gap-2.5">
                              <SiteAvatar domain={w.domain} name={w.name} size="sm" />
                              <div>
                                <div className="font-semibold text-slate-900">{w.name}</div>
                                <div className="text-[11px] text-slate-400">
                                  {w.domain}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="py-2.5 text-slate-600">
                            {w.client_name}
                          </td>
                          <td className="py-2.5 text-right">{w.visitors}</td>
                          <td className="py-2.5 text-right">{w.pageviews}</td>
                          <td className="py-2.5 text-right font-medium text-emerald-700">
                            {w.enquiries}
                          </td>
                          <td className="py-2.5 text-right">
                            {w.seoScore !== null ? (
                              <span
                                className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-medium ${
                                  w.seoScore >= 80
                                    ? "bg-emerald-50 text-emerald-700"
                                    : w.seoScore >= 50
                                    ? "bg-amber-50 text-amber-700"
                                    : "bg-red-50 text-red-700"
                                }`}
                              >
                                {w.seoScore}/100
                              </span>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                          <td className="py-2.5 text-right">
                            <Link
                              href={`/dashboard/websites/${w.id}`}
                              className="inline-flex items-center gap-1 text-blue-600 hover:underline font-medium"
                            >
                              Dashboard
                              <ArrowUpRight className="h-3.5 w-3.5" />
                            </Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          ) : null}
        </div>
      )}
    </AppShell>
  );
}

function KpiCard({
  label,
  value,
  icon: Icon,
  accent,
}: {
  label: string;
  value: string;
  icon: React.ComponentType<{ className?: string }>;
  accent?: "emerald" | "red";
}) {
  const accentColor =
    accent === "emerald"
      ? "text-emerald-600"
      : accent === "red"
      ? "text-red-600"
      : "text-slate-900";
  const iconBg =
    accent === "emerald"
      ? "bg-emerald-50 text-emerald-600 border-emerald-200/70"
      : accent === "red"
      ? "bg-red-50 text-red-600 border-red-200/70"
      : "bg-slate-50 text-slate-600 border-slate-200/70";
  return (
    <div className="group rounded-2xl bg-white border border-slate-200 p-4 sm:p-5 hover:border-slate-300 transition-colors">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-500">
          {label}
        </span>
        <div className={`h-7 w-7 rounded-lg border flex items-center justify-center ${iconBg}`}>
          <Icon className="h-3.5 w-3.5" />
        </div>
      </div>
      <div className={`text-2xl font-semibold tracking-tight tabular-nums mt-3 ${accentColor}`}>
        {value}
      </div>
    </div>
  );
}
