import { describe, expect, it } from "vitest";
import { formatTs, relativeTs, tsTitle } from "./timeFormat";

describe("time format", () => {
    const ms = Date.UTC(2026, 11, 22, 12, 43, 1, 123);
    it("formats in UTC", () => {
        expect(formatTs(ms, "utc")).toBe("Dec 22, 2026 @ 12:43:01.123");
    });
    it("says how long ago", () => {
        expect(relativeTs(ms, ms + 1000)).toBe("1 second ago");
        expect(relativeTs(ms, ms + 59_000)).toBe("59 seconds ago");
        expect(relativeTs(ms, ms + 3 * 60_000 + 5000)).toBe("3 minutes ago");
        expect(relativeTs(ms, ms + 2 * 3600_000)).toBe("2 hours ago");
        expect(relativeTs(ms, ms + 3 * 86400_000)).toBe("3 days ago");
        expect(relativeTs(ms, ms - 2000)).toBe("in 2 seconds");
    });
    it("shows both zones on hover", () => {
        expect(tsTitle(ms, ms + 60_000).split("\n").slice(0, 2)).toEqual(["1 minute ago", "2026-12-22 12:43:01.123 UTC"]);
    });
});
