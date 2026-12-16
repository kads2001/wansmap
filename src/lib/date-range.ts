export interface DateRangeResult {
  preset: string;
  fromIso: string;
  toIso: string;
  fromDate: string;
  toDate: string;
}

export function resolveDateRange(
  preset: string | null,
  customFrom?: string | null,
  customTo?: string | null
): DateRangeResult {
  const now = new Date();
  const endOfToday = new Date(now);
  endOfToday.setUTCHours(23, 59, 59, 999);

  let start = new Date(now);
  let end = endOfToday;
  const p = preset || "30d";

  if (p === "today") {
    start.setUTCHours(0, 0, 0, 0);
  } else if (p === "yesterday") {
    start.setUTCDate(start.getUTCDate() - 1);
    start.setUTCHours(0, 0, 0, 0);
    end = new Date(start);
    end.setUTCHours(23, 59, 59, 999);
  } else if (p === "7d") {
    start.setUTCDate(start.getUTCDate() - 6);
    start.setUTCHours(0, 0, 0, 0);
  } else if (p === "90d") {
    start.setUTCDate(start.getUTCDate() - 89);
    start.setUTCHours(0, 0, 0, 0);
  } else if (p === "custom" && customFrom && customTo) {
    const f = new Date(customFrom);
    const t = new Date(customTo);
    if (!Number.isNaN(f.getTime()) && !Number.isNaN(t.getTime())) {
      f.setUTCHours(0, 0, 0, 0);
      t.setUTCHours(23, 59, 59, 999);
      start = f;
      end = t;
    }
  } else {
    // default 30d
    start.setUTCDate(start.getUTCDate() - 29);
    start.setUTCHours(0, 0, 0, 0);
  }

  return {
    preset: p,
    fromIso: start.toISOString(),
    toIso: end.toISOString(),
    fromDate: start.toISOString().slice(0, 10),
    toDate: end.toISOString().slice(0, 10),
  };
}
