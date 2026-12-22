// tests for the label value helpers (run during the image build)
import { describe, it, expect } from "vitest";
import { valuesFromCounts } from "./labelsApi";

describe("valuesFromCounts", () => {
    it("keeps values with lines, unique and sorted", () => {
        expect(valuesFromCounts([
            { metric: { app: "b" }, value: [1, "3"] },
            { metric: { app: "a" }, value: [1, "1"] },
            { metric: { app: "c" }, value: [1, "0"] },
            { metric: {}, value: [1, "5"] },
            { metric: { app: "a" }, value: [1, "2"] },
        ], "app")).toEqual(["a", "b"]);
        expect(valuesFromCounts([], "app")).toEqual([]);
    });
});
