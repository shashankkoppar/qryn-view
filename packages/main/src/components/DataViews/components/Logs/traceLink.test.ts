// tests for the trace link (run during the image build)
import { describe, it, expect } from "vitest";
import { traceLinkFor, traceTemplate, traceUrl } from "./traceLink";

const ID = "41816fef2c1c55a45ff1ece076c8236c";
const JAEGER = "https://jaeger.example.com/trace/{traceId}";
const tags = { cluster: "staging-1" };

describe("traceTemplate", () => {
    it("is on only when the config has a template with {traceId}", () => {
        expect(traceTemplate({ traceUrl: ` ${JAEGER} ` })).toBe(JAEGER);
        expect(traceTemplate({ traceUrl: "https://jaeger.example.com/" })).toBe("");
        expect(traceTemplate({ traceUrl: "" })).toBe("");
        expect(traceTemplate({})).toBe("");
        expect(traceTemplate(undefined)).toBe("");
    });
});

describe("traceUrl", () => {
    it("fills in the trace id", () => {
        expect(traceUrl(JAEGER, ID)).toBe(`https://jaeger.example.com/trace/${ID}`);
        expect(traceUrl(JAEGER, ID.toUpperCase())).toBe(`https://jaeger.example.com/trace/${ID}`);
        expect(traceUrl(JAEGER, "a1b2c3d4e5f60718")).toBe("https://jaeger.example.com/trace/a1b2c3d4e5f60718");
    });
    it("fills in stream labels, and gives no link when one is missing", () => {
        const t = "https://jaeger.{cluster}.example.com/trace/{traceId}";
        expect(traceUrl(t, ID, tags)).toBe(`https://jaeger.staging-1.example.com/trace/${ID}`);
        expect(traceUrl(t, ID, {})).toBeNull();
    });
    it("skips empty, malformed or zero ids and an empty template", () => {
        expect(traceUrl(JAEGER, "")).toBeNull();
        expect(traceUrl(JAEGER, "not-a-trace")).toBeNull();
        expect(traceUrl(JAEGER, "abc123")).toBeNull();
        expect(traceUrl(JAEGER, "0".repeat(32))).toBeNull();
        expect(traceUrl(JAEGER, 123)).toBeNull();
        expect(traceUrl("", ID)).toBeNull();
    });
});

describe("traceLinkFor", () => {
    it("uses the first trace id field of the line, then stream labels", () => {
        expect(traceLinkFor(tags, new Map([["trace_id", ID]]), JAEGER)).toBe(`https://jaeger.example.com/trace/${ID}`);
        expect(traceLinkFor(tags, new Map([["trace_id", ""], ["traceId", ID]]), JAEGER)).toBe(`https://jaeger.example.com/trace/${ID}`);
        expect(traceLinkFor({ ...tags, traceID: ID }, new Map(), JAEGER)).toBe(`https://jaeger.example.com/trace/${ID}`);
        expect(traceLinkFor(tags, new Map([["trace_id", ""]]), JAEGER)).toBeNull();
    });
    it("gives no link when turned off", () => {
        expect(traceLinkFor(tags, new Map([["trace_id", ID]]), "")).toBeNull();
    });
});
