import { textLinks } from "./textLinks";

export function webLink(value: string | null) {
    if (!value) return null;
    try {
        const url = new URL(value);
        return /^https?:$/.test(url.protocol) && !url.username && !url.password ? url.href : null;
    } catch {
        return null;
    }
}

export function sources(value: unknown) {
    return textLinks(value).flatMap((raw) => {
        const href = webLink(raw);
        if (!href) return [];
        const url = new URL(href);
        const host = url.hostname;
        const match =
            host === "lib-fond.ru" && /^\/lib-rgb\/(\d+)(-i)?\/f-(\d+i?)-(\d+(?:-\d+)?)\/?$/.exec(url.pathname);
        const manuscript =
            match && match[1] + (match[2] ? "i" : "") === match[3]
                ? `Ф. ${match[1]}${match[2] ? "-I" : ""} № ${match[4]}`
                : null;
        const image = manuscript && /^#image-(\d+)$/.exec(url.hash);
        const rsl = host === "viewer.rsl.ru" && /^\/ru\/rsl(\d+)\/?$/.exec(url.pathname);
        const neb = host === "viewer.rusneb.ru" && /^\/ru\/([\d_]+)\/?$/.exec(url.pathname);
        const copy = rsl ? "РГБ · " + rsl[1] : neb ? "НЭБ · " + neb[1].split("_").pop() : null;
        const page = (host === "viewer.rusneb.ru" || host === "viewer.rsl.ru") && url.searchParams.get("page");
        const label = manuscript
            ? manuscript + (image ? ` · изображение ${image[1]}` : " · опись")
            : page && /^\d+$/.test(page)
              ? `${copy || (host === "viewer.rsl.ru" ? "РГБ" : "НЭБ")} · стр. ${page}`
              : copy || host;
        return [{ href, manuscript, label, copy, host }];
    });
}

type Params = Record<string, string | undefined>;
export function historyHref(kind: "chant" | "canon", id: number | string, params: Params, dataset?: string) {
    const query = new URLSearchParams();
    for (const [k, v] of Object.entries(params))
        if (typeof v === "string" && v && k !== "dataset") query.set(k, v);
    if (dataset) query.set("dataset", dataset);
    return `/history/${kind}/${encodeURIComponent(id)}` + (query.size ? "?" + query : "");
}

export function backHref(kind: "chant" | "canon", id: string, params: Params) {
    const query = new URLSearchParams();
    for (const [k, v] of Object.entries(params))
        if (typeof v === "string" && v && k !== "dataset") query.set(k, v);
    return `/${kind}s` + (query.size ? "?" + query : "") + `#${kind}-${encodeURIComponent(id)}`;
}

// Two adjacent words can share a bookIndex. Use the printed number, including
// the form «… об Аврааме и Исааке, 107.» and leave unnumbered words unnumbered.
export function matchesWord(title: string, query: string) {
    const normalize = (s: string) =>
        s
            .toLowerCase()
            .replace(/[\u0300-\u0301]/g, "")
            .trim();
    const term = normalize(query);
    const name = normalize(title);
    const number = /^(?:слово\s+)?(\d+[а-я]?)$/.exec(term);
    if (!number) return name.includes(term);
    return (/слово\s+(\d+[а-я]?)/.exec(name) || /,\s*(\d+)\.?$/.exec(name))?.[1] === number[1];
}
