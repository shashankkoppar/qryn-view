// what "Inspect" shows about the last run of a logs query: the requests
// the browser made for it (lines and histogram), read from the Resource Timing
// API, so nothing in the request code has to record them.

export type RequestStat = {
    kind: "lines" | "histogram";
    url: string;
    query: string;
    start?: number; // ms
    end?: number; // ms
    limit?: number;
    durationMs: number;
    bytes?: number; // transferred (compressed) size, when the browser reports it
};

const RANGE_PATH = "/loki/api/v1/query_range";

/** Bigger buffer so a busy page keeps the latest requests (once, in the browser). */
export function keepRequestTimings() {
    const p: any = typeof performance !== "undefined" ? performance : null;
    if (!p?.setResourceTimingBufferSize || p.__qvTimings) return;
    p.__qvTimings = true;
    p.setResourceTimingBufferSize(2000);
    p.addEventListener?.("resourcetimingbufferfull", () => p.clearResourceTimings());
}

const nsToMs = (v: string | null) => {
    const n = Number(v);
    return n > 0 ? (n > 1e15 ? n / 1e6 : n > 1e12 ? n : n * 1000) : undefined;
};

/** Parse one resource entry; null unless it's a query_range request. */
export function toStat(name: string, durationMs: number, bytes?: number): RequestStat | null {
    let u: URL;
    try { u = new URL(name, "http://x"); } catch { return null; }
    if (!u.pathname.endsWith(RANGE_PATH)) return null;
    const query = u.searchParams.get("query") || "";
    const limit = Number(u.searchParams.get("limit"));
    return {
        kind: /^\s*sum by \(log_level\) \(count_over_time\(/.test(query) ? "histogram" : "lines",
        url: name,
        query,
        start: nsToMs(u.searchParams.get("start")),
        end: nsToMs(u.searchParams.get("end")),
        limit: limit > 0 ? limit : undefined,
        durationMs: Math.round(durationMs),
        bytes: bytes && bytes > 0 ? bytes : undefined,
    };
}

/** The latest lines request for `expr` and the histogram request of that run. */
export function latestRun(entries: { name: string; duration: number; transferSize?: number }[], expr: string): { lines?: RequestStat; histogram?: RequestStat } {
    const e = (expr || "").trim();
    const stats = entries.map((x) => toStat(x.name, x.duration, x.transferSize)).filter(Boolean) as RequestStat[];
    let lines: RequestStat | undefined, histogram: RequestStat | undefined;
    for (let i = stats.length - 1; i >= 0; i--) {
        const s = stats[i];
        if (!lines && s.kind === "lines" && s.query.trim() === e) lines = s;
        if (!histogram && s.kind === "histogram" && s.query.includes(`(${e} [`)) histogram = s;
        if (lines && histogram) break;
    }
    return { lines, histogram };
}

export function formatBytes(n?: number): string {
    if (!n) return "—";
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
    return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

/** A curl command for the request (against the page's origin, which proxies qryn). */
export function asCurl(url: string, origin: string): string {
    const full = new URL(url, origin).toString();
    return `curl -sG '${full.replace(/'/g, "'\\''")}'`;
}
