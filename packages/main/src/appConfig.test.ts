// tests for the per-deployment settings (run during the image build)
import { describe, it, expect } from "vitest";
import { baseLabelOf, quickFiltersOf } from "./appConfig";

describe("baseLabelOf", () => {
    it("defaults to cluster and takes a valid label name", () => {
        expect(baseLabelOf(undefined)).toBe("cluster");
        expect(baseLabelOf({ baseLabel: "" })).toBe("cluster");
        expect(baseLabelOf({ baseLabel: " job " })).toBe("job");
        expect(baseLabelOf({ baseLabel: 'job"}' })).toBe("cluster");
    });
});

describe("quickFiltersOf", () => {
    it("defaults to the Kubernetes labels", () => {
        expect(quickFiltersOf({}).map((f) => f.label)).toEqual(["cluster", "namespace", "container", "log_level"]);
    });
    it("parses label:Title pairs, the title being optional", () => {
        expect(quickFiltersOf({ quickFilters: "job:Job, host , level:Log level" })).toEqual([
            { label: "job", title: "Job" },
            { label: "host", title: "host" },
            { label: "level", title: "Log level" },
        ]);
    });
    it("skips invalid label names", () => {
        expect(quickFiltersOf({ quickFilters: "ok,bad-name,{x}" })).toEqual([{ label: "ok", title: "ok" }]);
    });
});
