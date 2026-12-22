// "View surrounding logs" bars: above the rows (what this is, load newer,
// back to a normal search) and below them (load older). Loading is by button,
// as in Kibana, not by scrolling.
import { formatTs } from "./timeFormat";
import styled from "@emotion/styled";
import { MoreState } from "./LoadMoreFooter";

const Bar: any = styled.div`
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 12px;
    padding: 8px 10px;
    font-family: Inter, system-ui, -apple-system, "Segoe UI", Helvetica, Arial, sans-serif;
    font-size: 12px;
    color: ${({ theme }: any) => theme.contrast};
    background: ${({ theme, top }: any) => (top ? theme.deep : "transparent")};
    border-${({ top }: any) => (top ? "bottom" : "top")}: 1px solid ${({ theme }: any) => theme.lightNeutral};
    justify-content: ${({ top }: any) => (top ? "flex-start" : "center")};
    .title { font-weight: 600; color: ${({ theme }: any) => theme.hardContrast}; }
    button, a.exit {
        padding: 4px 10px;
        border-radius: 4px;
        cursor: pointer;
        font-size: 12px;
        font-weight: 600;
        border: 1px solid ${({ theme }: any) => theme.primaryLight};
        background: transparent;
        color: ${({ theme }: any) => theme.primaryLight};
        text-decoration: none;
    }
    button:disabled { opacity: 0.5; cursor: default; }
    a.exit { margin-left: auto; border-color: ${({ theme }: any) => theme.lightNeutral}; color: ${({ theme }: any) => theme.contrast}; }
`;

const sideText = (state: MoreState, side: "newer" | "older", step: number) =>
    state === "loading" ? `Loading ${side} logs…`
    : state === "end" ? `No ${side} logs in this time range`
    : state === "error" ? `Couldn't load ${side} logs, retry`
    : `Load ${step} ${side}`;

export function ContextTop({ anchorMs, shown, newer, step, onNewer, exitHref }: {
    anchorMs: number; shown: number; newer: MoreState; step: number; onNewer: () => void; exitHref: string;
}) {
    return (
        <Bar top data-testid="context-top">
            <span className="title">Surrounding logs</span>
            <span>
                {shown} lines around {formatTs(anchorMs)} (highlighted)
            </span>
            <button disabled={newer === "loading" || newer === "end"} onClick={onNewer}>
                {sideText(newer, "newer", step)}
            </button>
            <a className="exit" href={exitHref} title="Same filters and time range, as a normal search">
                Back to search
            </a>
        </Bar>
    );
}

export function ContextBottom({ older, step, onOlder }: { older: MoreState; step: number; onOlder: () => void }) {
    return (
        <Bar data-testid="context-bottom">
            <button disabled={older === "loading" || older === "end"} onClick={onOlder}>
                {sideText(older, "older", step)}
            </button>
        </Bar>
    );
}
