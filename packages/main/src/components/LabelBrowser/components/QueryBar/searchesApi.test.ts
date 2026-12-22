import { describe, expect, it } from "vitest";
import { currentSearch, matchSearches, searchExpr, searchUrl, type SavedSearch } from "./searchesApi";

const s = (name: string, expr: string): SavedSearch => ({ id: name, name, url: searchUrl(expr), updated: "" });

describe("saved searches", () => {
    it("round-trips the query through the url", () => {
        const q = '{app="checkout"} |~ "(?i)a&b=c" | json | level="error"';
        expect(searchUrl(q).startsWith("/?q=")).toBe(true);
        expect(searchExpr(searchUrl(q))).toBe(q);
        expect(searchExpr("/?x=1")).toBe("");
    });
    it("filters by name or query", () => {
        const list = [s("Checkout errors", '{app="checkout"}'), s("shop", '{app="shop"} |= "timeout"')];
        expect(matchSearches(list, "").length).toBe(2);
        expect(matchSearches(list, "CHECKOUT").map((x) => x.name)).toEqual(["Checkout errors"]);
        expect(matchSearches(list, "timeout").map((x) => x.name)).toEqual(["shop"]);
    });
    it("finds the search the query is", () => {
        const list = [s("a", '{app="x"}'), s("b", '{app="x"}'), s("c", '{app="y"}')];
        expect(currentSearch(list, ' {app="x"} ')?.name).toBe("a");
        expect(currentSearch(list, '{app="x"}', "b")?.name).toBe("b");
        expect(currentSearch(list, '{app="z"}')).toBeUndefined();
    });
});
