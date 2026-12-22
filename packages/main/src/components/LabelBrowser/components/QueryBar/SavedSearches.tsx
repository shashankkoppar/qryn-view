// "Saved" next to Share, like Kibana's Open / Save: a popover listing the
// team's saved searches (filter, open, delete) and saving the current query.
import { useEffect, useMemo, useRef, useState } from "react";
import styled from "@emotion/styled";
import { currentSearch, deleteSearch, listSearches, matchSearches, saveSearch, searchExpr, type SavedSearch } from "./searchesApi";

const Wrap: any = styled.span`
    position: relative;
    margin-left: auto;
    display: inline-flex;
    .ss-btn {
        height: 28px; padding: 0 12px; border-radius: 6px; cursor: pointer; font-size: 13px; font-weight: 600;
        border: 1px solid ${({ theme }: any) => theme.primaryLight}; background: transparent;
        color: ${({ theme }: any) => theme.primaryLight}; white-space: nowrap; max-width: 260px;
        overflow: hidden; text-overflow: ellipsis;
    }
`;

const Pop: any = styled.div`
    position: absolute; z-index: 1000; top: 34px; right: 0; width: 460px;
    border-radius: 6px; border: 1px solid ${({ theme }: any) => theme.lightNeutral};
    background: ${({ theme }: any) => theme.background}; box-shadow: 0 6px 18px rgba(0, 0, 0, 0.18);
    font-size: 13px; color: ${({ theme }: any) => theme.hardContrast};
    .title { padding: 12px 14px 8px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.02em; }
    .sec { padding: 8px 14px; }
    .sec + .sec { border-top: 1px solid ${({ theme }: any) => theme.lightNeutral}; }
    input {
        width: 100%; box-sizing: border-box; height: 32px; padding: 0 8px; border-radius: 4px; font-size: 13px;
        border: 1px solid ${({ theme }: any) => theme.lightNeutral};
        background: ${({ theme }: any) => theme.inputBg || theme.background}; color: inherit;
    }
    .list { max-height: 280px; overflow: auto; margin: 8px -14px 0; }
    .item {
        display: flex; align-items: flex-start; gap: 8px; padding: 7px 14px; cursor: pointer;
        &:hover, &.cur { background: ${({ theme }: any) => theme.secondaryNeutral}; }
        .main { flex: 1; min-width: 0; }
        .name { font-weight: 600; }
        .q { font-family: monospace; font-size: 11.5px; color: ${({ theme }: any) => theme.contrast}; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .by { font-size: 11px; color: ${({ theme }: any) => theme.contrast}; }
        .del { border: 0; background: transparent; cursor: pointer; opacity: 0.5; font-size: 14px; color: inherit; &:hover { opacity: 1; color: #bd271e; } }
    }
    .muted { color: ${({ theme }: any) => theme.contrast}; padding: 6px 0; }
    .err { color: #bd271e; padding: 6px 0; }
    .row { display: flex; gap: 8px; margin-top: 6px; }
    .save {
        height: 32px; padding: 0 14px; border-radius: 4px; border: 0; cursor: pointer; font-weight: 600;
        background: #0077cc; color: #fff; white-space: nowrap; &:disabled { opacity: 0.5; cursor: default; }
    }
    label { display: block; font-weight: 600; font-size: 12px; }
`;

const LOADED = (panelId: string) => `qv:saved-search:${panelId}`;

export default function SavedSearches({ expr, panelId, onApply }: { expr: string; panelId: string; onApply: (expr: string) => void }) {
    const [open, setOpen] = useState(false);
    const [list, setList] = useState<SavedSearch[] | null>(null);
    const [error, setError] = useState("");
    const [filter, setFilter] = useState("");
    const [name, setName] = useState("");
    const [busy, setBusy] = useState(false);
    const [loaded, setLoaded] = useState(() => sessionStorage.getItem(LOADED(panelId)) || "");
    const ref = useRef<HTMLSpanElement>(null);

    const refresh = () => listSearches().then((l) => { setList(l); setError(""); }).catch((e) => setError(String(e.message || e)));
    useEffect(() => { refresh(); }, []);
    useEffect(() => {
        if (!open) return;
        refresh();
        const onDown = (e: MouseEvent) => { if (ref.current && !e.composedPath().includes(ref.current)) setOpen(false); };
        const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
        document.addEventListener("mousedown", onDown);
        document.addEventListener("keydown", onKey);
        return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey); };
    }, [open]);

    const cur = useMemo(() => (list ? currentSearch(list, expr, loaded) : undefined), [list, expr, loaded]);
    const shown = useMemo(() => matchSearches(list || [], filter), [list, filter]);
    const remember = (n: string) => { setLoaded(n); try { sessionStorage.setItem(LOADED(panelId), n); } catch { /* */ } };

    const toggle = () => { if (!open) { setFilter(""); setName(cur?.name || loaded || ""); } setOpen(!open); };
    const openSearch = (s: SavedSearch) => { remember(s.name); setOpen(false); onApply(searchExpr(s.url)); };
    const del = async (s: SavedSearch) => {
        if (!window.confirm(`Delete the saved search "${s.name}" for everyone?`)) return;
        try { await deleteSearch(s.id); await refresh(); } catch (e: any) { setError(String(e.message || e)); }
    };
    const exists = list?.find((s) => s.name.trim().toLowerCase() === name.trim().toLowerCase());
    const save = async () => {
        if (!name.trim() || !expr.trim() || busy) return;
        if (exists && searchExpr(exists.url) !== expr && !window.confirm(`Replace the saved search "${exists.name}"?`)) return;
        setBusy(true);
        try { const s = await saveSearch(name, expr); remember(s.name); await refresh(); setOpen(false); }
        catch (e: any) { setError(String(e.message || e)); }
        finally { setBusy(false); }
    };

    return (
        <Wrap ref={ref}>
            <button className="ss-btn" onClick={toggle} aria-expanded={open} title={cur ? `Saved search: ${cur.name}` : "Open or save a search"}>
                {cur ? `★ ${cur.name}` : "Saved searches"}
            </button>
            {open && (
                <Pop role="dialog" aria-label="Saved searches">
                    <div className="title">Saved searches</div>
                    <div className="sec">
                        <input aria-label="Find a saved search" placeholder="Find by name or query" autoFocus value={filter} onChange={(e) => setFilter(e.target.value)} />
                        {error && <div className="err">Saved searches aren't available: {error}</div>}
                        {!error && list === null && <div className="muted">Loading…</div>}
                        {!error && list && !shown.length && <div className="muted">{list.length ? "No saved search matches." : "No saved searches yet. Save the current one below."}</div>}
                        {shown.length > 0 && (
                            <div className="list" role="list">
                                {shown.map((s) => (
                                    <div key={s.id} role="listitem" className={`item${cur?.id === s.id ? " cur" : ""}`} onClick={() => openSearch(s)} title="Open (keeps the time range)">
                                        <div className="main">
                                            <div className="name">{s.name}</div>
                                            <div className="q">{searchExpr(s.url)}</div>
                                            {s.by && <div className="by">by {s.by.replace(/@.*/, "")}</div>}
                                        </div>
                                        <button className="del" aria-label={`Delete saved search ${s.name}`} title="Delete" onClick={(e) => { e.stopPropagation(); del(s); }}>🗑</button>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                    <div className="sec">
                        <label htmlFor="ss-name">Save the current query as</label>
                        <div className="row">
                            <input id="ss-name" placeholder="Name, e.g. Checkout 5xx" value={name} maxLength={100}
                                onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && save()} />
                            <button className="save" disabled={!name.trim() || !expr.trim() || busy || !!error} onClick={save}>
                                {exists ? "Replace" : "Save"}
                            </button>
                        </div>
                    </div>
                </Pop>
            )}
        </Wrap>
    );
}
