// tests for the Logs Volume bucket size (run during the image build)
import { describe, it, expect } from "vitest";
import { volumeStep } from "./volumeStep";

describe("volumeStep", () => {
    it("gives a round step with about 60 bars", () => {
        expect(volumeStep(5 * 60000)).toBe(5); // 60 bars
        expect(volumeStep(15 * 60000)).toBe(15);
        expect(volumeStep(3600000)).toBe(60);
        expect(volumeStep(7 * 86400000)).toBe(10800); // 3h: 56 bars
    });

    it("never goes below a second", () => {
        expect(volumeStep(2000)).toBe(1);
        expect(volumeStep(0)).toBe(1);
    });
});
