// keyboard shortcuts for the logs view, like Kibana's Discover:
//   /        focus the search box
//   j / k    next / previous log line
//   Enter, o expand / collapse that line
//   Esc      leave the line
//   ?        show these
// Not while typing in a field. Works on the rendered rows (".summary" inside
// a "[data-qv-row]" row), so it needs no state from the views.

export const SHORTCUTS: [string, string][] = [
    ["/", "Search the logs"],
    ["j / k", "Next / previous line"],
    ["Enter or o", "Expand / collapse the line"],
    ["Esc", "Leave the line, close this"],
    ["?", "Show these shortcuts"],
];

// a data attribute, not a class: React rewrites className when the row re-renders
const FOCUS = "data-kb-focus";

/** True when keys should go to what has focus (inputs, editors, menus), not to the shortcuts. */
export function typingIn(el: Element | null): boolean {
    if (!el || !(el as HTMLElement).tagName) return false;
    const tag = (el as HTMLElement).tagName;
    return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || (el as HTMLElement).isContentEditable || !!el.closest?.('[contenteditable="true"], [role="dialog"], [role="menu"]');
}

/** Index of the next row from `cur` (-1 for none) by `step`, within [0, n). */
export function nextIndex(cur: number, step: 1 | -1, n: number): number {
    if (n <= 0) return -1;
    if (cur < 0) return step > 0 ? 0 : n - 1;
    return Math.min(n - 1, Math.max(0, cur + step));
}

let help: HTMLDivElement | null = null;
function toggleHelp() {
    if (help) { help.remove(); help = null; return; }
    help = document.createElement("div");
    help.setAttribute("role", "dialog");
    help.setAttribute("aria-label", "Keyboard shortcuts");
    help.style.cssText = "position:fixed;right:24px;bottom:24px;z-index:1400;background:#1a1c21;color:#fff;border-radius:8px;padding:14px 18px;font-size:13px;box-shadow:0 8px 24px rgba(0,0,0,.3);min-width:260px";
    help.innerHTML = '<div style="font-weight:700;margin-bottom:8px">Keyboard shortcuts</div>' +
        SHORTCUTS.map(([k, d]) => `<div style="display:flex;gap:16px;padding:3px 0"><kbd style="min-width:84px;font-family:monospace;color:#9ad">${k}</kbd><span>${d}</span></div>`).join("");
    help.addEventListener("click", toggleHelp);
    document.body.appendChild(help);
}

// one listener however many logs views are mounted
let users = 0;
let uninstall: (() => void) | null = null;

export function installShortcuts(): () => void {
    if (users++ === 0) uninstall = listen();
    return () => { if (--users === 0) { uninstall?.(); uninstall = null; } };
}

function listen(): () => void {
    const rows = () => Array.from(document.querySelectorAll<HTMLElement>("[data-qv-row]"));
    const current = () => document.querySelector<HTMLElement>(`[data-qv-row][${FOCUS}]`);
    const focusRow = (el: HTMLElement | null) => {
        current()?.removeAttribute(FOCUS);
        if (!el) return;
        el.setAttribute(FOCUS, "");
        el.scrollIntoView({ block: "nearest" });
    };
    const onKey = (e: KeyboardEvent) => {
        if (e.metaKey || e.ctrlKey || e.altKey) return;
        if (e.key === "Escape") { if (help) toggleHelp(); focusRow(null); return; }
        if (typingIn(document.activeElement) || typingIn(e.target as Element)) return;
        const tag = (e.target as HTMLElement)?.tagName;
        if (e.key === "/") {
            const box = document.querySelector<HTMLInputElement>('input[aria-label="Search logs"]');
            if (box) { e.preventDefault(); box.focus(); box.select(); }
        } else if (e.key === "j" || e.key === "k") {
            const list = rows();
            const i = nextIndex(list.indexOf(current() as HTMLElement), e.key === "j" ? 1 : -1, list.length);
            if (i >= 0) { e.preventDefault(); focusRow(list[i]); }
        } else if ((e.key === "Enter" && tag !== "BUTTON" && tag !== "A") || e.key === "o") {
            const row = current();
            const summary = row?.querySelector<HTMLElement>(".summary");
            if (summary) { e.preventDefault(); summary.click(); row!.scrollIntoView({ block: "nearest" }); }
        } else if (e.key === "?") {
            e.preventDefault();
            toggleHelp();
        }
    };
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("keydown", onKey); current()?.removeAttribute(FOCUS); if (help) toggleHelp(); };
}
