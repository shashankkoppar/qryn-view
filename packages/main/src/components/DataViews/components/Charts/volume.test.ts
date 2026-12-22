// tests for the Logs Volume histogram helpers (run during the image build)
import { describe, it, expect } from "vitest";
import { totalHits, volumeBarWidth } from "./helpers";

describe("Logs Volume", () => {
    it("bars are a bit narrower than the step between points", () => {
        const data = [{ data: [[0, 1], [30000, 2], [60000, 3]] }, { data: [[30000, 5]] }];
        expect(volumeBarWidth(data)).toBe(25500);
        expect(volumeBarWidth([{ data: [[0, 1]] }])).toBe(5000);
    });

    it("hits is the sum of all counts", () => {
        expect(totalHits([{ values: [[1, "3"], [2, "4"]] }, { values: [[1, "10"]] }])).toBe(17);
        expect(totalHits([])).toBeNull();
    });
});
