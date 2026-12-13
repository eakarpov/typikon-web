import Link from "next/link";
import type { ReactNode } from "react";
import type { ReaderColumn, ReaderRow } from "@znamenica/parallel-reader";
import "@znamenica/parallel-reader/styles.css";
import type { ChapterData, EditionView } from "@/app/bible/api";
import EditionPicker from "@/app/bible/EditionPicker";
import { parseCanonRef } from "@/lib/bible/refs";
import { echoCountsForChapter } from "@/lib/citations";
import type { ChapterPlace } from "@/lib/places/query";
import { needsChurchFont } from "@/utils/bookLanguages";
import { csFontVariables } from "@/utils/font";
import BibleReader from "./BibleReader";

const chapterHref = (canonId: string, chapter: number, codes: string, base: string | null) =>
    `/bible/${canonId}/${chapter}?v=${codes}${base ? `&base=${base}` : ""}`;

function ChapterText({ data, queryHighlight }: { data: ChapterData; queryHighlight?: string }) {
    const columns: ReaderColumn[] = data.editions.map((edition) => ({
        id: edition.code,
        title: edition.title,
        shortTitle: edition.shortTitle,
        lang: edition.langCode === "cs" ? "cu" : edition.langCode,
        dir: "auto",
        className: needsChurchFont(edition.language) ? `${csFontVariables} font-sans-serif` : "font-serif",
    }));
    const rows: ReaderRow[] = data.rows.map((row) => ({
        id: row.canonRef,
        label: String(row.number),
        anchor: String(row.number),
        cells: Object.fromEntries(columns.map(({ id }, index) => {
            const cell = row.cells[index];
            if (!cell) return [id, null];
            const shifted = cell.chapter !== data.chapter || cell.verse !== row.number;
            return [id, {
                text: cell.content,
                label: shifted ? `${cell.chapter}:${cell.verse}` : undefined,
                sourceNote: cell.absent
                    ? `Этого стиха в издании нет: ${cell.absent.why} Здесь он показан по традиции, ${cell.absent.supplied}.`
                    : undefined,
            }];
        })),
    }));

    // A chapter in the base edition can span several canonical chapters.
    const counts = new Map<string, Record<number, number>>();
    const rowNotes: Record<string, ReactNode> = {};
    for (const row of rows) {
        const ref = parseCanonRef(row.id);
        if (!ref) continue;
        const key = `${ref.canonId}/${ref.chapter}`;
        if (!counts.has(key)) counts.set(key, echoCountsForChapter(ref.canonId, ref.chapter) ?? {});
        const count = counts.get(key)?.[ref.verse];
        if (count) {
            rowNotes[row.id] = <Link href={`/bible/${key}/${ref.verse}`}
                className="align-super text-[10px] font-serif text-sky-700 hover:underline ml-0.5"
                title={`Звучит в песнопениях: ${count}`}>♪{count}</Link>;
        }
    }

    return <BibleReader bookId={data.canonId} chapter={data.chapter} base={data.base} columns={columns}
        rows={rows} rowNotes={rowNotes} label={`${data.name}, глава ${data.chapter}`}
        queryHighlight={queryHighlight} />;
}

/**
 * Места, названные в главе, — свёрнутым списком под текстом: у стиха пометок нет,
 * чтобы не мешать чтению, а номер стиха в списке ведёт к нему. Места, чья страница
 * ещё не показывается, названы без ссылки.
 */
const ChapterPlaces = ({ places }: { places: ChapterPlace[] }) => {
    if (!places.length) return null;
    return (
        <details className="font-serif text-sm border-t border-slate-200 pt-2">
            <summary className="cursor-pointer text-red-900">Места главы ({places.length})</summary>
            <ul className="mt-2 space-y-1">
                {places.map((place) => (
                    <li key={place.id}>
                        {place.href
                            ? <Link href={place.href} className="text-red-900 hover:underline">{place.name}</Link>
                            : <span>{place.name}</span>}
                        <span className="text-slate-500">
                            {" — ст. "}
                            {place.verses.map((verse, index) => (
                                <span key={verse}>
                                    {index > 0 && ", "}
                                    <a href={`#v${verse}`} className="hover:underline">{verse}</a>
                                </span>
                            ))}
                        </span>
                    </li>
                ))}
            </ul>
        </details>
    );
};

const Chapter = ({
    data,
    codes,
    allEditions,
    previous,
    next,
    queryHighlight,
    places = [],
}: {
    data: ChapterData;
    codes: string;
    /** Все публичные издания — чтобы снятое можно было вернуть, не правя адрес. */
    allEditions: EditionView[];
    previous: { canonId: string; chapter: number; label: string } | null;
    next: { canonId: string; chapter: number; label: string } | null;
    queryHighlight?: string;
    /** Места, названные в главе (канонический счёт); пусто — блока нет. */
    places?: ChapterPlace[];
}) => (
    <div id="bible-chapter" className="pt-2 space-y-3">
        <div className="font-serif text-sm">
            <Link href="/bible" className="text-red-900">← к Библии</Link>
        </div>

        <h1 className="font-bold font-serif text-xl">
            {data.name}, глава {data.chapter}
            {data.base && (
                <span className="text-slate-400 font-normal text-base">
                    {" "}— по счёту издания «{data.editions[0].shortTitle}»
                </span>
            )}
        </h1>

        <EditionPicker
            editions={allEditions}
            selected={codes.split(",").filter(Boolean)}
            base={data.base}
        />

        {data.chapters.length > 1 && (
            <p className="font-serif text-sm space-x-1">
                {data.chapters.map((chapter) => (
                    <Link
                        key={chapter}
                        href={chapterHref(data.canonId, chapter, codes, data.base)}
                        className={chapter === data.chapter ? "font-bold text-red-900" : "text-slate-500 hover:text-red-900"}
                    >
                        {chapter}
                    </Link>
                ))}
            </p>
        )}

        <ChapterText data={data} queryHighlight={queryHighlight} />

        <ChapterPlaces places={places} />

        <div className="flex justify-between font-serif text-sm pt-2">
            <span>
                {previous && (
                    <Link href={chapterHref(previous.canonId, previous.chapter, codes, data.base)} className="text-red-900">
                        ← {previous.label}
                    </Link>
                )}
            </span>
            <span>
                {next && (
                    <Link href={chapterHref(next.canonId, next.chapter, codes, data.base)} className="text-red-900">
                        {next.label} →
                    </Link>
                )}
            </span>
        </div>
    </div>
);

export default Chapter;
