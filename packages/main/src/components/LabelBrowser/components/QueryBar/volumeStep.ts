// Logs Volume bucket size, like Kibana's histogram "Auto" interval: a
// round step giving about TARGET_BARS bars over the range. Upstream derived it
// from the panel width and a stale range, so e.g. after picking "Last 7 days"
// it kept 10s buckets (60k invisible bars) and after a zoom out 1s buckets.
const STEPS = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200, 10800, 21600, 43200, 86400, 172800, 604800];
export const TARGET_BARS = 60;

/** Bucket size in seconds for a range of `spanMs`. */
export function volumeStep(spanMs: number, bars = TARGET_BARS): number {
    const want = Math.max(1, spanMs / 1000 / bars);
    return STEPS.find((s) => s >= want) ?? Math.ceil(want / 86400) * 86400;
}
