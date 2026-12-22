import { describe, expect, it } from "vitest";
import { asCurl, formatBytes, latestRun, toStat } from "./inspectStats";

const url = (q: string, extra = "") => `http://h/loki/api/v1/query_range?query=${encodeURIComponent(q)}&limit=100&start=1797943370000000000&end=1797943670000000000${extra}`;

describe("inspect stats", () => {
    it("reads query_range requests only", () => {
        expect(toStat("http://h/loki/api/v1/labels", 5)).toBeNull();
        const s = toStat(url('{app="x"}'), 123.4, 2048)!;
        expect(s).toMatchObject({ kind: "lines", query: '{app="x"}', limit: 100, durationMs: 123, bytes: 2048, start: 1797943370000, end: 1797943670000 });
        expect(toStat(url('sum by (log_level) (count_over_time({app="x"} [5s]))'), 1)!.kind).toBe("histogram");
    });
    it("picks the latest run of the query", () => {
        const e = (name: string, duration: number) => ({ name, duration, transferSize: 0 });
        const run = latestRun([
            e(url('{app="x"}'), 10),
            e(url('sum by (log_level) (count_over_time({app="x"} [5s]))'), 20),
            e(url('{app="y"}'), 30),
            e(url('{app="x"}'), 40),
        ], '{app="x"}');
        expect(run.lines?.durationMs).toBe(40);
        expect(run.histogram?.durationMs).toBe(20);
        expect(latestRun([], "{a}").lines).toBeUndefined();
    });
    it("formats sizes and curl", () => {
        expect(formatBytes(undefined)).toBe("—");
        expect(formatBytes(512)).toBe("512 B");
        expect(formatBytes(2048)).toBe("2.0 KB");
        expect(asCurl("/loki/api/v1/query_range?query=a'b", "https://logs.example.com")).toBe("curl -sG 'https://logs.example.com/loki/api/v1/query_range?query=a%27b'");
    });
});
