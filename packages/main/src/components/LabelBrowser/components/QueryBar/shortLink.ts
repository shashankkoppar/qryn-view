import { ALL_STREAMS, buildSelector } from "./filterExpr";

// (No store imports here: boot.ts loads this before the app and its store.)

// short share links. The app keeps its whole state in the URL hash
// (#/search/#...&left=[panel JSON]...), which makes links ~2 KB. A short link
// carries only what's needed:
//
//   https://logs.example.com/?q=<query>&from=<unix s>&to=<unix s>[&limit=N][&dir=fwd]
//
// and is expanded into the full hash on load, before the store reads the URL
// (see shortLinkInit.ts). It's also in the query string, not the hash, so it
// survives an auth proxy's login redirect (browsers never send the hash).
//
// Share saves that link with the links service next to the UI (links/ in
// this repo) and copies the short /goto/<id> link it returns, like
// Kibana. Without the service (e.g. locally) it copies the ?q= link instead.

/** "View surrounding logs": the anchor line (ms timestamp + textKey of the line). */
export type LogContext = { ts: number; key: string };

export type ShortLinkQuery = {
    expr: string;
    startNs: number;
    endNs: number;
    limit?: number;
    direction?: string;
    context?: LogContext;
};

const DEFAULT_LIMIT = 100;
/** the logs datasource of the default panel (store/createInitialState.ts) */
export const LOGS_DATASOURCE_ID = "cHI2SqPzH_kxYRXj";

/** Short link to a query and time range (whole seconds, rounded outwards). */
export function buildShortLink(origin: string, q: ShortLinkQuery): string {
    const p = new URLSearchParams();
    p.set("q", q.expr);
    p.set("from", String(Math.floor(q.startNs / 1e9)));
    p.set("to", String(Math.ceil(q.endNs / 1e9)));
    if (q.limit && q.limit !== DEFAULT_LIMIT) p.set("limit", String(q.limit));
    if (q.direction === "forward") p.set("dir", "fwd");
    if (q.context) {
        p.set("ctx", String(q.context.ts));
        p.set("ctxk", q.context.key);
    }
    return `${origin}/?${p.toString()}`;
}

/** Parse a short link's query string; null if it isn't one. */
export function parseShortLink(search: string): ShortLinkQuery | null {
    const p = new URLSearchParams(search);
    const expr = (p.get("q") || "").trim();
    const from = Number(p.get("from"));
    const to = Number(p.get("to"));
    if (!expr || !(from > 0) || !(to > from)) return null;
    const limit = Number(p.get("limit"));
    const ctx = Number(p.get("ctx"));
    const key = p.get("ctxk") || "";
    return {
        expr,
        startNs: from * 1e9,
        endNs: to * 1e9,
        limit: limit > 0 ? limit : DEFAULT_LIMIT,
        direction: p.get("dir") === "fwd" ? "forward" : "backwards",
        ...(ctx > 0 && /^[0-9a-f]{8}$/.test(key) ? { context: { ts: ctx, key } } : {}),
    };
}

/** The app's full hash for a short link query: one logs panel that runs on load. */
export function expandShortLink(q: ShortLinkQuery, panelId: string): string {
    const iso = (ns: number) => new Date(ns / 1e6).toISOString();
    const panel = {
        id: panelId,
        idRef: "L-A",
        lastIdx: 1,
        panel: "left",
        queryType: "range",
        dataSourceType: "logs",
        dataSourceId: LOGS_DATASOURCE_ID,
        dataSourceURL: "",
        limit: q.limit || DEFAULT_LIMIT,
        step: 5,
        tableView: false,
        chartView: false,
        isShowTs: true,
        isBuilder: false,
        hasStats: false,
        statsData: {},
        browserOpen: false,
        isLogsVolume: true, // histogram on by default, like Kibana
        expr: q.expr,
        labels: [],
        values: [],
        direction: q.direction || "backwards",
        loading: false,
        open: true,
        start: iso(q.startNs),
        time: "",
        stop: iso(q.endNs),
        label: "",
        // keep this exact range (QueryItemContainer), not "Last 5 minutes"
        fixedRange: true,
        // "View surrounding logs" (LogsView shows the lines around this one)
        ...(q.context ? { context: q.context } : {}),
        pickerOpen: false,
    };
    const p = new URLSearchParams();
    p.set("step", "5");
    p.set("time", "");
    p.set("start", String(q.startNs));
    p.set("stop", String(q.endNs));
    p.set("isSubmit", "true");
    p.set("isSplit", "false");
    p.set("isEmbed", "false");
    p.set("left", JSON.stringify([panel]));
    return `#/search/#${p.toString()}`;
}

/** Save a ?q= link with the links service; returns its /goto/<id> link, or the link itself if that fails. */
export async function saveShortLink(link: string, post: typeof fetch = fetch): Promise<string> {
    try {
        const u = new URL(link);
        const res = await post(`${u.origin}/goto`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ url: u.pathname + u.search }),
        });
        if (!res.ok) return link;
        const { path } = await res.json();
        return typeof path === "string" && /^\/goto\/[0-9a-f]+$/.test(path) ? u.origin + path : link;
    } catch {
        return link;
    }
}

/** Short, stable key of a log line, to find the anchor row again. */
export function textKey(text: string): string {
    let h = 0x811c9dc5; // FNV-1a, 32-bit
    for (let i = 0; i < text.length; i++) {
        h ^= text.charCodeAt(i);
        h = Math.imul(h, 0x01000193);
    }
    return (h >>> 0).toString(16).padStart(8, "0");
}

/** How far around the line "View surrounding logs" looks (the tab's time range). */
export const CONTEXT_WINDOW_MS = 60 * 60 * 1000;
const CONTEXT_LABELS = ["cluster", "namespace", "container"];

/**
 * Link to the lines around a log line, like Kibana's "View surrounding documents":
 * same cluster / namespace / container, no search text, a 1h window either side.
 */
export function buildContextLink(origin: string, tags: Record<string, string>, text: string, tsMs: number): string {
    const ms = CONTEXT_LABELS.filter((l) => tags?.[l]).map((l) => ({ name: l, op: "=", value: String(tags[l]) }));
    return buildShortLink(origin, {
        expr: ms.length ? buildSelector(ms) : ALL_STREAMS,
        startNs: (tsMs - CONTEXT_WINDOW_MS) * 1e6,
        endNs: (tsMs + CONTEXT_WINDOW_MS) * 1e6,
        context: { ts: tsMs, key: textKey(text) },
    });
}

/**
 * "View single document", like Kibana's: a page with one log line. The
 * line is found again by its time (ms, to the microsecond) and textKey, within
 * its stream (cluster / namespace / container):
 *
 *   /?doc=<ms timestamp>&dk=<textKey>&q=<selector>
 *
 * In the query string, so it survives the login redirect and can be shared.
 */
export type DocLink = { expr: string; ts: number; key: string };

export function buildDocLink(origin: string, tags: Record<string, string>, text: string, tsMs: number): string {
    const ms = CONTEXT_LABELS.filter((l) => tags?.[l]).map((l) => ({ name: l, op: "=", value: String(tags[l]) }));
    const p = new URLSearchParams();
    p.set("doc", String(tsMs));
    p.set("dk", textKey(text));
    p.set("q", ms.length ? buildSelector(ms) : ALL_STREAMS);
    return `${origin}/?${p.toString()}`;
}

/** Parse a single-document link's query string; null if it isn't one. */
export function parseDocLink(search: string): DocLink | null {
    const p = new URLSearchParams(search);
    const ts = Number(p.get("doc"));
    const key = p.get("dk") || "";
    const expr = (p.get("q") || "").trim();
    if (!(ts > 0) || !/^[0-9a-f]{8}$/.test(key) || !expr.startsWith("{")) return null;
    return { expr, ts, key };
}
