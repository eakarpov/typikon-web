import type { CalendarMark, CalendarRange, MenologyMonth } from "./menology";

const STORAGE_KEY = "typikon-menology-ranges:v1";
const MAX_RANGES = 52;
const VALID_ETAG = /^(?:W\/)?"[a-f0-9]{64}"$/;
const FASTING = ["fast", "free", "mixed", "unknown"];

type MonthBounds = Pick<MenologyMonth, "from" | "to" | "days">;
export type CachedCalendarRange = { data: CalendarRange; etag: string };
type Cache = Record<string, CachedCalendarRange>;

const rangeKey = (ustav: string, month: MonthBounds) => JSON.stringify([ustav, month.from, month.to]);

function readCache(): Cache {
    try {
        const data = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}");
        if (data && typeof data === "object" && !Array.isArray(data)) return data as Cache;
    } catch { /* Storage can be unavailable or contain an obsolete value. */ }
    return {};
}

function isComplete(data: CalendarRange | undefined, month: MonthBounds): data is CalendarRange {
    if (!Array.isArray(data?.failed) || data.failed.length || !Array.isArray(data.days) ||
        data.days.length !== month.days.length) return false;
    const dates = new Set(month.days.map(day => day.date));
    return data.days.every((day: CalendarMark) => day && dates.delete(day.date) &&
        (day.sign === null || typeof day.sign === "string") &&
        FASTING.includes(day.fasting) &&
        Array.isArray(day.feasts) && day.feasts.every(feast => feast &&
            typeof feast.label === "string" && typeof feast.phase === "string" && typeof feast.major === "boolean"));
}

export function readCalendarRanges(ustav: string, months: MenologyMonth[]): Record<string, CachedCalendarRange> {
    const stored = readCache();
    const found: Record<string, CachedCalendarRange> = {};
    for (const month of months) {
        const entry = stored[rangeKey(ustav, month)];
        if (typeof entry?.etag === "string" && VALID_ETAG.test(entry.etag) && isComplete(entry.data, month)) {
            found[month.key] = entry;
        }
    }
    return found;
}

export function saveCalendarRange(ustav: string, month: MonthBounds, data: CalendarRange, etag: string | null) {
    if (!etag || !VALID_ETAG.test(etag) || !isComplete(data, month)) return;
    try {
        const stored = readCache();
        const key = rangeKey(ustav, month);
        delete stored[key];
        stored[key] = { data, etag };
        localStorage.setItem(STORAGE_KEY, JSON.stringify(Object.fromEntries(Object.entries(stored).slice(-MAX_RANGES))));
    } catch { /* The calendar stays usable without browser storage. */ }
}

export function preferCalendarRange(
    previous: CalendarRange | null | undefined,
    next: CalendarRange | null,
): CalendarRange | null {
    if (!next) return previous ?? null;
    return !previous || next.failed.length === 0 || next.failed.length < previous.failed.length ? next : previous;
}

export async function fetchCalendarMonth(
    ustav: string, month: MonthBounds, cached?: CachedCalendarRange, signal?: AbortSignal,
): Promise<{ data: CalendarRange; etag: string | null } | null | undefined> {
    const params = new URLSearchParams({ ustav, from: month.from, to: month.to });
    try {
        const response = await fetch(`/api/mesyatseslov/range?${params}`, {
            signal, cache: "no-store", headers: cached ? { "If-None-Match": cached.etag } : undefined,
        });
        if (cached && response.status === 304) return undefined;
        return response.ok ? { data: await response.json(), etag: response.headers.get("etag") } : null;
    } catch {
        return null;
    }
}
