// log timestamps in local time or UTC (a switch in the logs header, kept
// in localStorage), and the "3 minutes ago" shown on hover.
import moment from "moment";
import { useSyncExternalStore } from "react";

export type Tz = "local" | "utc";
const KEY = "qv:time-zone";
const listeners = new Set<() => void>();

export function getTz(): Tz {
    try { return localStorage.getItem(KEY) === "utc" ? "utc" : "local"; } catch { return "local"; }
}

export function setTz(tz: Tz) {
    try { localStorage.setItem(KEY, tz); } catch { /* */ }
    listeners.forEach((l) => l());
}

export function useTz(): Tz {
    return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, getTz, getTz);
}

export const TS_FORMAT = "MMM D, YYYY @ HH:mm:ss.SSS";

/** A log timestamp (ms) the way the rows show it, in `tz`. */
export function formatTs(ms: number, tz: Tz = getTz(), fmt = TS_FORMAT): string {
    return (tz === "utc" ? moment.utc(ms) : moment(ms)).format(fmt);
}

/** "3 minutes ago" (or "in 2 seconds" for a clock a little ahead). */
export function relativeTs(ms: number, now = Date.now()): string {
    const s = Math.round((now - ms) / 1000);
    const a = Math.abs(s);
    const unit = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
    const d = a < 60 ? unit(a, "second") : a < 3600 ? unit(Math.floor(a / 60), "minute") : a < 86400 ? unit(Math.floor(a / 3600), "hour") : unit(Math.floor(a / 86400), "day");
    return s >= 0 ? `${d} ago` : `in ${d}`;
}

/** The hover text of a timestamp: relative, then both zones. */
export function tsTitle(ms: number, now = Date.now()): string {
    return `${relativeTs(ms, now)}\n${formatTs(ms, "utc", "YYYY-MM-DD HH:mm:ss.SSS")} UTC\n${formatTs(ms, "local", "YYYY-MM-DD HH:mm:ss.SSS Z")} local`;
}
