// qryn's Loki label API, for the quick filters and "+ Add filter". Values
// and labels are those seen in the panel's time range (like Kibana's
// suggestions), or the last 24h when no range is given.

import { ALL_STREAMS } from "./filterExpr";

export type Range = { from: number; to: number }; // ms

function rangeParams(range?: Range): URLSearchParams {
    const ok = range && Number.isFinite(range.from) && Number.isFinite(range.to) && range.to > range.from;
    const to = ok ? range!.to : Date.now();
    const from = ok ? range!.from : to - 24 * 3600 * 1000;
    return new URLSearchParams({ start: String(Math.floor(from) * 1e6), end: String(Math.ceil(to) * 1e6) });
}

// Values of `label` that have lines in the range (scoped by the other filters).
// qryn's /label/<n>/values keeps its index per day and ignores the range, so
// this counts lines per value instead (fast in qryn, also for 24h+), and falls
// back to the label values API if that fails.
export async function fetchValues(url: string, label: string, scope: string | null, range?: Range): Promise<string[]> {
    const base = (url || "").replace(/\/$/, "");
    const params = rangeParams(range);
    const startNs = Number(params.get("start")), endNs = Number(params.get("end"));
    const secs = Math.max(1, Math.round((endNs - startNs) / 1e9));
    try {
        const q = `sum by (${label}) (count_over_time(${scope || ALL_STREAMS} [${secs}s]))`;
        const r = await fetch(`${base}/loki/api/v1/query?${new URLSearchParams({ query: q, time: String(endNs) })}`);
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const body = await r.json();
        const result: any[] = body?.data?.result || [];
        return valuesFromCounts(result, label);
    } catch {
        if (scope) params.set("query", scope);
        const r = await fetch(`${base}/loki/api/v1/label/${encodeURIComponent(label)}/values?${params}`);
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const body = await r.json();
        return ((body && body.data) || []).slice().sort();
    }
}

// label values of a `sum by (label)` result that have lines, A-Z
export function valuesFromCounts(result: { metric?: Record<string, string>; value?: [number, string] }[], label: string): string[] {
    const vs = result
        .filter((x) => Number(x.value?.[1]) > 0)
        .map((x) => x.metric?.[label])
        .filter((v): v is string => !!v);
    return [...new Set(vs)].sort();
}

export async function fetchLabels(url: string, range?: Range): Promise<string[]> {
    const params = rangeParams(range);
    const r = await fetch(`${(url || "").replace(/\/$/, "")}/loki/api/v1/labels?${params}`);
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const body = await r.json();
    return (body && body.data) || [];
}
