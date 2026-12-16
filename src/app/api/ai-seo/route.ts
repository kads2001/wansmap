import { NextResponse } from "next/server";
import { z } from "zod";
import { canAccessWebsite, getCurrentUser, isAgencyRole } from "@/lib/auth";
import { getDb } from "@/lib/db";

const aiRequestSchema = z.object({
  websiteId: z.string().min(1),
});

export interface AiSuggestionGroup {
  source: "gemini" | "openai" | "audit_engine";
  disclaimer: string;
  metaTitles: string[];
  metaDescriptions: string[];
  headingImprovements: string[];
  contentIdeas: string[];
  internalLinking: string[];
  keywordRecommendations: string[];
  blogTopics: string[];
  technicalAndSpeed: string[];
}

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!isAgencyRole(user)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const body = await req.json();
  const parsed = aiRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
  if (!(await canAccessWebsite(user, parsed.data.websiteId))) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const db = getDb();
  const website = await db.queryOne<{
    id: string;
    name: string;
    url: string;
    domain: string;
  }>("SELECT id, name, url, domain FROM websites WHERE id = $1", [
    parsed.data.websiteId,
  ]);
  if (!website) return NextResponse.json({ error: "Website not found" }, { status: 404 });

  const latestAudit = await db.queryOne<{
    id: string;
    overall_score: number;
    summary_json: string;
  }>(
    "SELECT id, overall_score, summary_json FROM seo_audits WHERE website_id = $1 ORDER BY created_at DESC LIMIT 1",
    [website.id]
  );

  if (!latestAudit) {
    return NextResponse.json(
      {
        error:
          "Run an SEO Audit for this website first so recommendations are grounded in actual collected website data.",
      },
      { status: 400 }
    );
  }

  const issues = await db.query<{
    title: string;
    severity: string;
    how_to_fix: string;
    category: string;
  }>(
    "SELECT title, severity, how_to_fix, category FROM seo_issues WHERE audit_id = $1 AND severity != 'passed'",
    [latestAudit.id]
  );

  const keywords = await db.query<{ keyword: string }>(
    "SELECT keyword FROM keywords WHERE website_id = $1 LIMIT 15",
    [website.id]
  );

  const psi = await db.queryOne<{
    performance_score: number | null;
    lcp_ms: number | null;
    cls: number | null;
    diagnostics_json: string | null;
  }>(
    "SELECT performance_score, lcp_ms, cls, diagnostics_json FROM pagespeed_reports WHERE website_id = $1 AND strategy = 'mobile' ORDER BY created_at DESC LIMIT 1",
    [website.id]
  );

  const summary = JSON.parse(latestAudit.summary_json || "{}");
  const contextPayload = {
    websiteName: website.name,
    url: website.url,
    domain: website.domain,
    currentTitle: summary.title || "",
    currentMetaDescription: summary.metaDescription || "",
    currentH1: summary.h1Text || "",
    wordCount: summary.wordCount || 0,
    overallSeoScore: latestAudit.overall_score,
    openIssues: issues.map((i) => `[${i.severity}] ${i.title}`),
    trackedKeywords: keywords.map((k) => k.keyword),
    mobilePerformanceScore: psi?.performance_score ?? null,
    lcpMs: psi?.lcp_ms ?? null,
    cls: psi?.cls ?? null,
  };

  const prompt = `You are a senior SEO strategist at KADS Digital Solutions.
Analyze the ACTUAL collected website data below and return ONLY valid JSON matching this exact shape:
{
  "metaTitles": ["3 concise <=60 char title options"],
  "metaDescriptions": ["3 concise 130-155 char description options"],
  "headingImprovements": ["2-3 specific H1/H2/H3 improvements"],
  "contentIdeas": ["3 concrete content optimization ideas"],
  "internalLinking": ["2-3 internal linking suggestions"],
  "keywordRecommendations": ["4-5 relevant keyword ideas"],
  "blogTopics": ["3 practical blog topics"],
  "technicalAndSpeed": ["3 prioritized technical/PageSpeed fixes"]
}
Rules: Base every recommendation strictly on the provided data. Do NOT promise or guarantee Google rankings.
DATA: ${JSON.stringify(contextPayload)}`;

  // 1. Try Gemini API if configured
  if (process.env.GEMINI_API_KEY) {
    try {
      const gRes = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${process.env.GEMINI_API_KEY}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { responseMimeType: "application/json" },
          }),
          signal: AbortSignal.timeout(25_000),
        }
      );
      if (gRes.ok) {
        const gJson = await gRes.json();
        const text = gJson.candidates?.[0]?.content?.parts?.[0]?.text || "{}";
        const parsedAi = JSON.parse(text);
        return NextResponse.json({
          suggestions: {
            source: "gemini",
            disclaimer:
              "Generated using Gemini AI from your actual SEO audit and PageSpeed data. Review before publishing.",
            ...parsedAi,
          } satisfies AiSuggestionGroup,
        });
      }
    } catch {
      // fall through to OpenAI or audit engine
    }
  }

  // 2. Try OpenAI API if configured
  if (process.env.OPENAI_API_KEY) {
    try {
      const oRes = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
        },
        body: JSON.stringify({
          model: "gpt-4o-mini",
          response_format: { type: "json_object" },
          messages: [{ role: "user", content: prompt }],
        }),
        signal: AbortSignal.timeout(25_000),
      });
      if (oRes.ok) {
        const oJson = await oRes.json();
        const text = oJson.choices?.[0]?.message?.content || "{}";
        const parsedAi = JSON.parse(text);
        return NextResponse.json({
          suggestions: {
            source: "openai",
            disclaimer:
              "Generated using OpenAI from your actual SEO audit and PageSpeed data. Review before publishing.",
            ...parsedAi,
          } satisfies AiSuggestionGroup,
        });
      }
    } catch {
      // fall through
    }
  }

  // 3. Deterministic audit-grounded recommendation engine (when no external LLM key is set)
  const primaryKw = keywords[0]?.keyword || website.name;
  const fallback: AiSuggestionGroup = {
    source: "audit_engine",
    disclaimer:
      "Generated directly from your collected SEO audit & PageSpeed data (set GEMINI_API_KEY or OPENAI_API_KEY in .env to enable LLM copywriting).",
    metaTitles: [
      `${website.name} | ${primaryKw} Solutions`,
      `${primaryKw} Services — ${website.name}`,
      `${website.name}: Trusted ${primaryKw} & Consulting`,
    ],
    metaDescriptions: [
      `Explore ${website.name} for tailored ${primaryKw.toLowerCase()} services. View our capabilities, case studies, and request a consultation today.`,
      `Looking for reliable ${primaryKw.toLowerCase()}? ${website.name} delivers measurable digital solutions. Contact our team to get started.`,
    ],
    headingImprovements: [
      summary.h1Count === 0
        ? `Add a single clear <h1> tag on ${website.url} introducing ${website.name} and your core offering.`
        : `Refine your current H1 ("${String(summary.h1Text || "").slice(0, 60)}") so it clearly states your primary service and location/audience.`,
      `Structure key sections with descriptive <h2> subheadings (${summary.h2Count || 0} H2s currently detected) to improve scannability.`,
    ],
    contentIdeas: [
      summary.wordCount < 300
        ? `Expand page copy from ${summary.wordCount} words to 500+ words by adding a service breakdown, process steps, and an FAQ section.`
        : `Add customer proof points, FAQs, and clear calls to action to complement your existing ${summary.wordCount} words.`,
      `Ensure all ${summary.imagesMissingAlt || 0} images missing alt text receive descriptive attributes.`,
    ],
    internalLinking: [
      `Link from your primary hero and service sections directly to your contact/enquiry page using descriptive anchor text.`,
      `Cross-link related service pages to distribute navigation equity across your ${summary.internalLinksCount || 0} detected internal URLs.`,
    ],
    keywordRecommendations:
      keywords.length > 0
        ? keywords.map((k) => `${k.keyword} (target on dedicated landing page)`)
        : [
            `${website.name} services`,
            `${website.domain} contact`,
            `best ${website.name.toLowerCase()} agency`,
          ],
    blogTopics: [
      `How to Choose the Right ${primaryKw} Partner in ${new Date().getFullYear()}`,
      `Common ${primaryKw} Mistakes and How to Avoid Them`,
      `Checklist: Preparing Your Business for ${primaryKw}`,
    ],
    technicalAndSpeed:
      issues.length > 0
        ? issues.slice(0, 4).map((i) => `${i.title}: ${i.how_to_fix}`)
        : [
            "Maintain HTTPS, XML sitemap, and Core Web Vitals monitoring via PageSpeed Insights.",
          ],
  };

  return NextResponse.json({ suggestions: fallback });
}
