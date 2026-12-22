// saved searches, like Kibana's Save / Open. Kept by the links service
// next to the UI (links/searches.go in this repo), shared by
// everyone. A search is a name and a query, stored as "/?q=<query>"; opening
// it runs the query in the panel with the panel's current time range.

export type SavedSearch = { id: string; name: string; url: string; by?: string; updated: string };

const BASE = "/searches";

/** The query of a saved search's url ("" if it has none). */
export function searchExpr(url: string): string {
    try {
        return new URLSearchParams(url.replace(/^\/\?/, "")).get("q") || "";
    } catch {
        return "";
    }
}

export const searchUrl = (expr: string) => `/?${new URLSearchParams({ q: expr }).toString()}`;

/** Saved searches whose name or query contains `text` (any case). */
export function matchSearches(list: SavedSearch[], text: string): SavedSearch[] {
    const t = text.trim().toLowerCase();
    if (!t) return list;
    return list.filter((s) => s.name.toLowerCase().includes(t) || searchExpr(s.url).toLowerCase().includes(t));
}

/** The saved search the query is (same query, ignoring surrounding spaces), if any. */
export function currentSearch(list: SavedSearch[], expr: string, preferName?: string): SavedSearch | undefined {
    const e = (expr || "").trim();
    const same = list.filter((s) => searchExpr(s.url).trim() === e);
    return same.find((s) => s.name === preferName) || same[0];
}

async function ok(res: Response): Promise<Response> {
    if (!res.ok) throw new Error((await res.text()).trim() || `HTTP ${res.status}`);
    return res;
}

export async function listSearches(f: typeof fetch = fetch): Promise<SavedSearch[]> {
    const res = await ok(await f(BASE, { headers: { Accept: "application/json" } }));
    if (!(res.headers.get("content-type") || "").includes("json")) throw new Error("saved searches aren't available here");
    const list = await res.json();
    return Array.isArray(list) ? list : [];
}

export async function saveSearch(name: string, expr: string, f: typeof fetch = fetch): Promise<SavedSearch> {
    const res = await ok(await f(BASE, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), url: searchUrl(expr) }),
    }));
    return res.json();
}

export async function deleteSearch(id: string, f: typeof fetch = fetch): Promise<void> {
    await ok(await f(`${BASE}/${encodeURIComponent(id)}`, { method: "DELETE" }));
}
