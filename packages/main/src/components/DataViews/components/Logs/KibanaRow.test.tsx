// tests for the Kibana-style row helpers (run during the image build)
import { describe, it, expect } from "vitest";
import { parseLine, messageOf, messageKeyOf, flatten, gridColumns, sourcePairs, streamLabels, chipColumnWidth } from "./KibanaRow";
import { levelOf } from "./helpers";

describe("parseLine", () => {
    it("parses JSON objects only", () => {
        expect(parseLine('{"message":"hi","n":1}')).toEqual({ message: "hi", n: 1 });
        expect(parseLine("  {\"a\":1}  ")).toEqual({ a: 1 });
        expect(parseLine("plain text line")).toBeNull();
        expect(parseLine("[1,2]")).toBeNull();
        expect(parseLine("{broken")).toBeNull();
    });
});

describe("messageOf", () => {
    it("prefers message, then msg, log, error fields", () => {
        expect(messageOf({ message: "m", msg: "x" }, "raw")).toBe("m");
        expect(messageOf({ msg: "x" }, "raw")).toBe("x");
        expect(messageOf({ log: "127.0.0.6 GET /" }, "raw")).toBe("127.0.0.6 GET /");
        expect(messageOf({ error_message: "boom" }, "raw")).toBe("boom");
        expect(messageOf({ other: 1 }, "raw")).toBe("raw");
        expect(messageOf(null, "raw text")).toBe("raw text");
    });
});

describe("flatten", () => {
    it("flattens nested objects with dotted keys", () => {
        expect(flatten({ a: 1, k: { pod_name: "p", host: "h" }, s: "x" })).toEqual([
            ["a", "1"], ["k.pod_name", "p"], ["k.host", "h"], ["s", "x"],
        ]);
    });
});

describe("levelOf", () => {
    it("uses the log_level label first, then JSON fields, normalized", () => {
        expect(levelOf({ log_level: "error" })).toBe("error");
        expect(levelOf({}, { level: "WARN" })).toBe("warning");
        expect(levelOf({}, { message_level: "INFO" })).toBe("info");
        expect(levelOf({}, { severity: "fatal" })).toBe("critical");
        expect(levelOf({ log_level: "unknown" })).toBe("unknown");
        expect(levelOf({}, null)).toBe("unknown");
    });
});

import { markMatches } from "./KibanaRow";
import { renderToStaticMarkup } from "react-dom/server";

describe("markMatches (search highlight)", () => {
    const html = (t: string, q?: string) => renderToStaticMarkup(<>{markMatches(t, q)}</>);
    it("marks every case-insensitive match", () => {
        expect(html("Device B0AD / b0ad", "b0ad")).toBe("Device <mark>B0AD</mark> / <mark>b0ad</mark>");
    });
    it("returns the text unchanged without a search or a match", () => {
        expect(html("abc")).toBe("abc");
        expect(html("abc", "zz")).toBe("abc");
    });
});

describe("gridColumns", () => {
    it("adds a fixed column per picked field and keeps the message last and wide", () => {
        expect(gridColumns(["cluster", "client_ip"], true)).toBe("14px 172px 56px minmax(80px, 130px) minmax(90px, 180px) minmax(90px, 180px) minmax(240px, 1fr)");
    });

    it("a picked message field takes the wide column instead", () => {
        expect(gridColumns(["log", "cluster"], false)).toBe("14px 56px minmax(80px, 130px) minmax(240px, 1fr) minmax(90px, 180px)");
    });
});

describe("sourcePairs", () => {
    const tags = {
        container: "web-frontend", cluster: "staging-1", namespace: "staging",
        security_istio_io_tlsMode: "istio", pod_template_hash: "5c8c8bff4", topology_kubernetes_io_region: "europe-west1",
        topology_kubernetes_io_zone: "europe-west1-b",
    };
    const body = { kubernetes: { pod_name: "web-1", host: "node-a" }, time: "t", level: "DEBUG", message: "hi", trace_id: "abc" };
    it("puts cluster, namespace, pod and node first, then JSON fields, then other labels", () => {
        expect(sourcePairs(tags, flatten(body), messageKeyOf(body))).toEqual([
            ["cluster", "staging-1"], ["namespace", "staging"], ["kubernetes.pod_name", "web-1"], ["kubernetes.host", "node-a"],
            ["level", "DEBUG"], ["trace_id", "abc"],
            ["container", "web-frontend"], ["topology_kubernetes_io_zone", "europe-west1-b"],
        ]);
    });
    it("leaves out the message field, time and noisy labels", () => {
        const keys = sourcePairs(tags, flatten(body), "message").map(([k]) => k);
        expect(keys).not.toContain("message");
        expect(keys).not.toContain("time");
        expect(keys).not.toContain("security_istio_io_tlsMode");
        expect(keys).not.toContain("pod_template_hash");
    });
    it("works for plain-text lines (labels only)", () => {
        expect(sourcePairs({ zone: "z", container: "x", cluster: "c" }, [], undefined)).toEqual([["cluster", "c"], ["container", "x"], ["zone", "z"]]);
    });
    it("messageKeyOf finds the field the message came from", () => {
        expect(messageKeyOf({ msg: "x", log: "y" })).toBe("msg");
        expect(messageKeyOf({ message: " " , log: "y" })).toBe("log");
        expect(messageKeyOf(null)).toBeUndefined();
    });
});

describe("streamLabels", () => {
    it("drops labels qryn extracted from the JSON line (| json)", () => {
        const body = { kubernetes: { host: "n" }, account_id: "a", message: "m" };
        const tags = { cluster: "c", container: "x", kubernetes_host: "n", account_id: "a", message: "m" };
        expect(streamLabels(tags, body)).toEqual({ cluster: "c", container: "x" });
        expect(streamLabels({ cluster: "a" }, { cluster: "dup" })).toEqual({ cluster: "a" });
    });
    it("keeps all labels for plain-text lines", () => {
        expect(streamLabels({ cluster: "c" }, null)).toEqual({ cluster: "c" });
        expect(streamLabels(undefined, null)).toEqual({});
    });
});

describe("chipColumnWidth", () => {
    it("fits the longest container name, within 60-200px", () => {
        expect(chipColumnWidth([{ tags: { container: "checkout" } }, { tags: { container: "v6-react" } }])).toBe(71);
        expect(chipColumnWidth([{ tags: { container: "x" } }])).toBe(60);
        expect(chipColumnWidth([{ tags: { app: "a".repeat(60) } }])).toBe(130);
        // one long name among short ones doesn't widen the column
        const short = Array.from({ length: 9 }, () => ({ tags: { container: "checkout" } }));
        expect(chipColumnWidth([...short, { tags: { container: "a-very-long-container-name-here" } }])).toBe(chipColumnWidth(short));
        expect(chipColumnWidth([])).toBe(60);
    });
});
