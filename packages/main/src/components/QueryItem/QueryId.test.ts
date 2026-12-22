// query titles instead of internal panel ids (run during the image build)
import { describe, it, expect } from "vitest";
import { queryTitle } from "./QueryId";

describe("queryTitle", () => {
    it("names the default panel ids", () => {
        expect(queryTitle("L-A")).toBe("Query");
        expect(queryTitle("R-A")).toBe("Query");
        expect(queryTitle("L-B")).toBe("Query 2");
        expect(queryTitle("L-C")).toBe("Query 3");
    });

    it("keeps a name the user typed", () => {
        expect(queryTitle("device 49f1")).toBe("device 49f1");
        expect(queryTitle("")).toBe("");
    });
});
