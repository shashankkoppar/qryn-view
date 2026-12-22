// tests for the field top values over the whole range (run during the image build)
import { describe, it, expect } from "vitest";
import { topFromSeries, topValuesQuery } from "./fieldStats";

const range = { startNs: 0, endNs: 3600e9 };

describe("topValuesQuery", () => {
    it("counts labels directly and JSON fields after | json", () => {
        expect(topValuesQuery('{app="x"}', "container", "label", range)).toBe('sum by (container) (count_over_time({app="x"} [3600s]))');
        expect(topValuesQuery('{app="x"} |= "GET"', "kubernetes.host", "json", range)).toBe('sum by (kubernetes_host) (count_over_time({app="x"} |= "GET" | json [3600s]))');
        expect(topValuesQuery('{app="x"} | json | a="1"', "level", "json", range)).toBe('sum by (level) (count_over_time({app="x"} | json | a="1" [3600s]))');
    });
});

describe("topFromSeries", () => {
    it("sorts, keeps the top n, and counts lines without the field", () => {
        const r = topFromSeries([
            { metric: { level: "INFO" }, value: [0, "20"] },
            { metric: {}, value: [0, "5"] },
            { metric: { level: "DEBUG" }, value: [0, "70"] },
            { metric: { level: "WARN" }, value: [0, "5"] },
        ], "level", 2);
        expect(r).toEqual({ values: [["DEBUG", 70], ["INFO", 20]], present: 95, total: 100 });
    });
});
