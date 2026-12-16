"use client";

import React, { useState } from "react";

interface SiteAvatarProps {
  domain: string;
  name?: string;
  size?: "sm" | "md" | "lg";
}

export function SiteAvatar({ domain, name, size = "md" }: SiteAvatarProps) {
  const [errored, setErrored] = useState(false);

  const sizeClasses =
    size === "sm"
      ? "h-8 w-8 rounded-lg text-[11px]"
      : size === "lg"
      ? "h-12 w-12 rounded-2xl text-base"
      : "h-9 w-9 rounded-xl text-xs";

  const cleanDomain = domain.replace(/^https?:\/\//, "").split("/")[0];
  const initial = (name || cleanDomain || "W").trim().charAt(0).toUpperCase();

  if (errored || !cleanDomain || cleanDomain.includes("localhost")) {
    return (
      <div
        className={`${sizeClasses} shrink-0 bg-blue-600 text-white font-semibold flex items-center justify-center border border-blue-700`}
      >
        {initial}
      </div>
    );
  }

  return (
    <div
      className={`${sizeClasses} shrink-0 bg-white border border-slate-200 flex items-center justify-center overflow-hidden`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={`https://www.google.com/s2/favicons?domain=${encodeURIComponent(cleanDomain)}&sz=64`}
        alt={`${name || cleanDomain} icon`}
        className="h-5 w-5 object-contain"
        onError={() => setErrored(true)}
      />
    </div>
  );
}
