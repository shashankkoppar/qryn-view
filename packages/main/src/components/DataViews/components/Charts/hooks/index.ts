import { useMemo } from "react";
import { CHART_OPTIONS } from "../consts";
import { getLabelsFromLocal } from "../helpers";
import { formatTs, formatLabel } from "../helpers";

export const TAGS_LEVEL: any = {
    critical: ["emerg", "fatal", "alert", "crit", "critical"],
    error: ["err", "eror", "error"],
    warning: ["warn", "warning"],
    info: ["info", "information", "notice"],
    debug: ["dbug", "debug"],
    trace: ["trace"],
};
// EUI-style level colors (Kibana), same as the log rows
export const LEVEL_COLORS: any = {
    critical: "#9170B8",
    error: "#BD271E",
    warning: "#E6A800",
    info: "#0077CC",
    debug: "#69707D",
    trace: "#98A2B3",
    unknown: "#C5CEDB",
};

// Logs Volume colors, from Kibana's chart palette: most lines have no
// level ("unknown"), so the histogram looks like Kibana's green one
export const VOLUME_COLORS: any = {
    critical: "#9170B8",
    error: "#E7664C",
    warning: "#D6BF57",
    info: "#6092C0",
    debug: "#7B93B8",
    trace: "#CAD3E2",
    unknown: "#54B399",
};

export const getVolumeColor = (level: any) => {
    const l = String((Array.isArray(level) ? level[0] : level) || "").toLowerCase();
    const key = VOLUME_COLORS[l] ? l : Object.keys(TAGS_LEVEL).find((k) => TAGS_LEVEL[k].includes(l));
    return (key && VOLUME_COLORS[key]) || VOLUME_COLORS.unknown;
};

// map level aliases (warn, err, ...) to the colors too
export const getColorByLevel = (level: any) => {
    const l = String((Array.isArray(level) ? level[0] : level) || "").toLowerCase();
    const key = LEVEL_COLORS[l] ? l : Object.keys(TAGS_LEVEL).find((k) => TAGS_LEVEL[k].includes(l));
    return (key && LEVEL_COLORS[key]) || LEVEL_COLORS.unknown;
};

export const useMatrixData = (
    spliced: any,
    data: any,
    isLogsVolume?: boolean
) => {
    return useMemo(() => {
        let parsed: any = [
            {
                data: [],
                label: [],
                isVisible: true,
                shadowSize: 0,
                id: "",
            },
        ];

        if (data?.length > 0) {

            parsed = [...data]?.map((m) => {
                let DataPoint:any =  {
                    data: formatTs(m?.values),
                    label: formatLabel(m?.metric, isLogsVolume, data.length),
                    isVisible: true,
                    shadowSize: 0,
                    id: m.id,
                }

                if(isLogsVolume) {
                    let color = getVolumeColor(formatLabel(m?.metric, isLogsVolume, data.length) || "");
                    DataPoint.color = color
                }

                return DataPoint
            });

            if (spliced) {
                const splicedData = parsed?.splice(0, 20);
                return splicedData;
            } else {
                return parsed;
            }
        }
        return parsed;
           
    }, [spliced, data]);
};

export const useChartOptions = ({ tWidth }: { tWidth: number },isLogsVolume=false) => {
    return useMemo(() => {
        if (tWidth) {
            const chartOp: any = { ...CHART_OPTIONS(isLogsVolume) };
            chartOp["xaxis"]["ticks"] = Math.round(tWidth / 125);
            return chartOp;
        } else {
            return CHART_OPTIONS;
        }
           
    }, [tWidth]);
};


export const useMatchHeight = ({ length }: { length: number }) => {
    return useMemo(() => {
        if (length <= 12) {
            return 140;
        } else if (length <= 20) {
            return 240;
        } else if (length <= 15) {
            return 165;
        } else if (length > 0) {
            return 440;
        }
    }, [length]);
};

export function useLabelList() {
    return useMemo(() => {
        return getLabelsFromLocal();
    }, []);
}
