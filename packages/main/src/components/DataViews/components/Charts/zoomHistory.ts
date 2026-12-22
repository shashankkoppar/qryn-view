// histogram zoom history (like Kibana after brushing). Each zoom pushes a
// browser history entry marked with the zoom depth, so the Back button undoes
// it; "Zoom out" / "Reset zoom" go back through the same entries.
import store from "@ui/store/store";
import { setLeftPanel } from "@ui/store/actions/setLeftPanel";
import { setRightPanel } from "@ui/store/actions/setRightPanel";
import { requestRun } from "../../../LabelBrowser/components/QueryBar/filterExpr";

export type PanelRange = { start: any; stop: any; label: string; fixedRange?: boolean };
type Zoom = { panel: string; id: string; prev: PanelRange };

const zooms: Zoom[] = []; // oldest first
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((f) => f());

export const onZoomChange = (f: () => void) => {
    listeners.add(f);
    return () => listeners.delete(f);
};

export const zoomDepth = (id: string) => zooms.filter((z) => z.id === id).length;

const depthOf = (state: any) => Number(state?.qvZoom) || 0;

function current(panel: string, id: string): PanelRange | null {
    const q = ((store.getState() as any)[panel] || []).find((p: any) => p.id === id);
    return q ? { start: q.start, stop: q.stop, label: q.label || "", fixedRange: q.fixedRange } : null;
}

function apply(panel: string, id: string, r: PanelRange) {
    // a range that had neither a label nor a fixed range was the default "Last 5 minutes"
    const label = r.label || (r.fixedRange ? "" : "Last 5 minutes");
    const panels = (store.getState() as any)[panel] || [];
    const before = panels.find((q: any) => q.id === id);
    const next = panels.map((q: any) =>
        q.id === id ? { ...q, start: new Date(r.start), stop: new Date(r.stop), label, fixedRange: r.fixedRange } : q
    );
    (store.dispatch as any)(panel === "left" ? setLeftPanel(next) : setRightPanel(next));
    // QueryBar already runs the query when start/stop change; run it here only when they don't
    const same = before && new Date(before.start).getTime() === r.start && new Date(before.stop).getTime() === r.stop;
    if (same) setTimeout(() => requestRun(id), 0);
}

/** Set panel `id` to a relative range from the time picker ("Last 1 hour") and run it. */
export function setRelativeRange(panel: string, id: string, label: string, fromMs: number, toMs: number) {
    apply(panel, id, { start: fromMs, stop: toMs, label, fixedRange: false });
}

/** Zoom panel `id` to [fromMs, toMs]. */
export function zoomTo(panel: string, id: string, fromMs: number, toMs: number) {
    const prev = current(panel, id);
    if (!prev) return;
    zooms.push({ panel, id, prev });
    window.history.pushState({ ...(window.history.state || {}), qvZoom: zooms.length }, "", window.location.href);
    apply(panel, id, { start: fromMs, stop: toMs, label: "", fixedRange: true });
    changed();
}

/** Undo zooms until `depth` are left. */
function backTo(depth: number) {
    const undone = zooms.splice(Math.max(0, depth));
    if (!undone.length) return;
    // per panel, the range before its earliest undone zoom
    const first = new Map<string, Zoom>();
    for (const z of undone) if (!first.has(z.id)) first.set(z.id, z);
    first.forEach((z) => apply(z.panel, z.id, z.prev));
    changed();
}

// Through the browser history when the current entry is the latest zoom, so
// Back / Forward stay in step; otherwise directly.
const onLatestZoom = () => zooms.length > 0 && depthOf(window.history.state) === zooms.length;

export function zoomOut() {
    if (onLatestZoom()) window.history.back();
    else backTo(zooms.length - 1);
}

export function resetZoom() {
    if (onLatestZoom()) window.history.go(-zooms.length);
    else backTo(0);
}

if (typeof window !== "undefined") {
    window.addEventListener("popstate", (e: PopStateEvent) => {
        const depth = depthOf(e.state);
        if (depth < zooms.length) backTo(depth);
    });
}
