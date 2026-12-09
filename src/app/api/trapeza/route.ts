import { NextRequest, NextResponse } from "next/server";
import { chosenVariant, parseSegment, shortAnswer } from "@/lib/trapeza/core";
import { trapezaDay } from "@/lib/trapeza/store";
import { withDayContext } from "@/utils/dayLinks";

// Одна строка о трапезе — для блока на странице чтений.
//
// Ручка, а не серверная вставка: страница чтений ходит в Монгу и обязана
// отвечать быстро, а движок устава живёт своей жизнью и по таймауту молчит
// восемь секунд. Посадив её на движок, мы заставили бы ждать всех ради строки,
// без которой день читается.
//
// Наружу отдаём разобранное, а не ответ движка: там семнадцать килобайт на
// день, и вести их в браузер ради одной строки незачем.

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
    const raw = request.nextUrl.searchParams.get("date");
    const segment = parseSegment(raw);
    if (!segment || segment.kind !== "day") {
        return NextResponse.json({ error: "нужна дата вида 2026-09-04" }, { status: 400 });
    }

    const ustav = request.nextUrl.searchParams.get("ustav") || undefined;
    const day = await (ustav ? trapezaDay(segment.date, ustav) : trapezaDay(segment.date));
    // День `null` значит, что служба устава не ответила: её нет в настройках,
    // она молчит восемь секунд или отвечает не тем. Это не то же самое, что
    // «книга на этот день молчит», и склеивать их нельзя — клиент по такому
    // ответу не отличит исправную тишину от поломки.
    const rules = chosenVariant(day)?.fasting ?? [];
    const answer = shortAnswer(rules, day !== null);

    return NextResponse.json({
        kind: answer.kind,
        line: answer.line,
        href: ustav ? withDayContext(`/trapeza/${segment.date}`, segment.date, ustav) : `/trapeza/${segment.date}`,
    });
}
