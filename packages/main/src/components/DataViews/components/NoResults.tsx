// a helpful "no results" view for logs queries: says which range was
// empty, counts the same query over wider ranges (buttons switch the panel to
// that range and run it) and offers to drop the search text.
import { useEffect, useState } from "react";
import styled from "@emotion/styled";
import store from "@ui/store/store";
import { findRangeByLabel } from "../../StatusBar/components/daterangepicker/utils";
import { getSearch, requestExpr, setSearch } from "../../LabelBrowser/components/QueryBar/filterExpr";
import { instantQuery } from "./Logs/loadMore";
import { setRelativeRange } from "./Charts/zoomHistory";
import { countQuery, lines, widerRanges } from "./widerRanges";

const Box: any = styled.div`
    max-width: 640px;
    margin: 48px auto;
    padding: 0 16px;
    text-align: center;
    font-family: Inter, system-ui, -apple-system, "Segoe UI", Helvetica, Arial, sans-serif;
    color: ${({ theme }: any) => theme.contrast};
    h3 { margin: 0 0 6px; font-size: 16px; font-weight: 600; color: ${({ theme }: any) => theme.hardContrast}; }
    p { margin: 0 0 18px; font-size: 13px; line-height: 20px; }
    .opts { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; }
    button {
        height: 32px;
        padding: 0 14px;
        border-radius: 6px;
        cursor: pointer;
        font-size: 13px;
        border: 1px solid ${({ theme }: any) => theme.lightNeutral};
        background: ${({ theme }: any) => theme.deep};
        color: ${({ theme }: any) => theme.hardContrast};
        &.hit { border-color: ${({ theme }: any) => theme.primaryLight}; color: ${({ theme }: any) => theme.primaryLight}; font-weight: 600; }
        &:disabled { cursor: default; opacity: 0.6; }
        .n { font-weight: 400; opacity: 0.8; margin-left: 6px; }
    }
    .search { margin-top: 18px; }
`;

type Count = number | "loading" | "slow";

export function NoResults({ actualQuery }: { actualQuery: any }) {
    const { id, panel, expr, dataSourceId, label } = actualQuery || {};
    const cur = (store.getState() as any)[panel]?.find((p: any) => p.id === id) || actualQuery || {};
    const rel = cur.label ? findRangeByLabel(cur.label) : null;
    const from = new Date(rel ? rel.dateStart : cur.start).getTime();
    const to = new Date(rel ? rel.dateEnd : cur.stop).getTime();
    const spanMs = to > from ? to - from : 5 * 60e3;
    const ranges = widerRanges(spanMs);
    const [counts, setCounts] = useState<Record<string, Count>>({});
    const search = getSearch(expr || "");

    useEffect(() => {
        if (!expr || !dataSourceId) return;
        let alive = true;
        const now = Date.now() * 1e6;
        setCounts(Object.fromEntries(ranges.map((r) => [r.label, "loading" as Count])));
        for (const r of ranges) {
            instantQuery(dataSourceId, countQuery(expr, r.ms), now, 10000)
                .then((res) => alive && setCounts((c) => ({ ...c, [r.label]: Number(res?.[0]?.value?.[1]) || 0 })))
                .catch(() => alive && setCounts((c) => ({ ...c, [r.label]: "slow" })));
        }
        return () => { alive = false; };
    }, [expr, dataSourceId, spanMs]);

    const pick = (r: { label: string; ms: number }) => {
        const now = Date.now();
        setRelativeRange(panel, id, r.label, now - r.ms, now);
    };
    const rangeName = cur.label || label || "the selected time range";

    return (
        <Box data-testid="no-results">
            <h3>No log lines match in {rangeName}</h3>
            <p>
                {ranges.length
                    ? "The same query over a longer time range:"
                    : "Try other filters or a different time range."}
            </p>
            <div className="opts">
                {ranges.map((r) => {
                    const c = counts[r.label];
                    const hit = typeof c === "number" && c > 0;
                    return (
                        <button key={r.label} className={hit ? "hit" : ""} disabled={c === 0} onClick={() => pick(r)}
                            title={c === "slow" ? "Counting took too long; you can still switch to this range" : undefined}>
                            {r.label}
                            <span className="n">
                                {c === "loading" || c === undefined ? "· …" : c === "slow" ? "· ?" : `· ${lines(c)}`}
                            </span>
                        </button>
                    );
                })}
            </div>
            {search && (
                <div className="search">
                    <button onClick={() => requestExpr(id, setSearch(expr, ""))}>Search without “{search}”</button>
                </div>
            )}
        </Box>
    );
}
