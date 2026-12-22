// footer under the log rows for endless scrolling. When it scrolls into
// view it asks for the next page (loadMore.ts); it also shows the state.
import { useEffect, useRef, useState } from "react";
import styled from "@emotion/styled";

export type MoreState = "idle" | "loading" | "end" | "error";

const Foot: any = styled.div`
    padding: 14px 10px 18px;
    text-align: center;
    font-family: Inter, system-ui, -apple-system, "Segoe UI", Helvetica, Arial, sans-serif;
    font-size: 12px;
    color: ${({ theme }: any) => theme.contrast};
    border-top: 1px solid ${({ theme }: any) => theme.lightNeutral};
    button {
        margin-left: 8px;
        padding: 4px 10px;
        border-radius: 4px;
        cursor: pointer;
        font-size: 12px;
        font-weight: 600;
        border: 1px solid ${({ theme }: any) => theme.primaryLight};
        background: transparent;
        color: ${({ theme }: any) => theme.primaryLight};
    }
`;

interface Props {
    state: MoreState;
    shown: number;
    forward: boolean;
    onLoad: () => void;
}

export function LoadMoreFooter({ state, shown, forward, onLoad }: Props) {
    const ref = useRef<HTMLDivElement>(null);
    const [visible, setVisible] = useState(false);
    const which = forward ? "newer" : "older";

    useEffect(() => {
        const el = ref.current;
        if (!el || typeof IntersectionObserver === "undefined") return;
        // start loading a bit before the footer is actually on screen
        const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { rootMargin: "0px 0px 400px 0px" });
        io.observe(el);
        return () => io.disconnect();
    }, []);

    // keep loading while the footer stays in view (also after a page that added nothing)
    useEffect(() => {
        if (visible && state === "idle") onLoad();
    }, [visible, state, shown]);

    return (
        <Foot ref={ref} data-testid="logs-load-more" data-state={state}>
            {state === "loading" && <>Loading {which} logs…</>}
            {state === "idle" && (
                <>
                    {shown} rows
                    <button onClick={onLoad}>Load {which} logs</button>
                </>
            )}
            {state === "end" && (
                <>
                    {shown} rows · no more logs in this time range
                    {!forward && <> · widen the time range to see older logs</>}
                </>
            )}
            {state === "error" && (
                <>
                    Couldn't load more logs
                    <button onClick={onLoad}>Retry</button>
                </>
            )}
        </Foot>
    );
}
