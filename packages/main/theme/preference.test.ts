// tests for the saved theme preference (run during the image build)
import { describe, it, expect, beforeEach } from "vitest";
import { getSavedTheme, saveTheme } from "./preference";

describe("theme preference", () => {
    beforeEach(() => localStorage.clear());
    it("is empty until saved", () => {
        expect(getSavedTheme()).toBeNull();
    });
    it("round-trips a manual dark choice", () => {
        saveTheme("dark", false);
        expect(getSavedTheme()).toEqual({ theme: "dark", auto: false });
    });
    it("ignores malformed values", () => {
        localStorage.setItem("theme", "not json");
        expect(getSavedTheme()).toBeNull();
        localStorage.setItem("theme", JSON.stringify({ theme: "purple", auto: false }));
        expect(getSavedTheme()).toBeNull();
    });
});
