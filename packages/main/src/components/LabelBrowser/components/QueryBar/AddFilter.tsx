// Kibana's "+ Add filter" and its filter pills. The popover asks for a
// field (stream labels from qryn plus the JSON fields of the loaded rows), an
// operator (is, is not, exists, does not exist) and a value (with suggestions
// from the panel's time range),
// and Save rewrites and runs the query (filterExpr addFilter). Filters other
// than the quick-filter pills are shown as pills with × to remove them.
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import styled from "@emotion/styled";
import { addFilter, editForm, FILTER_OPS, filterKey, listFilters, opNeedsValue, reapplyFilter, scopeFor, toggleNegate, type ActiveFilter, type FilterOp } from "./filterExpr";
import { knownFields } from "./fieldRegistry";
import { fetchLabels, fetchValues, type Range } from "./labelsApi";

type Field = { name: string; kind: "label" | "json" };

const Wrap: any = styled.div`
    position: relative;
    display: contents;
    .af-add {
        height: 28px;
        padding: 0 8px;
        border: 0;
        background: transparent;
        cursor: pointer;
        font-size: 13px;
        font-weight: 600;
        color: ${({ theme }: any) => theme.primaryLight};
        white-space: nowrap;
        &:hover { text-decoration: underline; }
    }
    .af-pill {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        height: 28px;
        max-width: 360px;
        padding: 0 6px 0 10px;
        border-radius: 14px;
        border: 1px solid ${({ theme }: any) => theme.primaryLight};
        background: ${({ theme }: any) => theme.secondaryNeutral};
        color: ${({ theme }: any) => theme.hardContrast};
        white-space: nowrap;
        .not { color: #bd271e; font-weight: 700; }
        .f { color: ${({ theme }: any) => theme.contrast}; }
        .v { font-weight: 600; overflow: hidden; text-overflow: ellipsis; }
        &.off { border-style: dashed; opacity: 0.6; .f, .v, .not { text-decoration: line-through; } }
        .open { display: inline-flex; gap: 4px; align-items: center; min-width: 0; padding: 0; font-size: 13px; color: inherit; }
        button {
            border: 0; background: transparent; cursor: pointer; padding: 0 2px; font-size: 14px; line-height: 1;
            color: ${({ theme }: any) => theme.contrast};
            &:hover { color: ${({ theme }: any) => theme.hardContrast}; }
        }
    }
`;

const Menu: any = styled.div`
    position: absolute;
    z-index: 1000;
    top: 32px;
    left: 0;
    min-width: 220px;
    padding: 4px 0;
    border-radius: 6px;
    border: 1px solid ${({ theme }: any) => theme.lightNeutral};
    background: ${({ theme }: any) => theme.background};
    box-shadow: 0 6px 18px rgba(0, 0, 0, 0.18);
    font-size: 13px;
    button {
        display: flex; align-items: center; gap: 8px; width: 100%;
        padding: 7px 14px; border: 0; background: transparent; cursor: pointer; text-align: left;
        color: ${({ theme }: any) => theme.hardContrast};
        &:hover:not(:disabled) { background: ${({ theme }: any) => theme.secondaryNeutral}; }
        &:disabled { cursor: default; opacity: 0.45; }
        &.danger { color: #bd271e; }
        .ic { width: 16px; text-align: center; }
    }
    hr { border: 0; border-top: 1px solid ${({ theme }: any) => theme.lightNeutral}; margin: 4px 0; }
`;

const Pop: any = styled.div`
    position: absolute;
    z-index: 1000;
    top: 34px;
    ${({ alignRight }: any) => (alignRight ? "right: 0;" : "left: 0;")}
    width: 440px;
    border-radius: 6px;
    border: 1px solid ${({ theme }: any) => theme.lightNeutral};
    background: ${({ theme }: any) => theme.background};
    box-shadow: 0 6px 18px rgba(0, 0, 0, 0.18);
    font-size: 13px;
    color: ${({ theme }: any) => theme.hardContrast};
    .title {
        padding: 12px 14px;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.02em;
        border-bottom: 1px solid ${({ theme }: any) => theme.lightNeutral};
    }
    .body { padding: 12px 14px; display: grid; grid-template-columns: 1fr 150px; gap: 10px 12px; }
    .full { grid-column: 1 / -1; }
    label { display: block; font-weight: 600; font-size: 12px; margin-bottom: 4px; }
    input, select {
        width: 100%;
        box-sizing: border-box;
        height: 32px;
        padding: 0 8px;
        border-radius: 4px;
        font-size: 13px;
        outline: none;
        border: 1px solid ${({ theme }: any) => theme.lightNeutral};
        background: ${({ theme }: any) => theme.deep};
        color: ${({ theme }: any) => theme.hardContrast};
        &:focus { border-color: ${({ theme }: any) => theme.primaryLight}; }
        &:disabled { opacity: 0.6; }
    }
    .combo { position: relative; }
    .list {
        position: absolute;
        z-index: 1;
        top: 34px;
        left: 0;
        right: 0;
        max-height: 220px;
        overflow-y: auto;
        border-radius: 4px;
        border: 1px solid ${({ theme }: any) => theme.lightNeutral};
        background: ${({ theme }: any) => theme.background};
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
    }
    .opt {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 6px 8px;
        cursor: pointer;
        overflow-wrap: anywhere;
        &.hl { background: ${({ theme }: any) => theme.activeBg}; }
        .tok {
            flex: none; width: 16px; height: 16px; border-radius: 3px; font-size: 10px; line-height: 16px; text-align: center;
            background: ${({ theme }: any) => theme.neutral};
            color: ${({ theme }: any) => theme.contrast};
            &.label { background: #0077cc; color: #fff; }
        }
    }
    .muted { padding: 6px 8px; font-size: 12px; color: ${({ theme }: any) => theme.contrast}; }
    .foot {
        display: flex;
        justify-content: flex-end;
        gap: 8px;
        padding: 10px 14px 12px;
        button { height: 32px; padding: 0 16px; border-radius: 4px; font-size: 13px; font-weight: 600; cursor: pointer; }
        .cancel { border: 0; background: transparent; color: ${({ theme }: any) => theme.primaryLight}; }
        .save { border: 0; background: ${({ theme }: any) => theme.primaryLight}; color: #fff; &:disabled { opacity: 0.45; cursor: default; } }
    }
`;

// A text input with a filtered suggestion list (arrow keys + Enter, or click).
function Combo({ id, value, placeholder, options, onPick, onType, onEnter, autoFocus, render }: {
    id: string;
    value: string;
    placeholder: string;
    options: string[];
    onPick: (v: string) => void;
    onType: (v: string) => void;
    onEnter?: () => void;
    autoFocus?: boolean;
    render?: (v: string) => ReactNode;
}) {
    const [open, setOpen] = useState(false);
    const [hl, setHl] = useState(0);
    const shown = useMemo(() => {
        const q = value.toLowerCase();
        return options.filter((o) => o.toLowerCase().includes(q)).slice(0, 200);
    }, [options, value]);
    const pick = (v: string) => { onPick(v); setOpen(false); };
    return (
        <div className="combo">
            <input
                id={id}
                autoFocus={autoFocus}
                autoComplete="off"
                placeholder={placeholder}
                value={value}
                onFocus={() => setOpen(true)}
                onBlur={() => setTimeout(() => setOpen(false), 150)}
                onChange={(e) => { onType(e.target.value); setOpen(true); setHl(0); }}
                onKeyDown={(e) => {
                    if (e.key === "ArrowDown") { e.preventDefault(); setOpen(true); setHl(Math.min(hl + 1, shown.length - 1)); }
                    else if (e.key === "ArrowUp") { e.preventDefault(); setHl(Math.max(hl - 1, 0)); }
                    else if (e.key === "Enter") {
                        e.preventDefault();
                        if (open && shown[hl] && shown[hl] !== value) pick(shown[hl]);
                        else { setOpen(false); onEnter?.(); }
                    } else if (e.key === "Escape" && open) { e.stopPropagation(); setOpen(false); }
                }}
            />
            {open && shown.length > 0 && (
                <div className="list" role="listbox">
                    {shown.map((o, i) => (
                        <div key={o} role="option" aria-selected={i === hl} className={`opt ${i === hl ? "hl" : ""}`} onMouseEnter={() => setHl(i)} onMouseDown={(e) => { e.preventDefault(); pick(o); }}>
                            {render ? render(o) : o}
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}

function FilterPopover({ expr: current, edit, url, panelId, range, onApply, onClose, alignRight }: {
    alignRight: boolean; range?: () => Range; expr: string; url: string; panelId: string; onApply: (expr: string) => void; onClose: () => void;
    edit?: ActiveFilter; // editing this pill: the form starts with it, Save replaces it
}) {
    const start = edit ? editForm(edit) : null;
    const expr = edit ? edit.remove : current;
    const [labels, setLabels] = useState<string[]>([]);
    const [field, setField] = useState(edit?.field || "");
    const [op, setOp] = useState<FilterOp>(start?.op || "is");
    const [value, setValue] = useState(start?.value || "");
    const [values, setValues] = useState<string[]>([]);
    const known = useMemo(() => knownFields(panelId), [panelId]);
    const [span] = useState(() => range?.()); // the panel's time range when opened

    useEffect(() => {
        let alive = true;
        fetchLabels(url, span).then((l) => alive && setLabels(l)).catch(() => {});
        return () => { alive = false; };
    }, [url]);

    // stream labels (qryn's, plus any in the rows) first, then the rows' JSON fields
    const fields: Field[] = useMemo(() => {
        const out = new Map<string, Field>();
        for (const l of labels) out.set(l, { name: l, kind: "label" });
        for (const f of known) if (!out.has(f.name)) out.set(f.name, { name: f.name, kind: f.kind });
        // (only names qryn lists are stream labels; the rows' others are filtered as JSON fields)
        return [...out.values()].sort((a, b) => (a.kind === b.kind ? a.name.localeCompare(b.name) : a.kind === "label" ? -1 : 1));
    }, [labels, known]);
    const byName = useMemo(() => new Map(fields.map((f) => [f.name, f])), [fields]);
    const chosen: Field | null = !field.trim() ? null
        : edit && field.trim() === edit.field ? { name: edit.field, kind: edit.kind === "label" ? "label" : "json" }
        : byName.get(field.trim()) || { name: field.trim(), kind: "json" };

    // value suggestions: label values from qryn (scoped by the other filters), else the rows' values
    useEffect(() => {
        setValues([]);
        if (!chosen) return;
        const fromRows = known.find((f) => f.name === chosen.name)?.values || [];
        if (chosen.kind !== "label") { setValues(fromRows); return; }
        let alive = true;
        fetchValues(url, chosen.name, scopeFor(expr, chosen.name), span)
            .then((v) => alive && setValues(v))
            .catch(() => alive && setValues(fromRows));
        return () => { alive = false; };
    }, [chosen?.name, chosen?.kind, url]);

    const ready = !!chosen && (!opNeedsValue(op) || value !== "");
    const save = () => {
        if (!ready || !chosen) return;
        onApply(addFilter(expr, chosen.kind, chosen.name, op, value));
        onClose();
    };

    return (
        <Pop alignRight={alignRight} role="dialog" aria-label="Edit filter" onKeyDown={(e: any) => e.key === "Escape" && onClose()}>
            <div className="title">Edit filter</div>
            <div className="body">
                <div>
                    <label htmlFor="af-field">Field</label>
                    <Combo
                        id="af-field"
                        autoFocus={!edit}
                        value={field}
                        placeholder="Select a field first"
                        options={fields.map((f) => f.name)}
                        onType={setField}
                        onPick={(v) => { setField(v); setValue(""); }}
                        render={(n) => {
                            const k = byName.get(n)?.kind;
                            return (<><span className={`tok ${k === "label" ? "label" : ""}`} title={k === "label" ? "stream label" : "JSON field"}>{k === "label" ? "L" : "t"}</span>{n}</>);
                        }}
                    />
                </div>
                <div>
                    <label htmlFor="af-op">Operator</label>
                    <select id="af-op" value={op} disabled={!chosen} onChange={(e) => setOp(e.target.value as FilterOp)}>
                        {FILTER_OPS.map((o) => <option key={o} value={o}>{o}</option>)}
                    </select>
                </div>
                {chosen && opNeedsValue(op) && (
                    <div className="full">
                        <label htmlFor="af-value">Value</label>
                        <Combo id="af-value" autoFocus={!!edit} value={value} placeholder="Enter a value" options={values} onType={setValue} onPick={setValue} onEnter={save} />
                    </div>
                )}
                {chosen && !fields.some((f) => f.name.toLowerCase().includes(chosen.name.toLowerCase())) && (
                    <div className="full muted">Not in the loaded lines; filtered as a JSON field.</div>
                )}
            </div>
            <div className="foot">
                <button className="cancel" onClick={onClose}>Cancel</button>
                <button className="save" disabled={!ready} onClick={save}>Save</button>
            </div>
        </Pop>
    );
}

type Disabled = ActiveFilter & { key: string };
const disabledKey = (panelId: string) => `qv:disabled-filters:${panelId}`;

function loadDisabled(panelId: string): Disabled[] {
    try { return JSON.parse(sessionStorage.getItem(disabledKey(panelId)) || "[]"); } catch { return []; }
}

/** Close on a mousedown outside `ref` while `open`. */
function useOutside(ref: { current: HTMLElement | null }, open: boolean, close: () => void) {
    useEffect(() => {
        if (!open) return;
        // composedPath, not contains(): picking a suggestion removes it from the DOM
        // before this runs, and a detached target would look like an outside click
        const onDown = (e: MouseEvent) => { if (ref.current && !e.composedPath().includes(ref.current)) close(); };
        const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
        document.addEventListener("mousedown", onDown);
        document.addEventListener("keydown", onKey);
        return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey); };
    }, [open]);
}

/** A filter pill; a click opens Kibana's menu: edit, exclude/include, disable/enable, delete. */
function FilterChip({ f, off, expr, url, panelId, range, onApply, onDisable, onEnable, onForget }: {
    f: ActiveFilter; off: boolean; expr: string; url: string; panelId: string; range?: () => Range;
    onApply: (expr: string) => void; onDisable: () => void; onEnable: () => void; onForget: () => void;
}) {
    const [mode, setMode] = useState<"" | "menu" | "edit">("");
    const ref = useRef<HTMLSpanElement>(null);
    useOutside(ref, mode !== "", () => setMode(""));
    const close = () => setMode("");
    const canEdit = !off && !!editForm(f);
    const label = `${f.negate ? "NOT " : ""}${f.field}: ${f.text}`;
    return (
        <span ref={ref} style={{ position: "relative", display: "inline-flex" }}>
            <span className={`af-pill${off ? " off" : ""}`} title={off ? `${label} (disabled)` : label}>
                <button className="open" aria-label={`Filter actions ${f.field}`} aria-expanded={mode === "menu"} onClick={() => setMode(mode ? "" : "menu")}>
                    {f.negate && <span className="not">NOT</span>}
                    <span className="f">{f.field}:</span>
                    <span className="v">{f.text}</span>
                </button>
                <button aria-label={`Remove filter ${f.field}`} onClick={() => (off ? onForget() : onApply(f.remove))}>×</button>
            </span>
            {mode === "menu" && (
                <Menu role="menu" aria-label={`Actions for ${f.field}`}>
                    <button role="menuitem" disabled={!canEdit} title={canEdit ? "" : "Edit the query text for this kind of filter"} onClick={() => setMode("edit")}><span className="ic">✎</span>Edit filter</button>
                    <button role="menuitem" onClick={() => {
                        close();
                        // a disabled pill comes back the other way round
                        if (off) onForget();
                        onApply(toggleNegate(off ? { ...f, remove: expr } : f));
                    }}>
                        <span className="ic">{f.negate ? "⊕" : "⊖"}</span>{f.negate ? "Include results" : "Exclude results"}
                    </button>
                    <button role="menuitem" onClick={() => { close(); off ? onEnable() : onDisable(); }}>
                        <span className="ic">{off ? "◉" : "◌"}</span>{off ? "Re-enable" : "Temporarily disable"}
                    </button>
                    <hr />
                    <button role="menuitem" className="danger" onClick={() => { close(); off ? onForget() : onApply(f.remove); }}><span className="ic">🗑</span>Delete</button>
                </Menu>
            )}
            {mode === "edit" && (
                <FilterPopover alignRight={false} range={range} expr={expr} edit={f} url={url} panelId={panelId} onApply={onApply} onClose={close} />
            )}
        </span>
    );
}

export default function AddFilter({ expr, url, panelId, range, onApply }: {
    expr: string; url: string; panelId: string; range?: () => Range; onApply: (expr: string) => void;
}) {
    const [open, setOpen] = useState(false);
    const [alignRight, setAlignRight] = useState(false);
    const ref = useRef<HTMLSpanElement>(null);
    const toggle = () => {
        // open leftwards when there's no room for the popover on the right
        const r = ref.current?.getBoundingClientRect();
        setAlignRight(!!r && r.left + 460 > window.innerWidth);
        setOpen(!open);
    };
    const active = useMemo(() => listFilters(expr), [expr]);
    useOutside(ref, open, () => setOpen(false));

    // temporarily disabled filters: out of the query, kept as struck-through pills (per panel, this tab)
    const [disabled, setDisabledState] = useState<Disabled[]>(() => loadDisabled(panelId));
    const setDisabled = (d: Disabled[]) => {
        setDisabledState(d);
        try { sessionStorage.setItem(disabledKey(panelId), JSON.stringify(d)); } catch { /* private mode */ }
    };
    const activeKeys = useMemo(() => new Set(active.map(filterKey)), [active]);
    const shownOff = disabled.filter((d) => !activeKeys.has(d.key)); // re-added by hand: show it once, as active
    const forget = (key: string) => setDisabled(disabled.filter((d) => d.key !== key));

    return (
        <Wrap>
            {active.map((f, i) => (
                <FilterChip key={`on:${filterKey(f)}:${i}`} f={f} off={false} expr={expr} url={url} panelId={panelId} range={range} onApply={onApply}
                    onDisable={() => { setDisabled([...disabled.filter((d) => d.key !== filterKey(f)), { ...f, key: filterKey(f) }]); onApply(f.remove); }}
                    onEnable={() => {}} onForget={() => {}} />
            ))}
            {shownOff.map((d) => (
                <FilterChip key={`off:${d.key}`} f={d} off expr={expr} url={url} panelId={panelId} range={range} onApply={onApply}
                    onDisable={() => {}} onEnable={() => { forget(d.key); onApply(reapplyFilter(expr, d)); }} onForget={() => forget(d.key)} />
            ))}
            <span ref={ref} style={{ position: "relative" }}>
                <button className="af-add" onClick={toggle}>+ Add filter</button>
                {open && <FilterPopover alignRight={alignRight} range={range} expr={expr} url={url} panelId={panelId} onApply={onApply} onClose={() => setOpen(false)} />}
            </span>
        </Wrap>
    );
}
