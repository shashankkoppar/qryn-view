// Per-deployment settings from /config.js (window.QRYN_VIEW_CONFIG), rendered
// by nginx from env vars at start-up (see docker/nginx.conf.template) and
// loaded by index.html before the app. Unset or empty values keep the defaults.

export type QuickFilter = { label: string; title: string };

const LABEL = /^[A-Za-z_][A-Za-z0-9_]*$/;
const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");

/** BASE_LABEL: the label every stream has; the default query is {<label>=~".+"}. */
export function baseLabelOf(config: unknown): string {
    const v = str((config as any)?.baseLabel);
    return LABEL.test(v) ? v : "cluster";
}

/** QUICK_FILTERS: "label:Title,label2:Title 2,..." pills under the search bar. */
export function quickFiltersOf(config: unknown): QuickFilter[] {
    const v = str((config as any)?.quickFilters) || "cluster:Cluster,namespace:Namespace,container:Container,log_level:Level";
    return v
        .split(",")
        .map((s) => {
            const [label, ...title] = s.split(":");
            return { label: label.trim(), title: title.join(":").trim() || label.trim() };
        })
        .filter((f) => LABEL.test(f.label));
}

const raw = (globalThis as any).QRYN_VIEW_CONFIG;
export const BASE_LABEL = baseLabelOf(raw);
export const QUICK_FILTERS = quickFiltersOf(raw);
