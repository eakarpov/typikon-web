import assert from "node:assert/strict";
import { test } from "node:test";
import type { CalendarRange, MenologyMonth } from "./menology";
import { fetchCalendarMonth, preferCalendarRange, readCalendarRanges, saveCalendarRange } from "./menologyBrowserCache";
import { calendarRangeRepresentation, matchesCalendarRange } from "./menologyRangeHttp";

const month: MenologyMonth = {
    key: "month", label: "Январь", leading: 0, from: "2026-01-01", to: "2026-01-02",
    days: [{ date: "2026-01-01", day: 1 }, { date: "2026-01-02", day: 2 }],
};
const full: CalendarRange = {
    days: month.days.map(({ date }) => ({ date, sign: null, fasting: "fast", feasts: [] })),
    failed: [],
};
const partial = { days: full.days.slice(0, 1), failed: [month.to] };

test("браузер восстанавливает полный диапазон только для выбранного устава и дат", t => {
    const entries = new Map();
    const previous = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
    t.after(() => {
        if (previous) Object.defineProperty(globalThis, "localStorage", previous);
        else Reflect.deleteProperty(globalThis, "localStorage");
    });
    Object.defineProperty(globalThis, "localStorage", {
        configurable: true,
        value: { getItem: (key: string) => entries.get(key), setItem: (key: string, value: string) => entries.set(key, value) },
    });
    const etag = "W/" + calendarRangeRepresentation(full).etag;
    saveCalendarRange("ustav", month, full, etag);
    saveCalendarRange("ustav", month, partial, etag);
    assert.deepEqual(readCalendarRanges("ustav", [month]), { month: { data: full, etag } });
    assert.deepEqual(readCalendarRanges("other", [month]), {});
    assert.deepEqual(readCalendarRanges("ustav", [{ ...month, from: month.to }]), {});
});

test("неполный ответ сохраняет последние полные отметки, новый полный ответ их обновляет", () => {
    const changed: CalendarRange = { ...full, days: full.days.map(mark => ({ ...mark, fasting: "free" })) };
    assert.equal(preferCalendarRange(full, null), full);
    assert.equal(preferCalendarRange(full, partial), full);
    assert.equal(preferCalendarRange(full, changed), changed);
    assert.equal(calendarRangeRepresentation(partial).etag, null);
    assert.notEqual(calendarRangeRepresentation(full).etag, calendarRangeRepresentation(changed).etag);
});

test("условный запрос оставляет данные в браузере при ответе 304", async t => {
    const etag = calendarRangeRepresentation(full).etag!;
    t.mock.method(globalThis, "fetch", async (_url: Parameters<typeof fetch>[0], options?: RequestInit) => {
        assert.equal(new Headers(options?.headers).get("If-None-Match"), etag);
        assert.equal(options?.cache, "no-store");
        return new Response(null, { status: 304 });
    });
    assert.ok(matchesCalendarRange("W/" + etag, etag));
    assert.equal(await fetchCalendarMonth("ustav", month, { data: full, etag }), undefined);
});
