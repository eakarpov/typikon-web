import data from "@/data/bible/chinese-nt-markers.json";
import { mappingsFor, toCanonRef } from "@/lib/bible/mappings";
import type { IVerseRange } from "@/utils/verses";

export const CHINESE_NT_EDITION = data.edition;
export const CHINESE_NT_SOURCE = data.source;
const rules = mappingsFor(CHINESE_NT_EDITION);

interface PrintedMarker {
    book: string;
    number: number;
    chapter: number;
    verse: number;
    occurrence: number;
}

export function chineseNtMarkers(book: string): PrintedMarker[] {
    const books: Record<string, number[][]> = data.books;
    if (!Object.hasOwn(books, book)) return [];
    const occurrences = new Map<number, number>();
    return books[book].map(([number, chapter, verse]) => {
        const occurrence = (occurrences.get(number) ?? 0) + 1;
        occurrences.set(number, occurrence);
        return { book, number, chapter, verse, occurrence };
    });
}

export function markerCanonRef(marker: PrintedMarker) {
    return toCanonRef(rules, marker.book, marker.chapter, marker.verse);
}

export function matchingMarkerParts(marker: PrintedMarker, ranges: IVerseRange[]) {
    const canon = markerCanonRef(marker);
    return ranges.flatMap((range, part) => range.chapterFrom === canon.chapter && range.verseFrom === canon.verse ? [part] : []);
}

export function printedMarkerHref(marker: PrintedMarker) {
    return `/bible/${marker.book}/${marker.chapter}?v=${CHINESE_NT_EDITION}&base=${CHINESE_NT_EDITION}#v${marker.verse}`;
}
