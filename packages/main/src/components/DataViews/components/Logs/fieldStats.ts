// a field's top values over the query's whole time range (Kibana's field
// "Visualize" / top 5), not just the loaded rows. Counted by qryn:
//   sum by (<field>) (count_over_time(<query> [| json] [<range>]))
// Stream labels are fast over any range; JSON fields need `| json` on every
// line, which is slow over many lines, so they get a time limit and the caller
// falls back to the loaded rows.
import { jsonFieldName } from "../../../LabelBrowser/components/QueryBar/filterExpr";
import { instantQuery, type TimeRange } from "./loadMore";

export type TopValues = { values: [string, number][]; present: number; total: number };

/** The metric query counting `field`'s values over `range` for the logs query `expr`. */
export function topValuesQuery(expr: string, field: string, kind: "label" | "json", range: TimeRange): string {
    const secs = Math.max(1, Math.round((range.endNs - range.startNs) / 1e9));
    const q = (expr || "").trim();
    if (kind === "label") return `sum by (${field}) (count_over_time(${q} [${secs}s]))`;
    const withJson = /\|\s*json\b/.test(q) ? q : `${q} | json`;
    return `sum by (${jsonFieldName(field)}) (count_over_time(${withJson} [${secs}s]))`;
}

/** Top `n` values of a `sum by (key)` result, how many lines have the field, and all lines. */
export function topFromSeries(result: { metric?: Record<string, string>; value?: [number, string] }[], key: string, n = 5): TopValues {
    const counts = new Map<string, number>();
    let total = 0;
    let missing = 0;
    for (const r of result || []) {
        const c = Number(r.value?.[1]) || 0;
        total += c;
        const v = r.metric?.[key];
        if (v === undefined) missing += c;
        else counts.set(v, (counts.get(v) || 0) + c);
    }
    const values = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, n);
    return { values, present: total - missing, total };
}

export async function fetchTopValues(opts: {
    dataSourceId: string; expr: string; range: TimeRange; field: string; kind: "label" | "json"; timeoutMs?: number;
}): Promise<TopValues> {
    const q = topValuesQuery(opts.expr, opts.field, opts.kind, opts.range);
    const key = opts.kind === "label" ? opts.field : jsonFieldName(opts.field);
    const result = await instantQuery(opts.dataSourceId, q, opts.range.endNs, opts.timeoutMs);
    return topFromSeries(result, key);
}
