// endless scrolling for the logs view, like Kibana Discover. When the
// user reaches the end of the rows, fetch the next page with the same query
// and limit and append it: older lines for backward queries, newer for forward.
// Paging stays inside the query's time range.
//
// qryn compares start/end at whole seconds (start inclusive, end exclusive),
// so a page re-reads the boundary second and rows already shown are dropped.
// If a page adds nothing, that second has more lines than `limit`: the whole
// second is fetched at once (boundarySecond, up to MAX_LIMIT lines) and the
// next page starts past it, so nothing is skipped and scrolling can't get stuck.
import axios from "axios";
import store from "@ui/store/store";
import { mapStreams } from "@ui/store/actions/helpers/parseResponse";
import getTimeParams from "@ui/store/actions/helpers/getTimeParams";
import { textKey } from "@ui/main/components/LabelBrowser/components/QueryBar/shortLink";

const NS_PER_SEC = 1_000_000_000;
/** qryn's / the UI's maximum query limit. */
export const MAX_LIMIT = 20000;

export type LogMessage = { timestamp: number; text: string; tags?: Record<string, string>; id?: string; [k: string]: any };
export type TimeRange = { startNs: number; endNs: number };

export const isForward = (direction: string | undefined) => direction === "forward";

/** The query's time range (ns), as used by the last run of this panel query. */
export function queryRange(id: string, panel: string): TimeRange | null {
    try {
        const { parsedTime } = getTimeParams("logs", id, panel);
        const p = new URLSearchParams(String(parsedTime).replace(/^&/, ""));
        const startNs = Number(p.get("start"));
        const endNs = Number(p.get("end"));
        return startNs > 0 && endNs > startNs ? { startNs, endNs } : null;
    } catch {
        return null;
    }
}

/**
 * Bounds of the next page, or null when the time range is used up.
 * `stuck`: the previous page added no rows, so step past the boundary second.
 */
export function nextPageBounds(
    messages: LogMessage[],
    direction: string | undefined,
    range: TimeRange,
    stuck = false
): TimeRange | null {
    const sec = edgeSecond(messages, direction);
    if (sec === null) return null;
    if (isForward(direction)) {
        const startNs = (sec + (stuck ? 1 : 0)) * NS_PER_SEC;
        return startNs < range.endNs ? { startNs, endNs: range.endNs } : null;
    }
    const endNs = (sec + (stuck ? 0 : 1)) * NS_PER_SEC;
    return endNs > range.startNs ? { startNs: range.startNs, endNs } : null;
}

/** The second at the paging edge: oldest shown (backward) or newest shown (forward). */
function edgeSecond(messages: LogMessage[], direction: string | undefined): number | null {
    if (!messages.length) return null;
    const fwd = isForward(direction);
    let edge = messages[0].timestamp; // ms; a loop, not Math.min(...), for large pages
    for (const m of messages) edge = fwd ? Math.max(edge, m.timestamp) : Math.min(edge, m.timestamp);
    return Math.floor(edge / 1000);
}

/** The whole edge second, clipped to the time range: for a second with more lines than `limit`. */
export function boundarySecond(messages: LogMessage[], direction: string | undefined, range: TimeRange): TimeRange | null {
    const sec = edgeSecond(messages, direction);
    if (sec === null) return null;
    const startNs = Math.max(sec * NS_PER_SEC, range.startNs);
    const endNs = Math.min((sec + 1) * NS_PER_SEC, range.endNs);
    return endNs > startNs ? { startNs, endNs } : null;
}

// qryn doesn't always return a stream's labels in the same order: sort them.
const labelsKey = (tags: Record<string, string> = {}) =>
    Object.keys(tags)
        .sort()
        .map((k) => `${k}=${tags[k]}`)
        .join(",");
const rowKey = (m: LogMessage) => `${m.timestamp}|${m.text}|${labelsKey(m.tags)}`;

/** Rows of `page` that aren't in `shown` yet. */
export function newRows(shown: LogMessage[], page: LogMessage[]): LogMessage[] {
    const seen = new Set(shown.map(rowKey));
    const out: LogMessage[] = [];
    for (const m of page) {
        const k = rowKey(m);
        if (!seen.has(k)) {
            seen.add(k);
            out.push(m);
        }
    }
    return out;
}

/** Fetch one page through the panel's datasource (same URL, headers and auth as getData). */
/** Headers and basic auth of a datasource, as the app sends them. */
export function dsAuth(ds: any): { headers: Record<string, string>; auth?: { username: string; password: string } } {
    const headers: Record<string, string> = {};
    for (const h of ds?.headers || []) if (h?.header) headers[String(h.header)] = h.value;
    let auth: { username: string; password: string } | undefined;
    if (ds?.auth?.basicAuth?.value) {
        const f = ds.auth?.fields?.basicAuth || [];
        auth = {
            username: f.find((x: any) => x.name === "user")?.value || "",
            password: f.find((x: any) => x.name === "password")?.value || "",
        };
    }
    return { headers, auth };
}

const plainAxios = axios.create();

/** A LogQL instant (metric) query at `timeNs`; the vector result. */
export async function instantQuery(dataSourceId: string, query: string, timeNs: number, timeoutMs?: number): Promise<{ metric: Record<string, string>; value: [number, string] }[]> {
    const ds = store.getState().dataSources?.find((d: any) => d.id === dataSourceId);
    if (!ds?.url) throw new Error("datasource not found");
    const { headers, auth } = dsAuth(ds);
    // own client: the app's global axios interceptor turns errors and timeouts
    // into empty answers, which would look like "no lines"
    const res = await plainAxios.get(`${ds.url}/loki/api/v1/query`, {
        params: { query, time: timeNs },
        headers: Object.keys(headers).length ? headers : undefined,
        auth,
        timeout: timeoutMs,
    });
    const data = res?.data?.data;
    return data?.resultType === "vector" ? data.result || [] : [];
}

export async function fetchPage(opts: {
    dataSourceId: string;
    expr: string;
    limit: number;
    direction: string | undefined;
    bounds: TimeRange;
}): Promise<LogMessage[]> {
    const ds = store.getState().dataSources?.find((d: any) => d.id === opts.dataSourceId);
    if (!ds?.url) throw new Error("datasource not found");

    const { headers, auth } = dsAuth(ds);

    const res = await axios.get(`${ds.url}/loki/api/v1/query_range`, {
        params: {
            query: opts.expr,
            limit: opts.limit,
            start: opts.bounds.startNs,
            end: opts.bounds.endNs,
            direction: isForward(opts.direction) ? "forward" : "backward",
        },
        headers: Object.keys(headers).length ? headers : undefined,
        auth,
    });
    const result = res?.data?.data;
    if (result?.resultType !== "streams") return [];
    return mapStreams(result.result || [], isForward(opts.direction) ? "forward" : "backwards") as LogMessage[];
}

export type PageQuery = { dataSourceId: string; expr: string; limit: number; direction: string; range: TimeRange };

/**
 * The next page in `q.direction` from the edge of `rows`: the rows it adds,
 * whether it was the last one, and the new `stuck` state. A page that adds
 * nothing means the edge second has more lines than the limit: that whole
 * second is fetched (MAX_LIMIT) and the next page starts past it.
 */
export async function fetchNext(
    rows: LogMessage[],
    q: PageQuery,
    stuck: boolean
): Promise<{ add: LogMessage[]; last: boolean; stuck: boolean }> {
    const bounds = nextPageBounds(rows, q.direction, q.range, stuck);
    if (!bounds) return { add: [], last: true, stuck: false };
    const base = { dataSourceId: q.dataSourceId, expr: q.expr, direction: q.direction };
    const page = await fetchPage({ ...base, limit: q.limit, bounds });
    const add = newRows(rows, page);
    const last = page.length < q.limit;
    if (!add.length && !last && !stuck) {
        const sec = boundarySecond(rows, q.direction, q.range);
        const whole = sec ? await fetchPage({ ...base, limit: MAX_LIMIT, bounds: sec }) : [];
        return { add: newRows(rows, whole), last: false, stuck: true };
    }
    return { add, last, stuck: false };
}

/** Newest first. */
export const byTimeDesc = (a: LogMessage, b: LogMessage) => b.timestamp - a.timestamp;

/**
 * "View surrounding logs" (like Kibana's surrounding documents): up to `n`
 * lines before and after the anchor (ms), plus every line of the anchor's own
 * second (qryn works in whole seconds, so that second is fetched whole).
 * Newest first. `olderDone` / `newerDone`: nothing more on that side in the range.
 */
export async function fetchAround(
    q: { dataSourceId: string; expr: string; range: TimeRange },
    anchorMs: number,
    n: number
): Promise<{ rows: LogMessage[]; olderDone: boolean; newerDone: boolean }> {
    const sec = Math.floor(anchorMs / 1000);
    const from = Math.max(sec * NS_PER_SEC, q.range.startNs);
    const to = Math.min((sec + 1) * NS_PER_SEC, q.range.endNs);
    const base = { dataSourceId: q.dataSourceId, expr: q.expr };
    const none = Promise.resolve([] as LogMessage[]);
    const [mid, before, after] = await Promise.all([
        to > from ? fetchPage({ ...base, direction: "backwards", limit: MAX_LIMIT, bounds: { startNs: from, endNs: to } }) : none,
        from > q.range.startNs ? fetchPage({ ...base, direction: "backwards", limit: n, bounds: { startNs: q.range.startNs, endNs: from } }) : none,
        to < q.range.endNs ? fetchPage({ ...base, direction: "forward", limit: n, bounds: { startNs: to, endNs: q.range.endNs } }) : none,
    ]);
    return {
        rows: newRows([], [...after, ...mid, ...before]).sort(byTimeDesc),
        olderDone: before.length < n,
        newerDone: after.length < n,
    };
}

/** Is `m` the anchor line (same time, to the microsecond, and same text)? */
export const isAnchor = (m: LogMessage, anchor: { ts: number; key: string }) =>
    Math.abs(Number(m.timestamp) - anchor.ts) < 0.002 && textKey(m.text) === anchor.key;
