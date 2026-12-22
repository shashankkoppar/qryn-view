/**React */
import { useState, useEffect, useMemo, useRef } from "react";
import { useLocation } from "react-router-dom";
import { useSelector, useDispatch } from "react-redux";
/**npm */
import { css, cx } from "@emotion/css";
import { ThemeProvider } from "@emotion/react";

import { useMediaQuery } from "react-responsive";
/**Actions */
import getData from "@ui/store/actions/getData";
import setQueryHistory from "@ui/store/actions/setQueryHistory";
import setHistoryOpen from "@ui/store/actions/setHistoryOpen";
import setLinksHistory from "@ui/store/actions/setLinksHistory";
import setIsEmptyView from "@ui/store/actions/setIsEmptyView";
import { setLeftPanel } from "@ui/store/actions/setLeftPanel";
import { setRightPanel } from "@ui/store/actions/setRightPanel";
import store from "@ui/store/store";
import { findRangeByLabel } from "@ui/main/components/StatusBar/components/daterangepicker/utils";
import { volumeStep } from "./volumeStep";

/**Services */
import localService from "@ui/services/localService";
import localUrl from "@ui/services/localUrl";

/**Buttons */
import ShowLogsButton from "../Buttons/ShowLogsButton";
import ShowLogsRateButton from "../Buttons/ShowLogsRateButton";

/**Helpers */
import queryInit from "../../helpers/queryInit";
import onQueryValid from "../../helpers/onQueryValid";
import { QueryLocalService } from "../LabelsSelector/helpers";
/**Components */
import QueryTypeBar from "../../../QueryTypeBar";
import QuerySetting from "../QuerySetting";
import MobileQueryMenuCont from "./MobileQueryBarCont";
import QueryBarCont from "./QueryBarCont";
import QuickFilters from "./QuickFilters";
import { ALL_STREAMS } from "./filterExpr";
import { applyFilterRequest, FILTER_EVENT, EXPR_EVENT, RUN_EVENT, type FilterRequest } from "./filterExpr";
import { buildShortLink, saveShortLink } from "./shortLink";
import { queryRange } from "@ui/main/components/DataViews/components/Logs/loadMore";
/**Theme */

import setDataSources from "@ui/views/DataSources/store/setDataSources";
import { defaultDataSources } from "@ui/views/DataSources/store/defaults";
import TracesSearch from "../../../TraceSearch/TraceSearch";
import TracesSwitch from "../../../TraceSearch/TracesSwitch";
import { setSplitView } from "../../../StatusBar/components/SplitViewButton/setSplitView";

import { Switch } from "@mui/material";
import { SettingLabel } from "../styled";
import MetricsSearch from "../../../DataViews/components/Metrics/MetricsSearch";
import LogsSearch from "../../../DataViews/components/Logs/LogsSearch/LogsSearch";
import useTheme from "@ui/theme/useTheme";
import sanitizeWithSigns from "@ui/helpers/sanitizeWithSigns";
import { createSlateValue } from "@ui/plugins/slateValue";

export function panelAction(name: any, value: any) {
    if (name === "left") {
        return setLeftPanel(value);
    }
    return setRightPanel(value);
}
export const SWITCH_OPTIONS = [
    { value: "range", label: "Range" },
    { value: "instant", label: "Instant" },
];

export const DIRECTION_SWITCH_OPTIONS = [
    { value: "forward", label: "Forward" },
    { value: "backwards", label: "Backwards" },
];

export const TRACE_OPTIONS = [
    { value: "traceId", label: "TraceId" },
    { value: "search", label: "Search" },
];
const maxWidth = css`
    max-width: 100%;
`;

/**
 *
 * @param props
 * @returns The Main Query bar component
 */

type QueryBarProps = {
    data: any;
    queries: any;
    name: string;
    width: number;
    launchQuery: string;
};

// query run when a logs panel opens empty
export const DEFAULT_LOGS_QUERY = ALL_STREAMS;

const QueryBar: React.FC<QueryBarProps> = (props) => {
    const { data, name, width, launchQuery } = props;
    const {
        queryType,
        limit,
        id,
        dataSourceType,
        direction,
        dataSourceId,
        splitted,
    } = data;
    const {
        data: {
            loading,
            hasStats,
            isShowStats,
            isBuilder,
            isLogsVolume,
            logsVolumeQuery,
        },
    } = props;

    const { getLocalQueryItem, getLocalDataSources, setLocalQueryData } =
        QueryLocalService;

    const { hash } = useLocation();
    const dispatch: any = useDispatch();
    const saveUrl = localUrl();
    const historyService = localService().historyStore();
    const theme = useTheme();
    const historyOpen = useSelector((store: any) => store.historyOpen);
    const isEmbed = useSelector((store: any) => store.isEmbed);
    const queryHistory = useSelector((store: any) => store.queryHistory);
    const isSplit = useSelector((store: any) => store.isSplit);
    const panelQuery = useSelector((store: any) => store[name]);
    const isTabletOrMobile = useMediaQuery({ query: "(max-width: 1070px)" });
    const [queryInput, setQueryInput] = useState<any>(data.expr);
    const [queryValid, setQueryValid] = useState<any>(false);
    const [queryValue, setQueryValue] = useState<any>(queryInit(data.expr));
    const [traceQueryType, setTraceQueryType] = useState<any>("traceId");
    const [labels] = useState<any>([]);
    // eslint-disable-next-line
    const [traceSearch, setTraceSearch] = useState<any>({});
    const [showStatsOpen, setShowStatsOpen] = useState<any>(
        isShowStats || false
    );
    const [open, setOpen] = useState<any>(false);
    const dataSources = useSelector((store: any) => store.dataSources);
    const panelData = useSelector((store: any) => store[name]);

    const initialDefault = useMemo(() => {
        return defaultDataSources.find((f) => f.id === dataSourceId);
    }, [dataSourceId]);

    const findCurrentDataSource = (dataSources: any) => {
        return dataSources?.find((f: any) => f.id === dataSourceId);
    };

    useEffect(() => {
        // a query in the URL (e.g. a shared link) wins over this browser's saved one
        const urlExpr = (data.expr || "").trim();
        const { expr: savedExpr } = getLocalQueryItem(dataSourceId, id);
        const expr = urlExpr || savedExpr;
        const localDataSource = getLocalDataSources(dataSourceId);

        setQueryInput(expr);
        setQueryValue(createSlateValue(expr));

        setLogsLevel(expr, isLogsVolume);

        const dataSource: any = findCurrentDataSource(dataSources);

        let currentDataSource: any = {};

        if (
            localDataSource &&
            localDataSource?.url !== initialDefault &&
            localDataSource?.url !== ""
        ) {
            currentDataSource = { ...localDataSource };
            // update datasources inside panel from local if there is datasources from local
            const panelCP = [...panelData];
            panelCP.forEach((query) => {
                if (query.id === id) {
                    query.dataSourceId = currentDataSource.id;
                    query.dataSourceType = currentDataSource.type;
                    query.dataSourceURL = currentDataSource.url;
                }
            });

            dispatch(panelAction(name, panelCP));

            const dsCopy = [...dataSources];
            dsCopy.forEach((ds) => {
                if (ds.id === dataSourceId) {
                    ds = currentDataSource;
                }
            });

            dispatch(setDataSources(dsCopy));
        } else if (dataSource && dataSource.url !== "") {
            currentDataSource = { ...dataSource };
        }

        if (isEmbed)
            dispatch(
                getData(
                    dataSourceType,
                    queryInput,
                    queryType,
                    limit,
                    name,
                    id,
                    direction,
                    dataSourceId,
                    currentDataSource?.url
                )
            );
    }, []);

    // force single view from small width


    // the logs volume chart counts the lines of the whole query (so the
    // search and filters apply, like Kibana's histogram) per log_level
    // label (upstream grouped by `level`). Built from the
    // query being run, not the saved one, which upstream read before saving it.
    // the panel's current range in ms from the store (`data` can be a render
    // behind), a relative label ("Last 7 days") resolved to now
    function currentRange(): { from: number; to: number } {
        const cur = ((store.getState() as any)[name] || []).find((p: any) => p.id === data.id) || data;
        const rel = cur.label ? findRangeByLabel(cur.label) : null;
        const from = new Date(rel ? rel.dateStart : cur.start).getTime();
        const to = new Date(rel ? rel.dateEnd : cur.stop).getTime();
        return { from, to };
    }

    function volumeQueryFor(q: string): { query: string; customStep: any } | null {
        const expr = (q || "").trim();
        if (!expr.startsWith("{")) return null;
        const { from, to } = currentRange();
        const step = volumeStep(to > from ? to - from : 5 * 60000);
        return { query: `sum by (log_level) (count_over_time(${expr} [${step}s]))`, customStep: step };
    }

    function setLogsLevel(queryInput: string, isLogsVolume: boolean) {
        if (!isLogsVolume) return;
        const vol = volumeQueryFor(queryInput);
        if (vol) saveLogsVolumeQuery(vol);
    }

    function handleQueryChange(e: any) {
        setQueryValue(e);
        saveQuery(e);
    }

    const handleInputKeyDown = (e: any) => {
        if (e.code === "Enter" && e.ctrlKey) {
            onSubmit(e);
        }
    };

    const onMetricChange = (e: any) => {
        const query = createSlateValue(sanitizeWithSigns(e));
        handleQueryChange(query);
    };

    const onLogChange = (e: any) => {
        const query = createSlateValue(sanitizeWithSigns(e));

        handleQueryChange(query);
    };

    // a quick filter rewrote the query: show it in the editor and run it
    const applyQuickFilter = (expr: string) => {
        onLogChange(expr);
        setQueryInput(expr);
        if (expr.trim()) onSubmit(undefined, expr);
    };
    const quickFiltersUrl =
        dataSources.find((f: any) => f.id === dataSourceId)?.url || "";

    // + / - filters from the field sidebar and the document table are
    // applied to this panel's current query and run. Re-subscribes every
    // render so it always sees the latest query text.
    useEffect(() => {
        const onFilter = (e: Event) => {
            const r = (e as CustomEvent<FilterRequest>).detail;
            if (!r || r.id !== id) return;
            applyQuickFilter(applyFilterRequest(queryInput || "", r));
        };
        // Enter in Query Limit: run again with the new limit
        const onRun = (e: Event) => {
            if ((e as CustomEvent<{ id: string }>).detail?.id === id) onSubmit();
        };
        // a new query from elsewhere in the panel (e.g. "Search without …")
        const onExpr = (e: Event) => {
            const d = (e as CustomEvent<{ id: string; expr: string }>).detail;
            if (d?.id === id && d.expr) applyQuickFilter(d.expr);
        };
        window.addEventListener(FILTER_EVENT, onFilter);
        window.addEventListener(RUN_EVENT, onRun);
        window.addEventListener(EXPR_EVENT, onExpr);
        return () => {
            window.removeEventListener(FILTER_EVENT, onFilter);
            window.removeEventListener(RUN_EVENT, onRun);
            window.removeEventListener(EXPR_EVENT, onExpr);
        };
    });

    // open with logs, like Kibana: on load a logs panel runs its query once:
    // the one in the URL (e.g. a shared link), else the saved one, else a default
    // (latest lines from every cluster, limited by the query limit).
    const defaultQueryRan = useRef(false);
    useEffect(() => {
        if (defaultQueryRan.current || dataSourceType !== "logs") return;
        // wait until the datasource has its URL (set just after first mount)
        if (!dataSources?.find((f: any) => f.id === dataSourceId)?.url) return;
        defaultQueryRan.current = true;
        const saved = getLocalQueryItem(dataSourceId, id)?.expr || "";
        const startExpr = (data.expr || "").trim() || saved.trim() || DEFAULT_LOGS_QUERY;
        // after the mount effects below, which load the query into the editor
        setTimeout(() => applyDefaultRef.current(startExpr), 0);
    }, [dataSources, dataSourceId, dataSourceType]);
    const applyDefaultRef = useRef((_expr: string) => {});
    applyDefaultRef.current = (expr: string) => applyQuickFilter(expr);

    // switching Logs Volume on runs the query again, so the chart shows up
    // straight away (upstream waited for the next run)
    const volumeWas = useRef(isLogsVolume);
    useEffect(() => {
        if (volumeWas.current === isLogsVolume) return;
        volumeWas.current = isLogsVolume;
        if (isLogsVolume && dataSourceType === "logs" && (queryInput || data.expr || "").trim()) onSubmit();
    }, [isLogsVolume]);

    // Share: copy a short link to this query with the time range of the last run
    const shareQuery = async (): Promise<boolean> => {
        try {
            const range = queryRange(id, name);
            if (!range) return false;
            const expr = queryInput || data.expr || "";
            const link = buildShortLink(window.location.origin, { expr, ...range, limit: Number(limit), direction, context: data.context });
            await navigator.clipboard.writeText(await saveShortLink(link));
            return true;
        } catch {
            return false;
        }
    };

    const setQueryTimeInterval = (
        query: string,
        width: number,
        start: Date | any,
        stop: Date | any
    ) => {
        let querySubmit = "";

        let customStep = 0;

        const dateStart = new Date(start);
        const dateStop = new Date(stop);

        if (query.includes(`$__interval`)) {
            const timeDiff =
                (dateStop?.getTime() - dateStart?.getTime()) / 1000;

            const timeProportion = timeDiff / 30;

            const screenProportion = Number(
                (width / window.innerWidth).toFixed(1)
            ) || 1; // 0 before the panel is measured (e.g. a background tab) gave [Infinitys] -> 400

            const intval = timeProportion / screenProportion;

            const ratiointval = Math.max(1, Math.round(intval * (Number(window.devicePixelRatio.toFixed(2)) || 1)) || 1);

            querySubmit = query.replace(
                /\[\$__interval\]/,
                `[${ratiointval}s]`
            );
            customStep = ratiointval;
        } else {
            querySubmit = query;
        }
        return { query: querySubmit, customStep };
    };

    const onLogVolumeChange = (queryString: string) => {
        const { query, customStep } = setQueryTimeInterval(
            queryString,
            width,
            data.start,
            data.stop
        );
        saveLogsVolumeQuery({ query, customStep });
    };

    // optional `exprOverride` so QuickFilters can run the query it just wrote
    const onSubmit = (e?: any, exprOverride?: string) => {
        e?.preventDefault?.();
        const q = typeof exprOverride === "string" ? exprOverride : queryInput;
        const ds: any = dataSources.find((f: any) => f.id === dataSourceId);
        if (onQueryValid(q) && ds) {
            try {
                updateHistory(
                    ds.type,
                    q,
                    queryType,
                    limit,
                    id,
                    direction,
                    ds.id,
                    ds.url
                );

                if (isLogsVolume && !logsVolumeQuery) {
                    setLogsLevel(q, isLogsVolume);
                }

                decodeQueryAndUpdatePanel(q, true);

                updateLinksHistory();

                setLocalQueryData(q, id, dataSourceId);
            } catch (e) {
                console.error(e);
            }
        } else {
            dispatch(setIsEmptyView(true));

            console.log("Please make a log query", q);
        }
    };

    const saveQuery = (e: any = []) => {
        if (e?.length > 0) {
            const queryParams = new URLSearchParams(hash.replace(/#/, ""));
            const multiline = e
                ?.map((text: any) => text.children[0].text)
                .join("\n");

            const panel = [...panelQuery];
            panel.forEach((query) => {
                if (query.id === id) {
                    if (multiline) {
                        query.expr = multiline;
                    }
                }
            });
            dispatch(panelAction(name, panel));
            queryParams.set(name, JSON.stringify(panel));
            setLocalQueryData(queryInput, id, dataSourceId);
        }
    };

    const saveLogsVolumeQuery = (logsVolume: {
        query: string;
        customStep: any;
    }) => {
        const panel = [...panelQuery];
        panel.forEach((query) => {
            if (query.id === id) {
                if (logsVolume && logsVolume.query !== "") {
                    query.logsVolumeQuery = {
                        query: logsVolume.query,
                        customStep: logsVolume.customStep,
                    };
                }
            }
        });
        dispatch(panelAction(name, panel));
    };

    function addQueryInterval(queryInput: string) {
        const isEmptyQuery = queryInput.length === 0;
        let query = "";
        if (!isEmptyQuery) {
            const isRate = queryInput.startsWith("rate(");

            if (dataSourceType === "metrics") {
                if (isRate) {
                    query = queryInput.replace(/{([^}]+)}/g, "{}");
                    query = query.replace(/\[\d+ms\]/, "[$__interval]");
                } else {
                    query = `rate(${queryInput.replace(
                        /{([^}]+)}/g,
                        "{}"
                    )}[$__interval])`;
                }
            } else {
                if (!isRate) {
                    query = `rate(${queryInput}[$__interval])`;
                } else {
                    query = queryInput.replace(/\[\d+ms\]/, "[$__interval]");
                }
            }
        }
        return query;
    }
    const onSubmitRate = (e: any) => {
        e.preventDefault();
        const isEmptyQuery = queryInput.length === 0;
        let query = "";
        // check how to update back the query preview
        if (!isEmptyQuery) {
            query = addQueryInterval(queryInput);
            setQueryInput(query);
            setQueryValue(createSlateValue(sanitizeWithSigns(query)));
            setQueryValid(onQueryValid(query));
        }

        if (onQueryValid(query)) {
            tryUpdateHistory(query);
        }
    };

    function tryUpdateHistory(query: string) {
        const ds = dataSources.find((f: any) => f.id === dataSourceId);
        try {
            updateHistory(
                ds.type,
                query,
                queryType,
                limit,
                id,
                direction,
                ds.id,
                ds.url
            );
            updateLinksHistory();
        } catch (e) {
            console.error(e);
        }
    }

    const updateHistory = (
        type: any,
        queryInput: any,
        queryType: any,
        limit: any,
        id: any,
        direction: any,
        dataSourceId: any,
        url: any
    ) => {
        const historyUpdated = historyService.add(
            {
                data: JSON.stringify({
                    type,
                    queryInput,
                    queryType,
                    limit,
                    direction,
                    dataSourceId: dataSourceId,
                    url,
                    panel: name,
                    id,
                }),
                url: window.location.hash,
            },
            10
        );

        dispatch(setQueryHistory(historyUpdated));
    };
    const decodeQueryAndUpdatePanel = (queryExpr: any, isSearch: any) => {
        const currentDataSource = dataSources.find(
            (f: any) => f.id === dataSourceId
        );
        const panel = [...panelQuery];

        if (dataSourceType === "logs") {
            panel.forEach((query: any) => {
                if (query.id === id) {
                    query.browserOpen = false;
                }
            });
        }
        dispatch(panelAction(name, panel));

        let { querySubmit, customStep, isMatrix } = getIntvalData(queryExpr);

        if (isSearch && querySubmit !== "" && querySubmit?.length > 6) {
            dispatch(
                getData(
                    dataSourceType,
                    querySubmit,
                    queryType,
                    limit,
                    name,
                    id,
                    direction,
                    dataSourceId,
                    currentDataSource.url,
                    customStep,
                    isLogsVolume && !isMatrix
                )
            );
        }

        // get here if the previous is a matrix type response
        const vol = isLogsVolume && !isMatrix ? volumeQueryFor(queryExpr) : null;
        if (vol) {
            dispatch(
                getData(
                    dataSourceType,
                    vol.query,
                    queryType,
                    limit,
                    name,
                    id,
                    direction,
                    dataSourceId,
                    currentDataSource.url,
                    vol.customStep,
                    true // isLogsVolume
                )
            );
        }
    };

    function getIntvalData(queryExpr: string): {
        customStep: number;
        querySubmit: string;
        isMatrix: boolean;
    } {
        let querySubmit = "";
        let customStep = 0;
        let isMatrix = false;
        let matrixType = queryExpr.match(/\((.*?)\)/);
        if (matrixType !== null) {
            isMatrix = true;
        }

        if (queryExpr.includes("$__interval")) {
            isMatrix = true;

            const timeStart = new Date(data?.start);
            const timeStop = new Date(data?.stop);
            const timeDiff = (timeStop.getTime() - timeStart.getTime()) / 1000;
            const timeProportion = timeDiff / 30;
            const screenProportion = Number(
                (width / window.innerWidth).toFixed(1)
            ) || 1; // 0 before the panel is measured (e.g. a background tab) gave [Infinitys] -> 400
            const intval = timeProportion / screenProportion;

            const ratiointval = Math.max(1, Math.round(intval * (Number(window.devicePixelRatio.toFixed(2)) || 1)) || 1);
            querySubmit = queryExpr.replace(
                /\[\$__interval\]/,
                `[${ratiointval}s]`
            );
            customStep = ratiointval;
        } else {
            querySubmit = queryExpr;
        }

        return { customStep, querySubmit, isMatrix };
    }
    const updateLinksHistory = () => {
        const ds = dataSources.find((f: any) => f.id === dataSourceId);
        const storedUrl = saveUrl.add(
            hash,
            {
                data: {
                    href: window.location.href,
                    url: ds.url,
                    type: dataSourceType,
                    queryInput,
                    queryType,
                    limit,
                    panel: name,
                    id,
                },
                description: "From Query Submit",
            },
            10
        );

        dispatch(setLinksHistory(storedUrl));
    };
    function handleHistoryClick() {
        dispatch(setHistoryOpen(!historyOpen));
    }
    function onShowQuerySettings() {
        setOpen(open ? false : true);
    }
    function onClose() {
        onShowQuerySettings();
    }

    function onTraceSearchChange(e: any) {
        setTraceSearch(() => e);
    }

    function handleStatsOpen(e: any) {
        const value = e.target.checked;
        setShowStatsOpen(() => value);

        const prevPanel = JSON.parse(JSON.stringify(panelData));

        const newPanel = prevPanel?.map((m: any) => {
            if (m.id === id) {
                return { ...m, isShowStats: value };
            }
            return m;
        });

        dispatch(panelAction(name, newPanel));
    }

    const switchTraceQueryType = (e: any) => {
        setTraceQueryType(() => e);
    };

    // renderers

    const inlineQueryOptionsRenderer = (
        type: any,
        isSplit: any,
        isMobile: any,
        typeBar: any
    ) => {
        const isFullView = !isMobile && !isSplit;
        const isMetrics = type === "metrics" || type === "logs";

        if (isFullView && isMetrics) {
            return typeBar;
        }
        return null;
    };

    const querySettingRenderer = (
        isMobile: any,
        isSplit: any,
        dataSourceType: any,
        settingComp: any
    ) => {
        if (
            isMobile ||
            isSplit ||
            dataSourceType !== "flux" ||
            dataSourceType !== "traces"
        ) {
            return settingComp;
        }
        return null;
    };

    const queryTypeRenderer = (
        type: any,
        traceSearch: any,
        querySearch: any,
        metricsSearch: any,
        logsSearch: any,
       
    ) => {
        if (type === "traces") {
            return (
                <>
                    <div
                        style={{
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            paddingRight: "15px",
                            marginBottom: "4px",
                        }}
                    >
                        <TracesSwitch
                            value="traceId"
                            onChange={switchTraceQueryType}
                        />
                    </div>
                    {traceQueryType === "traceId" && querySearch}
                    {traceQueryType === "search" && traceSearch}
                </>
            );
        }

        if (type === "metrics") {
            return (
                <>
                    {metricsSearch}
                    {querySearch}
                </>
            );
        }

        if (type === "logs") {
            return (
                <>
                    {isBuilder && logsSearch}
                    {querySearch}
                </>
            );
        }

        return querySearch;
    };


    useEffect(() => {
        setQueryInput(data.expr);
        setQueryValue(createSlateValue(sanitizeWithSigns(data.expr)));
    }, [data.expr]);

    useEffect(() => {
        let queryText = queryValue[0].children[0].text;
        setQueryInput(queryText);
    }, [queryValue]);

    useEffect(() => {
        if (isTabletOrMobile && isSplit) {
            dispatch(setSplitView(false));
        }
    }, [isTabletOrMobile]);

    useEffect(() => {
        let { expr } = getLocalQueryItem(dataSourceId, id);
        let actLocalDs = getLocalDataSources(dataSourceId);
        setQueryInput(expr);
        setQueryValue(createSlateValue(sanitizeWithSigns(expr)));

        if (isLogsVolume && logsVolumeQuery) {
            setLogsLevel(expr, isLogsVolume);
        }
        const dataSource: any = dataSources?.find(
            (f: any) => f.id === dataSourceId
        );

        let currentDataSource: any = {};

        if (
            actLocalDs &&
            actLocalDs?.url !== initialDefault &&
            actLocalDs?.url !== ""
        ) {
            currentDataSource = { ...actLocalDs };

            const panelCP = [...panelData];

            panelCP.forEach((query) => {
                if (query.id === id) {
                    query.dataSourceId = currentDataSource.id;
                    query.dataSourceType = currentDataSource.type;
                    query.dataSourceURL = currentDataSource.url;
                }
            });

            dispatch(panelAction(name, panelCP));

            const dsCopy = [...dataSources];
            dsCopy.forEach((ds) => {
                if (ds.id === dataSourceId) {
                    ds = currentDataSource;
                }
            });

            dispatch(setDataSources(dsCopy));
        } else if (dataSource && dataSource.url !== "") {
            currentDataSource = { ...dataSource };
        }

        let { isMatrix } = getIntvalData(expr);
        if (expr !== "" && expr?.length > 6) {
            dispatch(
                getData(
                    dataSourceType,
                    expr,
                    queryType,
                    limit,
                    name,
                    id,
                    direction,
                    dataSourceId,
                    currentDataSource?.url
                )
            );
        }

        // volume query built from this query (see volumeQueryFor)
        const vol = isLogsVolume && dataSourceType === "logs" && !isMatrix ? volumeQueryFor(expr) : null;
        if (vol) {
            dispatch(
                getData(
                    dataSourceType,
                    vol.query,
                    queryType,
                    limit,
                    name,
                    id,
                    direction,
                    dataSourceId,
                    currentDataSource.url,
                    vol.customStep,
                    true // isLogsVolume
                )
            );
        }
    }, [dataSourceId, id]);

    useEffect(() => {
        if (typeof queryInput === "string") {
            setQueryInput(queryInput);
            setQueryValue(createSlateValue(sanitizeWithSigns(queryInput)));
            saveQuery();
            if (isLogsVolume) {
                setLogsLevel(queryInput, true);
            }
        }
    }, [queryInput]);

    useEffect(() => {
        if (typeof launchQuery === "string" && launchQuery !== "") {
            setQueryInput(launchQuery);
            setQueryValue(createSlateValue(sanitizeWithSigns(launchQuery)));
            saveQuery();
            if (isLogsVolume) {
                setLogsLevel(launchQuery, true);
            }
        }
    }, [launchQuery]);

    useEffect(() => {
        setLogsLevel(queryInput, isLogsVolume);
    }, [queryInput]);

    useEffect(()=>{
        if(data?.start && data?.stop){
            onSubmit()
        }

    },[data.start, data.stop])


    // render

    if (isEmbed) {
        return null;
    }

    return (
        <div className={cx(maxWidth)} id={id}>
            <ThemeProvider theme={theme}>
                {dataSourceType !== "metrics" &&
                    dataSourceType !== "traces" &&
                    (isTabletOrMobile || isSplit) && (
                        <MobileQueryMenuCont
                            {...props}
                            isSplit={splitted}
                            dataSourceType={dataSourceType}
                            onShowQuerySettings={onShowQuerySettings}
                            queryHistory={queryHistory}
                            handleHistoryClick={handleHistoryClick}
                            isTabletOrMobile={isTabletOrMobile}
                            queryValid={queryValid}
                            onSubmit={onSubmit}
                            onSubmitRate={onSubmitRate}
                            labels={labels}
                            loading={loading || false}
                            hasStats={hasStats}
                            showStatsOpen={showStatsOpen}
                            handleStatsOpen={handleStatsOpen}
                        />
                    )}

                {queryTypeRenderer(
                    dataSourceType,
                    <TracesSearch
                        {...props}
                        onSearchChange={onTraceSearchChange}
                    />,
                    <QueryBarCont
                        {...props}
                        isSplit={splitted}
                        isBuilder={isBuilder}
                        dataSourceType={dataSourceType}
                        handleQueryChange={handleQueryChange}
                        expr={queryInput}
                        queryValue={queryValue}
                        handleInputKeyDown={handleInputKeyDown}
                        queryHistory={queryHistory}
                        handleHistoryClick={handleHistoryClick}
                        queryValid={queryValid}
                        onSubmit={onSubmit}
                        onSubmitRate={onSubmitRate}
                        isTabletOrMobile={isTabletOrMobile}
                        labels={labels}
                        loading={loading || false}
                    />,
                    <MetricsSearch
                        {...props}
                        queryInput={queryInput}
                        searchButton={
                            <ShowLogsButton
                                disabled={!queryValid}
                                loading={loading || false}
                                onClick={onSubmit}
                                isMobile={false}
                                alterText={"Use Query"}
                            />
                        }
                        logsRateButton={
                            <ShowLogsRateButton
                                disabled={!queryValid}
                                onClick={onSubmitRate}
                                isMobile={false}
                                alterText={"Use as Rate Query"}
                            />
                        }
                        statsSwitch={
                            <div className="options-input">
                                <SettingLabel>Show Stats</SettingLabel>
                                <Switch
                                    checked={showStatsOpen}
                                    size={"small"}
                                    onChange={handleStatsOpen}
                                    inputProps={{ "aria-label": "controlled" }}
                                />
                            </div>
                        }
                        handleMetricValueChange={onMetricChange}
                    />,
                    <LogsSearch
                        {...props}
                        queryInput={queryInput}
                        isBuilder={isBuilder}
                        searchButton={
                            <ShowLogsButton
                                disabled={!queryValid}
                                loading={loading || false}
                                onClick={onSubmit}
                                isMobile={false}
                                alterText={"Use Query"}
                            />
                        }
                        logsRateButton={
                            <ShowLogsRateButton
                                disabled={!queryValid}
                                onClick={onSubmitRate}
                                isMobile={false}
                                alterText={"Use as Rate Query"}
                            />
                        }
                        statsSwitch={
                            <div className="options-input">
                                <SettingLabel>Show Stats</SettingLabel>
                                <Switch
                                    checked={showStatsOpen}
                                    size={"small"}
                                    onChange={handleStatsOpen}
                                    inputProps={{ "aria-label": "controlled" }}
                                />
                            </div>
                        }
                        handleLogValueChange={onLogChange}
                        handleLogsVolumeChange={onLogVolumeChange}
                    />,
                )}

                {dataSourceType === "logs" && !isTabletOrMobile && (
                    <QuickFilters
                        expr={queryInput || ""}
                        url={quickFiltersUrl}
                        panelId={id}
                        range={currentRange}
                        onApply={applyQuickFilter}
                        onShare={shareQuery}
                    />
                )}

                {!isSplit &&
                    inlineQueryOptionsRenderer(
                        dataSourceType,
                        splitted,
                        isTabletOrMobile,
                        <QueryTypeBar {...props} />
                    )}

                {querySettingRenderer(
                    isTabletOrMobile,
                    splitted,
                    dataSourceType,
                    <QuerySetting
                        {...props}
                        open={open}
                        handleClose={onClose}
                        actPanel={panelQuery}
                        name={name}
                    />
                )}
            </ThemeProvider>
        </div>
    );
};

export default QueryBar;
