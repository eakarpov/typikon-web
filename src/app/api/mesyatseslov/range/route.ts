import { NextResponse } from "next/server";
import { parseCivilDate } from "@/lib/menology";
import { getCalendarUstavy, loadCalendarRange } from "@/lib/menologyData";
import { calendarRangeRepresentation, matchesCalendarRange } from "@/lib/menologyRangeHttp";

export async function GET(request: Request) {
    const params = new URL(request.url).searchParams;
    const ustav = params.get("ustav") ?? "";
    const from = params.get("from") ?? "";
    const to = params.get("to") ?? "";
    const first = parseCivilDate(from);
    const last = parseCivilDate(to);
    if (first == null || last == null || last < first || last - first >= 31) {
        return NextResponse.json({ error: "Укажите диапазон от 1 до 31 дня" }, { status: 400 });
    }
    const ustavy = await getCalendarUstavy().catch(() => null);
    if (!ustavy) return NextResponse.json({ error: "Список уставов недоступен" }, { status: 503 });
    if (!ustavy.some(option => option.ustav === ustav)) {
        return NextResponse.json({ error: "Устав не найден" }, { status: 404 });
    }
    const result = await loadCalendarRange(ustav, from, to);
    if (!result) return NextResponse.json({ error: "Дни не загрузились" }, { status: 503 });

    const { body, etag } = calendarRangeRepresentation(result);
    const headers = new Headers({
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": etag ? "public, no-cache" : "no-store",
    });
    if (etag) {
        headers.set("ETag", etag);
        if (matchesCalendarRange(request.headers.get("If-None-Match"), etag)) {
            return new Response(null, { status: 304, headers });
        }
    }
    return new Response(body, { headers });
}
