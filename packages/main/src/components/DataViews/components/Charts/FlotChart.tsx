import { ThemeProvider } from "@emotion/react";
import ChartLabelsList from "./ChartLabelList";
import ChartTools from "./ChartTools";
import { ChartCont } from "./styled";
import { totalHits } from "./helpers";

const zoomBtn = (theme: any) => ({
    padding: "1px 8px",
    fontSize: "12px",
    borderRadius: "4px",
    cursor: "pointer",
    border: `1px solid ${theme.lightNeutral}`,
    background: theme.background,
    color: theme.primaryLight,
});

export function FlotChart(props: any) {
    const {
        theme,
        matrixData,
        chartType,
        handleLimitData,
        handleNoLimitData,
        isSpliced,
        onSetChartType,
        chartRef,
        onLabelClick,
        labels,
        isLogsVolume,
        zoomDepth = 0,
        onZoomOut,
        onZoomReset,
    } = props;
    // total lines in the range, like Kibana's "N hits"
    const hits: number | null = isLogsVolume ? totalHits(matrixData) : null;

    return (
        <ThemeProvider theme={theme}>
            <ChartCont>
                {isLogsVolume ? (
                    <div
                        style={{
                            display: "flex",
                            justifyContent: "center",
                            alignItems: "center",
                            fontSize: "12px",
                            color: theme.contrast,
                            paddingTop:"8px"
                        }}
                    >
                        {hits === null ? "Logs Volume" : <span><b style={{ color: theme.hardContrast, fontSize: "14px" }}>{hits.toLocaleString()}</b> hits</span>}
                        {zoomDepth > 0 && (
                            <span style={{ marginLeft: "14px", display: "inline-flex", gap: "6px" }} data-testid="zoom-controls">
                                <button style={zoomBtn(theme)} onClick={onZoomOut} title="Back to the range before this zoom (or press the browser Back button)">
                                    ⤺ Zoom out
                                </button>
                                {zoomDepth > 1 && (
                                    <button style={zoomBtn(theme)} onClick={onZoomReset} title="Back to the range before the first zoom">
                                        Reset zoom
                                    </button>
                                )}
                            </span>
                        )}
                    </div>
                ) : (
                    <ChartTools
                        matrixData={matrixData}
                        chartType={chartType}
                        handleNoLimitData={handleNoLimitData}
                        handleLimitData={handleLimitData}
                        isSpliced={isSpliced}
                        onSetChartType={onSetChartType}
                    />
                )}
                <div className="chart-cont">
                    <div
                        ref={chartRef}
                        id={"chart-container"}
                        style={{
                            flex: "1",
                            minHeight: "97px",
                            height: "100%",
                            display: "block",
                            position: "relative",
                            paddingTop: "10px",
                        }}
                    ></div>
                </div>
                <ChartLabelsList onLabelClick={onLabelClick} labels={labels} />
            </ChartCont>
        </ThemeProvider>
    );
}
