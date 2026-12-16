"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Archive,
  ArrowUpRight,
  Check,
  Code2,
  Copy,
  Globe,
  Plus,
  Trash2,
  Users,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { SiteAvatar } from "@/components/SiteAvatar";

interface ClientItem {
  id: string;
  name: string;
  company: string;
  email: string | null;
  phone: string | null;
  industry: string | null;
  status: string;
  website_count: number;
}

interface WebsiteItem {
  id: string;
  client_id: string;
  client_name: string;
  client_company: string;
  name: string;
  url: string;
  domain: string;
  tracking_id: string;
  status: string;
  consent_mode: string;
  total_sessions: number;
  total_pageviews: number;
  total_conversions: number;
  latest_seo_score: number | null;
}

export default function ClientsAndWebsitesPage() {
  const [clients, setClients] = useState<ClientItem[]>([]);
  const [websites, setWebsites] = useState<WebsiteItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // New Client Form
  const [cName, setCName] = useState("");
  const [cCompany, setCCompany] = useState("");
  const [cEmail, setCEmail] = useState("");
  const [cIndustry, setCIndustry] = useState("");
  const [savingClient, setSavingClient] = useState(false);

  // New Website Form
  const [wClientId, setWClientId] = useState("");
  const [wName, setWName] = useState("");
  const [wUrl, setWUrl] = useState("");
  const [savingWebsite, setSavingWebsite] = useState(false);
  const [formMsg, setFormMsg] = useState("");

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [cRes, wRes] = await Promise.all([
        fetch("/api/clients"),
        fetch("/api/websites"),
      ]);
      const cJson = await cRes.json();
      const wJson = await wRes.json();
      setClients(cJson.clients || []);
      setWebsites(wJson.websites || []);
      if (!wClientId && cJson.clients?.[0]?.id) {
        setWClientId(cJson.clients[0].id);
      }
    } finally {
      setLoading(false);
    }
  }, [wClientId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function handleCreateClient(e: React.FormEvent) {
    e.preventDefault();
    setSavingClient(true);
    setFormMsg("");
    try {
      const res = await fetch("/api/clients", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: cName,
          company: cCompany,
          email: cEmail,
          industry: cIndustry,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to add client");
      setCName("");
      setCCompany("");
      setCEmail("");
      setCIndustry("");
      setWClientId(json.client.id);
      setFormMsg("Client added successfully.");
      await loadAll();
    } catch (err) {
      setFormMsg(err instanceof Error ? err.message : "Error");
    } finally {
      setSavingClient(false);
    }
  }

  async function handleCreateWebsite(e: React.FormEvent) {
    e.preventDefault();
    setSavingWebsite(true);
    setFormMsg("");
    try {
      const res = await fetch("/api/websites", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          client_id: wClientId,
          name: wName,
          url: wUrl,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to add website");
      setWName("");
      setWUrl("");
      setFormMsg("Website added and unique tracking ID generated.");
      await loadAll();
    } catch (err) {
      setFormMsg(err instanceof Error ? err.message : "Error");
    } finally {
      setSavingWebsite(false);
    }
  }

  async function handleArchiveWebsite(id: string, currentStatus: string) {
    await fetch(`/api/websites/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        status: currentStatus === "active" ? "archived" : "active",
      }),
    });
    await loadAll();
  }

  async function handleDeleteWebsite(id: string) {
    if (!confirm("Permanently delete this website and all its analytics data?"))
      return;
    await fetch(`/api/websites/${id}`, { method: "DELETE" });
    await loadAll();
  }

  function getScriptSnippet(trackingId: string) {
    const origin =
      typeof window !== "undefined"
        ? window.location.origin
        : "https://YOUR-DOMAIN.com";
    return `<script async src="${origin}/tracker.js" data-site-id="${trackingId}"></script>`;
  }

  function copyScript(trackingId: string) {
    navigator.clipboard.writeText(getScriptSnippet(trackingId));
    setCopiedId(trackingId);
    setTimeout(() => setCopiedId(null), 2000);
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
                  Clients &amp; Websites
                </h1>
                <p className="text-sm text-slate-600 mt-1">
                  Manage agency clients, generate tracking scripts, and open individual website dashboards.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5 text-xs">
                <span className="rounded-xl bg-slate-100 border border-slate-200 px-3.5 py-2 font-semibold text-slate-800">
                  {clients.length} Clients
                </span>
                <span className="rounded-xl bg-blue-50 border border-blue-200 px-3.5 py-2 font-semibold text-blue-700">
                  {websites.length} Websites
                </span>
              </div>
            </div>
            <div className="lg:col-span-4 border-t lg:border-t-0 lg:border-l border-slate-200 bg-[#F1F5F9] min-h-[130px] overflow-hidden">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/images/awwwards-banner.jpg"
                alt="Clients & Websites Visual"
                className="h-full w-full object-cover object-center"
              />
            </div>
          </div>

          {formMsg && (
            <div className="rounded-xl bg-blue-50 border border-blue-200 px-4 py-2.5 text-xs font-medium text-blue-800">
              {formMsg}
            </div>
          )}

          {user.role !== "client_viewer" && (
            <div className="grid lg:grid-cols-2 gap-6">
              {/* Add Client Card */}
              <form
                onSubmit={handleCreateClient}
                className="rounded-xl bg-white border border-slate-200 p-5 space-y-3"
              >
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <Users className="h-4 w-4 text-blue-600" />
                  Add New Client
                </div>
                <div className="grid sm:grid-cols-2 gap-3">
                  <input
                    required
                    value={cName}
                    onChange={(e) => setCName(e.target.value)}
                    placeholder="Contact Name *"
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  <input
                    required
                    value={cCompany}
                    onChange={(e) => setCCompany(e.target.value)}
                    placeholder="Company / Brand *"
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  <input
                    type="email"
                    value={cEmail}
                    onChange={(e) => setCEmail(e.target.value)}
                    placeholder="Client Email"
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  <input
                    value={cIndustry}
                    onChange={(e) => setCIndustry(e.target.value)}
                    placeholder="Industry (e.g. Healthcare)"
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  disabled={savingClient}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B162C] hover:bg-slate-800 text-white px-4 py-2 text-xs font-medium cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  {savingClient ? "Saving..." : "Add Client"}
                </button>
              </form>

              {/* Add Website Card */}
              <form
                onSubmit={handleCreateWebsite}
                className="rounded-xl bg-white border border-slate-200 p-5 space-y-3"
              >
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <Globe className="h-4 w-4 text-blue-600" />
                  Add Client Website
                </div>
                <div className="grid sm:grid-cols-2 gap-3">
                  <select
                    required
                    value={wClientId}
                    onChange={(e) => setWClientId(e.target.value)}
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                  >
                    <option value="">Select Client *</option>
                    {clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.company} ({c.name})
                      </option>
                    ))}
                  </select>
                  <input
                    required
                    value={wName}
                    onChange={(e) => setWName(e.target.value)}
                    placeholder="Website Name *"
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  <input
                    required
                    type="url"
                    value={wUrl}
                    onChange={(e) => setWUrl(e.target.value)}
                    placeholder="https://clientdomain.com *"
                    className="sm:col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  disabled={savingWebsite || clients.length === 0}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 text-xs font-medium disabled:opacity-50 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  {savingWebsite ? "Creating..." : "Create Website & Tracking ID"}
                </button>
              </form>
            </div>
          )}

          {/* Websites Table */}
          <div className="rounded-xl bg-white border border-slate-200 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">
                Managed Websites ({websites.length})
              </h2>
            </div>

            {loading ? (
              <div className="p-8 text-center text-sm text-slate-400">
                Loading websites...
              </div>
            ) : websites.length === 0 ? (
              <div className="p-10 text-center">
                <div className="mx-auto mb-4 w-44 h-32 rounded-2xl overflow-hidden border border-slate-200 bg-slate-50">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/images/empty-analytics.jpg"
                    alt="No websites added yet"
                    className="h-full w-full object-cover"
                  />
                </div>
                <p className="text-sm font-medium text-slate-700">
                  No websites added yet
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Add a client above and then register their website URL.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {websites.map((w) => (
                  <div
                    key={w.id}
                    className="p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 hover:bg-slate-50/70 transition-colors"
                  >
                    <div className="flex items-start gap-3.5">
                      <SiteAvatar domain={w.domain} name={w.name} size="md" />
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <span className="font-semibold text-slate-900">
                            {w.name}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${
                              w.status === "active"
                                ? "bg-emerald-50 text-emerald-700"
                                : "bg-slate-100 text-slate-600"
                            }`}
                          >
                            {w.status}
                          </span>
                          <span className="text-xs text-slate-400">
                            {w.client_company}
                          </span>
                        </div>
                        <div className="text-xs text-slate-500">{w.url}</div>

                      <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-slate-600">
                        <span>
                          Tracking ID:{" "}
                          <code className="bg-slate-100 px-1.5 py-0.5 rounded font-mono text-[11px]">
                            {w.tracking_id}
                          </code>
                        </span>
                        <span>Sessions: {w.total_sessions}</span>
                        <span>Page Views: {w.total_pageviews}</span>
                        <span>Conversions: {w.total_conversions}</span>
                        <span>
                          SEO:{" "}
                          {w.latest_seo_score !== null
                            ? `${w.latest_seo_score}/100`
                            : "Not audited"}
                        </span>
                      </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        onClick={() => copyScript(w.tracking_id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer"
                      >
                        {copiedId === w.tracking_id ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-600" />
                            Copied Script
                          </>
                        ) : (
                          <>
                            <Code2 className="h-3.5 w-3.5" />
                            Copy Script
                            <Copy className="h-3 w-3 text-slate-400" />
                          </>
                        )}
                      </button>

                      {user.role !== "client_viewer" && (
                        <button
                          onClick={() => handleArchiveWebsite(w.id, w.status)}
                          title="Archive or Activate"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs text-slate-600 cursor-pointer"
                        >
                          <Archive className="h-3.5 w-3.5" />
                          {w.status === "active" ? "Archive" : "Activate"}
                        </button>
                      )}

                      {user.role === "agency_admin" && (
                        <button
                          onClick={() => handleDeleteWebsite(w.id)}
                          title="Delete Website"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-200 bg-white hover:bg-red-50 text-xs text-red-600 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}

                      <Link
                        href={`/dashboard/websites/${w.id}`}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#0B162C] hover:bg-slate-800 text-white text-xs font-medium"
                      >
                        Open Analytics
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </Link>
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
