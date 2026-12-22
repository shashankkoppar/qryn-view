// Kibana's refresh button and auto-refresh interval. ↻ runs the query now;
// the menu next to it reruns it every 10s / 30s / 1m / 5m. A relative range
// ("Last 15 minutes") moves on to now each time; a fixed range is just re-run.
// Paused while the browser tab is hidden. The interval is kept per panel for
// this tab.
import { useEffect, useRef, useState } from "react";
import styled from "@emotion/styled";
import store from "@ui/store/store";
import { requestRun } from "../LabelBrowser/components/QueryBar/filterExpr";
import { setRelativeRange } from "../DataViews/components/Charts/zoomHistory";
import { findRangeByLabel } from "../StatusBar/components/daterangepicker/utils";

export const INTERVALS: { label: string; ms: number }[] = [
    { label: "Off", ms: 0 },
    { label: "10s", ms: 10_000 },
    { label: "30s", ms: 30_000 },
    { label: "1m", ms: 60_000 },
    { label: "5m", ms: 300_000 },
];

const Wrap: any = styled.span`
    display: inline-flex;
    align-items: center;
    margin: 0 4px;
    border: 1px solid ${({ theme }: any) => theme.accentNeutral || theme.lightNeutral};
    border-radius: 3px;
    height: 26px;
    overflow: hidden;
    button, select {
        height: 100%;
        border: 0;
        background: transparent;
        color: ${({ theme }: any) => theme.contrast};
        cursor: pointer;
        font-size: 12px;
    }
    .now { width: 28px; font-size: 15px; line-height: 1; }
    .now:hover { color: ${({ theme }: any) => theme.hardContrast}; }
    select { padding: 0 4px; border-left: 1px solid ${({ theme }: any) => theme.accentNeutral || theme.lightNeutral}; }
    &.on {
        border-color: ${({ theme }: any) => theme.primaryLight};
        select { color: ${({ theme }: any) => theme.primaryLight}; font-weight: 600; }
        .now { color: ${({ theme }: any) => theme.primaryLight}; }
    }
`;

const KEY = (id: string) => `qv:auto-refresh:${id}`;

/** Run panel `id` again; a relative range first moves on to now. */
export function refreshPanel(panel: string, id: string) {
    const q = ((store.getState() as any)[panel] || []).find((p: any) => p.id === id);
    // no label and no fixed range: the default "Last 5 minutes"
    const label = q && !q.fixedRange ? q.label || "Last 5 minutes" : "";
    const rel = label ? findRangeByLabel(label) : null;
    if (rel) setRelativeRange(panel, id, label, new Date(rel.dateStart).getTime(), new Date(rel.dateEnd).getTime());
    else requestRun(id);
}

export default function AutoRefresh({ panel, id }: { panel: string; id: string }) {
    const [ms, setMs] = useState<number>(() => Number(sessionStorage.getItem(KEY(id))) || 0);
    const [spin, setSpin] = useState(false);
    const timer = useRef<any>(null);

    const run = () => {
        if (document.hidden) return;
        setSpin(true);
        setTimeout(() => setSpin(false), 600);
        refreshPanel(panel, id);
    };

    useEffect(() => {
        try { sessionStorage.setItem(KEY(id), String(ms)); } catch { /* */ }
        clearInterval(timer.current);
        if (ms > 0) timer.current = setInterval(run, ms);
        return () => clearInterval(timer.current);
    }, [ms, panel, id]);

    const on = ms > 0;
    return (
        <Wrap className={on ? "on" : ""}>
            <button className="now" aria-label="Refresh" title="Refresh now" onClick={run}
                style={spin ? { transform: "rotate(180deg)", transition: "transform .5s" } : undefined}>↻</button>
            <select aria-label="Auto-refresh" title={on ? `Auto-refresh every ${INTERVALS.find((i) => i.ms === ms)?.label}` : "Auto-refresh off"}
                value={ms} onChange={(e) => setMs(Number(e.target.value))}>
                {INTERVALS.map((i) => <option key={i.ms} value={i.ms}>{i.ms ? `Every ${i.label}` : "Auto: off"}</option>)}
            </select>
        </Wrap>
    );
}
