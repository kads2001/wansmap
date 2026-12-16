import React from "react";

export function KadsLogo({
  light = false,
  compact = false,
}: {
  light?: boolean;
  compact?: boolean;
}) {
  return (
    <div className="flex items-center gap-3 select-none">
      <div
        className={`h-10 w-10 shrink-0 rounded-xl flex items-center justify-center border ${
          light
            ? "bg-[#0F172A] border-slate-700"
            : "bg-[#0F172A] border-slate-800"
        }`}
      >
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
      {!compact && (
        <div className="leading-none">
          <div className="flex items-baseline gap-1.5">
            <span
              className={`font-display text-[15px] font-bold tracking-[-0.02em] ${
                light ? "text-white" : "text-slate-900"
              }`}
            >
              KADS
            </span>
            <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-blue-600">
              Digital
            </span>
          </div>
          <div
            className={`text-[11px] font-medium mt-1 ${
              light ? "text-slate-400" : "text-slate-500"
            }`}
          >
            Analytics &amp; SEO Suite
          </div>
        </div>
      )}
    </div>
  );
}
