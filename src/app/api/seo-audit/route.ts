import { NextResponse } from "next/server";
import { z } from "zod";
import { canAccessWebsite, getCurrentUser, isAgencyRole } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { generateId } from "@/lib/crypto";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { assertSafePublicUrl } from "@/lib/security";
import { runRealSeoAudit } from "@/lib/seo-auditor";

const runAuditSchema = z.object({
  websiteId: z.string().min(1),
  url: z.string().url().optional(),
});

const patchIssueSchema = z.object({
  issueId: z.string().min(1),
  status: z.enum(["open", "completed", "ignored"]),
});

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
  const audits = await db.query<Record<string, unknown>>(
    "SELECT * FROM seo_audits WHERE website_id = $1 ORDER BY created_at DESC LIMIT 15",
    [websiteId]
  );

  const latest = audits[0] || null;
  let issues: Array<Record<string, unknown>> = [];
  if (latest) {
    issues = await db.query(
      "SELECT * FROM seo_issues WHERE audit_id = $1 ORDER BY CASE severity WHEN 'critical' THEN 1 WHEN 'high' THEN 2 WHEN 'medium' THEN 3 ELSE 4 END",
      [String(latest.id)]
    );
  }

  return NextResponse.json({
    audits: audits.map((a) => ({
      ...a,
      summary: a.summary_json ? JSON.parse(String(a.summary_json)) : {},
    })),
    latestAudit: latest
      ? {
          ...latest,
          summary: latest.summary_json
            ? JSON.parse(String(latest.summary_json))
            : {},
        }
      : null,
    issues,
  });
}

export async function POST(req: Request) {
  const ip = getClientIp(req);
  const rl = checkRateLimit(`seo-audit:${ip}`, 15, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many SEO audit requests. Please wait a minute." },
      { status: 429 }
    );
  }

  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!isAgencyRole(user)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const body = await req.json();
  const parsed = runAuditSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid audit request" }, { status: 400 });
  }

  const db = getDb();
  const website = await db.queryOne<{ id: string; url: string }>(
    "SELECT id, url FROM websites WHERE id = $1",
    [parsed.data.websiteId]
  );
  if (!website) return NextResponse.json({ error: "Website not found" }, { status: 404 });

  const latestPsi = await db.queryOne<{ performance_score: number | null }>(
    "SELECT performance_score FROM pagespeed_reports WHERE website_id = $1 AND strategy = 'mobile' ORDER BY created_at DESC LIMIT 1",
    [website.id]
  );

  const targetUrl = parsed.data.url || website.url;
  try {
    await assertSafePublicUrl(targetUrl);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Restricted target URL" },
      { status: 400 }
    );
  }
  try {
    const result = await runRealSeoAudit(
      targetUrl,
      latestPsi?.performance_score ?? null
    );

    const auditId = generateId("aud");
    await db.execute(
      `INSERT INTO seo_audits (
        id, website_id, url, overall_score, technical_score, onpage_score,
        performance_score, mobile_score, content_score, structured_data_score,
        summary_json, raw_metrics_json
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
      [
        auditId,
        website.id,
        result.url,
        result.overallScore,
        result.technicalScore,
        result.onpageScore,
        result.performanceScore,
        result.mobileScore,
        result.contentScore,
        result.structuredDataScore,
        JSON.stringify(result.summary),
        JSON.stringify(result.summary),
      ]
    );

    for (const issue of result.issues) {
      await db.execute(
        `INSERT INTO seo_issues (
          id, audit_id, website_id, category, severity, title,
          what_is_wrong, why_it_matters, how_to_fix, expected_benefit, status
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'open')`,
        [
          generateId("iss"),
          auditId,
          website.id,
          issue.category,
          issue.severity,
          issue.title,
          issue.what_is_wrong,
          issue.why_it_matters,
          issue.how_to_fix,
          issue.expected_benefit,
        ]
      );
    }

    const savedIssues = await db.query(
      "SELECT * FROM seo_issues WHERE audit_id = $1",
      [auditId]
    );

    return NextResponse.json(
      {
        audit: {
          id: auditId,
          website_id: website.id,
          ...result,
        },
        issues: savedIssues,
      },
      { status: 201 }
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to audit URL";
    return NextResponse.json({ error: msg }, { status: 502 });
  }
}

export async function PATCH(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!isAgencyRole(user)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const body = await req.json();
  const parsed = patchIssueSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid issue update" }, { status: 400 });
  }

  const db = getDb();
  await db.execute("UPDATE seo_issues SET status = $1 WHERE id = $2", [
    parsed.data.status,
    parsed.data.issueId,
  ]);
  return NextResponse.json({ ok: true });
}
