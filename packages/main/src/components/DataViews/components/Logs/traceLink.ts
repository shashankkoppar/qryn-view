// "View trace" link from a log line to its trace (Jaeger, Tempo, ...).
// Off unless the deployment sets a URL template: nginx serves /config.js from
// the TRACE_URL env var (see docker/nginx.conf.template), loaded by index.html
// before the app. Placeholders:
//   {traceId}          the line's trace id (lower case)
//   {<label>}          any stream label of the line, e.g. {cluster}
// e.g. TRACE_URL=https://jaeger.example.com/trace/{traceId}
// A template naming a label the line doesn't have gives no link.

export const TRACE_FIELDS = ["trace_id", "traceId", "traceID"];

const TRACE_ID = /^[0-9a-f]{16,32}$/i;

export function traceTemplate(config: unknown = (globalThis as any).QRYN_VIEW_CONFIG): string {
    const t = String((config as any)?.traceUrl ?? "").trim();
    return t.includes("{traceId}") ? t : "";
}

export function traceUrl(template: string, id: unknown, labels: Record<string, string> = {}): string | null {
    const t = typeof id === "string" ? id.trim() : "";
    if (!template || !TRACE_ID.test(t) || /^0+$/.test(t)) return null;
    let missing = false;
    const url = template.replace(/\{([A-Za-z_][A-Za-z0-9_.]*)\}/g, (_, name: string) => {
        if (name === "traceId") return t.toLowerCase();
        const v = labels[name];
        if (!v) missing = true;
        return encodeURIComponent(v ?? "");
    });
    return missing ? null : url;
}

// The trace link for a line: the first trace id field (JSON field or stream
// label) that is a real id, or null.
export function traceLinkFor(
    tags: Record<string, string> | undefined,
    fields: Map<string, string>,
    template = traceTemplate(),
): string | null {
    if (!template) return null;
    for (const f of TRACE_FIELDS) {
        const url = traceUrl(template, fields.get(f) ?? tags?.[f], tags);
        if (url) return url;
    }
    return null;
}
