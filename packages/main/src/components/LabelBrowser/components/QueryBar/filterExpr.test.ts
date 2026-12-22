// tests for the quick-filter query rewriting (run during the image build)
import { describe, it, expect } from "vitest";
import { reapplyFilter, toggleNegate, editForm, invertFilter, parseSelector, setFilter, getFilter, scopeFor, getFilterValues, setFilterValues, addFilter, listFilters, addLineFilter } from "./filterExpr";

describe("parseSelector", () => {
    it("splits matchers and the pipeline", () => {
        const r = parseSelector('{cluster="a", namespace=~"st.*"} | json |= "x}y"');
        expect(r.matchers).toEqual([
            { name: "cluster", op: "=", value: "a" },
            { name: "namespace", op: "=~", value: "st.*" },
        ]);
        expect(r.rest).toBe(' | json |= "x}y"');
    });
    it("handles quotes and braces inside values", () => {
        expect(parseSelector('{msg="a \\"}\\" b"}').matchers[0].value).toBe('a "}" b');
    });
    it("empty and non-selector input", () => {
        expect(parseSelector("")).toEqual({ matchers: [], rest: "" });
    });
});

describe("setFilter / getFilter", () => {
    it("adds, replaces and removes a filter, keeping the pipeline", () => {
        let q = setFilter("", "cluster", "payments-stg-eu-west1");
        expect(q).toBe('{cluster="payments-stg-eu-west1"}');
        q = setFilter(q + " | json", "container", "payments-proxy");
        expect(q).toBe('{cluster="payments-stg-eu-west1", container="payments-proxy"} | json');
        q = setFilter(q, "namespace", "payments");
        expect(q).toBe('{cluster="payments-stg-eu-west1", namespace="payments", container="payments-proxy"} | json');
        q = setFilter(q, "cluster", "staging-1");
        expect(getFilter(q, "cluster")).toBe("staging-1");
        q = setFilter(q, "container", null);
        expect(q).toBe('{cluster="staging-1", namespace="payments"} | json');
    });
    it("keeps other operators and labels", () => {
        const q = setFilter('{app=~"x.*", log_level!="debug"}', "cluster", "c");
        expect(q).toBe('{cluster="c", log_level!="debug", app=~"x.*"}');
        expect(getFilter(q, "log_level")).toBeNull();
    });
    it("escapes values", () => {
        expect(setFilter("", "container", 'we"ird')).toBe('{container="we\\"ird"}');
    });
});

describe("scopeFor", () => {
    it("uses the other equality filters", () => {
        expect(scopeFor('{cluster="a", namespace="b", container="c"}', "namespace")).toBe('{cluster="a", container="c"}');
        expect(scopeFor('{cluster="a"}', "cluster")).toBeNull();
    });
});

import { setMatcher, addJsonFilter, applyFilterRequest } from "./filterExpr";

describe("setMatcher", () => {
    it("filters in (=) replacing the label and out (!=) adding alongside", () => {
        let q = setMatcher('{cluster="a"} | json', "container", "=", "x");
        expect(q).toBe('{cluster="a", container="x"} | json');
        q = setMatcher(q, "container", "=", "y");
        expect(q).toBe('{cluster="a", container="y"} | json');
        q = setMatcher('{cluster="a"}', "container", "!=", "noisy");
        expect(q).toBe('{cluster="a", container!="noisy"}');
        expect(setMatcher(q, "container", "!=", "noisy")).toBe(q);
    });
});

describe("addJsonFilter", () => {
    it("adds | json once and a field filter", () => {
        let q = addJsonFilter('{cluster="a"}', "kubernetes.pod_name", "=", "p-1");
        expect(q).toBe('{cluster="a"} | json | kubernetes_pod_name="p-1"');
        q = addJsonFilter(q, "origin", "!=", 'x"y');
        expect(q).toBe('{cluster="a"} | json | kubernetes_pod_name="p-1" | origin!="x\\"y"');
        expect(addJsonFilter("", "level", "=", "ERROR")).toBe('{cluster=~".+"} | json | level="ERROR"');
    });
    it("applyFilterRequest dispatches by kind", () => {
        expect(applyFilterRequest('{cluster="a"}', { id: "1", kind: "label", field: "namespace", op: "=", value: "n" })).toBe('{cluster="a", namespace="n"}');
        expect(applyFilterRequest('{cluster="a"}', { id: "1", kind: "json", field: "origin", op: "=", value: "o" })).toBe('{cluster="a"} | json | origin="o"');
    });
});

describe("multi-value filters", () => {
    it("one value is =, several are a regex alternation", () => {
        let q = setFilterValues('{cluster="a"} | json', "container", ["orders-api"]);
        expect(q).toBe('{cluster="a", container="orders-api"} | json');
        q = setFilterValues(q, "container", ["orders-api", "api-gateway", "payments.proxy"]);
        expect(q).toBe('{cluster="a", container=~"orders-api|api-gateway|payments\\\\.proxy"} | json');
        expect(getFilterValues(q, "container")).toEqual(["orders-api", "api-gateway", "payments.proxy"]);
    });

    it("removing every value removes the filter; the last one leaves all clusters, not {}", () => {
        const q = setFilterValues('{container=~"a|b"}', "container", []);
        expect(q).toBe('{cluster=~".+"}');
        expect(setFilterValues('{container="a"} |~ "(?i)x"', "container", [])).toBe('{cluster=~".+"} |~ "(?i)x"');
    });

    it("any other regex counts as nothing picked", () => {
        expect(getFilterValues('{cluster=~".+"}', "cluster")).toEqual([]);
        expect(getFilterValues('{container=~"api-.*"}', "container")).toEqual([]);
        expect(getFilterValues('{container=~"a||b"}', "container")).toEqual([]);
    });

    it("scopes other pills by multi-value filters too, but not by the default .+", () => {
        expect(scopeFor('{cluster=~".+", container=~"a|b"}', "namespace")).toBe('{container=~"a|b"}');
        expect(scopeFor('{cluster=~".+"}', "container")).toBeNull();
    });
});

describe("addFilter (Kibana + Add filter)", () => {
    const base = '{cluster="staging-1", container="orders-api"}';
    it("labels: is, is not, exists, does not exist", () => {
        expect(addFilter(base, "label", "namespace", "is", "staging")).toBe('{cluster="staging-1", namespace="staging", container="orders-api"}');
        expect(addFilter(base, "label", "app", "is not", "x")).toBe('{cluster="staging-1", container="orders-api", app!="x"}');
        expect(addFilter(base, "label", "component", "exists")).toBe('{cluster="staging-1", container="orders-api", component=~".+"}');
        expect(addFilter(base, "label", "component", "does not exist")).toBe('{cluster="staging-1", container="orders-api", component=""}');
        expect(addFilter("", "label", "component", "exists")).toBe('{cluster=~".+", component=~".+"}');
    });
    it("JSON fields: adds | json once, then the clause", () => {
        expect(addFilter(base, "json", "trace_id", "is", "abc")).toBe(base + ' | json | trace_id="abc"');
        expect(addFilter(base + " | json", "json", "kubernetes.pod_name", "is not", "p")).toBe(base + ' | json | kubernetes_pod_name!="p"');
        expect(addFilter(base, "json", "trace_id", "exists")).toBe(base + ' | json | trace_id!=""');
        expect(addFilter(base, "json", "trace_id", "does not exist")).toBe(base + ' | json | trace_id=""');
        expect(addFilter(base, "json", "msg", "is", 'say "hi"')).toBe(base + ' | json | msg="say \\"hi\\""');
    });
});

describe("listFilters", () => {
    it("skips quick filters and the default cluster matcher", () => {
        expect(listFilters('{cluster=~".+"}')).toEqual([]);
        expect(listFilters('{cluster="a", container=~"x|y", log_level="error"}')).toEqual([]);
    });
    it("lists other label matchers with the query to run without them", () => {
        expect(listFilters('{cluster="a", app!="x", component=~".+"}')).toMatchObject([
            { kind: "label", field: "app", negate: true, text: "x", remove: '{cluster="a", component=~".+"}' },
            { kind: "label", field: "component", negate: false, text: "exists", remove: '{cluster="a", app!="x"}' },
        ]);
        expect(listFilters('{app="x"}')[0].remove).toBe('{cluster=~".+"}');
    });
    it("lists JSON clauses and drops a trailing | json with the last one", () => {
        const q = '{cluster="a"} |~ "(?i)foo" | json | trace_id="abc" | user_id!=""';
        expect(listFilters(q)).toMatchObject([
            { kind: "json", field: "trace_id", negate: false, text: "abc", remove: '{cluster="a"} |~ "(?i)foo" | json | user_id!=""' },
            { kind: "json", field: "user_id", negate: false, text: "exists", remove: '{cluster="a"} |~ "(?i)foo" | json | trace_id="abc"' },
        ]);
        expect(listFilters('{cluster="a"} | json | trace_id="abc"')[0].remove).toBe('{cluster="a"}');
    });
});

describe("line filters (message of plain-text lines)", () => {
    it("adds |= / != after the selector and the search, before | json", () => {
        expect(addLineFilter('{app="x"}', "|=", "GET /health")).toBe('{app="x"} |= "GET /health"');
        expect(addLineFilter('{app="x"} |~ "(?i)foo" | json | a="1"', "!=", 'say "hi"')).toBe('{app="x"} |~ "(?i)foo" != "say \\"hi\\"" | json | a="1"');
        expect(addLineFilter("", "|=", "x")).toBe('{cluster=~".+"} |= "x"');
        expect(addLineFilter('{app="x"} |= "a"', "|=", "a")).toBe('{app="x"} |= "a"');
    });
    it("lists them as pills that can be removed", () => {
        const q = '{app="x"} |= "GET /" != "kube-probe" | json | a="1"';
        const f = listFilters(q).filter((x) => x.kind === "line");
        expect(f).toMatchObject([
            { kind: "line", field: "line", negate: false, text: 'contains "GET /"', remove: '{app="x"} != "kube-probe" | json | a="1"' },
            { kind: "line", field: "line", negate: true, text: 'contains "kube-probe"', remove: '{app="x"} |= "GET /" | json | a="1"' },
        ]);
    });
});

describe("applyFilterRequest", () => {
    it("handles exists and line requests", () => {
        expect(applyFilterRequest('{app="x"}', { id: "p", kind: "json", field: "trace_id", op: "exists", value: "" })).toBe('{app="x"} | json | trace_id!=""');
        expect(applyFilterRequest('{app="x"}', { id: "p", kind: "label", field: "component", op: "exists", value: "" })).toBe('{app="x", component=~".+"}');
        expect(applyFilterRequest('{app="x"}', { id: "p", kind: "line", field: "line", op: "!=", value: "probe" })).toBe('{app="x"} != "probe"');
    });
});

describe("contains (selected text)", () => {
    it("filters JSON fields with an escaped regex and lists it readably", () => {
        const q = applyFilterRequest('{app="x"}', { id: "p", kind: "json", field: "message", op: "contains", value: "lock (1.2)" });
        expect(q).toBe('{app="x"} | json | message=~"(?s).*lock \\\\(1\\\\.2\\\\).*"');
        expect(listFilters(q).find((f) => f.kind === "json")).toMatchObject({ kind: "json", field: "message", negate: false, text: 'contains "lock (1.2)"' });
        const n = applyFilterRequest('{app="x"}', { id: "p", kind: "json", field: "message", op: "not contains", value: "health" });
        expect(listFilters(n).find((f) => f.kind === "json")).toMatchObject({ negate: true, text: 'contains "health"' });
    });
    it("uses a line filter for plain-text lines", () => {
        expect(applyFilterRequest('{app="x"}', { id: "p", kind: "line", field: "line", op: "contains", value: "GET /" })).toBe('{app="x"} |= "GET /"');
    });
});

describe("filter pill menu", () => {
    const q = '{cluster="a", app="x", component=~".+"} |= "GET /" | json | trace_id="abc" | user_id!=""';
    const by = (field: string, kind = "json") => listFilters(q).find((f) => f.field === field && f.kind === kind)!;
    it("puts a removed filter back", () => {
        for (const f of listFilters(q)) expect(listFilters(reapplyFilter(f.remove, f)).map((x) => x.text).sort()).toEqual(listFilters(q).map((x) => x.text).sort());
        expect(reapplyFilter('{cluster=~".+"}', by("app", "label"))).toBe('{app="x"}');
    });
    it("excludes and includes again", () => {
        expect(toggleNegate(by("trace_id"))).toBe('{cluster="a", app="x", component=~".+"} |= "GET /" | json | user_id!="" | trace_id!="abc"');
        expect(listFilters(toggleNegate(by("user_id"))).find((f) => f.field === "user_id")).toMatchObject({ negate: true, text: "exists" });
        expect(toggleNegate(by("component", "label"))).toBe('{cluster="a", app="x", component=""} |= "GET /" | json | trace_id="abc" | user_id!=""');
        expect(toggleNegate(by("line", "line"))).toBe('{cluster="a", app="x", component=~".+"} != "GET /" | json | trace_id="abc" | user_id!=""');
        const f = by("app", "label");
        expect(invertFilter(invertFilter(f))).toMatchObject({ op: f.op, value: f.value, negate: f.negate });
    });
    it("fills the edit form when it can", () => {
        expect(editForm(by("trace_id"))).toEqual({ op: "is", value: "abc" });
        expect(editForm(by("user_id"))).toEqual({ op: "exists", value: "" });
        expect(editForm(by("component", "label"))).toEqual({ op: "exists", value: "" });
        expect(editForm(by("line", "line"))).toBeNull();
    });
});
