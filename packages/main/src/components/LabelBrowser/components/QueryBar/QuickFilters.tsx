// Kibana-style quick filters under the query bar. One pill per common
// label (cluster, namespace, container, level by default; QUICK_FILTERS); click it, type to search the
// values (scoped by the other filters and the time range) and tick one or more: the query is
// rewritten (label="a", or label=~"a|b" for several) and run straight away.
// "×" or Clear removes the filter.
// "+ Add filter" (AddFilter.tsx) adds any other filter, shown as pills.
// Also the free-text search box (like Kibana's search bar) and the Share button.
import { useEffect, useMemo, useRef, useState } from "react";
import styled from "@emotion/styled";
import { getFilterValues, getSearch, scopeFor, setFilterValues, setSearch } from "./filterExpr";
import SavedSearches from "./SavedSearches";
import AddFilter from "./AddFilter";
import { QUICK_FILTERS } from "../../../../appConfig";
import { fetchValues, type Range } from "./labelsApi";

const FILTERS = QUICK_FILTERS;

const Bar: any = styled.div`
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    padding: 4px 8px 8px;
    font-family: Inter, system-ui, -apple-system, "Segoe UI", Helvetica, Arial, sans-serif;
    font-size: 13px;
    .qf-title { color: ${({ theme }: any) => theme.contrast}; font-size: 12px; margin-right: 2px; }
    .qf-search {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        height: 28px;
        flex: 0 1 380px;
        min-width: 200px;
        padding: 0 8px;
        margin-right: 6px;
        border-radius: 6px;
        border: 1px solid ${({ theme, searching }: any) => (searching ? theme.primaryLight : theme.lightNeutral)};
        background: ${({ theme }: any) => theme.deep};
        color: ${({ theme }: any) => theme.contrast};
        &:focus-within { border-color: ${({ theme }: any) => theme.primaryLight}; }
        input {
            flex: 1;
            min-width: 0;
            border: 0;
            outline: none;
            background: transparent;
            font-size: 13px;
            color: ${({ theme }: any) => theme.hardContrast};
        }
        .clear { border: 0; background: transparent; cursor: pointer; padding: 0; font-size: 14px; color: ${({ theme }: any) => theme.contrast}; }
    }
    .qf-share {
        height: 28px;
        padding: 0 12px;
        border-radius: 6px;
        cursor: pointer;
        font-size: 13px;
        font-weight: 600;
        border: 1px solid ${({ theme }: any) => theme.primaryLight};
        background: transparent;
        color: ${({ theme }: any) => theme.primaryLight};
        white-space: nowrap;
    }
`;

const Pill: any = styled.div`
    position: relative;
    .pill {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        height: 28px;
        padding: 0 8px 0 10px;
        border-radius: 14px;
        cursor: pointer;
        border: 1px solid ${({ theme, active }: any) => (active ? theme.primaryLight : theme.lightNeutral)};
        background: ${({ theme, active }: any) => (active ? theme.secondaryNeutral : theme.deep)};
        color: ${({ theme }: any) => theme.hardContrast};
        white-space: nowrap;
        &:hover { border-color: ${({ theme }: any) => theme.primaryLight}; }
    }
    .name { color: ${({ theme }: any) => theme.contrast}; }
    .value { font-weight: 600; max-width: 240px; overflow: hidden; text-overflow: ellipsis; }
    .x {
        border: 0; background: transparent; cursor: pointer; padding: 0 2px; font-size: 14px; line-height: 1;
        color: ${({ theme }: any) => theme.contrast};
        &:hover { color: ${({ theme }: any) => theme.hardContrast}; }
    }
    .menu {
        position: absolute;
        z-index: 1000;
        top: 32px;
        left: 0;
        width: 300px;
        max-height: 340px;
        display: flex;
        flex-direction: column;
        border-radius: 6px;
        border: 1px solid ${({ theme }: any) => theme.lightNeutral};
        background: ${({ theme }: any) => theme.background};
        box-shadow: 0 6px 18px rgba(0, 0, 0, 0.18);
    }
    .search {
        margin: 8px;
        padding: 6px 8px;
        border-radius: 4px;
        font-size: 13px;
        border: 1px solid ${({ theme }: any) => theme.lightNeutral};
        background: ${({ theme }: any) => theme.deep};
        color: ${({ theme }: any) => theme.hardContrast};
        outline: none;
        &:focus { border-color: ${({ theme }: any) => theme.primaryLight}; }
    }
    .head {
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 0 10px 4px;
        font-size: 12px;
        color: ${({ theme }: any) => theme.contrast};
        button { border: 0; background: transparent; cursor: pointer; font-size: 12px; font-weight: 600; color: ${({ theme }: any) => theme.primaryLight}; }
    }
    .list { overflow-y: auto; padding: 0 4px 6px; }
    .opt {
        padding: 6px 8px;
        border-radius: 4px;
        cursor: pointer;
        overflow-wrap: anywhere;
        color: ${({ theme }: any) => theme.hardContrast};
        &:hover, &.hl { background: ${({ theme }: any) => theme.activeBg}; }
        display: flex;
        align-items: center;
        gap: 8px;
        input { margin: 0; flex: none; accent-color: ${({ theme }: any) => theme.primaryLight}; pointer-events: none; }
        &.sel { color: ${({ theme }: any) => theme.primaryLight}; font-weight: 600; }
    }
    .muted { padding: 8px 10px; color: ${({ theme }: any) => theme.contrast}; font-size: 12px; }
`;


function FilterPill({ label, title, expr, url, range, onApply }: {
    label: string; title: string; expr: string; url: string; range?: () => Range; onApply: (expr: string) => void;
}) {
    const picked = getFilterValues(expr, label);
    const [open, setOpen] = useState(false);
    const [search, setSearch] = useState("");
    const [values, setValues] = useState<string[] | null>(null);
    const [error, setError] = useState("");
    const [hl, setHl] = useState(0);
    const ref = useRef<HTMLDivElement>(null);
    const scope = scopeFor(expr, label);

    useEffect(() => {
        if (!open) return;
        let alive = true;
        setValues(null);
        setError("");
        fetchValues(url, label, scope, range?.())
            .then((v) => alive && setValues(v))
            .catch((e) => alive && setError(String(e.message || e)));
        return () => { alive = false; };
    }, [open, url, label, scope]);

    useEffect(() => {
        const close = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
        const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
        document.addEventListener("mousedown", close);
        document.addEventListener("keydown", esc);
        return () => {
            document.removeEventListener("mousedown", close);
            document.removeEventListener("keydown", esc);
        };
    }, []);

    const shown = useMemo(() => {
        const q = search.toLowerCase();
        // ticked values first (also ones not in the last 24h of values), then the rest
        const all = [...picked, ...(values || []).filter((v) => !picked.includes(v))];
        return all.filter((v) => v.toLowerCase().includes(q)).slice(0, 300);
    }, [values, search, picked.join("|")]);

    // tick / untick a value; the menu stays open to pick more
    const toggle = (v: string) =>
        onApply(setFilterValues(expr, label, picked.includes(v) ? picked.filter((x) => x !== v) : [...picked, v]));
    const clear = () => {
        setOpen(false);
        setSearch("");
        onApply(setFilterValues(expr, label, []));
    };
    const summary = picked.length > 2 ? `${picked.slice(0, 2).join(", ")} +${picked.length - 2}` : picked.join(", ");

    return (
        <Pill active={picked.length > 0} ref={ref}>
            <span className="pill" role="button" aria-label={`${title} filter`} onClick={() => { setOpen(!open); setHl(0); }}>
                <span className="name">{title}{picked.length ? ":" : ""}</span>
                {picked.length ? <span className="value" title={picked.join(", ")}>{summary}</span> : <span className="name">▾</span>}
                {picked.length > 0 && (
                    <button className="x" aria-label={`Remove ${title} filter`} onClick={(e) => { e.stopPropagation(); clear(); }}>×</button>
                )}
            </span>
            {open && (
                <div className="menu">
                    <input
                        className="search"
                        autoFocus
                        placeholder={`Search ${title.toLowerCase()}…`}
                        value={search}
                        onChange={(e) => { setSearch(e.target.value); setHl(0); }}
                        onKeyDown={(e) => {
                            if (e.key === "ArrowDown") { e.preventDefault(); setHl(Math.min(hl + 1, shown.length - 1)); }
                            else if (e.key === "ArrowUp") { e.preventDefault(); setHl(Math.max(hl - 1, 0)); }
                            else if (e.key === "Enter" && shown[hl]) { e.preventDefault(); toggle(shown[hl]); }
                            else if (e.key === "Escape") setOpen(false);
                        }}
                    />
                    <div className="head">
                        <span>{picked.length ? `${picked.length} selected` : "Pick one or more"}</span>
                        {picked.length > 0 && <button onClick={clear}>Clear</button>}
                    </div>
                    <div className="list">
                        {error && <div className="muted">Could not load values: {error}</div>}
                        {!error && values === null && <div className="muted">Loading…</div>}
                        {!error && values !== null && shown.length === 0 && <div className="muted">No values{scope ? " for the other filters" : ""}</div>}
                        {shown.map((v, i) => (
                            <div key={v} role="option" aria-selected={picked.includes(v)} className={`opt ${i === hl ? "hl" : ""} ${picked.includes(v) ? "sel" : ""}`} onMouseEnter={() => setHl(i)} onClick={() => toggle(v)}>
                                <input type="checkbox" readOnly tabIndex={-1} checked={picked.includes(v)} />
                                <span>{v}</span>
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </Pill>
    );
}

// Search box: Enter runs the query with a case-insensitive search for the text.
function SearchBox({ expr, onApply }: { expr: string; onApply: (expr: string) => void }) {
    const current = getSearch(expr);
    const [text, setText] = useState(current);
    useEffect(() => setText(current), [current]);
    const run = (v: string) => onApply(setSearch(expr, v));
    return (
        <label className="qf-search" title="Search the log lines (case-insensitive). Enter to run.">
            <span aria-hidden>🔍</span>
            <input
                aria-label="Search logs"
                placeholder="Search logs, e.g. a trace id"
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                    if (e.key === "Enter") run(text);
                    if (e.key === "Escape") setText(current);
                }}
            />
            {current && (
                <button className="clear" aria-label="Clear search" title="Clear search" onClick={() => run("")}>
                    ×
                </button>
            )}
        </label>
    );
}

function ShareButton({ onShare }: { onShare: () => Promise<boolean> }) {
    const [state, setState] = useState<"" | "copied" | "failed">("");
    const click = async () => {
        setState((await onShare()) ? "copied" : "failed");
        setTimeout(() => setState(""), 2500);
    };
    return (
        <button className="qf-share" onClick={click} title="Copy a link to this query and time range">
            {state === "copied" ? "Link copied ✓" : state === "failed" ? "Couldn't copy" : "Share"}
        </button>
    );
}

export default function QuickFilters({
    expr,
    url,
    panelId,
    range,
    onApply,
    onShare,
}: {
    expr: string;
    url: string;
    panelId: string;
    range?: () => Range;
    onApply: (expr: string) => void;
    onShare?: () => Promise<boolean>;
}) {
    return (
        <Bar searching={!!getSearch(expr || "")}>
            <SearchBox expr={expr || ""} onApply={onApply} />
            <span className="qf-title">Filters</span>
            {FILTERS.map((f) => (
                <FilterPill key={f.label} label={f.label} title={f.title} expr={expr || ""} url={url} range={range} onApply={onApply} />
            ))}
            <AddFilter expr={expr || ""} url={url} panelId={panelId} range={range} onApply={onApply} />
            <SavedSearches expr={expr || ""} panelId={panelId} onApply={onApply} />
            {onShare && <ShareButton onShare={onShare} />}
        </Bar>
    );
}
