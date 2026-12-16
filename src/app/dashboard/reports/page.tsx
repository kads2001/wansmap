"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Download, FileSpreadsheet, FileText, Plus } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import {
  exportCsv,
  exportReportPdf,
  type ReportSummaryPayload,
} from "@/lib/pdf-export";

interface WebsiteOpt {
  id: string;
  name: string;
  domain: string;
}

interface ReportRecord {
  id: string;
  title: string;
  report_type: string;
  date_from: string;
  date_to: string;
  created_at: string;
  website_name: string;
  client_name: string;
  summary: ReportSummaryPayload;
}

export default function ReportsPage() {
  const [websites, setWebsites] = useState<WebsiteOpt[]>([]);
  const [reports, setReports] = useState<ReportRecord[]>([]);
  const [selectedSite, setSelectedSite] = useState("");
  const [reportType, setReportType] = useState<"weekly" | "monthly" | "custom">("monthly");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [generating, setGenerating] = useState(false);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [wRes, rRes] = await Promise.all([
        fetch("/api/websites"),
        fetch("/api/reports"),
      ]);
      const wJson = await wRes.json();
      const rJson = await rRes.json();
      setWebsites(wJson.websites || []);
      setReports(rJson.reports || []);
      if (!selectedSite && wJson.websites?.[0]?.id) {
        setSelectedSite(wJson.websites[0].id);
      }
    } finally {
      setLoading(false);
    }
  }, [selectedSite]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleGenerate(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedSite) return;
    setGenerating(true);
    try {
      const res = await fetch("/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          websiteId: selectedSite,
          reportType,
          from: reportType === "custom" ? from : undefined,
          to: reportType === "custom" ? to : undefined,
        }),
      });
      if (res.ok) await loadData();
    } finally {
      setGenerating(false);
    }
  }

  function downloadCsvForReport(r: ReportRecord) {
    exportCsv(`kads-report-${r.summary.domain}-${r.date_from}.csv`, [
      {
        Website: r.summary.websiteName,
        URL: r.summary.websiteUrl,
        PeriodFrom: r.date_from,
        PeriodTo: r.date_to,
        Visitors: r.summary.visitors,
        UniqueVisitors: r.summary.uniqueVisitors,
        OrganicVisitors: r.summary.organicVisitors,
        PageViews: r.summary.pageviews,
        Leads: r.summary.leads,
        ConversionRatePct: r.summary.conversionRate,
        SeoScore: r.summary.seoScore ?? "Not audited",
        GscClicks: r.summary.searchConsole.clicks,
        GscImpressions: r.summary.searchConsole.impressions,
      },
    ]);
  }

  return (
    <AppShell>
      {(user) => (
        <div className="space-y-6">
          {/* Awwwards Editorial Header (Flat, Zero Shadow, Zero Gradient) */}
          <div className="rounded-2xl overflow-hidden bg-white border border-slate-200 grid lg:grid-cols-12">
            <div className="lg:col-span-8 p-6 sm:p-7 flex flex-col justify-between gap-4">
              <div>
                <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
                  Client Reports
                </h1>
                <p className="text-sm text-slate-600 mt-1">
                  Generate weekly or monthly KADS Digital client reports and export them in PDF or CSV.
                </p>
              </div>
              <span className="self-start rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2 text-xs font-semibold text-emerald-700">
                {reports.length} Saved Reports
              </span>
            </div>
            <div className="lg:col-span-4 border-t lg:border-t-0 lg:border-l border-slate-200 bg-[#F1F5F9] min-h-[130px] overflow-hidden">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/images/awwwards-banner.jpg"
                alt="Client Reports Visual"
                className="h-full w-full object-cover object-center"
              />
            </div>
          </div>

          {user.role !== "client_viewer" && (
            <form
              onSubmit={handleGenerate}
              className="rounded-xl bg-white border border-slate-200 p-5 flex flex-wrap items-end gap-3"
            >
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Website
                </label>
                <select
                  required
                  value={selectedSite}
                  onChange={(e) => setSelectedSite(e.target.value)}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  <option value="">Select website</option>
                  {websites.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name} ({w.domain})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Report Period
                </label>
                <select
                  value={reportType}
                  onChange={(e) =>
                    setReportType(e.target.value as "weekly" | "monthly" | "custom")
                  }
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  <option value="weekly">Weekly (Last 7 days)</option>
                  <option value="monthly">Monthly (Last 30 days)</option>
                  <option value="custom">Custom Range</option>
                </select>
              </div>

              {reportType === "custom" && (
                <>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      From
                    </label>
                    <input
                      type="date"
                      required
                      value={from}
                      onChange={(e) => setFrom(e.target.value)}
                      className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      To
                    </label>
                    <input
                      type="date"
                      required
                      value={to}
                      onChange={(e) => setTo(e.target.value)}
                      className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                </>
              )}

              <button
                type="submit"
                disabled={generating || !selectedSite}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B162C] hover:bg-slate-800 text-white px-4 py-2 text-sm font-medium disabled:opacity-50 cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                {generating ? "Generating..." : "Generate Report"}
              </button>
            </form>
          )}

          <div className="rounded-xl bg-white border border-slate-200 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200">
              <h2 className="text-sm font-semibold text-slate-900">
                Generated Reports ({reports.length})
              </h2>
            </div>

            {loading ? (
              <div className="p-8 text-center text-sm text-slate-400">
                Loading reports...
              </div>
            ) : reports.length === 0 ? (
              <div className="p-10 text-center">
                <div className="mx-auto mb-4 w-44 h-32 rounded-2xl overflow-hidden border border-slate-200 bg-slate-50">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/images/empty-analytics.jpg"
                    alt="No reports generated yet"
                    className="h-full w-full object-cover"
                  />
                </div>
                <p className="text-sm font-medium text-slate-700">
                  No reports generated yet
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Select a client website above to create your first executive report.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {reports.map((r) => (
                  <div
                    key={r.id}
                    className="p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <FileText className="h-4 w-4 text-blue-600" />
                        <span className="font-medium text-slate-900 text-sm">
                          {r.title}
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 mt-1 flex flex-wrap gap-4">
                        <span>Client: {r.client_name}</span>
                        <span>Visitors: {r.summary.visitors}</span>
                        <span>Organic: {r.summary.organicVisitors}</span>
                        <span>Leads: {r.summary.leads}</span>
                        <span>
                          SEO:{" "}
                          {r.summary.seoScore !== null
                            ? `${r.summary.seoScore}/100`
                            : "—"}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() =>
                          exportReportPdf(
                            r.title,
                            r.date_from,
                            r.date_to,
                            r.summary
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0B162C] text-white text-xs font-medium hover:bg-slate-800 cursor-pointer"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Download PDF
                      </button>
                      <button
                        onClick={() => downloadCsvForReport(r)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50 cursor-pointer"
                      >
                        <FileSpreadsheet className="h-3.5 w-3.5" />
                        Export CSV
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </AppShell>
  );
}
