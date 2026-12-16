"use client";

import React from "react";

interface KadsLoaderProps {
  label?: string;
  fullScreen?: boolean;
}

export function KadsLoader({
  label = "Loading workspace",
  fullScreen = false,
}: KadsLoaderProps) {
  const content = (
    <div className="flex flex-col items-center justify-center gap-5 select-none">
      {/* Geometric KADS Mark + Equalizer Analytics Bars */}
      <div className="flex items-center gap-3.5">
        <div className="h-11 w-11 rounded-xl bg-[#0F172A] border border-slate-800 flex items-center justify-center">
          <svg
            viewBox="0 0 64 64"
            className="h-7 w-7"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path
              d="M18 16V48"
              stroke="#FFFFFF"
              strokeWidth="6.5"
              strokeLinecap="round"
            />
            <path
              d="M40 16L22 32L42 48"
              stroke="#3B82F6"
              strokeWidth="6.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="46" cy="18" r="5" fill="#10B981" />
          </svg>
        </div>

        <div className="flex items-end gap-1 h-7">
          <span className="w-1.5 h-full rounded-sm bg-blue-600 origin-bottom animate-kads-eq-1" />
          <span className="w-1.5 h-full rounded-sm bg-emerald-500 origin-bottom animate-kads-eq-2" />
          <span className="w-1.5 h-full rounded-sm bg-blue-600 origin-bottom animate-kads-eq-3" />
          <span className="w-1.5 h-full rounded-sm bg-[#0F172A] origin-bottom animate-kads-eq-4" />
        </div>
      </div>

      {/* Crisp Sliding Progress Track */}
      <div className="w-48 h-1 rounded-full bg-slate-200 overflow-hidden">
        <div className="h-full w-16 rounded-full bg-blue-600 animate-kads-slide" />
      </div>

      {/* Editorial Monospace Label */}
      <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-slate-500">
        {label}
      </p>
    </div>
  );

  if (fullScreen) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC] kads-grid-bg px-6">
        <div className="rounded-2xl bg-white border border-slate-200 px-10 py-9">
          {content}
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-2xl bg-white border border-slate-200 py-14 px-6 flex items-center justify-center">
      {content}
    </div>
  );
}
