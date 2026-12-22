// Kibana's "Inspect" for a logs query: a panel with the LogQL, the time
// range, the lines returned against the limit, and the requests of the last
// run (duration, size, URL, copy as curl).
import { useEffect, useState } from "react";
import styled from "@emotion/styled";
import { asCurl, formatBytes, keepRequestTimings, latestRun, type RequestStat } from "./inspectStats";

keepRequestTimings();

const Flyout: any = styled.div`
    position: fixed; top: 0; right: 0; bottom: 0; z-index: 1300; width: min(640px, 92vw);
    display: flex; flex-direction: column;
    background: ${({ theme }: any) => theme.background}; color: ${({ theme }: any) => theme.hardContrast};
    border-left: 1px solid ${({ theme }: any) => theme.lightNeutral}; box-shadow: -8px 0 24px rgba(0, 0, 0, 0.18);
    font-size: 13px;
    header { display: flex; align-items: center; padding: 16px 20px; border-bottom: 1px solid ${({ theme }: any) => theme.lightNeutral}; }
    header h2 { margin: 0; font-size: 18px; flex: 1; }
    header button { border: 0; background: transparent; font-size: 20px; cursor: pointer; color: inherit; }
    .body { overflow: auto; padding: 8px 20px 24px; }
    h3 { font-size: 13px; text-transform: uppercase; letter-spacing: 0.03em; margin: 18px 0 8px; color: ${({ theme }: any) => theme.contrast}; }
    table { width: 100%; border-collapse: collapse; }
    th { text-align: left; font-weight: 600; width: 150px; vertical-align: top; padding: 7px 12px 7px 0; }
    td { padding: 7px 0; vertical-align: top; word-break: break-word; }
    tr + tr { border-top: 1px solid ${({ theme }: any) => theme.lightNeutral}; }
    .mono { font-family: monospace; font-size: 12px; white-space: pre-wrap; }
    .muted { color: ${({ theme }: any) => theme.contrast}; }
    .warn { color: #a65b00; }
    .acts { display: flex; gap: 8px; margin-top: 6px; }
    .acts button {
        height: 26px; padding: 0 10px; border-radius: 4px; cursor: pointer; font-size: 12px;
        border: 1px solid ${({ theme }: any) => theme.primaryLight}; background: transparent; color: ${({ theme }: any) => theme.primaryLight};
    }
`;

const Backdrop: any = styled.div`position: fixed; inset: 0; z-index: 1299; background: rgba(0, 0, 0, 0.25);`;

function Copy({ text, label }: { text: string; label: string }) {
    const [done, setDone] = useState(false);
    return (
        <button onClick={async () => { try { await navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 1500); } catch { /* */ } }}>
            {done ? "Copied ✓" : label}
        </button>
    );
}

const when = (ms?: number) => (ms ? `${new Date(ms).toLocaleString()}  ·  ${new Date(ms).toISOString().replace("T", " ").replace(/\.\d+Z$/, " UTC")}` : "—");
const span = (a?: number, b?: number) => {
    if (!a || !b) return "";
    const s = Math.round((b - a) / 1000);
    return s < 120 ? `${s} s` : s < 7200 ? `${Math.round(s / 60)} min` : s < 172800 ? `${(s / 3600).toFixed(1)} h` : `${(s / 86400).toFixed(1)} days`;
};

function RequestRows({ title, r }: { title: string; r?: RequestStat }) {
    if (!r) return (<><h3>{title}</h3><div className="muted">Not found in this page's recent requests (run the query again).</div></>);
    const path = r.url.replace(/^https?:\/\/[^/]+/, "");
    return (
        <>
            <h3>{title}</h3>
            <table>
                <tbody>
                    <tr><th>Duration</th><td>{r.durationMs.toLocaleString()} ms</td></tr>
                    <tr><th>Response size</th><td>{formatBytes(r.bytes)}</td></tr>
                    <tr><th>Query</th><td className="mono">{r.query}</td></tr>
                    <tr><th>Request</th><td>
                        <div className="mono muted">{decodeURIComponent(path).slice(0, 600)}</div>
                        <div className="acts"><Copy text={new URL(r.url, window.location.origin).toString()} label="Copy URL" /><Copy text={asCurl(r.url, window.location.origin)} label="Copy as curl" /></div>
                    </td></tr>
                </tbody>
            </table>
        </>
    );
}

export function InspectFlyout({ expr, limit, total, onClose }: { expr: string; limit: number; total: number; onClose: () => void }) {
    const read = () => latestRun(performance.getEntriesByType("resource") as any[], expr);
    const [run, setRun] = useState(read);
    useEffect(() => { setRun(read()); }, [expr, total]);
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, []);
    const l = run.lines;
    const capped = limit > 0 && total >= limit;
    return (
        <>
            <Backdrop onClick={onClose} />
            <Flyout role="dialog" aria-label="Inspect">
                <header><h2>Inspect</h2><button aria-label="Close inspect" onClick={onClose}>×</button></header>
                <div className="body">
                    <h3>Statistics</h3>
                    <table>
                        <tbody>
                            <tr><th>Query</th><td><div className="mono">{expr}</div><div className="acts"><Copy text={expr} label="Copy query" /></div></td></tr>
                            <tr><th>From</th><td>{when(l?.start)}</td></tr>
                            <tr><th>To</th><td>{when(l?.end)}{l?.start && l?.end ? <span className="muted">  ({span(l.start, l.end)})</span> : null}</td></tr>
                            <tr><th>Lines returned</th><td>
                                {total.toLocaleString()} <span className="muted">of limit {limit}</span>
                                {capped && <div className="warn">The limit was reached: there are more lines in this range. Raise Query Limit or narrow the range to see them.</div>}
                            </td></tr>
                            <tr><th>Lines request</th><td>{l ? `${l.durationMs.toLocaleString()} ms · ${formatBytes(l.bytes)}` : "—"}</td></tr>
                            <tr><th>Histogram request</th><td>{run.histogram ? `${run.histogram.durationMs.toLocaleString()} ms · ${formatBytes(run.histogram.bytes)}` : "—"}</td></tr>
                        </tbody>
                    </table>
                    <RequestRows title="Lines request" r={l} />
                    <RequestRows title="Histogram request" r={run.histogram} />
                </div>
            </Flyout>
        </>
    );
}
