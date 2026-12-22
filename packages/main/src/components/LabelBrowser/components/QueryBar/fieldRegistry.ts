// fields seen in each panel's loaded rows (published by the field
// sidebar), so "+ Add filter" can offer JSON fields and their values, not only
// the stream labels qryn knows.
export type KnownField = { name: string; kind: "label" | "json"; values: string[] };

const fields = new Map<string, KnownField[]>();

export function publishFields(panelId: string, list: KnownField[]): void {
    fields.set(panelId, list);
}

export function knownFields(panelId: string): KnownField[] {
    return fields.get(panelId) || [];
}
