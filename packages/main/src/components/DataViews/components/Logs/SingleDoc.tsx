// "View single document" page, like Kibana's: one log line on its own,
// opened from /?doc=<ms>&dk=<textKey>&q=<selector> (see shortLink.ts
// buildDocLink, boot.ts). Fetches the line's second from qryn, finds the line by
// time and textKey, and shows it expanded (Table / JSON, message, trace and
// surrounding-logs links). The URL itself is the shareable link.
import { formatTs } from "./timeFormat";
import { useEffect, useState } from "react";
import { ThemeProvider } from "@emotion/react";
import styled from "@emotion/styled";
import useTheme from "@ui/theme/useTheme";
import { KibanaRow } from "./KibanaRow";
import { fetchPage, isAnchor, MAX_LIMIT, type LogMessage } from "./loadMore";
import { LOGS_DATASOURCE_ID, parseDocLink } from "../../../LabelBrowser/components/QueryBar/shortLink";

const NS_PER_SEC = 1e9;

const Page: any = styled.div`
    min-height: 100vh;
    box-sizing: border-box;
    padding: 0 24px 32px;
    font-family: Inter, system-ui, -apple-system, "Segoe UI", Helvetica, Arial, sans-serif;
    color: ${({ theme }: any) => theme.hardContrast};
    background: ${({ theme }: any) => theme.background};
    .top {
        display: flex;
        align-items: center;
        gap: 14px;
        padding: 16px 0 14px;
        border-bottom: 1px solid ${({ theme }: any) => theme.lightNeutral};
        margin-bottom: 18px;
        img { height: 26px; }
        .crumbs { font-size: 15px; color: ${({ theme }: any) => theme.contrast}; }
        .crumbs b { color: ${({ theme }: any) => theme.hardContrast}; font-weight: 600; }
        .actions { margin-left: auto; display: flex; gap: 10px; }
        a, button {
            height: 30px;
            display: inline-flex;
            align-items: center;
            padding: 0 12px;
            border-radius: 6px;
            font-size: 13px;
            font-weight: 600;
            text-decoration: none;
            cursor: pointer;
            border: 1px solid ${({ theme }: any) => theme.primaryLight};
            background: transparent;
            color: ${({ theme }: any) => theme.primaryLight};
        }
    }
    .state { padding: 40px 0; text-align: center; color: ${({ theme }: any) => theme.contrast}; }
    .card {
        border: 1px solid ${({ theme }: any) => theme.lightNeutral};
        border-radius: 8px;
        overflow: hidden;
    }
`;

type State = { status: "loading" } | { status: "missing" } | { status: "error"; error: string } | { status: "ok"; line: LogMessage };

export async function findDoc(expr: string, ts: number, key: string): Promise<LogMessage | null> {
    // qryn works in whole seconds: read the line's second and pick the line out of it
    const sec = Math.floor(ts / 1000);
    const rows = await fetchPage({
        dataSourceId: LOGS_DATASOURCE_ID,
        expr,
        limit: MAX_LIMIT,
        direction: "backwards",
        bounds: { startNs: sec * NS_PER_SEC, endNs: (sec + 1) * NS_PER_SEC },
    });
    return rows.find((m) => isAnchor(m, { ts, key })) || null;
}

export default function SingleDoc() {
    const theme = useTheme();
    const doc = parseDocLink(window.location.search);
    const [state, setState] = useState<State>({ status: "loading" });
    const [copied, setCopied] = useState(false);

    useEffect(() => {
        if (!doc) return;
        let alive = true;
        findDoc(doc.expr, doc.ts, doc.key)
            .then((line) => alive && setState(line ? { status: "ok", line } : { status: "missing" }))
            .catch((e) => alive && setState({ status: "error", error: String(e?.message || e) }));
        return () => { alive = false; };
    }, [doc?.expr, doc?.ts, doc?.key]);

    const copy = async () => {
        try {
            await navigator.clipboard.writeText(window.location.href.split("#")[0]);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
        } catch { /* clipboard blocked */ }
    };
    const line = state.status === "ok" ? state.line : null;
    const name = line?.tags?.container || line?.tags?.app || "";

    return (
        <ThemeProvider theme={theme}>
            <Page>
                <div className="top">
                    <span className="crumbs">
                        Discover / <b>{name ? `${name} · ` : ""}{doc ? formatTs(doc.ts) : "document"}</b>
                    </span>
                    <span className="actions">
                        <button onClick={copy}>{copied ? "Link copied ✓" : "Copy link"}</button>
                        <a href="/">Back to search</a>
                    </span>
                </div>
                {!doc && <div className="state">Not a document link.</div>}
                {doc && state.status === "loading" && <div className="state">Loading the document…</div>}
                {doc && state.status === "missing" && (
                    <div className="state">This log line wasn't found. It may be older than the log retention, or the link is incomplete.</div>
                )}
                {doc && state.status === "error" && <div className="state">Could not load the document: {state.error}</div>}
                {line && (
                    <div className="card">
                        <KibanaRow
                            text={line.text}
                            tags={line.tags || {}}
                            timestamp={String(line.timestamp)}
                            open
                            single
                            isShowTs
                            onToggle={() => {}}
                        />
                    </div>
                )}
            </Page>
        </ThemeProvider>
    );
}
