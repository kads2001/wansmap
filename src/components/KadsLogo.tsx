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
        className={`h-9 w-9 shrink-0 rounded-xl flex items-center justify-center border ${
          light
            ? "bg-blue-600 border-blue-500"
            : "bg-[#0F172A] border-[#0F172A]"
        }`}
      >
        <svg
          viewBox="0 0 24 24"
          className="h-5 w-5"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            d="M5 4V20M5 12L14 4M9.5 8.5L15.5 20"
            stroke="#FFFFFF"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="18.5" cy="6.5" r="2.2" fill="#34D399" />
        </svg>
      </div>
      {!compact && (
        <div className="leading-tight">
          <div
            className={`text-[13px] font-bold tracking-[0.08em] uppercase ${
              light ? "text-white" : "text-slate-900"
            }`}
          >
            KADS Digital
          </div>
          <div
            className={`text-[11px] font-medium ${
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
