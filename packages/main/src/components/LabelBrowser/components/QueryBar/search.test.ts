// tests for the search box and the Share link (run during the image build)
import { describe, it, expect } from "vitest";
import { getSearch, setSearch } from "./filterExpr";
import { buildShortLink, parseShortLink, expandShortLink, saveShortLink, buildContextLink, textKey, CONTEXT_WINDOW_MS, buildDocLink, parseDocLink } from "./shortLink";

describe("setSearch / getSearch", () => {
    it("adds a case-insensitive line filter right after the selector", () => {
        expect(setSearch('{cluster="a"} | json', "b0ad6f2dba77fc43d42e4bc3f56768c9")).toBe(
            '{cluster="a"} |~ "(?i)b0ad6f2dba77fc43d42e4bc3f56768c9" | json'
        );
    });

    it("uses all clusters when the query is empty", () => {
        expect(setSearch("", "abc")).toBe('{cluster=~".+"} |~ "(?i)abc"');
    });

    it("drops quotes around the text, as in Kibana", () => {
        expect(getSearch(setSearch('{cluster="a"}', '"abc"'))).toBe("abc");
    });

    it("matches the text literally (regex characters escaped) and round-trips", () => {
        const q = setSearch('{cluster="a"}', 'GET /api?id=1 (x) "q" a\\b');
        expect(q).toBe('{cluster="a"} |~ "(?i)GET /api\\\\?id=1 \\\\(x\\\\) \\"q\\" a\\\\\\\\b"');
        expect(getSearch(q)).toBe('GET /api?id=1 (x) "q" a\\b');
    });

    it("replaces an earlier search and keeps the rest of the pipeline", () => {
        const q = setSearch(setSearch('{cluster="a"} | json | level="error"', "one"), "two");
        expect(q).toBe('{cluster="a"} |~ "(?i)two" | json | level="error"');
    });

    it("an empty text removes the search", () => {
        expect(setSearch('{cluster="a"} |~ "(?i)one" | json', "")).toBe('{cluster="a"} | json');
        expect(getSearch('{cluster="a"} | json')).toBe("");
    });

    it("doesn't treat a user's own line filter as the search", () => {
        expect(getSearch('{cluster="a"} |= "x"')).toBe("");
    });
});

describe("short share links", () => {
    const expr = '{cluster="staging-1"} |~ "(?i)376967badd864228a93046e6bd8fdfcf"';
    const q = { expr, startNs: 1796736303776000000, endNs: 1796736603776000000 };

    it("is short: only the query, whole-second range and non-default options", () => {
        const link = buildShortLink("https://logs.example.com", q);
        expect(link.startsWith("https://logs.example.com/?q=")).toBe(true);
        const p = new URL(link).searchParams;
        expect(p.get("q")).toBe(expr);
        expect(p.get("from")).toBe("1796736303"); // rounded down
        expect(p.get("to")).toBe("1796736604"); // rounded up: nothing on screen is cut off
        expect(p.has("limit")).toBe(false);
        expect(p.has("dir")).toBe(false);
        expect(link.length).toBeLessThan(200);
    });

    it("round-trips limit and direction", () => {
        const link = buildShortLink("https://x", { ...q, limit: 500, direction: "forward" });
        const back = parseShortLink(new URL(link).search);
        expect(back).toEqual({ expr, startNs: 1796736303e9, endNs: 1796736604e9, limit: 500, direction: "forward" });
    });

    it("ignores URLs that aren't short links", () => {
        expect(parseShortLink("")).toBeNull();
        expect(parseShortLink("?q=x")).toBeNull();
        expect(parseShortLink("?q=x&from=10&to=5")).toBeNull();
    });

    it("expands into one logs panel that runs the query over the range on load", () => {
        const hash = expandShortLink(parseShortLink(new URL(buildShortLink("https://x", q)).search)!, "abc");
        expect(hash.startsWith("#/search/#")).toBe(true);
        const p = new URLSearchParams(hash.slice("#/search/#".length));
        expect(p.get("isSubmit")).toBe("true");
        expect(p.get("start")).toBe(String(1796736303e9));
        expect(p.get("stop")).toBe(String(1796736604e9));
        const [panel, ...rest] = JSON.parse(p.get("left")!);
        expect(rest).toHaveLength(0);
        expect(panel).toMatchObject({ id: "abc", dataSourceType: "logs", expr, limit: 100, direction: "backwards", label: "", fixedRange: true });
        expect(panel.start).toBe(new Date(1796736303000).toISOString());
        expect(p.has("theme")).toBe(false);
    });
});

describe("saveShortLink", () => {
    const link = "https://logs.example.com/?q=x&from=1&to=2";
    const reply = (ok: boolean, body: any) => (async () => ({ ok, json: async () => body })) as any;

    it("saves the relative link and returns the /goto link", async () => {
        let sent: any;
        const post = (async (url: string, init: any) => {
            sent = { url, body: JSON.parse(init.body) };
            return { ok: true, json: async () => ({ id: "0123456789abcdef", path: "/goto/0123456789abcdef" }) };
        }) as any;
        expect(await saveShortLink(link, post)).toBe("https://logs.example.com/goto/0123456789abcdef");
        expect(sent).toEqual({ url: "https://logs.example.com/goto", body: { url: "/?q=x&from=1&to=2" } });
    });

    it("falls back to the ?q= link without the service", async () => {
        expect(await saveShortLink(link, reply(false, {}))).toBe(link);
        expect(await saveShortLink(link, (async () => { throw new Error("down"); }) as any)).toBe(link);
        expect(await saveShortLink(link, reply(true, { path: "https://evil/" }))).toBe(link);
    });
});

describe("View surrounding logs links", () => {
    const tags = { cluster: "prod-1", namespace: "shop", container: "api", pod: "api-7d9" };
    const ts = 1796736303776.5;

    it("selects the line's cluster/namespace/container, ±1h around it, and marks the line", () => {
        const link = buildContextLink("https://logs.example.com", tags, "boom", ts);
        const back = parseShortLink(new URL(link).search)!;
        expect(back.expr).toBe('{cluster="prod-1", namespace="shop", container="api"}');
        expect(back.startNs).toBe(Math.floor((ts - CONTEXT_WINDOW_MS) / 1000) * 1e9);
        expect(back.endNs).toBe(Math.ceil((ts + CONTEXT_WINDOW_MS) / 1000) * 1e9);
        expect(back.context).toEqual({ ts, key: textKey("boom") });
    });

    it("falls back to all clusters without labels", () => {
        const back = parseShortLink(new URL(buildContextLink("https://x", {}, "x", ts)).search)!;
        expect(back.expr).toBe('{cluster=~".+"}');
    });

    it("puts the anchor on the expanded panel", () => {
        const back = parseShortLink(new URL(buildContextLink("https://x", tags, "boom", ts)).search)!;
        const p = new URLSearchParams(expandShortLink(back, "abc").slice("#/search/#".length));
        expect(JSON.parse(p.get("left")!)[0].context).toEqual({ ts, key: textKey("boom") });
    });

    it("ignores a malformed anchor", () => {
        expect(parseShortLink("?q=x&from=1&to=5&ctx=3&ctxk=zz")!.context).toBeUndefined();
    });

    it("textKey is a stable 8-hex hash", () => {
        expect(textKey("boom")).toMatch(/^[0-9a-f]{8}$/);
        expect(textKey("boom")).toBe(textKey("boom"));
        expect(textKey("boom")).not.toBe(textKey("boon"));
    });
});

describe("single document links", () => {
    it("round-trips the line's stream, time and key", () => {
        const link = buildDocLink("https://logs.example.com", { cluster: "c", namespace: "n", container: "x", app: "a" }, '{"message":"hi"}', 1797941568081.123);
        const u = new URL(link);
        expect(u.pathname).toBe("/");
        const d = parseDocLink(u.search)!;
        expect(d.expr).toBe('{cluster="c", namespace="n", container="x"}');
        expect(d.ts).toBe(1797941568081.123);
        expect(d.key).toMatch(/^[0-9a-f]{8}$/);
    });
    it("rejects other links", () => {
        expect(parseDocLink("?q=%7Ba%3D%22b%22%7D&from=1&to=2")).toBeNull();
        expect(parseDocLink("?doc=123&dk=zz&q=%7Ba%3D%22b%22%7D")).toBeNull();
    });
});
