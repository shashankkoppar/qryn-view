// read and rewrite the stream selector of a LogQL query, keeping the rest
// (pipelines such as `| json` or `|= "text"`) untouched. Used by QuickFilters.

import { BASE_LABEL, QUICK_FILTERS } from "../../../../appConfig";

export type Matcher = { name: string; op: string; value: string };

const MATCHER = /([A-Za-z_][A-Za-z0-9_]*)\s*(=~|!~|!=|=)\s*"((?:\\.|[^"\\])*)"/g;

/** Split `{a="1", b=~"x"} | json` into matchers and the remaining pipeline. */
export function parseSelector(expr: string): { matchers: Matcher[]; rest: string } {
    const s = (expr || "").trim();
    if (!s.startsWith("{")) return { matchers: [], rest: s ? " " + s : "" };
    let inStr = false;
    let end = -1;
    for (let i = 1; i < s.length; i++) {
        const c = s[i];
        if (c === "\\" && inStr) { i++; continue; }
        if (c === '"') inStr = !inStr;
        else if (c === "}" && !inStr) { end = i; break; }
    }
    if (end < 0) return { matchers: [], rest: "" };
    const inner = s.slice(1, end);
    const matchers: Matcher[] = [];
    let m: RegExpExecArray | null;
    MATCHER.lastIndex = 0;
    while ((m = MATCHER.exec(inner))) {
        matchers.push({ name: m[1], op: m[2], value: m[3].replace(/\\(.)/g, "$1") });
    }
    return { matchers, rest: s.slice(end + 1) };
}

const quote = (v: string) => '"' + v.replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '"';

export function buildSelector(matchers: Matcher[]): string {
    return "{" + matchers.map((m) => `${m.name}${m.op}${quote(m.value)}`).join(", ") + "}";
}

/** Value of an equality matcher for `label`, if any. */
export function getFilter(expr: string, label: string): string | null {
    const m = parseSelector(expr).matchers.find((x) => x.name === label && x.op === "=");
    return m ? m.value : null;
}

/** Default selector when no filter is left: every stream (an empty `{}` matches nothing). */
export const ALL_STREAMS = `{${BASE_LABEL}=~".+"}`;

// keep a stable, readable order for the quick-filter labels
const ORDER = QUICK_FILTERS.map((f) => f.label);

/** Replace every matcher on `label` with `m` (or remove them with null). */
function replaceLabel(expr: string, label: string, m: Matcher | null): string {
    const { matchers, rest } = parseSelector(expr);
    const next = [...matchers.filter((x) => x.name !== label), ...(m ? [m] : [])];
    next.sort((a, b) => {
        const ia = ORDER.indexOf(a.name), ib = ORDER.indexOf(b.name);
        return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
    });
    if (!next.length) return rest.trim() ? ALL_STREAMS + rest : ALL_STREAMS;
    return buildSelector(next) + rest;
}

/** Set (`value`) or remove (`null`) the `label="value"` matcher; returns the new query. */
export function setFilter(expr: string, label: string, value: string | null): string {
    return replaceLabel(expr, label, value === null ? null : { name: label, op: "=", value });
}

// multi-value filters. Several values are a regex alternation of the
// literal values: container=~"a|b|c" (Loki anchors label regexes). Any other
// regex (e.g. the default BASE_LABEL=~".+") counts as "no values picked".
const RE_META = /[.*+?^${}()|[\]\\]/g;
const reQuote = (s: string) => s.replace(RE_META, "\\$&");

/** The literal values of a plain alternation `a|b\.c`, or null if it's any other regex. */
function alternation(re: string): string[] | null {
    const out: string[] = [];
    let cur = "";
    for (let i = 0; i < re.length; i++) {
        const c = re[i];
        if (c === "\\") {
            const n = re[i + 1];
            if (n === undefined || !/[.*+?^${}()|[\]\\]/.test(n)) return null;
            cur += n;
            i++;
        } else if (c === "|") {
            out.push(cur);
            cur = "";
        } else if (/[.*+?^${}()[\]]/.test(c)) {
            return null;
        } else cur += c;
    }
    out.push(cur);
    return out.some((v) => v === "") ? null : out;
}

/** Values picked for `label`: `label="a"` or `label=~"a|b"` (plain alternation only). */
export function getFilterValues(expr: string, label: string): string[] {
    const m = parseSelector(expr).matchers.find((x) => x.name === label && (x.op === "=" || x.op === "=~"));
    if (!m) return [];
    if (m.op === "=") return [m.value];
    return alternation(m.value) || [];
}

/** Filter `label` on any of `values` (none: remove the filter). */
export function setFilterValues(expr: string, label: string, values: string[]): string {
    const vs = Array.from(new Set(values));
    if (vs.length === 0) return setFilter(expr, label, null);
    if (vs.length === 1) return setFilter(expr, label, vs[0]);
    return replaceLabel(expr, label, { name: label, op: "=~", value: vs.map(reQuote).join("|") });
}

/** Selector of the other labels' value filters, to scope `label`'s values. */
export function scopeFor(expr: string, label: string): string | null {
    const ms = parseSelector(expr).matchers.filter(
        (m) => m.name !== label && (m.op === "=" || (m.op === "=~" && getFilterValues(buildSelector([m]), m.name).length > 0))
    );
    return ms.length ? buildSelector(ms) : null;
}

/** Add/replace a label matcher with any operator. `=` replaces other `=` on the label. */
export function setMatcher(expr: string, label: string, op: "=" | "!=", value: string): string {
    const { matchers, rest } = parseSelector(expr);
    if (matchers.some((m) => m.name === label && m.op === op && m.value === value)) return expr;
    const kept = matchers.filter((m) => !(m.name === label && (op === "=" || (m.op === "=" && m.value === value))));
    const next = [...kept, { name: label, op, value }];
    if (op === "=") return setFilter(buildSelector(next) + rest, label, value);
    return buildSelector(next) + rest;
}

/** LogQL name of a JSON field once extracted with `| json` (dots/dashes -> "_"). */
export function jsonFieldName(field: string): string {
    return field.replace(/[^A-Za-z0-9_]/g, "_").replace(/^([0-9])/, "_$1");
}

/** Filter on a field inside the JSON line: ensures `| json` and appends `| field op "value"`. */
export function addJsonFilter(expr: string, field: string, op: "=" | "!=", value: string): string {
    const name = jsonFieldName(field);
    const clause = `${name}${op}${'"' + value.replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '"'}`;
    let q = (expr || "").trim();
    if (!q) q = ALL_STREAMS;
    if (q.includes(`| ${clause}`)) return q;
    if (!/\|\s*json\b/.test(q)) q += " | json";
    return `${q} | ${clause}`;
}

/**
 * A filter request from the field sidebar / document table, applied by QueryBar.
 * kind "line" filters on the raw line (`|= "text"` / `!= "text"`), for the
 * message of plain-text lines. op "exists" is Kibana's "filter for field present".
 */
export type FilterRequest = {
    id: string;
    kind: "label" | "json" | "line";
    field: string;
    op: "=" | "!=" | "exists" | "contains" | "not contains";
    value: string;
};

const containsRe = (text: string) => `(?s).*${text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}.*`;
export const FILTER_EVENT = "qv:filter";

export function applyFilterRequest(expr: string, r: FilterRequest): string {
    const negate = r.op === "!=" || r.op === "not contains";
    if (r.kind === "line") return addLineFilter(expr, negate ? "!=" : "|=", r.value);
    if (r.op === "exists") return addFilter(expr, r.kind, r.field, "exists");
    if (r.op === "contains" || r.op === "not contains") {
        // selected text in a field: an (anchored) regex around the literal text
        const op = negate ? "!~" : "=~";
        if (r.kind === "json") return appendJson(expr, `${jsonFieldName(r.field)}${op}${quote(containsRe(r.value))}`);
        const { matchers, rest } = parseSelector(expr);
        return buildSelector([...matchers, { name: r.field, op, value: containsRe(r.value) }]) + rest;
    }
    return r.kind === "label" ? setMatcher(expr, r.field, r.op, r.value) : addJsonFilter(expr, r.field, r.op, r.value);
}

// line filters `|= "text"` / `!= "text"` right after the selector (and the search)
const LINE_FILTER = /^\s*(\|=|!=)\s*"((?:\\.|[^"\\])*)"/;

/** Add a line filter (contains / doesn't contain `text`) before the rest of the pipeline. */
export function addLineFilter(expr: string, op: "|=" | "!=", text: string): string {
    const { matchers, rest } = parseSelector((expr || "").trim() || ALL_STREAMS);
    const selector = matchers.length ? buildSelector(matchers) : ALL_STREAMS;
    const clause = `${op} ${quote(text)}`;
    if (rest.includes(clause)) return selector + rest;
    // keep the search (|~ "(?i)…") first, then the line filters, then | json …
    const search = rest.match(SEARCH_FILTER);
    const head = search ? search[0] : "";
    return `${selector}${head} ${clause}${rest.slice(head.length)}`.replace(/\s+$/, "");
}

/** The line filters of a query, each with the query without it. */
function lineFilters(expr: string): ActiveFilter[] {
    const q = (expr || "").trim();
    const { matchers, rest } = parseSelector(q);
    if (!matchers.length) return [];
    const selector = buildSelector(matchers);
    const out: ActiveFilter[] = [];
    let pos = 0;
    const search = rest.match(SEARCH_FILTER);
    if (search) pos = search[0].length;
    for (;;) {
        const m = rest.slice(pos).match(LINE_FILTER);
        if (!m) break;
        const start = pos, end = pos + m[0].length;
        const remove = (selector + rest.slice(0, start) + rest.slice(end)).replace(/\s+/g, " ").trim();
        out.push({ kind: "line", field: "line", op: m[1], value: m[2].replace(/\\(.)/g, "$1"), negate: m[1] === "!=", text: `contains "${m[2].replace(/\\(.)/g, "$1")}"`, remove });
        pos = end;
    }
    return out;
}

export function requestFilter(r: FilterRequest): void {
    window.dispatchEvent(new CustomEvent(FILTER_EVENT, { detail: r }));
}

/** Ask a panel's QueryBar to replace its query with `expr` and run it. */
export const EXPR_EVENT = "qv:expr";

export function requestExpr(id: string, expr: string): void {
    window.dispatchEvent(new CustomEvent(EXPR_EVENT, { detail: { id, expr } }));
}

/** Ask a panel's QueryBar to run its query again (e.g. Enter in Query Limit). */
export const RUN_EVENT = "qv:run";

export function requestRun(id: string): void {
    window.dispatchEvent(new CustomEvent(RUN_EVENT, { detail: { id } }));
}

/*
 * free-text search, like Kibana's search bar: a case-insensitive line
 * filter right after the stream selector, e.g.
 *   {cluster=~".+"} |~ "(?i)b0ad6f2dba77fc43d42e4bc3f56768c9" | json
 * The text is matched literally (regex characters are escaped).
 */
const SEARCH_FILTER = /^\s*\|~\s*"\(\?i\)((?:[^"\\]|\\.)*)"/;
const reEscape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const reUnescape = (s: string) => s.replace(/\\([.*+?^${}()|[\]\\])/g, "$1");
const strEscape = (s: string) => s.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
const strUnescape = (s: string) => s.replace(/\\(.)/g, "$1");

/** The search text in a query ("" if none). */
export function getSearch(expr: string): string {
    const { matchers, rest } = parseSelector(expr || "");
    if (!matchers.length) return "";
    const m = rest.match(SEARCH_FILTER);
    return m ? reUnescape(strUnescape(m[1])) : "";
}

/** Set (or with "" remove) the search text. Surrounding quotes are dropped, as in Kibana. */
export function setSearch(expr: string, text: string): string {
    let t = (text || "").trim();
    if (t.length > 1 && t.startsWith('"') && t.endsWith('"')) t = t.slice(1, -1);
    const { matchers, rest } = parseSelector(expr || "");
    const selector = matchers.length ? buildSelector(matchers) : ALL_STREAMS;
    const pipeline = rest.replace(SEARCH_FILTER, "");
    const filter = t ? ` |~ "(?i)${strEscape(reEscape(t))}"` : "";
    return `${selector}${filter}${pipeline}`;
}

/*
 * Kibana's "+ Add filter": field, operator (is, is not, exists, does not
 * exist) and value. Stream labels become selector matchers, JSON fields
 * `| json | field op "value"` clauses. listFilters() reads them back as pills
 * (the quick-filter labels and the default BASE_LABEL=~".+" excepted), each with
 * the query to run when it is removed.
 */
export type FilterOp = "is" | "is not" | "exists" | "does not exist";
export const FILTER_OPS: FilterOp[] = ["is", "is not", "exists", "does not exist"];
export const opNeedsValue = (op: FilterOp) => op === "is" || op === "is not";

const QUICK_LABELS = QUICK_FILTERS.map((f) => f.label);

function jsonClause(field: string, op: string, value: string): string {
    return `${jsonFieldName(field)}${op}${quote(value)}`;
}

function appendJson(expr: string, clause: string): string {
    let q = (expr || "").trim() || ALL_STREAMS;
    if (q.includes(`| ${clause}`)) return q;
    if (!/\|\s*json\b/.test(q)) q += " | json";
    return `${q} | ${clause}`;
}

/** Add a filter on a stream label (`kind` "label") or a JSON field of the line. */
export function addFilter(expr: string, kind: "label" | "json", field: string, op: FilterOp, value = ""): string {
    if (kind === "label") {
        if (op === "is") return setMatcher(expr, field, "=", value);
        if (op === "is not") return setMatcher(expr, field, "!=", value);
        // exists: label=~".+"; does not exist: label="" (replaces other matchers on it)
        const { matchers, rest } = parseSelector(expr);
        const m = op === "exists" ? { name: field, op: "=~", value: ".+" } : { name: field, op: "=", value: "" };
        const base = matchers.length ? matchers : parseSelector(ALL_STREAMS).matchers;
        return buildSelector([...base.filter((x) => x.name !== field), m]) + rest;
    }
    if (op === "is") return appendJson(expr, jsonClause(field, "=", value));
    if (op === "is not") return appendJson(expr, jsonClause(field, "!=", value));
    return appendJson(expr, jsonClause(field, op === "exists" ? "!=" : "=", ""));
}

/** A filter in the query: `op`/`value` as written (value unquoted), `remove` the query without it. */
export type ActiveFilter = { kind: "label" | "json" | "line"; field: string; op: string; value: string; negate: boolean; text: string; remove: string };

function describe(op: string, value: string): { negate: boolean; text: string } {
    if (op === "=~" && value === ".+") return { negate: false, text: "exists" };
    if (op === "=" && value === "") return { negate: true, text: "exists" };
    if (op === "!=" && value === "") return { negate: false, text: "exists" };
    const contains = (op === "=~" || op === "!~") && value.match(/^\(\?s\)\.\*([\s\S]*)\.\*$/);
    if (contains) return { negate: op === "!~", text: `contains "${contains[1].replace(/\\([.*+?^${}()|[\]\\])/g, "$1")}"` };
    if (op === "=") return { negate: false, text: value };
    if (op === "!=") return { negate: true, text: value };
    return { negate: op.startsWith("!"), text: `${op.replace("!", "=")} ${value}` };
}

const JSON_CLAUSE = /\|\s*([A-Za-z_][A-Za-z0-9_]*)\s*(=~|!~|!=|=)\s*"((?:\\.|[^"\\])*)"/g;

/** Filters in the query other than the quick filters, for Kibana-style pills. */
export function listFilters(expr: string): ActiveFilter[] {
    const q = (expr || "").trim();
    const { matchers, rest } = parseSelector(q);
    const out: ActiveFilter[] = [];
    for (const m of matchers) {
        const quick = QUICK_LABELS.includes(m.name) && (m.op === "=" && m.value !== "" || getFilterValues(buildSelector([m]), m.name).length > 0);
        if (quick || (m.name === BASE_LABEL && m.op === "=~" && m.value === ".+")) continue;
        const left = matchers.filter((x) => x !== m);
        out.push({ kind: "label", field: m.name, op: m.op, value: m.value, ...describe(m.op, m.value), remove: (left.length ? buildSelector(left) : ALL_STREAMS) + rest });
    }
    out.push(...lineFilters(q));
    const jsonAt = rest.search(/\|\s*json\b/);
    if (jsonAt >= 0) {
        const head = q.length - rest.length + jsonAt;
        const after = q.slice(head);
        let m: RegExpExecArray | null;
        JSON_CLAUSE.lastIndex = 0;
        while ((m = JSON_CLAUSE.exec(after))) {
            const without = (q.slice(0, head) + after.slice(0, m.index) + after.slice(m.index + m[0].length)).replace(/\s+/g, " ").trim();
            // drop a now-useless trailing `| json`
            const remove = without.replace(/\s*\|\s*json\s*$/, "");
            const value = m[3].replace(/\\(.)/g, "$1");
            out.push({ kind: "json", field: m[1], op: m[2], value, ...describe(m[2], value), remove });
        }
    }
    return out;
}

/*
 * the filter pill menu. A filter is put back into a query (re-enable),
 * flipped between include and exclude, or turned back into the "Edit filter"
 * form fields.
 */
const FLIP: Record<string, string> = { "=": "!=", "!=": "=", "=~": "!~", "!~": "=~", "|=": "!=" };

/** Add `f` (as listed by listFilters) to `expr`. */
export function reapplyFilter(expr: string, f: ActiveFilter): string {
    if (f.kind === "line") return addLineFilter(expr, f.op === "!=" ? "!=" : "|=", f.value);
    if (f.kind === "json") return appendJson(expr, `${f.field}${f.op}${quote(f.value)}`);
    const { matchers, rest } = parseSelector((expr || "").trim() || ALL_STREAMS);
    const base = matchers.length ? matchers : parseSelector(ALL_STREAMS).matchers;
    const next = base.filter((m) => !(m.name === f.field && m.op === f.op && m.value === f.value));
    // the default BASE_LABEL=~".+" goes once there is another matcher
    const kept = next.filter((m) => !(m.name === BASE_LABEL && m.op === "=~" && m.value === ".+"));
    return buildSelector([...kept, { name: f.field, op: f.op, value: f.value }]) + rest;
}

/** `f` the other way round: is <-> is not, exists <-> does not exist, contains <-> not contains. */
export function invertFilter(f: ActiveFilter): ActiveFilter {
    let { op, value } = f;
    if (f.kind === "line") op = op === "!=" ? "|=" : "!=";
    else if (f.kind === "label" && op === "=~" && value === ".+") { op = "="; value = ""; }
    else if (f.kind === "label" && op === "=" && value === "") { op = "=~"; value = ".+"; }
    else op = FLIP[op] || op;
    return { ...f, op, value, negate: !f.negate };
}

/** Exclude instead of include (or back): the query with `f` inverted. */
export function toggleNegate(f: ActiveFilter): string {
    return reapplyFilter(f.remove, invertFilter(f));
}

/** The "Edit filter" form for `f`, or null when the form can't express it (regex / contains / line). */
export function editForm(f: ActiveFilter): { op: FilterOp; value: string } | null {
    if (f.kind === "line") return null;
    if (f.text === "exists") return { op: f.negate ? "does not exist" : "exists", value: "" };
    if (f.op === "=") return { op: "is", value: f.value };
    if (f.op === "!=") return { op: "is not", value: f.value };
    return null;
}

/** Stable identity of a filter, to match pills across query changes. */
export const filterKey = (f: Pick<ActiveFilter, "kind" | "field" | "op" | "value">) => `${f.kind}|${f.field}|${f.op}|${f.value}`;
