// the time range the chart's x-axis spans, the same way the query's range
// is worked out (store/actions/helpers/getTimeParams.ts): a preset label
// ("Last 5 minutes") is resolved to now, otherwise the panel's start/stop.
// The panel's stored start/stop are NOT moved on each run (that would rerun the
// query), so after the page has been open a while, or when opened from an old
// URL, they lag behind and the bars fell outside the axis: an empty histogram.
import store from "@ui/store/store";
import { findRangeByLabel } from "@ui/main/components/StatusBar/components/daterangepicker/utils";

type Panel = { id?: string; panel?: string; label?: string; start?: any; stop?: any };

/** [from, to] in ms for a range: `resolve(label)` for a preset label, else start/stop. */
export function rangeMs(p: Panel, resolve: (label: string) => { dateStart: any; dateEnd: any } | undefined): [number, number] {
    const rel = p.label ? resolve(p.label) : undefined;
    if (rel) return [new Date(rel.dateStart).getTime(), new Date(rel.dateEnd).getTime()];
    return [new Date(p.start).getTime(), new Date(p.stop).getTime()];
}

/** The chart's range for panel `q` (its current state in the store when there is one), in ms. */
export function chartRangeMs(q: Panel): [number, number] {
    const cur = ((store.getState() as any)[q.panel || ""] || []).find((p: any) => p.id === q.id) || q;
    return rangeMs(cur, findRangeByLabel);
}
