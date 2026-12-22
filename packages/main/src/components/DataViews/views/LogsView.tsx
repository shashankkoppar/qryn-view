import { installShortcuts } from "../components/Logs/shortcuts";
import { useMemo, useState, SyntheticEvent, useEffect, useRef } from "react";
import { useSelector } from "react-redux";
import { VectorTable } from "../components/Table/VectorTable/VectorTable";
import { ViewHeader } from "../components/ViewHeader";
import { TabsContainer, TabsListq, Tabq, TabPanelq, ViewStyled } from "./styled";
import { localTabsState } from "../helpers";
import QrynChart from "../components/Charts/QrynChart";
import { LogRows } from "../components/Logs/LogRows";
import { FieldSidebar } from "../components/Logs/FieldSidebar";
import { LoadMoreFooter, MoreState } from "../components/Logs/LoadMoreFooter";
import { byTimeDesc, fetchAround, fetchNext, isAnchor, queryRange, LogMessage, TimeRange } from "../components/Logs/loadMore";
import { ContextBottom, ContextTop } from "../components/Logs/ContextBar";
import { buildShortLink, LogContext } from "../../LabelBrowser/components/QueryBar/shortLink";
import ReactJson from "@microlink/react-json-view";
import React from "react";

/** Lines loaded on each side by "View surrounding logs" (and each Load newer / older). */
const CONTEXT_STEP = 25;

const LogsView: React.FunctionComponent<any> = (props: any) => {
    const {
        viewRef,
        panelSize,
        viewHeight,
        setStreamClose,
        setMaxHeight,
        setMinimize,
        actualQuery,
        total,
        type,
        theight,
        viewWidth,
        tableData,

        logsVolumeData,
    } = props;
    const { isLogsVolume, loading } = actualQuery;
    const { limit } = actualQuery;

    const [tabsState, setTabsState] = useState<number>(
        localTabsState(actualQuery)[actualQuery.id] || 0
    );

    const [actStreamData, setActStreamData] = useState(props.streamData);

    // fields picked in the sidebar, shown as columns (remembered per browser)
    const [columns, setColumns] = useState<string[]>(() => {
        try {
            const v = JSON.parse(localStorage.getItem("qv.logColumns") || "[]");
            return Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
        } catch {
            return [];
        }
    });
    const toggleColumn = (name: string) => {
        setColumns((prev) => {
            const next = prev.includes(name) ? prev.filter((c) => c !== name) : [...prev, name];
            localStorage.setItem("qv.logColumns", JSON.stringify(next));
            return next;
        });
    };

    const rawData = useMemo(() => {
        return JSON.parse(JSON.stringify(props?.dataView?.raw)) || [];
    }, [props?.dataView?.raw]);

    const theme = useSelector((store: any) => store.theme);

    const jsonTheme = useMemo(() => {
        if (theme === "light") {
            return "rjv-default";
        }
        return "tomorrow";
    }, [theme]);

    const onTabChange = (
        e: SyntheticEvent<Element, Event>,
        value: number | string | boolean
    ) => {
        const newState = {
            ...localTabsState(actualQuery),
            [actualQuery.id]: value,
        };

        localStorage.setItem("tabsState", JSON.stringify(newState));
        if (typeof value === "number") {
            setTabsState(() => value);
        }
    };

    // keyboard shortcuts (/ search, j/k lines, Enter expand, ? help)
    useEffect(() => installShortcuts(), []);
    useEffect(() => {
        if (!loading) {
            setActStreamData(props.streamData);
        }
    }, [props.streamData]);

    // endless scrolling (components/Logs/loadMore.ts). Pages are appended
    // to the rows and the field sidebar; a new query result starts over.
    const [more, setMore] = useState<LogMessage[]>([]);
    const [moreState, setMoreState] = useState<MoreState>("idle");
    const pageQuery = useRef<{ expr: string; limit: number; direction: string; dataSourceId: string; range: TimeRange | null } | null>(null);
    const stuck = useRef(false);
    const busy = useRef(false);
    const generation = useRef(0);
    // qryn picks a page's lines at about one-second precision, so a page can hold
    // lines that belong between rows already shown: keep the list sorted.
    const allRows = useMemo(() => {
        if (!more.length) return actStreamData || [];
        const fwd = pageQuery.current?.direction === "forward";
        return [...(actStreamData || []), ...more].sort((a: any, b: any) =>
            fwd ? a.timestamp - b.timestamp : b.timestamp - a.timestamp
        );
    }, [actStreamData, more]);
    useEffect(() => {
        generation.current++;
        stuck.current = false;
        busy.current = false;
        setMore([]);
        const n = Number(actualQuery.limit) || 0;
        pageQuery.current = {
            expr: actualQuery.expr,
            limit: n,
            direction: actualQuery.direction,
            dataSourceId: actualQuery.dataSourceId,
            range: queryRange(actualQuery.id, actualQuery.panel),
        };
        // fewer rows than the limit: the whole time range is already shown
        const full = (actStreamData?.length || 0) >= n && n > 0;
        setMoreState(actualQuery.queryType === "instant" || !full ? "end" : "idle");
    }, [actStreamData]);

    const loadMore = async () => {
        const q = pageQuery.current;
        if (busy.current || !q) return;
        if (!q.range) {
            setMoreState("end");
            return;
        }
        busy.current = true;
        setMoreState("loading");
        const gen = generation.current;
        try {
            const r = await fetchNext(allRows, { ...q, range: q.range }, stuck.current);
            if (gen !== generation.current) return;
            stuck.current = r.stuck;
            if (r.add.length) setMore((prev) => [...prev, ...r.add]);
            setMoreState(r.last ? "end" : "idle");
        } catch {
            if (gen === generation.current) setMoreState("error");
        } finally {
            if (gen === generation.current) busy.current = false;
        }
    };


    // "View surrounding logs" (like Kibana's surrounding documents). A panel
    // opened from that link has `context` (the anchor line): instead of the query
    // results it shows CONTEXT_STEP lines before and after the anchor with the
    // panel's query (so the filter pills apply), newest first, loading more of
    // either side by button. A new query result (e.g. a changed filter) starts over.
    const ctx: LogContext | undefined = actualQuery.context;
    const [ctxRows, setCtxRows] = useState<LogMessage[] | null>(null);
    const [ctxState, setCtxState] = useState<{ older: MoreState; newer: MoreState }>({ older: "idle", newer: "idle" });
    const ctxStuck = useRef({ older: false, newer: false });
    const ctxGen = useRef(0);
    const ctxQuery = () => {
        const range = queryRange(actualQuery.id, actualQuery.panel);
        return range ? { dataSourceId: actualQuery.dataSourceId, expr: actualQuery.expr, range } : null;
    };
    useEffect(() => {
        if (!ctx) return;
        const gen = ++ctxGen.current;
        const q = ctxQuery();
        ctxStuck.current = { older: false, newer: false };
        setCtxRows(null);
        if (!q) return;
        setCtxState({ older: "loading", newer: "loading" });
        fetchAround(q, ctx.ts, CONTEXT_STEP)
            .then((r) => {
                if (gen !== ctxGen.current) return;
                setCtxRows(r.rows);
                setCtxState({ older: r.olderDone ? "end" : "idle", newer: r.newerDone ? "end" : "idle" });
            })
            .catch(() => gen === ctxGen.current && setCtxState({ older: "error", newer: "error" }));
    }, [actStreamData]);

    const loadSide = async (side: "older" | "newer") => {
        const q = ctxQuery();
        if (!q || !ctxRows || ctxState[side] === "loading") return;
        const gen = ctxGen.current;
        setCtxState((s) => ({ ...s, [side]: "loading" }));
        try {
            const direction = side === "older" ? "backwards" : "forward";
            const r = await fetchNext(ctxRows, { ...q, limit: CONTEXT_STEP, direction }, ctxStuck.current[side]);
            if (gen !== ctxGen.current) return;
            ctxStuck.current[side] = r.stuck;
            if (r.add.length) setCtxRows((prev) => [...(prev || []), ...r.add].sort(byTimeDesc));
            setCtxState((s) => ({ ...s, [side]: r.last ? "end" : "idle" }));
        } catch {
            if (gen === ctxGen.current) setCtxState((s) => ({ ...s, [side]: "error" }));
        }
    };

    const ctxShown = useMemo(
        () => (ctx && ctxRows ? ctxRows.map((m) => (isAnchor(m, ctx) ? { ...m, isAnchor: true } : m)) : null),
        [ctxRows, ctx?.ts, ctx?.key]
    );
    // the rows on screen: the surrounding lines, or the query results (+ pages)
    const rows: LogMessage[] = ctx ? ctxShown || [] : allRows;
    // the range the rows were read from (new rows: a new run), for the sidebar's top values
    const sidebarRange = useMemo(() => queryRange(actualQuery.id, actualQuery.panel), [rows, actualQuery.id, actualQuery.panel]);
    const exitHref = useMemo(() => {
        const q = ctx && ctxQuery();
        return q ? buildShortLink(window.location.origin, { expr: q.expr, startNs: q.range.startNs, endNs: q.range.endNs }) : "/";
    }, [ctx?.ts, actualQuery.expr, actStreamData]);

    return (
        <ViewStyled ref={viewRef} size={panelSize} vheight={viewHeight}>
            <ViewHeader
                onClose={setStreamClose}
                setMinimize={setMinimize}
                setMaxHeight={setMaxHeight}
                actualQuery={actualQuery}
                type={type}
                {...props}
                // rows shown (incl. pages loaded by scrolling), after the
                // props: `total` there is the last response's count, which the
                // Logs Volume result overwrites
                total={rows.length}
            />

            {isLogsVolume && logsVolumeData?.length > 0 && viewWidth > 0 && (
                <div>
                    {!loading && (
                        <QrynChart
                            {...props}
                            tWidth={viewWidth}
                            chartLimit={limit}
                            matrixData={logsVolumeData}
                            actualQuery={actualQuery}
                        />
                    )}
                </div>
            )}

            <TabsContainer
                defaultValue={localTabsState(actualQuery)[actualQuery.id] || 0}
                value={tabsState}
                onChange={onTabChange}
            >
                <TabsListq panelsize={props.panelSize}>
                    <Tabq>Logs</Tabq>
                    {tableData && <Tabq>Table</Tabq>}

                    <Tabq>Raw</Tabq>
                </TabsListq>
                <TabPanelq value={0}>
                    <div className="view-content" style={{ display: "flex", flexDirection: "row", alignItems: "stretch", minHeight: 0 }}>
                        <FieldSidebar
                            messages={rows}
                            panelId={actualQuery.id}
                            columns={columns}
                            onToggleColumn={toggleColumn}
                            expr={actualQuery.expr}
                            dataSourceId={actualQuery.dataSourceId}
                            range={sidebarRange}
                        />
                        <div style={{ flex: 1, minWidth: 0, height: "100%" }}>
                            {!loading && (
                                <LogRows
                                    {...props}
                                    onClose={setStreamClose}
                                    messages={rows}
                                    actualQuery={actualQuery}
                                    columns={columns}
                                    onToggleColumn={toggleColumn}
                                    header={
                                        ctx && (
                                            <ContextTop
                                                anchorMs={ctx.ts}
                                                shown={rows.length}
                                                newer={ctxState.newer}
                                                step={CONTEXT_STEP}
                                                onNewer={() => loadSide("newer")}
                                                exitHref={exitHref}
                                            />
                                        )
                                    }
                                    footer={
                                        ctx ? (
                                            <ContextBottom older={ctxState.older} step={CONTEXT_STEP} onOlder={() => loadSide("older")} />
                                        ) : allRows.length > 0 && (
                                            <LoadMoreFooter
                                                state={moreState}
                                                shown={allRows.length}
                                                forward={pageQuery.current?.direction === "forward"}
                                                onLoad={loadMore}
                                            />
                                        )
                                    }
                                />
                            )}
                        </div>
                    </div>
                </TabPanelq>
                <TabPanelq value={1}>
                    <div className="view-content">
                        {!loading && (
                            <VectorTable
                                {...props}
                                height={theight}
                                data={tableData}
                                actualQuery={actualQuery}
                            />
                        )}
                    </div>
                </TabPanelq>
                <TabPanelq value={2}>
                    <div className="view-content">
                        <div style={{ padding: "20px" }}>
                            {!loading && (
                                <ReactJson theme={jsonTheme} src={rawData} />
                            )}
                        </div>
                    </div>
                </TabPanelq>
            </TabsContainer>
        </ViewStyled>
    );
};

export default LogsView;
