import { parseCivilDate } from "@/lib/menology";

export function dayHref(path: string, date: string, ustav: string) {
    return `${path}?${new URLSearchParams({ date, ustav })}`;
}

export function withDayContext(href: string, date: string, ustav: string) {
    const url = new URL(href, "https://typikon.info");
    url.searchParams.set("day", date);
    url.searchParams.set("ustav", ustav);
    return url.pathname + url.search + url.hash;
}

export function dayReturnHref(day: unknown, ustav: unknown) {
    if (typeof day !== "string" || parseCivilDate(day) == null || typeof ustav !== "string" || !ustav) return null;
    return dayHref("/segodnya", day, ustav);
}
