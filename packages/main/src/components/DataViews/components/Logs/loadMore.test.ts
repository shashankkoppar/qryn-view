// tests for endless-scroll paging (run during the image build)
import { describe, it, expect } from "vitest";
import { nextPageBounds, newRows, boundarySecond, isAnchor, byTimeDesc } from "./loadMore";
import { textKey } from "../../../LabelBrowser/components/QueryBar/shortLink";

const S = 1_000_000_000; // ns per second
const range = { startNs: 1000 * S, endNs: 1300 * S };
// timestamps are ms, as in the logs view
const row = (ms: number, text = "line", tags: Record<string, string> = { app: "a" }) => ({ timestamp: ms, text, tags });

describe("nextPageBounds", () => {
    it("backward: next page ends after the oldest shown second (re-reads it)", () => {
        const rows = [row(1250_500), row(1200_250)];
        expect(nextPageBounds(rows, "backwards", range)).toEqual({ startNs: 1000 * S, endNs: 1201 * S });
    });

    it("backward: when stuck, skips past the oldest second", () => {
        const rows = [row(1200_250)];
        expect(nextPageBounds(rows, "backwards", range, true)).toEqual({ startNs: 1000 * S, endNs: 1200 * S });
    });

    it("backward: stops at the start of the time range", () => {
        expect(nextPageBounds([row(1000_100)], "backwards", range, true)).toBeNull();
    });

    it("forward: next page starts at the newest shown second", () => {
        const rows = [row(1100_000), row(1150_900)];
        expect(nextPageBounds(rows, "forward", range)).toEqual({ startNs: 1150 * S, endNs: 1300 * S });
        expect(nextPageBounds(rows, "forward", range, true)).toEqual({ startNs: 1151 * S, endNs: 1300 * S });
    });

    it("forward: stops at the end of the time range", () => {
        expect(nextPageBounds([row(1299_900)], "forward", range, true)).toBeNull();
    });

    it("no rows: nothing to page from", () => {
        expect(nextPageBounds([], "backwards", range)).toBeNull();
    });
});

describe("boundarySecond", () => {
    it("backward: the whole oldest shown second", () => {
        expect(boundarySecond([row(1250_000), row(1200_250)], "backwards", range)).toEqual({ startNs: 1200 * S, endNs: 1201 * S });
    });

    it("forward: the whole newest shown second", () => {
        expect(boundarySecond([row(1100_000), row(1150_900)], "forward", range)).toEqual({ startNs: 1150 * S, endNs: 1151 * S });
    });

    it("is clipped to the time range", () => {
        const r = { startNs: 1200 * S + 500, endNs: 1300 * S };
        expect(boundarySecond([row(1200_250)], "backwards", r)).toEqual({ startNs: 1200 * S + 500, endNs: 1201 * S });
    });
});

describe("newRows", () => {
    it("drops rows already shown (same time, line and labels)", () => {
        const shown = [row(1200_250, "a"), row(1200_250, "b")];
        const page = [row(1200_250, "b"), row(1199_000, "c"), row(1200_250, "b", { app: "other" })];
        expect(newRows(shown, page).map((r) => r.text)).toEqual(["c", "b"]);
    });

    it("matches labels regardless of their order", () => {
        const shown = [row(5, "x", { app: "a", pod: "p1" })];
        expect(newRows(shown, [row(5, "x", { pod: "p1", app: "a" })])).toHaveLength(0);
    });

    it("drops duplicates inside a page too", () => {
        expect(newRows([], [row(1, "x"), row(1, "x")])).toHaveLength(1);
    });
});

describe("surrounding logs", () => {
    it("finds the anchor line by time and text", () => {
        const anchor = { ts: 1200_250.123, key: textKey("boom") };
        expect(isAnchor(row(1200_250.123, "boom"), anchor)).toBe(true);
        expect(isAnchor(row(1200_250.123, "other"), anchor)).toBe(false);
        expect(isAnchor(row(1200_251, "boom"), anchor)).toBe(false);
    });

    it("sorts newest first", () => {
        expect([row(1), row(3), row(2)].sort(byTimeDesc).map((r) => r.timestamp)).toEqual([3, 2, 1]);
    });
});
