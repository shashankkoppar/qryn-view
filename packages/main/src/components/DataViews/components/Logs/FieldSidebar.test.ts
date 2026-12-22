// tests for the field sidebar's field collection (run during the image build)
import { describe, it, expect } from "vitest";
import { collectFields } from "./FieldSidebar";

describe("collectFields", () => {
    it("lists labels and JSON fields with counts and values, labels win over duplicates", () => {
        const fields = collectFields([
            { tags: { cluster: "a", container: "x" }, text: '{"message":"m1","cluster":"dup","kubernetes":{"pod_name":"p1"}}' },
            { tags: { cluster: "a", container: "y" }, text: '{"message":"m2","kubernetes":{"pod_name":"p1"}}' },
            { tags: { cluster: "b", container: "y" }, text: "plain text line" },
        ]);
        const byName = Object.fromEntries(fields.map((f) => [f.name, f]));
        expect(Object.keys(byName).sort()).toEqual(["cluster", "container", "kubernetes.pod_name", "message"]);
        expect(byName.cluster.kind).toBe("label");
        expect(byName.cluster.count).toBe(3);
        expect(byName.cluster.values.get("a")).toBe(2);
        expect(byName["kubernetes.pod_name"].kind).toBe("json");
        expect(byName["kubernetes.pod_name"].values.get("p1")).toBe(2);
        expect(byName.message.count).toBe(2);
    });
});
