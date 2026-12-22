// Kibana Discover-style field sidebar for the logs view. Lists every
// field in the loaded rows (stream labels + fields of JSON lines), with search,
// "Selected fields" (shown as columns in the rows) and "Available fields".
// Clicking a field shows its top values with + / - filter buttons and
// "Add as column". Filters are sent to the panel's QueryBar, which rewrites
// and runs the query.
import { useEffect, useMemo, useState } from "react";
import styled from "@emotion/styled";
import { parseLine, flatten, streamLabels } from "./KibanaRow";
import { requestFilter } from "../../../LabelBrowser/components/QueryBar/filterExpr";
import { publishFields } from "../../../LabelBrowser/components/QueryBar/fieldRegistry";
import { fetchTopValues, type TopValues } from "./fieldStats";
import type { TimeRange } from "./loadMore";

type FieldInfo = { name: string; kind: "label" | "json"; count: number; values: Map<string, number> };

export function collectFields(messages: any[]): FieldInfo[] {
    const fields = new Map<string, FieldInfo>();
    const add = (name: string, kind: "label" | "json", value: string) => {
        let f = fields.get(name);
        if (!f) {
            f = { name, kind, count: 0, values: new Map() };
            fields.set(name, f);
        }
        f.count++;
        const v = value.length > 200 ? value.slice(0, 200) + "…" : value;
        f.values.set(v, (f.values.get(v) || 0) + 1);
    };
    for (const m of messages || []) {
        const body = parseLine(m?.text || "");
        const tags = streamLabels(m?.tags, body);
        for (const [k, v] of Object.entries(tags)) add(k, "label", String(v));
        if (body) {
            for (const [k, v] of flatten(body)) {
                if (k in tags) continue; // already a label
                add(k, "json", v);
            }
        }
    }
    return [...fields.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/** "42%", or "<1%" / "0.4%" for small shares */
export function pct(n: number, of: number): string {
    const p = (100 * n) / Math.max(of, 1);
    if (p > 0 && p < 0.1) return "<0.1%";
    return p < 10 && p % 1 ? `${p.toFixed(1)}%` : `${Math.round(p)}%`;
}

const Side: any = styled.div`
    .note { padding: 2px 10px 6px; font-size: 11px; line-height: 15px; color: ${({ theme }: any) => theme.contrast}; }
    .scope { opacity: 0.75; }
    flex: 0 0 ${({ collapsed }: any) => (collapsed ? "28px" : "250px")};
    width: ${({ collapsed }: any) => (collapsed ? "28px" : "250px")};
    border-right: 1px solid ${({ theme }: any) => theme.lightNeutral};
    overflow-y: auto;
    overflow-x: hidden;
    font-family: Inter, system-ui, -apple-system, "Segoe UI", Helvetica, Arial, sans-serif;
    font-size: 13px;
    color: ${({ theme }: any) => theme.hardContrast};
    .top { display: flex; align-items: center; gap: 4px; padding: 6px; }
    .collapse {
        flex: 0 0 auto; width: 22px; height: 22px; border-radius: 4px; cursor: pointer;
        border: 1px solid ${({ theme }: any) => theme.lightNeutral};
        background: ${({ theme }: any) => theme.deep};
        color: ${({ theme }: any) => theme.contrast};
        font-size: 12px; line-height: 18px; padding: 0;
    }
    .search {
        flex: 1; min-width: 0; padding: 5px 8px; border-radius: 4px; font-size: 13px; outline: none;
        border: 1px solid ${({ theme }: any) => theme.lightNeutral};
        background: ${({ theme }: any) => theme.deep};
        color: ${({ theme }: any) => theme.hardContrast};
        &:focus { border-color: ${({ theme }: any) => theme.primaryLight}; }
    }
    .section { padding: 8px 10px 4px; font-size: 12px; font-weight: 700; color: ${({ theme }: any) => theme.hardContrast}; }
    .empty { padding: 2px 12px 8px; font-size: 12px; color: ${({ theme }: any) => theme.contrast}; }
    .field {
        display: flex; align-items: center; gap: 6px; padding: 3px 8px 3px 10px; cursor: pointer; border-radius: 4px; margin: 0 4px;
        &:hover { background: ${({ theme }: any) => theme.activeBg}; }
        &.open { background: ${({ theme }: any) => theme.activeBg}; }
    }
    .tok {
        flex: 0 0 16px; height: 16px; border-radius: 3px; text-align: center; font-size: 10px; line-height: 16px; font-weight: 700;
        color: ${({ theme }: any) => theme.contrast};
        background: ${({ theme }: any) => theme.neutral};
        &.label { color: #fff; background: ${({ theme }: any) => theme.primaryLight}; }
    }
    .fname { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .colbtn {
        visibility: hidden; border: 0; background: transparent; cursor: pointer; padding: 0 2px; font-size: 13px;
        color: ${({ theme }: any) => theme.primaryLight};
    }
    .field:hover .colbtn, .field.selected .colbtn { visibility: visible; }
    .details {
        margin: 2px 8px 8px 14px; padding: 8px; border-radius: 6px;
        border: 1px solid ${({ theme }: any) => theme.lightNeutral};
        background: ${({ theme }: any) => theme.background};
    }
    .dhead { font-size: 11px; color: ${({ theme }: any) => theme.contrast}; margin-bottom: 6px; }
    .val { margin-bottom: 6px; }
    .vrow { display: flex; align-items: center; gap: 4px; }
    .vtext { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12px; }
    .pct { font-size: 11px; color: ${({ theme }: any) => theme.contrast}; }
    .fb {
        width: 20px; height: 20px; border-radius: 4px; cursor: pointer; padding: 0; font-size: 13px; line-height: 18px;
        border: 1px solid ${({ theme }: any) => theme.lightNeutral};
        background: ${({ theme }: any) => theme.deep};
        color: ${({ theme }: any) => theme.hardContrast};
        &:hover { border-color: ${({ theme }: any) => theme.primaryLight}; color: ${({ theme }: any) => theme.primaryLight}; }
    }
    .bar { height: 4px; border-radius: 2px; margin-top: 2px; background: ${({ theme }: any) => theme.shadow}; }
    .bar > div { height: 4px; border-radius: 2px; background: ${({ theme }: any) => theme.primaryLight}; }
    .addcol {
        margin-top: 4px; width: 100%; padding: 5px; border-radius: 4px; cursor: pointer; font-size: 12px; font-weight: 600;
        border: 1px solid ${({ theme }: any) => theme.primaryLight};
        background: transparent;
        color: ${({ theme }: any) => theme.primaryLight};
    }
`;

interface FieldSidebarProps {
    messages: any[];
    panelId: string;
    columns: string[];
    onToggleColumn: (name: string) => void;
    // the panel's query, for top values over the whole range
    expr?: string;
    dataSourceId?: string;
    range?: TimeRange | null;
}

// JSON fields need `| json` on every line in the range: give up after this
const JSON_TIMEOUT_MS = 8000;
const fmt = (n: number) => n.toLocaleString("en-US");

type Stat = { status: "loading" } | { status: "ok"; data: TopValues } | { status: "failed" };

export function FieldSidebar({ messages, panelId, columns, onToggleColumn, expr, dataSourceId, range }: FieldSidebarProps) {
    // top values over the whole range, per field, for the current query and range
    const [stats, setStats] = useState<Record<string, Stat>>({});
    const statKey = `${expr}|${range?.startNs}|${range?.endNs}`;
    useEffect(() => setStats({}), [statKey]);
    const loadStats = (f: FieldInfo) => {
        if (!expr || !dataSourceId || !range || stats[f.name]) return;
        setStats((s) => ({ ...s, [f.name]: { status: "loading" } }));
        fetchTopValues({ dataSourceId, expr, range, field: f.name, kind: f.kind, timeoutMs: f.kind === "json" ? JSON_TIMEOUT_MS : 30000 })
            // nothing counted although the loaded lines have the field: treat as failed
            .then((data) => setStats((s) => ({ ...s, [f.name]: data.present === 0 && f.count > 0 ? { status: "failed" } : { status: "ok", data } })))
            .catch(() => setStats((s) => ({ ...s, [f.name]: { status: "failed" } })));
    };
    const [collapsed, setCollapsed] = useState(false);
    const [search, setSearch] = useState("");
    const [open, setOpen] = useState<string | null>(null);
    const fields = useMemo(() => collectFields(messages), [messages]);
    // offer these fields (and their most common values) in "+ Add filter"
    useEffect(() => {
        publishFields(panelId, fields.map((f) => ({
            name: f.name,
            kind: f.kind,
            values: [...f.values.entries()].sort((a, b) => b[1] - a[1]).slice(0, 50).map(([v]) => v),
        })));
    }, [panelId, fields]);
    const total = messages?.length || 0;
    const q = search.toLowerCase();
    const shown = fields.filter((f) => f.name.toLowerCase().includes(q));
    const selected = columns.map((c) => shown.find((f) => f.name === c) || { name: c, kind: "json" as const, count: 0, values: new Map() });
    const available = shown.filter((f) => !columns.includes(f.name));

    const filter = (f: FieldInfo, op: "=" | "!=", value: string) =>
        requestFilter({ id: panelId, kind: f.kind, field: f.name, op, value });

    const renderField = (f: FieldInfo) => {
        const isOpen = open === f.name;
        const isSel = columns.includes(f.name);
        const stat = stats[f.name];
        const full = stat?.status === "ok" ? stat.data : null;
        // whole range when counted, else the loaded rows
        const top: [string, number][] = full ? full.values : [...f.values.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
        const denom = full ? full.total : total;
        return (
            <div key={f.name}>
                <div className={`field ${isOpen ? "open" : ""} ${isSel ? "selected" : ""}`} onClick={() => { if (!isOpen) loadStats(f); setOpen(isOpen ? null : f.name); }} title={f.name}>
                    <span className={`tok ${f.kind === "label" ? "label" : ""}`} title={f.kind === "label" ? "stream label (fast filter)" : "field in the log line"}>
                        {f.kind === "label" ? "L" : "t"}
                    </span>
                    <span className="fname">{f.name}</span>
                    <button
                        className="colbtn"
                        aria-label={isSel ? `Remove ${f.name} column` : `Add ${f.name} as column`}
                        title={isSel ? "Remove column" : "Add as column"}
                        onClick={(e) => { e.stopPropagation(); onToggleColumn(f.name); }}
                    >
                        {isSel ? "⊖" : "⊕"}
                    </button>
                </div>
                {isOpen && (
                    <div className="details">
                        <div className="dhead">
                            {full
                                ? <>Top {top.length} {top.length === 1 ? "value" : "values"} · in {fmt(full.present)} of {fmt(full.total)} lines <span className="scope">(whole time range)</span></>
                                : <>Top {top.length} {top.length === 1 ? "value" : "values"} · in {f.count} of {total} loaded lines</>}
                        </div>
                        {stat?.status === "loading" && <div className="note">Counting the whole time range…</div>}
                        {stat?.status === "failed" && <div className="note">From the loaded lines only: counting the whole range took too long. Narrow the query or time range for exact numbers.</div>}
                        {top.map(([v, n]) => (
                            <div className="val" key={v}>
                                <div className="vrow">
                                    <span className="vtext" title={v}>{v === "" ? "(empty)" : v}</span>
                                    <span className="pct" title={`${fmt(n)} lines`}>{pct(n, denom)}</span>
                                    <button className="fb" aria-label={`Filter for ${f.name} ${v}`} title="Filter for value" onClick={() => filter(f, "=", v)}>+</button>
                                    <button className="fb" aria-label={`Filter out ${f.name} ${v}`} title="Filter out value" onClick={() => filter(f, "!=", v)}>−</button>
                                </div>
                                <div className="bar"><div style={{ width: `${(100 * n) / Math.max(denom, 1)}%` }} /></div>
                            </div>
                        ))}
                        <button className="addcol" onClick={() => onToggleColumn(f.name)}>{isSel ? "Remove column" : "Add as column"}</button>
                    </div>
                )}
            </div>
        );
    };

    if (collapsed) {
        return (
            <Side collapsed data-qv-sidebar="">
                <div className="top">
                    <button className="collapse" aria-label="Show fields" title="Show fields" onClick={() => setCollapsed(false)}>»</button>
                </div>
            </Side>
        );
    }

    return (
        <Side data-qv-sidebar="">
            <div className="top">
                <input className="search" placeholder="Search field names" value={search} onChange={(e) => setSearch(e.target.value)} />
                <button className="collapse" aria-label="Hide fields" title="Hide fields" onClick={() => setCollapsed(true)}>«</button>
            </div>
            <div className="section">Selected fields</div>
            {selected.length ? selected.map(renderField) : <div className="empty">Pick fields with ⊕ to show them as columns</div>}
            <div className="section">Available fields <span className="pct">({available.length})</span></div>
            {available.map(renderField)}
        </Side>
    );
}
