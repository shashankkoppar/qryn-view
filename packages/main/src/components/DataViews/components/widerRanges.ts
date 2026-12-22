// what to suggest when a logs query finds nothing (used by NoResults.tsx): the
// same query counted over wider relative ranges, like "Last 1 hour · 1 line".
export const WIDER_RANGES: { label: string; ms: number }[] = [
    { label: "Last 1 hour", ms: 3600e3 },
    { label: "Last 6 hours", ms: 6 * 3600e3 },
    { label: "Last 24 hours", ms: 24 * 3600e3 },
    { label: "Last 7 Days", ms: 7 * 24 * 3600e3 },
];

/** The relative ranges wider than the current one (ms). */
export function widerRanges(currentMs: number) {
    return WIDER_RANGES.filter((r) => r.ms > currentMs * 1.01);
}

/** `sum(count_over_time(<expr> [<secs>s]))` */
export function countQuery(expr: string, ms: number): string {
    return `sum(count_over_time(${(expr || "").trim()} [${Math.round(ms / 1000)}s]))`;
}

export const lines = (n: number) => `${n.toLocaleString("en-US")} ${n === 1 ? "line" : "lines"}`;
