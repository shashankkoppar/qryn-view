// the user's theme choice, kept in the browser (localStorage "theme",
// the key upstream already writes). A saved choice wins over `theme=` /
// `autoTheme=` in the URL, so a shared link doesn't change someone's theme.

export type ThemePreference = { theme: "light" | "dark"; auto: boolean };

export function getSavedTheme(): ThemePreference | null {
    try {
        const raw = JSON.parse(localStorage.getItem("theme") || "null");
        if (raw && (raw.theme === "light" || raw.theme === "dark") && typeof raw.auto === "boolean") {
            return { theme: raw.theme, auto: raw.auto };
        }
    } catch {
        // ignore malformed values
    }
    return null;
}

export function saveTheme(theme: string, auto: boolean): void {
    localStorage.setItem("theme", JSON.stringify({ theme: theme === "dark" ? "dark" : "light", auto }));
}
