"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  FileText,
  Globe,
  LayoutDashboard,
  LogOut,
  Menu,
  Radio,
  ShieldCheck,
  X,
} from "lucide-react";
import { KadsLogo } from "./KadsLogo";

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: "agency_admin" | "agency_member" | "client_viewer";
  client_id: string | null;
}

export function AppShell({
  children,
}: {
  children: (user: AuthUser) => React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((data) => {
        if (!data.user) {
          router.replace("/");
        } else {
          setUser(data.user);
        }
      })
      .catch(() => router.replace("/"))
      .finally(() => setLoading(false));
  }, [router]);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/");
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F4F6FA]">
        <div className="flex flex-col items-center gap-3">
          <KadsLogo compact />
          <p className="text-xs font-medium text-slate-500 tracking-wide">
            Loading workspace...
          </p>
        </div>
      </div>
    );
  }

  if (!user) return null;

  const navItems = [
    {
      href: "/dashboard",
      label: "Agency Overview",
      icon: LayoutDashboard,
    },
    {
      href: "/dashboard/clients",
      label: "Clients & Websites",
      icon: Globe,
    },
    {
      href: "/dashboard/reports",
      label: "Client Reports",
      icon: FileText,
    },
  ];

  return (
    <div className="min-h-screen flex bg-[#F8FAFC] text-slate-900">
      {/* Desktop Sidebar — Clean Flat Awwwards Editorial Rail */}
      <aside className="hidden lg:flex lg:w-[260px] lg:flex-col bg-white text-slate-900 shrink-0 border-r border-slate-200">
        <div className="px-6 py-5 border-b border-slate-200">
          <KadsLogo />
        </div>

        <div className="px-4 pt-6 pb-2">
          <div className="px-3 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400 mb-2.5">
            Command Center
          </div>
          <nav className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active =
                item.href === "/dashboard"
                  ? pathname === "/dashboard"
                  : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`group flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-[13px] font-medium transition-colors border ${
                    active
                      ? "bg-[#0F172A] text-white border-[#0F172A]"
                      : "text-slate-600 border-transparent hover:bg-slate-100 hover:text-slate-900"
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      active ? "text-blue-400" : "text-slate-400 group-hover:text-slate-700"
                    }`}
                  />
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="mt-auto p-4 space-y-3 border-t border-slate-200">
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2.5 flex items-center gap-2.5">
            <span className="h-2 w-2 rounded-full bg-emerald-500 shrink-0" />
            <Radio className="h-3.5 w-3.5 text-emerald-700 shrink-0" />
            <div className="text-[11px] text-emerald-800 font-semibold">
              Telemetry Collector Active
            </div>
          </div>

          <div className="flex items-center gap-2.5 px-2 pt-1">
            <div className="h-9 w-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0 text-xs font-semibold">
              {user.name
                .split(" ")
                .map((n) => n[0])
                .slice(0, 2)
                .join("")
                .toUpperCase() || <ShieldCheck className="h-4 w-4" />}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-slate-900 truncate">
                {user.name}
              </p>
              <p className="text-[11px] text-slate-500 capitalize truncate">
                {user.role.replace("_", " ")}
              </p>
            </div>
          </div>

          <button
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-medium bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-700 transition-colors cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign out
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative w-68 bg-[#060B16] text-white flex flex-col z-10">
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
              <KadsLogo light />
              <button
                onClick={() => setMobileOpen(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-slate-200 hover:bg-white/10"
                  >
                    <Icon className="h-4 w-4 text-blue-400" />
                    {item.label}
                  </Link>
                );
              })}
            </nav>
            <div className="p-4 border-t border-slate-800">
              <button
                onClick={handleLogout}
                className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-medium bg-white/10 text-slate-200"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign out
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Workspace */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="lg:hidden bg-[#060B16] text-white px-4 py-3 flex items-center justify-between border-b border-slate-800">
          <KadsLogo light />
          <button
            onClick={() => setMobileOpen(true)}
            className="p-2 rounded-lg hover:bg-white/10"
          >
            <Menu className="h-5 w-5" />
          </button>
        </header>

        <main className="flex-1 p-5 sm:p-7 lg:p-9 max-w-[1380px] w-full mx-auto">
          {children(user)}
        </main>
      </div>
    </div>
  );
}
