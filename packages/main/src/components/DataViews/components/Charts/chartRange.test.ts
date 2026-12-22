import { describe, expect, it } from "vitest";
import { rangeMs } from "./chartRange";

describe("chart range", () => {
    const old = { start: "2026-12-22T13:07:02Z", stop: "2026-12-22T13:12:02Z" };
    const now = { dateStart: new Date("2026-12-22T13:25:00Z"), dateEnd: new Date("2026-12-22T13:30:00Z") };
    const resolve = (l: string) => (l === "Last 5 minutes" ? now : undefined);
    it("resolves a preset label to now, like the query", () => {
        expect(rangeMs({ ...old, label: "Last 5 minutes" }, resolve)).toEqual([now.dateStart.getTime(), now.dateEnd.getTime()]);
    });
    it("uses start/stop for a fixed range", () => {
        expect(rangeMs({ ...old, label: "" }, resolve)).toEqual([Date.parse(old.start), Date.parse(old.stop)]);
        expect(rangeMs({ ...old, label: "not a preset" }, resolve)).toEqual([Date.parse(old.start), Date.parse(old.stop)]);
    });
});
