// readable layout for request-style messages, e.g. api-gateway's
//   Request [uri]: /api/v2/home, [method]: GET, [headers]: a -> 1; b -> 2, [data]: {}
// split into sections ("[uri]", "[method]", ...) and "key -> value; ..." lists
// into one pair per line. Messages without that shape return null and are
// shown as they are.

export type Section = { name: string; text: string; pairs?: [string, string][] };
export type Structured = { lead: string; sections: Section[] };

const SECTION = /(?:^|,\s*|\s+)\[([A-Za-z][\w -]{0,40})\]:\s*/g;
const PAIR = /^(\S[^\n]*?)\s+->\s+([\s\S]*)$/;

/** "k -> v; k2 -> v2" as pairs, if most parts are pairs (at least 3), else null. */
export function parsePairs(text: string): [string, string][] | null {
    const parts = text.split(/;\s+/);
    if (parts.length < 3) return null;
    const pairs: [string, string][] = [];
    let matched = 0;
    for (const p of parts) {
        const m = p.match(PAIR);
        if (m) {
            pairs.push([m[1], m[2]]);
            matched++;
        } else if (pairs.length) {
            // not a pair: part of the previous value that contained "; "
            pairs[pairs.length - 1][1] += "; " + p;
        } else return null;
    }
    return matched >= 3 && matched / parts.length >= 0.8 ? pairs : null;
}

/** Sections and pair lists of a request-style message, or null if it has neither. */
export function structureMessage(message: string): Structured | null {
    const msg = (message || "").trim();
    if (msg.length < 40) return null;
    const marks: { name: string; start: number; end: number }[] = [];
    let m: RegExpExecArray | null;
    SECTION.lastIndex = 0;
    while ((m = SECTION.exec(msg))) marks.push({ name: m[1], start: m.index, end: SECTION.lastIndex });
    const sections: Section[] = marks.map((k, i) => {
        const text = msg.slice(k.end, i + 1 < marks.length ? marks[i + 1].start : msg.length).trim();
        const pairs = parsePairs(text);
        return pairs ? { name: k.name, text, pairs } : { name: k.name, text };
    });
    const lead = (marks.length ? msg.slice(0, marks[0].start) : msg).trim();
    if (sections.length >= 2) return { lead, sections };
    // no sections: the whole message may still be a pair list
    const pairs = parsePairs(msg);
    return pairs ? { lead: "", sections: [{ name: "", text: msg, pairs }] } : null;
}
