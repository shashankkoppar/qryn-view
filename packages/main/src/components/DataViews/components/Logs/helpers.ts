import memoize from "memoize-one";

import  moment from "moment";

export const TAGS_LEVEL: any = {
    critical: ["emerg", "fatal", "alert", "crit", "critical"],
    error: ["err", "eror", "error"],
    warning: ["warn", "warning"],
    info: ["info", "information", "notice"],
    debug: ["dbug", "debug"],
    trace: ["trace"],
};
// EUI-style level colors (Kibana)
export const LEVEL_COLORS: any = {
    critical: "#9170B8",
    error: "#BD271E",
    warning: "#E6A800",
    info: "#0077CC",
    debug: "#69707D",
    trace: "#98A2B3",
    unknown: "#C5CEDB",
};
export const LEVEL_COLORS_DARK: any = {
    critical: "#B794F4",
    error: "#F86B63",
    warning: "#F3D371",
    info: "#36A2EF",
    debug: "#98A2B3",
    trace: "#69707D",
    unknown: "#535966",
};

// level of a log line from stream labels or the JSON body
export function levelOf(tags: any, body?: Record<string, unknown> | null): string {
    const raw =
        tags?.log_level || tags?.level || tags?.severity ||
        (body && (body.log_level || body.level || body.message_level || body.severity || body.lvl));
    if (!raw || typeof raw !== "string") return "unknown";
    const v = raw.toLowerCase();
    const found = Object.keys(TAGS_LEVEL).find((level) => level === v || TAGS_LEVEL[level].includes(v));
    return found || "unknown";
}

export const createItemData = memoize((items, toggleItemActive) => ({
    items,
    toggleItemActive,
}));

export function formatDate(timestamp: any) {
    return (moment as any)(parseInt(timestamp)).format("YYYY-MM-DD HH:mm:ss.SSS UTC");
}

export function getRowColor(tags: any) {
    const type = tags?.severity || tags?.level;
    if (type) {
        const level: any = Object.keys(TAGS_LEVEL).find((level) =>
            TAGS_LEVEL[level].includes(type.toLowerCase())
        );
        return LEVEL_COLORS[level];
    } else {
        return LEVEL_COLORS["unknown"];
    }
}
