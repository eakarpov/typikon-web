import { FULL_BOOK_ALIASES } from "./fullBooks";

export const comparePath = "/library/compare";

export function historyComparison(
    id: string,
    dataset: string,
    target: number,
    params: Record<string, string | undefined>,
) {
    const query = new URLSearchParams({ chant: id, dataset, to: String(target) });
    for (const [k, v] of Object.entries(params)) {
        if (typeof v === "string" && v && k !== "dataset") query.set("back." + k, v);
    }
    return comparePath + "?" + query;
}

// The destination is an identity only. Never fetch or redirect to a query-supplied URL.
export function recordIdentity(href: string) {
    const match = /^\/library\/([a-z0-9-]+)\/records\?([^#]+)$/.exec(href);
    if (!match || !FULL_BOOK_ALIASES.has(match[1])) return null;
    const params = new URLSearchParams(match[2]);
    const key = params.get("key"),
        version = params.get("version");
    if (!key || !version) return null;
    return { alias: match[1], key, version, script: params.get("script") || "" };
}

export function recordAnchor(key: string) {
    return "compare-" + encodeURIComponent(key);
}

// The record fragment belongs to the reader service. Enhance only its existing
// record links. Text and evidence are loaded independently from record.json.
export function addRecordComparisons(
    root: HTMLElement,
    alias: string,
    version: string,
    script: string | null,
    query: string,
) {
    const params = new URLSearchParams(query);
    if (!params.get("key")) return;
    params.set("alias", alias);
    params.set("version", version);
    if (script) params.set("script", script);
    const added: HTMLAnchorElement[] = [];
    for (const a of root.querySelectorAll<HTMLAnchorElement>(".parallel-card .parallel-links a[href]")) {
        const href = a.getAttribute("href")!;
        const target = recordIdentity(href);
        if (!target) continue;
        const link = document.createElement("a");
        link.textContent = "Сравнить →";
        const label = a.closest(".parallel-card")?.querySelector("h3")?.textContent;
        if (label) link.setAttribute("aria-label", "Сравнить · " + label);
        link.id = recordAnchor(target.key);
        link.style.scrollMarginTop = "6rem";
        params.set("to", href);
        link.href = comparePath + "?" + params;
        a.after(link);
        added.push(link);
    }
    return () => added.forEach((link) => link.remove());
}
