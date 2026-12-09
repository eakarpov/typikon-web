import Link from "next/link";
import { getPublicPericopes } from "@/lib/publicPericopes";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { myFont } from "@/utils/font";
import { BIBLE_LANGUAGE_COOKIE, DEFAULT_BIBLE_LANGUAGE } from "@/utils/bibleLanguage";
import { bibleBook } from "@/utils/bibleBooks";
import { referenceChapterCount } from "@/utils/bibleVersification";
import { getBibleIndex, getChapter, neighbourBooks, resolveEditionCodes } from "@/app/bible/api";
import Chapter from "@/app/bible/[canonId]/[chapter]/Chapter";
import { echoCountsForChapter } from "@/lib/citations";
import { chapterPlaces } from "@/lib/places/query";
import { CHINESE_NT_EDITION, CHINESE_NT_SOURCE, chineseNtMarkers, markerCanonRef, matchingMarkerParts, printedMarkerHref } from "@/lib/bible/chineseNtMarkers";
import {pageMetadata} from "@/lib/seo/metadata";

// Страница зависит и от адреса (?v=...), и от cookie языка, поэтому остаётся
// динамической; в базу за ней при этом не ходим — выборки кэшируются в api.ts.
export const dynamic = "force-dynamic";

import { dayReturnHref } from "@/utils/dayLinks";

type Props = {
    params: { canonId: string; chapter: string };
    searchParams: { v?: string; base?: string; day?: string; ustav?: string };
};

const parseChapter = (raw: string): number | null => {
    const chapter = Number(raw);
    return Number.isInteger(chapter) && chapter > 0 ? chapter : null;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
    const canon = bibleBook(params.canonId);
    const chapter = parseChapter(params.chapter);
    if (!canon || !chapter) return { title: "Библия — Уставные чтения" };

    return pageMetadata({
        title: `${canon.name}, глава ${chapter} — Библия`,
        description: `${canon.name}, глава ${chapter}. Текст Библии по главам и стихам, выбор изданий и параллельное чтение на разных языках.`,
        path: `/bible/${canon.id}/${chapter}`,
    });
}

// Соседняя глава — сначала внутри книги, а на её краю переходим в соседнюю книгу
// канона: чтение подряд не должно упираться в тупик на последней главе.
const step = (canonId: string, chapter: number, chapters: number[], forward: boolean) => {
    const here = chapters.indexOf(chapter);
    const inside = here >= 0 ? chapters[here + (forward ? 1 : -1)] : undefined;
    if (inside) {
        const canon = bibleBook(canonId)!;
        return { canonId, chapter: inside, label: `${canon.abbr} ${inside}` };
    }

    const { previous, next } = neighbourBooks(canonId);
    const neighbour = forward ? next : previous;
    if (!neighbour) return null;

    // К предыдущей книге переходим на её последнюю главу, а не на первую.
    const last = referenceChapterCount(neighbour.id);
    const target = forward ? 1 : Math.max(1, last);
    return { canonId: neighbour.id, chapter: target, label: `${neighbour.name} ${target}` };
};

const ChapterPage = async ({ params, searchParams }: Props) => {
    const chapter = parseChapter(params.chapter);
    if (!chapter || !bibleBook(params.canonId)) notFound();

    const lang = (await cookies()).get(BIBLE_LANGUAGE_COOKIE)?.value || DEFAULT_BIBLE_LANGUAGE;
    const codes = await resolveEditionCodes(searchParams.v, lang);

    // База — это издание, чей счёт ведёт страницу. Пустая строка означает
    // канонический вид; чужой код отбрасывается в api.ts, а не здесь.
    const base = (searchParams.base || "").trim();
    const data = await getChapter(params.canonId, chapter, codes, base);
    if (!data) notFound();

    // Полный список изданий — для выбора: `data.editions` содержит только
    // выбранные, а снятую галочку надо ещё уметь поставить обратно.
    const { editions } = await getBibleIndex();

    // Отзвуки берутся не из Монги, а из корпуса typikon-rules, и в кэш главы
    // не идут: главу кэширует CacheTag.BIBLE, а корпус пересобирается своим
    // чередом, и связывать их сроки жизни незачем.
    const echoes = echoCountsForChapter(params.canonId, chapter) ?? {};

    // Места главы — в каноническом счёте стихов. В счёте базового издания номера
    // другие, и ссылка на стих вела бы не туда, поэтому там блока нет.
    const places = data.base ? [] : await chapterPlaces(params.canonId, chapter);
    const showPrintedMarkers = data.base ? data.base === CHINESE_NT_EDITION : codes.split(",").includes(CHINESE_NT_EDITION);
    const printedMarkers = showPrintedMarkers ? chineseNtMarkers(params.canonId)
        .filter(mark => (data.base ? mark.chapter : markerCanonRef(mark).chapter) === chapter) : [];
    const bookPericopes = !data.base || printedMarkers.length
        ? (await getPublicPericopes()).filter(p => p.bookSlug === params.canonId) : [];
    const pericopes = data.base ? [] : bookPericopes
        .filter(p => p.ranges.some(range => range.chapterFrom <= chapter && range.chapterTo >= chapter));

    const back = dayReturnHref(searchParams.day, searchParams.ustav);
    return (
        <div className={myFont.variable}>
            {back && <Link className="font-serif text-sm underline" href={back}>К выбранному дню</Link>}
            {pericopes.length > 0 && <details className="font-serif py-3">
                <summary className="cursor-pointer py-2">Зачала в этой главе ({pericopes.length})</summary>
                <ul>{pericopes.map(p => <li key={p.id}><Link className="underline inline-block py-2" href={`/pericopes/${p.id}`}>{p.label}</Link></li>)}</ul>
                <Link className="underline" href={`/pericopes?book=${params.canonId}`}>Все зачала книги</Link>
            </details>}
            {printedMarkers.length > 0 && <details className="font-serif py-3">
                <summary className="cursor-pointer py-2">Печатные метки китайского издания 1910 года ({printedMarkers.length})</summary>
                <ul className="space-y-2">{printedMarkers.map(mark => {
                    const candidates = bookPericopes.filter(p => p.number === mark.number);
                    const matches = candidates.flatMap(p => matchingMarkerParts(mark, p.ranges).map(part => ({ p, part })));
                    return <li key={`${mark.number}:${mark.occurrence}`}>
                        <Link className="underline" href={printedMarkerHref(mark)}>Зачало {mark.number} · {mark.chapter}:{mark.verse}</Link>
                        {mark.occurrence > 1 && <span> · повторная метка</span>}
                        {matches.map(({ p, part }) => <Link className="ml-3 underline" key={`${p.id}:${part}`} href={`/pericopes/${p.id}`}>
                            {p.label}{part > 0 ? ` · часть ${part + 1}` : ""}
                        </Link>)}
                        {matches.length === 0 && candidates.length > 0 && <span> · граница отличается от указателя зачал</span>}
                    </li>;
                })}</ul>
                <a className="underline" href={CHINESE_NT_SOURCE}>Печатное издание</a>
            </details>}
            <Chapter
                data={data}
                codes={codes}
                allEditions={editions}
                previous={step(params.canonId, chapter, data.chapters, false)}
                next={step(params.canonId, chapter, data.chapters, true)}
                echoes={echoes}
                places={places}
            />
        </div>
    );
};

export default ChapterPage;
