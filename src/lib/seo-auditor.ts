import * as cheerio from "cheerio";

export type IssueSeverity = "critical" | "high" | "medium" | "passed";

export interface AuditIssueInput {
  category:
    | "technical"
    | "onpage"
    | "performance"
    | "mobile"
    | "content"
    | "structured_data";
  severity: IssueSeverity;
  title: string;
  what_is_wrong: string;
  why_it_matters: string;
  how_to_fix: string;
  expected_benefit: string;
}

export interface SeoAuditResult {
  url: string;
  overallScore: number;
  technicalScore: number;
  onpageScore: number;
  performanceScore: number;
  mobileScore: number;
  contentScore: number;
  structuredDataScore: number;
  summary: {
    title: string;
    metaDescription: string;
    h1Count: number;
    h1Text: string;
    h2Count: number;
    h3Count: number;
    wordCount: number;
    totalImages: number;
    imagesMissingAlt: number;
    internalLinksCount: number;
    externalLinksCount: number;
    brokenLinksCount: number;
    hasCanonical: boolean;
    canonicalUrl: string;
    hasViewport: boolean;
    hasRobotsTxt: boolean;
    hasSitemapXml: boolean;
    hasStructuredData: boolean;
    isHttps: boolean;
    isNoindex: boolean;
    ttfbMs: number;
    htmlSizeKb: number;
    redirected: boolean;
    finalUrl: string;
    statusCode: number;
    duplicateTitlesCount: number;
    duplicateDescriptionsCount: number;
  };
  issues: AuditIssueInput[];
}

export async function runRealSeoAudit(
  targetUrl: string,
  latestPerformanceScore?: number | null
): Promise<SeoAuditResult> {
  const parsed = new URL(targetUrl);
  const origin = parsed.origin;
  const issues: AuditIssueInput[] = [];

  const startMs = Date.now();
  const res = await fetch(targetUrl, {
    redirect: "follow",
    headers: {
      "User-Agent": "KADS-Digital-SEO-Auditor/1.0 (+https://kadsdigital.com)",
      Accept: "text/html,application/xhtml+xml",
    },
    signal: AbortSignal.timeout(20_000),
  });
  const ttfbMs = Date.now() - startMs;
  const html = await res.text();
  const htmlSizeKb = Number((Buffer.byteLength(html, "utf8") / 1024).toFixed(1));
  const finalUrl = res.url || targetUrl;
  const redirected = finalUrl !== targetUrl && res.redirected;

  const $ = cheerio.load(html);

  const title = $("title").first().text().trim();
  const metaDescription =
    $('meta[name="description"]').attr("content")?.trim() || "";
  const robotsMeta = (
    $('meta[name="robots"]').attr("content") || ""
  ).toLowerCase();
  const xRobotsTag = (res.headers.get("x-robots-tag") || "").toLowerCase();
  const isNoindex =
    robotsMeta.includes("noindex") || xRobotsTag.includes("noindex");

  const h1Els = $("h1");
  const h1Count = h1Els.length;
  const h1Text = h1Els.first().text().trim();
  const h2Count = $("h2").length;
  const h3Count = $("h3").length;

  const bodyText = $("body").text().replace(/\s+/g, " ").trim();
  const wordCount = bodyText ? bodyText.split(" ").length : 0;

  const imgs = $("img");
  let imagesMissingAlt = 0;
  imgs.each((_, el) => {
    const alt = $(el).attr("alt");
    if (alt === undefined || alt.trim() === "") imagesMissingAlt += 1;
  });

  const canonicalUrl = $('link[rel="canonical"]').attr("href")?.trim() || "";
  const hasCanonical = Boolean(canonicalUrl);
  const viewportContent = $('meta[name="viewport"]').attr("content") || "";
  const hasViewport = viewportContent.toLowerCase().includes("width=device-width");

  const jsonLdScripts = $('script[type="application/ld+json"]');
  let validJsonLd = false;
  jsonLdScripts.each((_, el) => {
    try {
      const txt = $(el).html() || "";
      if (txt.trim()) {
        JSON.parse(txt);
        validJsonLd = true;
      }
    } catch {
      // invalid JSON-LD
    }
  });
  const hasMicrodata = $("[itemscope]").length > 0;
  const hasStructuredData = validJsonLd || hasMicrodata;

  // Links analysis
  const internalUrls = new Set<string>();
  let externalLinksCount = 0;
  $("a[href]").each((_, el) => {
    const href = ($(el).attr("href") || "").trim();
    if (
      !href ||
      href.startsWith("#") ||
      href.startsWith("mailto:") ||
      href.startsWith("tel:") ||
      href.startsWith("javascript:")
    ) {
      return;
    }
    try {
      const resolved = new URL(href, finalUrl);
      if (resolved.hostname === parsed.hostname) {
        internalUrls.add(resolved.href.split("#")[0]);
      } else {
        externalLinksCount += 1;
      }
    } catch {
      // ignore malformed href
    }
  });

  // Check robots.txt & sitemap.xml in parallel
  const [robotsOk, sitemapOk] = await Promise.all([
    fetch(`${origin}/robots.txt`, { signal: AbortSignal.timeout(6000) })
      .then((r) => r.ok)
      .catch(() => false),
    fetch(`${origin}/sitemap.xml`, { signal: AbortSignal.timeout(6000) })
      .then((r) => r.ok)
      .catch(() => false),
  ]);

  // Crawl up to 6 internal pages to detect broken links (404s) & duplicate titles/descriptions
  let brokenLinksCount = 0;
  const seenTitles = new Map<string, number>();
  const seenDescs = new Map<string, number>();
  if (title) seenTitles.set(title.toLowerCase(), 1);
  if (metaDescription) seenDescs.set(metaDescription.toLowerCase(), 1);

  const sampleLinks = Array.from(internalUrls)
    .filter((u) => u !== finalUrl)
    .slice(0, 6);

  await Promise.all(
    sampleLinks.map(async (linkUrl) => {
      try {
        const lr = await fetch(linkUrl, {
          signal: AbortSignal.timeout(6000),
          headers: { "User-Agent": "KADS-Digital-SEO-Auditor/1.0" },
        });
        if (lr.status >= 400) {
          brokenLinksCount += 1;
          return;
        }
        const ct = lr.headers.get("content-type") || "";
        if (ct.includes("text/html")) {
          const subHtml = await lr.text();
          const $sub = cheerio.load(subHtml);
          const st = $sub("title").first().text().trim().toLowerCase();
          const sd = ($sub('meta[name="description"]').attr("content") || "")
            .trim()
            .toLowerCase();
          if (st) seenTitles.set(st, (seenTitles.get(st) || 0) + 1);
          if (sd) seenDescs.set(sd, (seenDescs.get(sd) || 0) + 1);
        }
      } catch {
        brokenLinksCount += 1;
      }
    })
  );

  const duplicateTitlesCount = Array.from(seenTitles.values()).filter(
    (c) => c > 1
  ).length;
  const duplicateDescriptionsCount = Array.from(seenDescs.values()).filter(
    (c) => c > 1
  ).length;

  const isHttps = parsed.protocol === "https:";

  // Scoring buckets (start at 100 and deduct for real issues)
  let technicalScore = 100;
  let onpageScore = 100;
  let mobileScore = 100;
  let contentScore = 100;
  let structuredDataScore = hasStructuredData ? 100 : 40;
  const performanceScore =
    typeof latestPerformanceScore === "number"
      ? latestPerformanceScore
      : ttfbMs < 500
      ? 90
      : ttfbMs < 1200
      ? 72
      : 50;

  // --- TECHNICAL CHECKS ---
  if (!isHttps) {
    technicalScore -= 25;
    issues.push({
      category: "technical",
      severity: "critical",
      title: "Website is not served over HTTPS",
      what_is_wrong: `The audited URL (${targetUrl}) uses unencrypted HTTP.`,
      why_it_matters:
        "Modern browsers mark HTTP sites as 'Not Secure', eroding user trust, and HTTPS is a standard baseline signal for search engines.",
      how_to_fix:
        "Install an SSL/TLS certificate (e.g., Let's Encrypt or Cloudflare) and configure a permanent 301 redirect from HTTP to HTTPS.",
      expected_benefit:
        "Secures visitor data in transit and removes browser security warnings.",
    });
  } else {
    issues.push({
      category: "technical",
      severity: "passed",
      title: "HTTPS encryption is active",
      what_is_wrong: "No issue detected.",
      why_it_matters: "HTTPS protects visitor privacy and data integrity.",
      how_to_fix: "Maintain valid SSL/TLS certificate renewal.",
      expected_benefit: "Maintains user trust and secure transport.",
    });
  }

  if (isNoindex) {
    technicalScore -= 35;
    issues.push({
      category: "technical",
      severity: "critical",
      title: "Page has a noindex directive",
      what_is_wrong:
        "A meta robots 'noindex' tag or X-Robots-Tag header was detected on this page.",
      why_it_matters:
        "Search engines will exclude this page from search results if noindex is present.",
      how_to_fix:
        "Remove the 'noindex' directive from the <meta name=\"robots\"> tag or server response headers if this page should be indexed.",
      expected_benefit:
        "Allows search engines to crawl and index the page normally.",
    });
  }

  if (!robotsOk) {
    technicalScore -= 10;
    issues.push({
      category: "technical",
      severity: "medium",
      title: "Missing robots.txt file",
      what_is_wrong: `No accessible robots.txt was found at ${origin}/robots.txt.`,
      why_it_matters:
        "robots.txt guides search engine crawlers on which sections to crawl and where your XML sitemap is located.",
      how_to_fix:
        "Create a valid /robots.txt file at the root of your domain and include a Sitemap directive.",
      expected_benefit:
        "Improves crawler efficiency and sitemap discovery.",
    });
  } else {
    issues.push({
      category: "technical",
      severity: "passed",
      title: "robots.txt is accessible",
      what_is_wrong: "No issue detected.",
      why_it_matters: "Crawlers can read crawl directives.",
      how_to_fix: "Keep robots.txt updated as site sections change.",
      expected_benefit: "Consistent crawl guidance.",
    });
  }

  if (!sitemapOk) {
    technicalScore -= 12;
    issues.push({
      category: "technical",
      severity: "high",
      title: "Missing XML Sitemap",
      what_is_wrong: `No accessible sitemap.xml was found at ${origin}/sitemap.xml.`,
      why_it_matters:
        "An XML sitemap helps search engines discover all important URLs and understand update frequency.",
      how_to_fix:
        "Generate an XML sitemap (via Next.js sitemap.ts, Yoast/RankMath, or a sitemap generator) and submit it in Google Search Console.",
      expected_benefit:
        "Faster discovery of new and updated client pages.",
    });
  } else {
    issues.push({
      category: "technical",
      severity: "passed",
      title: "XML Sitemap found",
      what_is_wrong: "No issue detected.",
      why_it_matters: "Helps crawlers discover indexable pages.",
      how_to_fix: "Ensure only canonical 200-status URLs are listed.",
      expected_benefit: "Clean indexation coverage.",
    });
  }

  if (brokenLinksCount > 0) {
    technicalScore -= Math.min(25, brokenLinksCount * 10);
    issues.push({
      category: "technical",
      severity: "high",
      title: `Broken internal links detected (${brokenLinksCount})`,
      what_is_wrong: `${brokenLinksCount} sampled internal link(s) returned HTTP 4xx/5xx or failed to load.`,
      why_it_matters:
        "Broken links frustrate visitors, increase bounce rates, and waste crawl budget.",
      how_to_fix:
        "Audit internal anchor links and either update them to valid destination URLs or implement 301 redirects.",
      expected_benefit:
        "Improves user navigation and link equity flow across the site.",
    });
  }

  // --- ON-PAGE CHECKS ---
  if (!title) {
    onpageScore -= 25;
    issues.push({
      category: "onpage",
      severity: "critical",
      title: "Missing <title> tag",
      what_is_wrong: "The page does not contain a <title> element.",
      why_it_matters:
        "The page title is one of the strongest on-page signals and is displayed as the main clickable headline in search results.",
      how_to_fix:
        "Add a unique, descriptive <title> tag between 50 and 60 characters containing the primary page topic.",
      expected_benefit:
        "Improves search result clarity and click-through potential.",
    });
  } else if (title.length < 25 || title.length > 65) {
    onpageScore -= 10;
    issues.push({
      category: "onpage",
      severity: "medium",
      title: "Page title length is suboptimal",
      what_is_wrong: `Current title is ${title.length} characters ("${title.slice(0, 70)}").`,
      why_it_matters:
        "Titles over ~60–65 characters get truncated in search results, while very short titles miss descriptive context.",
      how_to_fix:
        "Refine the <title> tag to 45–60 characters with the primary keyword near the beginning.",
      expected_benefit:
        "Prevents SERP truncation and improves readability.",
    });
  } else {
    issues.push({
      category: "onpage",
      severity: "passed",
      title: "Page title is present and well-sized",
      what_is_wrong: "No issue detected.",
      why_it_matters: "Clear title length displays cleanly in SERPs.",
      how_to_fix: "Keep unique per page.",
      expected_benefit: "Clear search snippet presentation.",
    });
  }

  if (!metaDescription) {
    onpageScore -= 18;
    issues.push({
      category: "onpage",
      severity: "high",
      title: "Missing meta description",
      what_is_wrong: "No <meta name=\"description\"> tag was found.",
      why_it_matters:
        "Search engines often use the meta description as the snippet beneath the title, influencing user click-through rate.",
      how_to_fix:
        "Write a compelling 120–155 character meta description summarizing the page value proposition.",
      expected_benefit:
        "More persuasive search snippets and potentially higher CTR.",
    });
  } else if (metaDescription.length < 70 || metaDescription.length > 165) {
    onpageScore -= 8;
    issues.push({
      category: "onpage",
      severity: "medium",
      title: "Meta description length outside 70–160 characters",
      what_is_wrong: `Current meta description is ${metaDescription.length} characters.`,
      why_it_matters:
        "Descriptions that are too long may be truncated; too short may not convey enough value.",
      how_to_fix:
        "Adjust the meta description to 120–155 characters with a clear call to action.",
      expected_benefit: "Cleaner search appearance.",
    });
  }

  if (h1Count === 0) {
    onpageScore -= 18;
    issues.push({
      category: "onpage",
      severity: "high",
      title: "Missing H1 heading",
      what_is_wrong: "No <h1> heading element was found on the page.",
      why_it_matters:
        "The H1 establishes the primary topic of the page for both visitors and assistive/search technologies.",
      how_to_fix:
        "Add one clear <h1> heading near the top of the main content.",
      expected_benefit: "Stronger semantic structure and topical clarity.",
    });
  } else if (h1Count > 1) {
    onpageScore -= 8;
    issues.push({
      category: "onpage",
      severity: "medium",
      title: `Multiple H1 headings found (${h1Count})`,
      what_is_wrong: `The page contains ${h1Count} <h1> elements.`,
      why_it_matters:
        "Using a single primary H1 with H2/H3 subheadings creates a clearer document hierarchy.",
      how_to_fix:
        "Keep one primary <h1> for the main page headline and convert secondary ones to <h2>.",
      expected_benefit: "Cleaner heading hierarchy.",
    });
  }

  if (!hasCanonical) {
    onpageScore -= 10;
    issues.push({
      category: "onpage",
      severity: "medium",
      title: "Missing canonical tag",
      what_is_wrong: "No <link rel=\"canonical\"> tag was found.",
      why_it_matters:
        "Canonical tags prevent duplicate content issues when URLs are accessed with query parameters or trailing slashes.",
      how_to_fix: `Add <link rel="canonical" href="${finalUrl}" /> inside the <head>.`,
      expected_benefit: "Consolidates indexing signals to the preferred URL.",
    });
  }

  if (duplicateTitlesCount > 0 || duplicateDescriptionsCount > 0) {
    onpageScore -= 10;
    issues.push({
      category: "onpage",
      severity: "high",
      title: "Duplicate titles or meta descriptions across crawled pages",
      what_is_wrong: `Found ${duplicateTitlesCount} duplicate title(s) and ${duplicateDescriptionsCount} duplicate description(s) in sampled internal pages.`,
      why_it_matters:
        "Duplicate metadata makes it harder for search engines and users to differentiate pages.",
      how_to_fix:
        "Assign unique <title> and <meta name=\"description\"> tags to every page template.",
      expected_benefit: "Clearer differentiation of pages in search results.",
    });
  }

  if (imagesMissingAlt > 0) {
    onpageScore -= Math.min(15, imagesMissingAlt * 3);
    issues.push({
      category: "onpage",
      severity: "medium",
      title: `${imagesMissingAlt} image(s) missing alt attributes`,
      what_is_wrong: `${imagesMissingAlt} out of ${imgs.length} <img> elements lack descriptive alt text.`,
      why_it_matters:
        "Alt text is essential for screen reader accessibility and helps search engines understand image context.",
      how_to_fix:
        "Add concise, descriptive alt attributes to all informative images (use alt=\"\" only for purely decorative images).",
      expected_benefit:
        "Improves accessibility compliance and image search visibility.",
    });
  }

  // --- MOBILE CHECKS ---
  if (!hasViewport) {
    mobileScore -= 45;
    issues.push({
      category: "mobile",
      severity: "critical",
      title: "Missing mobile viewport meta tag",
      what_is_wrong:
        'No <meta name="viewport" content="width=device-width, initial-scale=1"> tag found.',
      why_it_matters:
        "Without a viewport meta tag, mobile devices render the desktop layout zoomed out, hurting mobile usability.",
      how_to_fix:
        'Add <meta name="viewport" content="width=device-width, initial-scale=1" /> in the document <head>.',
      expected_benefit: "Proper responsive scaling on smartphones and tablets.",
    });
  } else {
    issues.push({
      category: "mobile",
      severity: "passed",
      title: "Mobile viewport meta tag is configured",
      what_is_wrong: "No issue detected.",
      why_it_matters: "Enables responsive mobile rendering.",
      how_to_fix: "Maintain responsive CSS breakpoints.",
      expected_benefit: "Good mobile usability.",
    });
  }

  // --- CONTENT CHECKS ---
  if (wordCount < 200) {
    contentScore -= 25;
    issues.push({
      category: "content",
      severity: "high",
      title: "Thin page content detected",
      what_is_wrong: `The page body contains approximately ${wordCount} words.`,
      why_it_matters:
        "Pages with very little text may struggle to communicate relevance and answer visitor questions thoroughly.",
      how_to_fix:
        "Expand the page with helpful, structured sections, FAQs, and clear service/product explanations.",
      expected_benefit:
        "Better visitor engagement and clearer topical depth.",
    });
  } else {
    issues.push({
      category: "content",
      severity: "passed",
      title: `Healthy content volume (${wordCount} words)`,
      what_is_wrong: "No issue detected.",
      why_it_matters: "Provides sufficient context for visitors.",
      how_to_fix: "Keep content accurate and periodically refreshed.",
      expected_benefit: "Sustained content relevance.",
    });
  }

  // --- STRUCTURED DATA ---
  if (!hasStructuredData) {
    issues.push({
      category: "structured_data",
      severity: "medium",
      title: "No Schema.org structured data detected",
      what_is_wrong:
        "No valid JSON-LD (<script type=\"application/ld+json\">) or Microdata was found.",
      why_it_matters:
        "Structured data helps search engines understand your business entity, services, FAQs, and breadcrumbs.",
      how_to_fix:
        "Add JSON-LD Schema markup (e.g., Organization, LocalBusiness, WebSite, Service, or FAQPage).",
      expected_benefit:
        "Enables eligibility for rich search snippets where supported.",
    });
  } else {
    issues.push({
      category: "structured_data",
      severity: "passed",
      title: "Structured data markup detected",
      what_is_wrong: "No issue detected.",
      why_it_matters: "Helps search engines parse page entities.",
      how_to_fix: "Validate periodically with Google Rich Results Test.",
      expected_benefit: "Maintains rich result eligibility.",
    });
  }

  // --- PERFORMANCE ---
  if (ttfbMs > 1000) {
    issues.push({
      category: "performance",
      severity: "high",
      title: `Slow initial server response (${ttfbMs} ms)`,
      what_is_wrong: `Initial HTML fetch took ${ttfbMs} ms.`,
      why_it_matters:
        "High Time to First Byte delays Largest Contentful Paint (LCP) and hurts user experience.",
      how_to_fix:
        "Enable server-side page caching, optimize database queries, and serve static assets through a CDN.",
      expected_benefit: "Faster initial page load and improved Core Web Vitals.",
    });
  }

  const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));
  technicalScore = clamp(technicalScore);
  onpageScore = clamp(onpageScore);
  mobileScore = clamp(mobileScore);
  contentScore = clamp(contentScore);
  structuredDataScore = clamp(structuredDataScore);

  const overallScore = clamp(
    technicalScore * 0.25 +
      onpageScore * 0.25 +
      performanceScore * 0.2 +
      mobileScore * 0.15 +
      contentScore * 0.1 +
      structuredDataScore * 0.05
  );

  return {
    url: finalUrl,
    overallScore,
    technicalScore,
    onpageScore,
    performanceScore,
    mobileScore,
    contentScore,
    structuredDataScore,
    summary: {
      title,
      metaDescription,
      h1Count,
      h1Text,
      h2Count,
      h3Count,
      wordCount,
      totalImages: imgs.length,
      imagesMissingAlt,
      internalLinksCount: internalUrls.size,
      externalLinksCount,
      brokenLinksCount,
      hasCanonical,
      canonicalUrl,
      hasViewport,
      hasRobotsTxt: robotsOk,
      hasSitemapXml: sitemapOk,
      hasStructuredData,
      isHttps,
      isNoindex,
      ttfbMs,
      htmlSizeKb,
      redirected,
      finalUrl,
      statusCode: res.status,
      duplicateTitlesCount,
      duplicateDescriptionsCount,
    },
    issues,
  };
}
