import { NextResponse } from "next/server";
import * as cheerio from "cheerio";
import { z } from "zod";
import { canAccessWebsite, getCurrentUser, isAgencyRole } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { generateId } from "@/lib/crypto";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { assertSafePublicUrl } from "@/lib/security";

const runSchema = z.object({
  websiteId: z.string().min(1).optional(),
  strategy: z.enum(["mobile", "desktop", "both"]).default("both"),
  pagePath: z.string().optional().default("/"),
  allPages: z.boolean().optional().default(false),
  customUrl: z.string().url().optional(),
});

function normalizePagePath(raw: string | undefined): string {
  const trimmed = (raw || "/").trim();
  if (!trimmed || trimmed === "/") return "/";
  try {
    if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
      const u = new URL(trimmed);
      return u.pathname || "/";
    }
  } catch {
    // fallback to path normalization
  }
  return trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
}

async function discoverSitePaths(baseUrl: string): Promise<string[]> {
  const paths = new Set<string>(["/"]);
  try {
    const base = new URL(baseUrl);
    const res = await fetch(baseUrl, { signal: AbortSignal.timeout(8_000) });
    if (res.ok) {
      const html = await res.text();
      const $ = cheerio.load(html);
      $("a[href]").each((_, el) => {
        const href = $(el).attr("href");
        if (!href || href.startsWith("#") || href.startsWith("mailto:") || href.startsWith("tel:")) return;
        try {
          const resolved = new URL(href, base.origin);
          if (resolved.origin === base.origin) {
            const p = normalizePagePath(resolved.pathname);
            if (!/\.(png|jpg|jpeg|gif|svg|webp|pdf|css|js|ico|xml|json)$/i.test(p)) {
              paths.add(p);
            }
          }
        } catch {
          // ignore malformed href
        }
      });
    }
  } catch {
    // ignore fetch error; fallback to '/'
  }
  return Array.from(paths).slice(0, 8);
}

interface PsiAuditDetailItem {
  url?: string;
  totalBytes?: number;
  wastedBytes?: number;
  wastedMs?: number;
  node?: {
    snippet?: string;
    nodeLabel?: string;
    selector?: string;
  };
}

interface PsiAuditItem {
  id: string;
  title: string;
  description: string;
  score: number | null;
  displayValue?: string;
  details?: {
    items?: PsiAuditDetailItem[];
  };
}

async function fetchPageSpeedStrategy(
  targetUrl: string,
  strategy: "mobile" | "desktop"
) {
  const apiKey = process.env.GOOGLE_PAGESPEED_API_KEY;
  const params = new URLSearchParams({
    url: targetUrl,
    strategy,
  });
  ["performance", "seo", "accessibility", "best-practices"].forEach((cat) =>
    params.append("category", cat)
  );
  if (apiKey) params.set("key", apiKey);

  const endpoint = `https://www.googleapis.com/pagespeedonline/v5/runPagespeed?${params.toString()}`;
  const res = await fetch(endpoint, { signal: AbortSignal.timeout(45_000) });
  if (!res.ok) {
    const errBody = await res.text().catch(() => "");
    let parsedMessage = "";
    try {
      const parsedErr = JSON.parse(errBody) as {
        error?: { message?: string };
      };
      parsedMessage = parsedErr?.error?.message || "";
    } catch {
      parsedMessage = "";
    }

    if (res.status === 429) {
      throw new Error(
        apiKey
          ? "Google PageSpeed API quota exceeded for your API key. Please wait or increase quota in Google Cloud Console."
          : "Google PageSpeed API shared free daily quota exceeded. Add a free GOOGLE_PAGESPEED_API_KEY in your .env.local file to unlock your own 25,000 queries/day quota."
      );
    }

    throw new Error(
      `PageSpeed API returned ${res.status}: ${parsedMessage || errBody.slice(0, 180)}`
    );
  }

  const json = await res.json();
  const lr = json.lighthouseResult;
  if (!lr) throw new Error("Missing lighthouseResult in PageSpeed response");

  const cats = lr.categories || {};
  const audits = (lr.audits || {}) as Record<string, PsiAuditItem>;

  const diagnosticKeys = [
    "largest-contentful-paint-element",
    "uses-optimized-images",
    "modern-image-formats",
    "uses-responsive-images",
    "offscreen-images",
    "unsized-images",
    "image-alt",
    "render-blocking-resources",
    "unused-javascript",
    "unused-css-rules",
    "server-response-time",
    "dom-size",
    "layout-shifts",
  ];

  const diagnostics = diagnosticKeys
    .map((k) => audits[k])
    .filter((a): a is PsiAuditItem => Boolean(a))
    .filter((a) => (a.score !== null && a.score < 0.9) || (a.id === "largest-contentful-paint-element" && (a.details?.items?.length ?? 0) > 0))
    .map((a) => {
      const rawItems = Array.isArray(a.details?.items) ? a.details!.items! : [];
      const items = rawItems
        .slice(0, 8)
        .map((it) => ({
          url: it.url || "",
          totalBytes: typeof it.totalBytes === "number" ? it.totalBytes : null,
          wastedBytes: typeof it.wastedBytes === "number" ? it.wastedBytes : null,
          wastedMs: typeof it.wastedMs === "number" ? Math.round(it.wastedMs) : null,
          snippet: it.node?.snippet || "",
          nodeLabel: it.node?.nodeLabel || "",
          selector: it.node?.selector || "",
        }))
        .filter((it) => it.url || it.snippet || it.nodeLabel);

      return {
        id: a.id,
        title: a.title,
        description: a.description,
        score: a.score !== null ? Math.round(a.score * 100) : null,
        displayValue: a.displayValue || "",
        items,
      };
    });

  const numeric = (key: string) => {
    const val = (lr.audits?.[key] as { numericValue?: number } | undefined)
      ?.numericValue;
    return typeof val === "number" ? Number(val.toFixed(2)) : null;
  };

  return {
    strategy,
    performanceScore: Math.round((cats.performance?.score ?? 0) * 100),
    seoScore: Math.round((cats.seo?.score ?? 0) * 100),
    accessibilityScore: Math.round((cats.accessibility?.score ?? 0) * 100),
    bestPracticesScore: Math.round((cats["best-practices"]?.score ?? 0) * 100),
    lcpMs: numeric("largest-contentful-paint"),
    inpMs: numeric("interaction-to-next-paint") ?? numeric("max-potential-fid"),
    cls: numeric("cumulative-layout-shift"),
    fcpMs: numeric("first-contentful-paint"),
    tbtMs: numeric("total-blocking-time"),
    speedIndexMs: numeric("speed-index"),
    diagnostics,
  };
}

export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const url = new URL(req.url);
  const websiteId = url.searchParams.get("websiteId");
  if (!websiteId) {
    return NextResponse.json({ error: "websiteId is required" }, { status: 400 });
  }
  if (!(await canAccessWebsite(user, websiteId))) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const db = getDb();
  const reports = await db.query(
    `SELECT * FROM pagespeed_reports WHERE website_id = $1 ORDER BY created_at DESC LIMIT 60`,
    [websiteId]
  );

  const trackedPages = await db.query<{ path: string }>(
    `SELECT DISTINCT path FROM page_views WHERE website_id = $1 AND path IS NOT NULL ORDER BY path ASC LIMIT 30`,
    [websiteId]
  );

  const pageSet = new Set<string>(["/"]);
  for (const row of trackedPages) {
    if (row.path) pageSet.add(normalizePagePath(row.path));
  }
  for (const r of reports as Array<Record<string, unknown>>) {
    if (r.page_path) pageSet.add(normalizePagePath(String(r.page_path)));
  }

  return NextResponse.json({
    apiKeyConfigured: Boolean(process.env.GOOGLE_PAGESPEED_API_KEY),
    discoveredPages: Array.from(pageSet),
    reports: reports.map((r: Record<string, unknown>) => ({
      ...r,
      page_path: r.page_path ? String(r.page_path) : "/",
      diagnostics: r.diagnostics_json
        ? JSON.parse(String(r.diagnostics_json))
        : [],
    })),
  });
}

export async function POST(req: Request) {
  const ip = getClientIp(req);
  const rl = checkRateLimit(`pagespeed:${ip}`, 20, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many PageSpeed requests. Please wait a minute." },
      { status: 429 }
    );
  }

  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!isAgencyRole(user)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const body = await req.json();
  const parsed = runSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const strategies: Array<"mobile" | "desktop"> =
    parsed.data.strategy === "both"
      ? ["mobile", "desktop"]
      : [parsed.data.strategy];

  // Mode 1: Normal website check for any URL (without saving to a client site)
  if (parsed.data.customUrl) {
    try {
      await assertSafePublicUrl(parsed.data.customUrl);
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "Restricted target URL" },
        { status: 400 }
      );
    }
    const results = [];
    const errors: string[] = [];
    let sawQuotaError = false;

    for (const strategy of strategies) {
      try {
        const res = await fetchPageSpeedStrategy(parsed.data.customUrl, strategy);
        results.push({
          id: generateId("psi_tmp"),
          page_path: new URL(parsed.data.customUrl).pathname || "/",
          strategy,
          performance_score: res.performanceScore,
          seo_score: res.seoScore,
          accessibility_score: res.accessibilityScore,
          best_practices_score: res.bestPracticesScore,
          lcp_ms: res.lcpMs,
          inp_ms: res.inpMs,
          cls: res.cls,
          fcp_ms: res.fcpMs,
          tbt_ms: res.tbtMs,
          speed_index_ms: res.speedIndexMs,
          diagnostics: res.diagnostics,
          created_at: new Date().toISOString().slice(0, 16).replace("T", " "),
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : "PageSpeed failed";
        if (msg.toLowerCase().includes("quota exceeded")) {
          sawQuotaError = true;
          if (!errors.includes(msg)) errors.push(msg);
          break;
        }
        errors.push(`${strategy}: ${msg}`);
      }
    }

    if (results.length === 0) {
      return NextResponse.json(
        { error: errors.join(" | ") || "PageSpeed Insights request failed" },
        { status: sawQuotaError ? 429 : 502 }
      );
    }

    return NextResponse.json({ results, errors, customUrl: parsed.data.customUrl }, { status: 200 });
  }

  if (!parsed.data.websiteId) {
    return NextResponse.json({ error: "websiteId or customUrl is required" }, { status: 400 });
  }

  const db = getDb();
  const website = await db.queryOne<{ id: string; url: string }>(
    "SELECT id, url FROM websites WHERE id = $1",
    [parsed.data.websiteId]
  );
  if (!website) return NextResponse.json({ error: "Website not found" }, { status: 404 });

  // Mode 2: One-click All Pages check OR Single Page check
  let targetPaths: string[] = [normalizePagePath(parsed.data.pagePath)];
  if (parsed.data.allPages) {
    const trackedRows = await db.query<{ path: string }>(
      `SELECT DISTINCT path FROM page_views WHERE website_id = $1 AND path IS NOT NULL ORDER BY path ASC LIMIT 12`,
      [website.id]
    );
    const crawledPaths = await discoverSitePaths(website.url);
    const merged = new Set<string>(["/"]);
    for (const r of trackedRows) {
      if (r.path) merged.add(normalizePagePath(r.path));
    }
    for (const p of crawledPaths) merged.add(p);
    targetPaths = Array.from(merged).slice(0, 8);
  }

  const results = [];
  const errors: string[] = [];
  let sawQuotaError = false;

  for (const pagePath of targetPaths) {
    if (sawQuotaError) break;
    const targetUrl = new URL(pagePath, website.url).toString();

    for (const strategy of strategies) {
      try {
        const res = await fetchPageSpeedStrategy(targetUrl, strategy);
        const id = generateId("psi");
        await db.execute(
          `INSERT INTO pagespeed_reports (
            id, website_id, page_path, strategy, performance_score, seo_score,
            accessibility_score, best_practices_score, lcp_ms, inp_ms,
            cls, fcp_ms, tbt_ms, speed_index_ms, diagnostics_json, source
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, 'pagespeed_api')`,
          [
            id,
            website.id,
            pagePath,
            strategy,
            res.performanceScore,
            res.seoScore,
            res.accessibilityScore,
            res.bestPracticesScore,
            res.lcpMs,
            res.inpMs,
            res.cls,
            res.fcpMs,
            res.tbtMs,
            res.speedIndexMs,
            JSON.stringify(res.diagnostics),
          ]
        );
        results.push({ id, pagePath, ...res });
      } catch (err) {
        const msg = err instanceof Error ? err.message : "PageSpeed failed";
        if (msg.toLowerCase().includes("quota exceeded")) {
          sawQuotaError = true;
          if (!errors.includes(msg)) errors.push(msg);
          break;
        }
        errors.push(`${pagePath} (${strategy}): ${msg}`);
      }
    }
  }

  if (results.length === 0) {
    return NextResponse.json(
      { error: errors.join(" | ") || "PageSpeed Insights request failed" },
      { status: sawQuotaError ? 429 : 502 }
    );
  }

  return NextResponse.json({ results, errors, testedPages: targetPaths }, { status: 201 });
}
