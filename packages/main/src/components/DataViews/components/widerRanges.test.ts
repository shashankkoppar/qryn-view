// tests for the "no results" suggestions (run during the image build)
import { describe, it, expect } from "vitest";
import { countQuery, lines, widerRanges } from "./widerRanges";

describe("no results suggestions", () => {
    it("offers only wider ranges", () => {
        expect(widerRanges(5 * 60e3).map((r) => r.label)).toEqual(["Last 1 hour", "Last 6 hours", "Last 24 hours", "Last 7 Days"]);
        expect(widerRanges(3600e3).map((r) => r.label)).toEqual(["Last 6 hours", "Last 24 hours", "Last 7 Days"]);
        expect(widerRanges(30 * 24 * 3600e3)).toEqual([]);
    });
    it("counts the query over a range", () => {
        expect(countQuery('{app="x"} |= "a"', 3600e3)).toBe('sum(count_over_time({app="x"} |= "a" [3600s]))');
        expect(lines(1)).toBe("1 line");
        expect(lines(2203)).toBe("2,203 lines");
    });
});
