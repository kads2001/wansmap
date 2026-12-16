import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

export interface ReportSummaryPayload {
  websiteName: string;
  websiteUrl: string;
  domain: string;
  visitors: number;
  uniqueVisitors: number;
  organicVisitors: number;
  pageviews: number;
  leads: number;
  conversionRate: number;
  topPages: Array<{ path: string; views: number }>;
  trafficSources: Array<{ source: string; count: number }>;
  searchConsole: { clicks: number; impressions: number; avgPosition: number };
  seoScore: number | null;
  pagespeedMobile: {
    score: number | null;
    lcpMs: number | null;
    cls: number | null;
  } | null;
  keywords: Array<{ keyword: string; target_url: string | null }>;
  completedTasks: string[];
  pendingImprovements: string[];
  nextMonthRecommendations: string[];
}

export function exportReportPdf(
  title: string,
  dateFrom: string,
  dateTo: string,
  summary: ReportSummaryPayload
) {
  const doc = new jsPDF();

  // KADS Digital Dark Navy Header Banner
  doc.setFillColor(11, 22, 44);
  doc.rect(0, 0, 210, 32, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(18);
  doc.text("KADS DIGITAL SOLUTIONS", 14, 15);
  doc.setFontSize(10);
  doc.setTextColor(148, 163, 184);
  doc.text("Website Analytics & SEO Performance Report", 14, 23);

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(13);
  doc.text(title, 14, 43);
  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `Website: ${summary.websiteUrl}  |  Period: ${dateFrom} to ${dateTo}`,
    14,
    50
  );

  autoTable(doc, {
    startY: 56,
    head: [["Metric", "Value", "Metric", "Value"]],
    body: [
      [
        "Total Visitors",
        String(summary.visitors),
        "Unique Visitors",
        String(summary.uniqueVisitors),
      ],
      [
        "Organic Visitors",
        String(summary.organicVisitors),
        "Page Views",
        String(summary.pageviews),
      ],
      [
        "Leads Generated",
        String(summary.leads),
        "Conversion Rate",
        `${summary.conversionRate}%`,
      ],
      [
        "Overall SEO Score",
        summary.seoScore !== null ? `${summary.seoScore}/100` : "Not audited",
        "Mobile PageSpeed",
        summary.pagespeedMobile?.score !== null &&
        summary.pagespeedMobile?.score !== undefined
          ? `${summary.pagespeedMobile.score}/100`
          : "Not run",
      ],
      [
        "GSC Clicks",
        String(summary.searchConsole.clicks),
        "GSC Impressions",
        String(summary.searchConsole.impressions),
      ],
    ],
    headStyles: { fillColor: [11, 22, 44] },
    styles: { fontSize: 9 },
  });

  const afterKpiY =
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable
      ?.finalY || 110;

  if (summary.topPages.length > 0) {
    autoTable(doc, {
      startY: afterKpiY + 8,
      head: [["Top Performing Pages", "Page Views"]],
      body: summary.topPages.map((p) => [p.path, String(p.views)]),
      headStyles: { fillColor: [30, 58, 138] },
      styles: { fontSize: 8.5 },
    });
  }

  const afterPagesY =
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable
      ?.finalY || afterKpiY + 20;

  autoTable(doc, {
    startY: afterPagesY + 8,
    head: [["Next Month Recommendations"]],
    body: (summary.nextMonthRecommendations.length > 0
      ? summary.nextMonthRecommendations
      : ["No pending recommendations."]
    ).map((r) => [r]),
    headStyles: { fillColor: [11, 22, 44] },
    styles: { fontSize: 8.5 },
  });

  doc.save(
    `kads-report-${summary.domain}-${dateFrom}-to-${dateTo}.pdf`
  );
}

export function exportCsv(filename: string, rows: Array<Record<string, unknown>>) {
  if (rows.length === 0) return;
  const headers = Object.keys(rows[0]);
  const escape = (val: unknown) => {
    const str = String(val ?? "");
    return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
  };
  const csv = [
    headers.join(","),
    ...rows.map((r) => headers.map((h) => escape(r[h])).join(",")),
  ].join("\n");

  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
