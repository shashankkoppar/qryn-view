// entry point. Expands a short share link (?q=...&from=...&to=...) into
// the app's full URL hash, then loads the app. The app is loaded with a dynamic
// import so the store (which reads the URL when its module runs) only starts
// after this; with static imports the bundler runs shared chunks first.
import { expandShortLink, parseDocLink, parseShortLink } from "@ui/main/components/LabelBrowser/components/QueryBar/shortLink";

try {
    // "View single document" link: show the document page (keeps the query string)
    if (parseDocLink(window.location.search)) {
        window.history.replaceState(null, "", window.location.pathname + window.location.search + "#/doc");
    }
} catch (e) {
    console.error("doc link", e);
}

try {
    const q = parseDocLink(window.location.search) ? null : parseShortLink(window.location.search);
    if (q) {
        const id = Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
        window.history.replaceState(null, "", window.location.pathname + expandShortLink(q, id));
    }
} catch (e) {
    console.error("short link", e);
}

import("./main");
