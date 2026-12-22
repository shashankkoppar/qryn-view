import { describe, expect, it } from "vitest";
import { nextIndex } from "./shortcuts";

describe("j / k", () => {
    it("starts at the ends and stays in range", () => {
        expect(nextIndex(-1, 1, 5)).toBe(0);
        expect(nextIndex(-1, -1, 5)).toBe(4);
        expect(nextIndex(0, 1, 5)).toBe(1);
        expect(nextIndex(4, 1, 5)).toBe(4);
        expect(nextIndex(0, -1, 5)).toBe(0);
        expect(nextIndex(-1, 1, 0)).toBe(-1);
    });
});
