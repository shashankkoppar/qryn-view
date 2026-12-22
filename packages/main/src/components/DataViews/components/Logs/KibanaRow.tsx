// Kibana Discover-style log row.
// Collapsed: caret, timestamp, level badge, container chip, the fields chosen as
// columns in the field sidebar, and the message (taken from the JSON body when
// the line is JSON). Without columns, a Kibana _source-style summary of the
// line's fields (key: value, two lines) sits under the message. Expanded: a document viewer with "Table" (labels and JSON
// fields, each with + / - filters that run straight away) and "JSON" tabs.
import { formatTs, tsTitle, useTz } from "./timeFormat";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useSelector } from "react-redux";
import styled from "@emotion/styled";
import { LEVEL_COLORS, LEVEL_COLORS_DARK, levelOf } from "./helpers";
import { jsonFieldName, requestFilter, type FilterRequest } from "../../../LabelBrowser/components/QueryBar/filterExpr";
import { buildContextLink, buildDocLink } from "../../../LabelBrowser/components/QueryBar/shortLink";
import { traceLinkFor } from "./traceLink";
import { structureMessage, type Structured } from "./messageFormat";

const MESSAGE_KEYS = ["message", "msg", "log", "error_message", "error", "err"];
// stream labels worth a chip in the collapsed row, in order of preference
const CHIP_LABELS = ["container", "app", "service_name"];

/** The container chip text of a row. */
export function chipOf(tags: Record<string, string> | undefined): string | undefined {
    return CHIP_LABELS.map((k) => tags?.[k]).find(Boolean);
}

/**
 * Width of the container column (px) for a set of rows: fits the longest chip
 * (12px text ~6.8px a character, plus padding), 60-200px, so messages line up
 * without a wide empty gap after short names. Longer names get an ellipsis.
 */
// Sized for most names (80th percentile), not the longest: one long name
// further down shouldn't push every message right. Longer names are cut
// with "…" (the full name is the chip's tooltip).
export function chipColumnWidth(messages: { tags?: Record<string, string> }[]): number {
    const lens = (messages || []).map((m) => (chipOf(m?.tags) || "").length).filter((n) => n > 0).sort((a, b) => a - b);
    const typical = lens.length ? lens[Math.min(lens.length - 1, Math.floor(lens.length * 0.8))] : 0;
    return Math.min(130, Math.max(60, Math.ceil(typical * 6.8 + 16)));
}

// short level names that fit the fixed-width badge column (like Kibana)
const BADGE_TEXT: Record<string, string> = { warning: "warn", critical: "crit" };

type Json = Record<string, unknown>;

export function parseLine(text: string): Json | null {
    const t = (text || "").trim();
    if (!t.startsWith("{")) return null;
    try {
        const v = JSON.parse(t);
        return v && typeof v === "object" && !Array.isArray(v) ? (v as Json) : null;
    } catch {
        return null;
    }
}

export function messageOf(body: Json | null, text: string): string {
    if (body) {
        for (const k of MESSAGE_KEYS) {
            const v = body[k];
            if (typeof v === "string" && v.trim()) return v;
        }
    }
    return text;
}

// The line's real stream labels. With `| json` in the query qryn returns every
// extracted JSON field as a label too (kubernetes.host as kubernetes_host);
// those are dropped here so they're shown and filtered as JSON fields.
export function streamLabels(tags: Record<string, string> | undefined, body: Json | null): Record<string, string> {
    if (!tags || !body) return tags || {};
    const extracted = new Map(flatten(body).map(([k, v]) => [jsonFieldName(k), v]));
    // same name and value as a JSON field: extracted (a real label with another value stays)
    return Object.fromEntries(Object.entries(tags).filter(([k, v]) => extracted.get(k) !== v));
}

// the JSON field messageOf took the message from, if any
export function messageKeyOf(body: Json | null): string | undefined {
    return body ? MESSAGE_KEYS.find((k) => typeof body[k] === "string" && (body[k] as string).trim()) : undefined;
}

// Fields shown first in the row's _source summary (stream labels or JSON fields).
const SOURCE_FIRST = ["cluster", "namespace", "kubernetes.pod_name", "kubernetes.host"];
// Stream labels that are only noise when reading a line.
const SOURCE_SKIP = /^(security_istio_io_|networking_istio_io_|service_istio_io_|pod_template_hash$|topology_kubernetes_io_region$)/;
// JSON fields already shown elsewhere in the row (the timestamp column).
const SOURCE_SKIP_FIELDS = new Set(["time", "@timestamp"]);

// Kibana Discover's _source column: every field of the line as key: value, the
// most useful first (cluster, namespace, pod, node), then the line's own JSON
// fields, then the other stream labels (A–Z). The message itself is left out (it is
// shown above), as are noisy Istio/topology labels.
export function sourcePairs(tags: Record<string, string> | undefined, fields: [string, string][], messageKey?: string): [string, string][] {
    const labels = Object.entries(tags || {})
        .filter(([k]) => !SOURCE_SKIP.test(k))
        .sort(([a], [b]) => a.localeCompare(b)); // qryn returns labels in no fixed order
    const json = fields.filter(([k]) => k !== messageKey && !SOURCE_SKIP_FIELDS.has(k));
    const all = new Map<string, string>();
    const lookup = (k: string) => tags?.[k] ?? json.find(([f]) => f === k)?.[1];
    for (const k of SOURCE_FIRST) {
        const v = lookup(k);
        if (v !== undefined && v !== "") all.set(k, v);
    }
    for (const [k, v] of json) if (!all.has(k)) all.set(k, v);
    for (const [k, v] of labels) if (!all.has(k)) all.set(k, v);
    return [...all];
}

function StructuredMessage({ s, search }: { s: Structured; search: string }) {
    return (
        <div className="mstruct">
            {s.lead && <div className="lead">{markMatches(s.lead, search)}</div>}
            {s.sections.map((sec, i) => (
                <div className="sec" key={i}>
                    {sec.name && <div className="sname">{sec.name}</div>}
                    {sec.pairs ? (
                        <div className="pairs">
                            {sec.pairs.map(([k, v], j) => (
                                <div className="pair" key={j}>
                                    <span className="pk" title={k}>{markMatches(k, search)}</span>
                                    <span className="pv">{markMatches(v, search)}</span>
                                </div>
                            ))}
                        </div>
                    ) : (
                        <div className="stext">{markMatches(sec.text, search)}</div>
                    )}
                </div>
            ))}
        </div>
    );
}

// small line icons (Kibana-like): magnifier +/-, column, "field present"
const ICON = {
    plus: "M7 3.5v7M3.5 7h7M7 12.5a5.5 5.5 0 1 0 0-11 5.5 5.5 0 0 0 0 11zM11 11l3.5 3.5",
    minus: "M3.5 7h7M7 12.5a5.5 5.5 0 1 0 0-11 5.5 5.5 0 0 0 0 11zM11 11l3.5 3.5",
    column: "M2 2.5h12v11H2zM6.5 2.5v11M9.5 6.5h3M9.5 9.5h3",
    exists: "M2 3h12l-4.5 5.5V13l-3-1.5v-3z",
};
function Icon({ d }: { d: string }) {
    return (
        <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d={d} />
        </svg>
    );
}

function CopyButton({ text }: { text: string }) {
    const [done, setDone] = useState(false);
    const copy = async () => {
        try {
            await navigator.clipboard.writeText(text);
            setDone(true);
            setTimeout(() => setDone(false), 1500);
        } catch { /* clipboard blocked: nothing to do */ }
    };
    return <button className="copy" onClick={copy}>{done ? "Copied ✓" : "Copy"}</button>;
}

function SourceSummary({ pairs, search }: { pairs: [string, string][]; search: string }) {
    if (!pairs.length) return null;
    return (
        <span className="src">
            {pairs.map(([k, v]) => (
                <span key={k}>
                    <span className="k">{k}:</span>
                    <span className="v">{markMatches(v, search)}</span>{" "}
                </span>
            ))}
        </span>
    );
}

export function flatten(obj: unknown, prefix = "", out: [string, string][] = []): [string, string][] {
    if (obj && typeof obj === "object" && !Array.isArray(obj)) {
        for (const [k, v] of Object.entries(obj as Json)) flatten(v, prefix ? `${prefix}.${k}` : k, out);
    } else if (prefix) {
        out.push([prefix, typeof obj === "string" ? obj : JSON.stringify(obj)]);
    }
    return out;
}

function typeToken(value: string): string {
    if (/^-?\d+(\.\d+)?$/.test(value)) return "#";
    if (value === "true" || value === "false") return "b";
    return "t";
}

// small JSON syntax highlighter (keys / strings / numbers / literals)
function highlight(json: string): ReactNode[] {
    const re = /("(?:\\.|[^"\\])*")(\s*:)?|\b(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)\b|\b(true|false|null)\b/g;
    const out: ReactNode[] = [];
    let last = 0;
    let m: RegExpExecArray | null;
    let i = 0;
    while ((m = re.exec(json))) {
        if (m.index > last) out.push(json.slice(last, m.index));
        if (m[1] && m[2]) out.push(<span key={i++} className="j-key">{m[1]}</span>, m[2]);
        else if (m[1]) out.push(<span key={i++} className="j-str">{m[1]}</span>);
        else if (m[3]) out.push(<span key={i++} className="j-num">{m[3]}</span>);
        else if (m[4]) out.push(<span key={i++} className="j-lit">{m[4]}</span>);
        last = re.lastIndex;
    }
    out.push(json.slice(last));
    return out;
}

const Row: any = styled.div`
    font-family: Inter, system-ui, -apple-system, "Segoe UI", Helvetica, Arial, sans-serif;
    font-size: 13px;
    color: ${({ theme }: any) => theme.hardContrast};
    border-bottom: 1px solid ${({ theme }: any) => theme.lightNeutral};
    border-left: 3px solid ${({ levelColor }: any) => levelColor};
    background: ${({ theme, open }: any) => (open ? theme.lightActiveBg : "transparent")};
    /* the line "View surrounding logs" was opened for */
    ${({ anchor }: any) => (anchor ? "box-shadow: inset 0 0 0 2px #fec514; background: rgba(254, 197, 20, 0.14);" : "")}
    .summary {
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 7px 12px 7px 8px;
        cursor: pointer;
        min-height: 26px;
        &:hover { background: ${({ theme }: any) => theme.activeBg}; }
        &.single { cursor: default; &:hover { background: transparent; } .caret { visibility: hidden; } }
        /* message + _source summary: keep time, level and container on the first line */
        &:not(.grid) {
            align-items: flex-start;
            .badge { width: 58px; box-sizing: border-box; margin-top: 1px; }
            .chip { margin-top: 1px; }
            .ts, .caret { line-height: 20px; }
        }
        /* selected fields: aligned columns under ColumnHeader, like Kibana */
        &.grid {
            display: grid;
            column-gap: 10px;
            align-items: ${({ open }: any) => (open ? "start" : "center")};
            > * { min-width: 0; }
            .chip { max-width: 100%; justify-self: start; }
            .badge { justify-self: start; }
        }
    }
    .cell {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        font-size: 12px;
        line-height: 18px;
        color: ${({ theme }: any) => theme.hardContrast};
        &.empty { color: ${({ theme }: any) => theme.contrast}; }
        position: relative;
        .cf {
            display: none;
            position: absolute;
            right: 0;
            top: 50%;
            transform: translateY(-50%);
            gap: 2px;
            padding-left: 6px;
            background: ${({ theme }: any) => theme.activeBg};
        }
        &:hover .cf { display: inline-flex; }
        .cf button {
            width: 18px;
            height: 18px;
            padding: 0;
            border-radius: 3px;
            border: 1px solid ${({ theme }: any) => theme.lightNeutral};
            background: ${({ theme }: any) => theme.background};
            color: ${({ theme }: any) => theme.hardContrast};
            font-size: 12px;
            line-height: 1;
            cursor: pointer;
            &:hover { border-color: ${({ theme }: any) => theme.primaryLight}; color: ${({ theme }: any) => theme.primaryLight}; }
        }
    }
    .caret {
        width: 14px;
        flex: 0 0 14px;
        color: ${({ theme }: any) => theme.contrast};
        font-size: 10px;
        transition: transform 0.1s;
        transform: rotate(${({ open }: any) => (open ? "90deg" : "0deg")});
    }
    &[data-kb-focus] { outline: 2px solid #0077cc; outline-offset: -2px; }
    .ts {
        flex: 0 0 auto;
        white-space: nowrap;
        color: ${({ theme }: any) => theme.contrast};
        font-variant-numeric: tabular-nums;
        font-size: 12px;
    }
    .badge {
        flex: 0 0 auto;
        min-width: 44px;
        text-align: center;
        padding: 1px 6px;
        border-radius: 3px;
        font-size: 11px;
        font-weight: 600;
        line-height: 16px;
        text-transform: uppercase;
        letter-spacing: 0.02em;
        color: ${({ badgeFg }: any) => badgeFg};
        background: ${({ levelColor }: any) => levelColor};
    }
    .chip {
        flex: 0 0 auto;
        max-width: 220px;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        padding: 0 6px;
        border-radius: 3px;
        font-size: 12px;
        line-height: 18px;
        color: ${({ theme }: any) => theme.hardContrast};
        background: ${({ theme }: any) => theme.neutral};
        border: 1px solid ${({ theme }: any) => theme.lightNeutral};
    }
    mark {
        /* search matches, like Kibana */
        background: #fec514;
        color: #1d1e24;
        border-radius: 2px;
        padding: 0 1px;
    }
    .msg {
        flex: 1 1 auto;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        /* one line, open or not (like Kibana); the full message is in the document */
        white-space: nowrap;
        ${({ open }: any) => (open ? "font-weight: 600;" : "")}
    }
    /* message plus the _source summary under it, like Kibana's _source column */
    .body {
        flex: 1 1 auto;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 4px;
        .msg { flex: none; font-size: 13px; line-height: 20px; }
    }
    /* fixed-width container column, so every row's message starts at the same place */
    .chipcol {
        flex: 0 0 var(--chip-w, 150px); /* set by LogRows: fits most names (chipColumnWidth) */
        min-width: 0;
        display: flex;
        .chip { max-width: 100%; }
    }
    .src {
        font-size: 12px;
        line-height: 20px;
        color: ${({ theme }: any) => theme.hardContrast};
        opacity: 0.85;
        overflow-wrap: anywhere;
        display: -webkit-box;
        -webkit-box-orient: vertical;
        -webkit-line-clamp: 2;
        overflow: hidden;
        /* light key highlight, like Kibana's _source (not heavy blocks) */
        .k {
            padding: 0 4px;
            margin-right: 3px;
            border-radius: 3px;
            font-weight: 500;
            color: ${({ theme }: any) => theme.contrast};
            background: ${({ isDark }: any) => (isDark ? "rgba(152, 162, 179, 0.14)" : "rgba(105, 112, 125, 0.09)")};
        }
        .v { margin-right: 14px; }
    }
    .doc {
        margin: 2px 12px 12px 30px;
        border: 1px solid ${({ theme }: any) => theme.lightNeutral};
        border-radius: 6px;
        background: ${({ theme }: any) => theme.background};
        box-shadow: 0 1px 3px rgba(0, 0, 0, 0.06);
        overflow: hidden;
        cursor: default;
    }
    .tabs {
        display: flex;
        align-items: center;
        gap: 4px;
        padding: 4px 12px 0;
        border-bottom: 1px solid ${({ theme }: any) => theme.lightNeutral};
    }
    .links {
        margin-left: auto;
        display: flex;
        align-items: center;
        gap: 4px;
        .sep { color: ${({ theme }: any) => theme.lightNeutral}; }
    }
    /* the full message, readable, above the fields */
    .message {
        margin: 12px 12px 4px;
        padding: 10px 14px;
        border-radius: 6px;
        border-left: 3px solid ${({ levelColor }: any) => levelColor};
        background: ${({ theme }: any) => theme.deep};
        .mhead {
            display: flex;
            justify-content: space-between;
            align-items: center;
            margin-bottom: 6px;
            font-size: 11px;
            font-weight: 600;
            text-transform: uppercase;
            letter-spacing: 0.04em;
            color: ${({ theme }: any) => theme.contrast};
        }
        .mtools { display: inline-flex; align-items: center; gap: 12px; }
        .seg {
            display: inline-flex;
            border: 1px solid ${({ theme }: any) => theme.lightNeutral};
            border-radius: 4px;
            overflow: hidden;
            button {
                border: 0; cursor: pointer; padding: 2px 8px; font-size: 11px; font-weight: 600;
                text-transform: none; letter-spacing: 0;
                background: transparent;
                color: ${({ theme }: any) => theme.contrast};
                &.on { background: ${({ theme }: any) => theme.primaryLight}; color: #fff; }
            }
        }
        .copy {
            border: 0; background: transparent; cursor: pointer; padding: 0; font-size: 12px; font-weight: 600;
            text-transform: none; letter-spacing: 0;
            color: ${({ theme }: any) => theme.primaryLight};
            &:hover { text-decoration: underline; }
        }
        .mstruct {
            font-family: "Roboto Mono", Menlo, Consolas, monospace;
            font-size: 12.5px;
            line-height: 1.6;
            max-height: 420px;
            overflow-y: auto;
            color: ${({ theme }: any) => theme.hardContrast};
            .lead { font-weight: 600; margin-bottom: 4px; }
            .sec {
                display: grid;
                grid-template-columns: 110px 1fr;
                gap: 0 12px;
                padding: 3px 0;
                border-top: 1px dashed ${({ theme }: any) => theme.lightNeutral};
                &:first-of-type { border-top: 0; }
            }
            .sname {
                font-family: Inter, system-ui, sans-serif;
                font-size: 11px;
                font-weight: 600;
                line-height: 20px;
                color: ${({ theme }: any) => theme.contrast};
            }
            .stext, .pv { white-space: pre-wrap; overflow-wrap: anywhere; min-width: 0; }
            .pairs { display: grid; grid-template-columns: minmax(120px, max-content) 1fr; gap: 1px 14px; min-width: 0; }
            .pair { display: contents; }
            .pair:hover > span { background: ${({ theme }: any) => theme.activeBg}; }
            .pk {
                max-width: 260px;
                overflow: hidden;
                text-overflow: ellipsis;
                white-space: nowrap;
                color: ${({ isDark }: any) => (isDark ? "#36A2EF" : "#006BB8")};
            }
        }
        .mtext {
            font-family: "Roboto Mono", Menlo, Consolas, monospace;
            font-size: 12.5px;
            line-height: 1.65;
            white-space: pre-wrap;
            overflow-wrap: anywhere;
            max-height: 320px;
            overflow-y: auto;
            color: ${({ theme }: any) => theme.hardContrast};
        }
    }
    .ctx {
        padding: 3px 8px;
        font-size: 12px;
        text-decoration: none;
        white-space: nowrap;
        color: ${({ theme }: any) => theme.primaryLight};
        &:hover { text-decoration: underline; }
    }
    .tab {
        padding: 8px 12px;
        font-size: 13px;
        cursor: pointer;
        color: ${({ theme }: any) => theme.contrast};
        border-bottom: 2px solid transparent;
        margin-bottom: -1px;
        &.active {
            color: ${({ theme }: any) => theme.primaryLight};
            border-bottom-color: ${({ theme }: any) => theme.primaryLight};
            font-weight: 600;
        }
    }
    table { width: calc(100% - 16px); margin: 4px 8px 8px; border-collapse: collapse; table-layout: fixed; }
    td {
        padding: 6px 10px;
        vertical-align: top;
        border-bottom: 1px solid ${({ theme }: any) => theme.shadow};
        font-size: 12px;
        line-height: 18px;
    }
    tr:last-child td { border-bottom: 0; }
    tr:hover td { background: ${({ theme }: any) => theme.activeBg}; }
    td.field {
        width: 230px;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        font-weight: 500;
        color: ${({ theme }: any) => theme.contrast};
    }
    td.value {
        color: ${({ theme }: any) => theme.hardContrast};
        font-family: "Roboto Mono", Menlo, Consolas, monospace;
        white-space: pre-wrap;
        overflow-wrap: anywhere;
    }
    td.acts { width: 96px; white-space: nowrap; padding: 4px 4px 4px 6px; }
    td.acts .fa { visibility: hidden; }
    tr:hover td.acts .fa, td.acts .fa.on { visibility: visible; }
    /* icon buttons (filter for / out, column, present), like Kibana's */
    .fa {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 22px;
        height: 22px;
        padding: 0;
        border: 0;
        border-radius: 4px;
        cursor: pointer;
        background: transparent;
        color: ${({ theme }: any) => theme.primaryLight};
        &:hover { background: ${({ theme }: any) => theme.activeBg}; }
        &.on { background: ${({ theme }: any) => theme.activeBg}; }
        &.txt { width: auto; gap: 4px; padding: 0 8px; font-size: 12px; font-weight: 600; text-transform: none; letter-spacing: 0; }
    }
    .message {
        .selbar { display: inline-flex; align-items: center; gap: 2px; text-transform: none; letter-spacing: 0; }
        .seltext {
            max-width: 260px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
            font-family: "Roboto Mono", Menlo, Consolas, monospace; font-weight: 500;
            color: ${({ theme }: any) => theme.hardContrast};
        }
        .selhint { font-weight: 400; text-transform: none; letter-spacing: 0; opacity: 0.8; }
    }
    .tok.label { color: #fff; background: ${({ theme }: any) => theme.primaryLight}; }
    .tok {
        display: inline-block;
        width: 16px;
        height: 16px;
        margin-right: 8px;
        border-radius: 3px;
        text-align: center;
        font-size: 10px;
        line-height: 16px;
        font-weight: 700;
        color: ${({ theme }: any) => theme.contrast};
        background: ${({ theme }: any) => theme.neutral};
    }
    pre {
        margin: 0;
        padding: 10px 12px;
        font-family: "Roboto Mono", Menlo, Consolas, monospace;
        font-size: 12px;
        line-height: 1.5;
        white-space: pre-wrap;
        overflow-wrap: anywhere;
        .j-key { color: ${({ isDark }: any) => (isDark ? "#36A2EF" : "#006BB8")}; }
        .j-str { color: ${({ isDark }: any) => (isDark ? "#7DDED8" : "#017D73")}; }
        .j-num { color: ${({ isDark }: any) => (isDark ? "#F3D371" : "#8A6A0A")}; }
        .j-lit { color: ${({ isDark }: any) => (isDark ? "#F68FBE" : "#DD0A73")}; }
    }
`;

/** Fields that hold the log message: picked as a column, it takes the wide last column. */
export const MESSAGE_FIELDS = ["message", "msg", "log"];

/**
 * grid columns of a row when fields are picked (Kibana-style table):
 * caret, time, level, container, the picked fields, then the message (unless a
 * message field was picked, which then gets the wide column instead).
 */
export function gridColumns(columns: string[], isShowTs: boolean): string {
    const wide = columns.find((c) => MESSAGE_FIELDS.includes(c));
    return [
        "14px",
        isShowTs && "172px",
        "56px",
        // shrink (same for every row, so they stay aligned) before the message does
        "minmax(80px, 130px)",
        ...columns.map((c) => (c === wide ? "minmax(240px, 1fr)" : "minmax(90px, 180px)")),
        !wide && "minmax(240px, 1fr)",
    ]
        .filter(Boolean)
        .join(" ");
}

const Header: any = styled.div`
    position: sticky;
    top: 0;
    z-index: 2;
    display: grid;
    column-gap: 10px;
    align-items: center;
    padding: 6px 8px;
    border-left: 3px solid transparent;
    border-bottom: 1px solid ${({ theme }: any) => theme.lightNeutral};
    background: ${({ theme }: any) => theme.background};
    font-family: Inter, system-ui, -apple-system, "Segoe UI", Helvetica, Arial, sans-serif;
    font-size: 12px;
    font-weight: 600;
    color: ${({ theme }: any) => theme.hardContrast};
    > * { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .hcol { display: flex; align-items: center; gap: 4px; }
    .hname { overflow: hidden; text-overflow: ellipsis; }
    .hx {
        border: 0;
        background: transparent;
        padding: 0 2px;
        cursor: pointer;
        font-size: 13px;
        line-height: 1;
        color: ${({ theme }: any) => theme.contrast};
        opacity: 0;
        &:hover { color: ${({ theme }: any) => theme.hardContrast}; }
    }
    .hcol:hover .hx, .hx:focus { opacity: 1; }
`;

/** column titles above the rows when fields are picked; × removes a column. */
export function ColumnHeader({ columns, isShowTs, onRemove }: { columns: string[]; isShowTs: boolean; onRemove?: (c: string) => void }) {
    const wide = columns.find((c) => MESSAGE_FIELDS.includes(c));
    return (
        <Header style={{ gridTemplateColumns: gridColumns(columns, isShowTs) }} data-testid="column-header">
            <span />
            {isShowTs && <span>Time</span>}
            <span>Level</span>
            <span>Container</span>
            {columns.map((c) => (
                <span className="hcol" key={c} title={c}>
                    <span className="hname">{c}</span>
                    {onRemove && (
                        <button className="hx" title={`Remove column ${c}`} aria-label={`Remove column ${c}`} onClick={() => onRemove(c)}>×</button>
                    )}
                </span>
            ))}
            {!wide && <span>Message</span>}
        </Header>
    );
}

/** wrap case-insensitive matches of `term` in <mark> (search highlight). */
export function markMatches(text: string, term?: string): ReactNode {
    const s = String(text ?? "");
    const q = (term || "").toLowerCase();
    if (!q) return s;
    const lower = s.toLowerCase();
    const out: ReactNode[] = [];
    let i = 0;
    for (let j = lower.indexOf(q); j >= 0; j = lower.indexOf(q, i)) {
        if (j > i) out.push(s.slice(i, j));
        out.push(<mark key={j}>{s.slice(j, j + q.length)}</mark>);
        i = j + q.length;
    }
    if (!out.length) return s;
    if (i < s.length) out.push(s.slice(i));
    return out;
}

interface KibanaRowProps {
    text: string;
    tags: Record<string, string>;
    timestamp: string;
    open: boolean;
    isShowTs: boolean;
    onToggle: () => void;
    panelId?: string; // query panel id, for + / - filters
    columns?: string[]; // fields shown as columns (chosen in the field sidebar)
    search?: string; // search text to highlight
    anchor?: boolean; // the line "View surrounding logs" was opened for
    onToggleColumn?: (field: string) => void; // add / remove a field as a column
    single?: boolean; // shown on the "View single document" page
}

export function KibanaRow({ text, tags: rawTags, timestamp, open, isShowTs, onToggle, panelId, columns = [], search = "", anchor = false, onToggleColumn, single = false }: KibanaRowProps) {
    const ref = useRef<HTMLDivElement>(null);
    // bring the anchor line into view when the surrounding logs load
    useEffect(() => {
        if (anchor) ref.current?.scrollIntoView({ block: "center" });
    }, [anchor]);
    const isDark = useSelector((store: any) => store.theme) === "dark";
    const [tab, setTab] = useState<"table" | "json">("table");
    const body = useMemo(() => parseLine(text), [text]);
    const tags = useMemo(() => streamLabels(rawTags, body), [rawTags, body]);
    const level = useMemo(() => levelOf(tags, body), [tags, body]);
    const message = useMemo(() => messageOf(body, text), [body, text]);
    const chip = chipOf(tags);
    const grid = columns.length > 0;
    const tz = useTz();
    const when = useMemo(() => formatTs(parseInt(timestamp), tz), [timestamp, tz]);
    const levelColor = (isDark ? LEVEL_COLORS_DARK : LEVEL_COLORS)[level] || LEVEL_COLORS.unknown;
    const badgeFg = level === "warning" || (isDark && level !== "unknown") ? "#1A1C21" : "#FFFFFF";
    const fields = useMemo(() => (body ? flatten(body) : []), [body]);
    const fieldMap = useMemo(() => new Map(fields), [fields]);
    const msgKey = useMemo(() => messageKeyOf(body), [body]);
    // request-style messages (sections, "k -> v; ..." headers) laid out one per line
    const structured = useMemo(() => (open ? structureMessage(message) : null), [open, message]);
    const [raw, setRaw] = useState(false);
    const source = useMemo(() => (grid ? [] : sourcePairs(tags, fields, msgKey)), [grid, tags, fields, msgKey]);
    const trace = useMemo(() => traceLinkFor(tags, fieldMap), [tags, fieldMap]);
    const labelRows = useMemo(() => Object.entries(tags || {}).sort(([a], [b]) => a.localeCompare(b)), [tags]);
    const filter = (kind: FilterRequest["kind"], field: string, op: FilterRequest["op"], value: string) => {
        if (panelId) requestFilter({ id: panelId, kind, field, op, value });
    };
    // Kibana's document table actions, shown on hover at the left of each field
    const actions = (kind: "label" | "json", field: string, value: string) => !panelId ? null : (
        <td className="acts">
            <button className="fa" title="Filter for value" aria-label={`Filter for ${field}`} onClick={() => filter(kind, field, "=", value)}><Icon d={ICON.plus} /></button>
            <button className="fa" title="Filter out value" aria-label={`Filter out ${field}`} onClick={() => filter(kind, field, "!=", value)}><Icon d={ICON.minus} /></button>
            {onToggleColumn && (
                <button className={`fa ${columns.includes(field) ? "on" : ""}`} title={columns.includes(field) ? "Remove column" : "Toggle column in table"} aria-label={`Toggle column ${field}`} onClick={() => onToggleColumn(field)}><Icon d={ICON.column} /></button>
            )}
            <button className="fa" title="Filter for field present" aria-label={`Filter for ${field} present`} onClick={() => filter(kind, field, "exists", "")}><Icon d={ICON.exists} /></button>
        </td>
    );
    // the message: filter for / out the whole value, or text selected in it
    const [sel, setSel] = useState("");
    const msgFilter = (op: "=" | "!=" | "contains" | "not contains", value: string) => {
        if (msgKey) filter("json", msgKey, op, value);
        else filter("line", "line", op, value); // plain-text line: line filter
        setSel("");
        window.getSelection()?.removeAllRanges();
    };
    const onMessageMouseUp = () => {
        const t = (window.getSelection()?.toString() || "").trim();
        setSel(t && t.length <= 300 && t !== message.trim() ? t : "");
    };

    return (
        <Row ref={ref} data-qv-row="" open={open} anchor={anchor} isDark={isDark} levelColor={levelColor} badgeFg={badgeFg} data-anchor={anchor || undefined}>
            <div
                className={`${grid ? "summary grid" : "summary"}${single ? " single" : ""}`}
                style={grid ? { gridTemplateColumns: gridColumns(columns, isShowTs) } : undefined}
                onClick={onToggle}
            >
                <span className="caret">▶</span>
                {isShowTs && <span className="ts" onMouseEnter={(e) => { e.currentTarget.title = tsTitle(parseInt(timestamp)); }}>{when}</span>}
                <span className="badge" title={level}>{level === "unknown" ? "—" : BADGE_TEXT[level] ?? level}</span>
                {grid
                    ? chip ? <span className="chip" title={chip}>{chip}</span> : <span />
                    : <span className="chipcol">{chip && <span className="chip" title={chip}>{chip}</span>}</span>}
                {grid
                    ? columns.map((c) => {
                          const v = tags?.[c] ?? fieldMap.get(c);
                          return v === undefined ? (
                              <span className="cell empty" key={c}>—</span>
                          ) : (
                              <span className="cell" key={c} title={`${c}: ${v}`}>
                                  {markMatches(v, search)}
                                  {/* Kibana-style filter for / out on hover */}
                                  <span className="cf" onClick={(e) => e.stopPropagation()}>
                                      <button title="Filter for value" aria-label={`Filter for ${c}`} onClick={() => filter(c in (tags || {}) ? "label" : "json", c, "=", String(v))}>+</button>
                                      <button title="Filter out value" aria-label={`Filter out ${c}`} onClick={() => filter(c in (tags || {}) ? "label" : "json", c, "!=", String(v))}>−</button>
                                  </span>
                              </span>
                          );
                      })
                    : null}
                {grid ? (
                    !columns.some((c) => MESSAGE_FIELDS.includes(c)) && <span className="msg">{markMatches(message, search)}</span>
                ) : (
                    <span className="body">
                        <span className="msg">{markMatches(message, search)}</span>
                        {!open && <SourceSummary pairs={source} search={search} />}
                    </span>
                )}
            </div>
            {open && (
                <div className="doc" onClick={(e) => e.stopPropagation()}>
                    <div className="tabs">
                        <span className={`tab ${tab === "table" ? "active" : ""}`} onClick={() => setTab("table")}>Table</span>
                        <span className={`tab ${tab === "json" ? "active" : ""}`} onClick={() => setTab("json")}>JSON</span>
                        <span className="links">
                        {trace && (
                            <>
                                <a className="ctx" href={trace} target="_blank" rel="noopener" title="Open this request's trace (its trace_id)">
                                    View trace ↗
                                </a>
                                <span className="sep">|</span>
                            </>
                        )}
                        <a
                            className="ctx"
                            href={buildContextLink(window.location.origin, tags || {}, text, Number(timestamp))}
                            target="_blank"
                            rel="noopener"
                            title="Open the lines logged just before and after this one (same cluster, namespace and container) in a new tab"
                        >
                            View surrounding logs ↗
                        </a>
                        {!single && (
                            <>
                                <span className="sep">|</span>
                                <a
                                    className="ctx"
                                    href={buildDocLink(window.location.origin, tags || {}, text, Number(timestamp))}
                                    target="_blank"
                                    rel="noopener"
                                    title="Open this log line on its own page, with a link to share"
                                >
                                    View single document ↗
                                </a>
                            </>
                        )}
                        </span>
                    </div>
                    {tab === "table" ? (
                        <>
                        <div className="message">
                            <div className="mhead">
                                <span>{msgKey || "message"}</span>
                                <span className="mtools">
                                    {!panelId ? null : sel ? (
                                        <span className="selbar">
                                            <span className="seltext" title={sel}>“{sel}”</span>
                                            <button className="fa txt" title="Show only lines containing the selection" aria-label="Filter for selection" onClick={() => msgFilter("contains", sel)}><Icon d={ICON.plus} />Filter for</button>
                                            <button className="fa txt" title="Hide lines containing the selection" aria-label="Filter out selection" onClick={() => msgFilter("not contains", sel)}><Icon d={ICON.minus} />Filter out</button>
                                        </span>
                                    ) : (
                                        <>
                                            <span className="selhint">Select text to filter on it</span>
                                            <button className="fa" title={msgKey ? `Filter for this ${msgKey}` : "Filter for this line"} aria-label="Filter for message" onClick={() => msgFilter(msgKey ? "=" : "contains", message)}><Icon d={ICON.plus} /></button>
                                            <button className="fa" title={msgKey ? `Filter out this ${msgKey}` : "Filter out this line"} aria-label="Filter out message" onClick={() => msgFilter(msgKey ? "!=" : "not contains", message)}><Icon d={ICON.minus} /></button>
                                        </>
                                    )}
                                    {structured && (
                                        <span className="seg" role="group" aria-label="Message layout">
                                            <button className={raw ? "" : "on"} onClick={() => setRaw(false)}>Formatted</button>
                                            <button className={raw ? "on" : ""} onClick={() => setRaw(true)}>Raw</button>
                                        </span>
                                    )}
                                    <CopyButton text={message} />
                                </span>
                            </div>
                            <div onMouseUp={onMessageMouseUp}>
                                {structured && !raw ? (
                                    <StructuredMessage s={structured} search={search} />
                                ) : (
                                    <div className="mtext">{markMatches(message, search)}</div>
                                )}
                            </div>
                        </div>
                        <table>
                            <tbody>
                                {!fields.some(([k]) => k === "@timestamp") && (
                                    <tr>
                                        {panelId && <td className="acts" />}
                                        <td className="field"><span className="tok">⏱</span>@timestamp</td>
                                        <td className="value">{when}</td>
                                    </tr>
                                )}
                                {fields.filter(([k]) => k !== msgKey).map(([k, v]) => (
                                    <tr key={"f:" + k}>
                                        {actions("json", k, v)}
                                        <td className="field" title={k}><span className="tok">{typeToken(v)}</span>{k}</td>
                                        <td className="value">{markMatches(v, search)}</td>
                                    </tr>
                                ))}
                                {labelRows.map(([k, v]) => (
                                    <tr key={"l:" + k}>
                                        {actions("label", k, String(v))}
                                        <td className="field" title={k}><span className="tok label" title="stream label">L</span>{k}</td>
                                        <td className="value">{markMatches(String(v), search)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                        </>
                    ) : (
                        <pre>{highlight(JSON.stringify(body ? { "@timestamp": when, ...tags, ...body } : { "@timestamp": when, ...tags, message: text }, null, 2))}</pre>
                    )}
                </div>
            )}
        </Row>
    );
}
