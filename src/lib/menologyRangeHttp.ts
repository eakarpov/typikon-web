import { createHash } from "node:crypto";
import type { CalendarRange } from "./menology";

export function calendarRangeRepresentation(range: CalendarRange) {
    const body = JSON.stringify(range);
    const etag = range.failed.length ? null : `"${createHash("sha256").update(body).digest("hex")}"`;
    return { body, etag };
}

export function matchesCalendarRange(ifNoneMatch: string | null, etag: string): boolean {
    return ifNoneMatch?.split(",").some(value => {
        const tag = value.trim().replace(/^W\//, "");
        return tag === "*" || tag === etag;
    }) ?? false;
}
