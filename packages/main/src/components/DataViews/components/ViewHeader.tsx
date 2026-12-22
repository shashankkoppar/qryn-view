import { ThemeProvider } from "@emotion/react";
import { Tooltip } from "@mui/material";
import { useState, useMemo, useCallback } from "react";
import { useMediaQuery } from "react-responsive";
import { ViewLabel } from "./ViewLabel";
import { HeadLabelsCont, LabelChip, ViewHeaderStyled } from "../styled";
import InfoIcon from "@mui/icons-material/Info";
import KeyboardArrowDownIcon from "@mui/icons-material/KeyboardArrowDown";
import ChevronLeftIcon from "@mui/icons-material/ChevronLeft";
import { InfoDialog } from "./InfoDialog";
import { InspectFlyout } from "./Inspect";
import { setTz, useTz } from "./Logs/timeFormat";
import useTheme from "@ui/theme/useTheme"
import { queryTitle } from "@ui/main/components/QueryItem/QueryId";

export function ViewHeader(props: any) {
    const { fixedSize } = props || { fixedSize: false };
    const isTabletOrMobile = useMediaQuery({ query: "(max-width: 1013px)" });
    const [open, setOpen] = useState(false);
    const [viewOpen, setViewOpen] = useState(true);

    const theme = useTheme();
    const tz = useTz();

    const { actualQuery, dataView, type, total, setMinimize, setMaxHeight } =
        props;

    const headerType = useMemo(() => {
        const isMatrixTable = type === "matrix" && actualQuery?.tableView;
        const isStreamTable = type === "stream" && actualQuery?.tableView;
        if ((type === "matrix" || type === "flux") && !actualQuery?.tableView) {
            return "Chart";
        }
        if (type === "stream" && !actualQuery?.tableView) {
            return "Logs";
        }
        if (type === "vector" || isMatrixTable || isStreamTable) {
            return "Table";
        }
        if (type === "empty") {
            return "No Results";
        }
    }, [type, actualQuery?.tableView]);

    const handleViewOpen = useCallback(() => {
        if (viewOpen) {
            setMinimize();
            setViewOpen(false);
        } else {
            setMaxHeight();
            setViewOpen(true);
        }
    }, [viewOpen, setMinimize, setMaxHeight]);

    const handleInfoOpen = useCallback(() => {
        setOpen(true);
    }, []);

    const labelsLegend = useMemo(
        () => dataView?.labels?.join("  |  ") || "",
        [dataView.labels]
    );
    const labelsList = useMemo(() => {
        if (dataView?.labels?.length) {
            if (dataView?.labels.length > 4) {
                const cropped = [...dataView?.labels]?.slice(0, 4);
                return (
                    <>
                        {cropped.map((name, index) => (
                            <LabelChip key={index}>
                                <ViewLabel name={name} {...props.theme} />
                            </LabelChip>
                        ))}{" "}
                        ...
                    </>
                );
            } else {
                return (
                    <>
                        {dataView.labels.map((name: any, index: any) => (
                            <LabelChip key={index}>
                                <ViewLabel name={name} {...props.theme} />
                            </LabelChip>
                        ))}
                    </>
                );
            }
        }
    }, [dataView.labels, props.theme]);

    if (actualQuery) {
        const { idRef, expr, limit, queryType } = actualQuery;
        return (
            <ThemeProvider theme={theme}>
                <ViewHeaderStyled>
                    <div className="view-header-info">
                        <span>
                            <span className="exp">{headerType}</span>
                        </span>
                        {/* no internal panel id (L-A) here; a renamed query keeps its name */}
                        {queryTitle(actualQuery?.idRef) !== "Query" && (
                            <Tooltip title={actualQuery?.expr || ""}>
                                <span>
                                    {" "}
                                    <span className="exp">
                                        {queryTitle(actualQuery?.idRef)}
                                    </span>
                                </span>
                            </Tooltip>
                        )}
                        {!isTabletOrMobile && (
                            <>
                                <span>
                                    limit:{" "}
                                    <span className="exp">
                                        {actualQuery?.limit}
                                    </span>
                                </span>
                                <span>
                                    count: <span className="exp">{total}</span>
                                </span>
                            </>
                        )}

                        {/* no labels strip on logs (the sidebar lists the fields) */}
                        {dataView?.labels?.length > 0 && !isTabletOrMobile && headerType !== "Logs" && (
                            <span>
                                <HeadLabelsCont title={labelsLegend}>
                                    labels:
                                    {labelsList}
                                </HeadLabelsCont>
                            </span>
                        )}
                    </div>

                    <div className="header-actions">
                        {!fixedSize && (
                            <>
                                {headerType === "Logs" && (
                                    <button className="qv-tz" aria-label="Time zone" onClick={() => setTz(tz === "utc" ? "local" : "utc")}
                                        title={`Timestamps in ${tz === "utc" ? "UTC" : "local time"} (click to switch). Press ? for keyboard shortcuts.`}
                                        style={{ border: 0, background: "transparent", cursor: "pointer", fontSize: 12, color: theme.contrast, marginRight: 8 }}>
                                        🕒 {tz === "utc" ? "UTC" : "Local time"}
                                    </button>
                                )}
                                {headerType === "Logs" ? (
                                    <button className="qv-inspect" onClick={handleInfoOpen} title="Query, time range, request durations and sizes"
                                        style={{ border: 0, background: "transparent", cursor: "pointer", fontSize: 12, fontWeight: 600, color: theme.primaryLight, marginRight: 6 }}>
                                        Inspect
                                    </button>
                                ) : (
                                    <InfoIcon
                                        className="header-icon"
                                        style={{ fontSize: "12px" }}
                                        onClick={handleInfoOpen}
                                    />
                                )}

                                <ViewOpenButton
                                    isOpen={viewOpen}
                                    onClick={handleViewOpen}
                                />
                            </>
                        )}
                    </div>
                    {open && headerType === "Logs" && (
                        <InspectFlyout expr={expr} limit={Number(limit) || 0} total={Number(total) || 0} onClose={() => setOpen(false)} />
                    )}
                    {open && headerType !== "Logs" && (
                        <InfoDialog
                            labels={dataView.labels || []}
                            limit={limit}
                            expr={expr}
                            queryType={queryType}
                            idRef={idRef}
                            open={open}
                            total={total}
                            onClose={() => setOpen(false)}
                        />
                    )}
                </ViewHeaderStyled>
            </ThemeProvider>
        );
    }

    return null;
}

export interface ViewOpenProps {
    isOpen: boolean;
    onClick: (e: any) => void;
}
export const ViewOpenButton = (props: ViewOpenProps) => {
    const { isOpen, onClick } = props;

    if (isOpen) {
        return (
            <KeyboardArrowDownIcon
                className="header-icon"
                onClick={onClick}
                style={{ fontSize: "14px" }}
            />
        );
    }

    return (
        <ChevronLeftIcon
            className="header-icon"
            onClick={onClick}
            style={{ fontSize: "14px" }}
        />
    );
};
