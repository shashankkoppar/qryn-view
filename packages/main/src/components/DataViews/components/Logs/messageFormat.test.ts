// tests for the request-style message layout (run during the image build)
import { describe, it, expect } from "vitest";
import { parsePairs, structureMessage } from "./messageFormat";

const API_GW =
    'Request [uri]: /api/v2/home, [method]: GET, [queryParams]: Vector((ownerKey,Some(test)), (deviceId,Some(test))), ' +
    '[headers]: x-request-id -> eb78; user-agent -> example-agent/1.0; cdn-loop -> Fastly, Fastly;wasm="h4", Fastly; ' +
    'accept -> */*; x-forwarded-for -> 203.0.113.10, 10.0.0.25, [data]: {}';

describe("structureMessage", () => {
    it("splits api-gateway request lines into sections and header pairs", () => {
        const s = structureMessage(API_GW)!;
        expect(s.lead).toBe("Request");
        expect(s.sections.map((x) => x.name)).toEqual(["uri", "method", "queryParams", "headers", "data"]);
        expect(s.sections[0].text).toBe("/api/v2/home");
        expect(s.sections[2].text).toBe("Vector((ownerKey,Some(test)), (deviceId,Some(test)))");
        expect(s.sections[3].pairs).toEqual([
            ["x-request-id", "eb78"],
            ["user-agent", "example-agent/1.0"],
            ["cdn-loop", 'Fastly, Fastly;wasm="h4", Fastly'],
            ["accept", "*/*"],
            ["x-forwarded-for", "203.0.113.10, 10.0.0.25"],
        ]);
        expect(s.sections[4]).toEqual({ name: "data", text: "{}" });
    });
    it("leaves ordinary messages alone", () => {
        expect(structureMessage("Processed request")).toBeNull();
        expect(structureMessage("Neither Key{name='usercontext'} nor Key{name='usercontext-bin'} was provided. Returning unchanged context")).toBeNull();
        expect(structureMessage("HTTP 12/22/2026 10:45:19 AM 127.0.0.6 Returned 200 in 2 ms, with [note]: only one section here")).toBeNull();
    });
    it("handles a bare pair list", () => {
        const s = structureMessage("host -> www.example.com; accept -> */*; x-varnish -> 2412701341; cf-ipcity -> brussels")!;
        expect(s.sections[0].pairs?.length).toBe(4);
    });
});

describe("parsePairs", () => {
    it("needs at least 3 parts, mostly pairs", () => {
        expect(parsePairs("a -> 1; b -> 2")).toBeNull();
        expect(parsePairs("a -> 1; b; c; d")).toBeNull();
        expect(parsePairs("a -> 1; b -> 2; c -> 3")).toEqual([["a", "1"], ["b", "2"], ["c", "3"]]);
    });
});
