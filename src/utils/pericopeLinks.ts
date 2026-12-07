import type { IVerseRange } from "@/utils/verses";

export function pericopeRangeLabel(range: IVerseRange) {
    const start = `${range.chapterFrom}:${range.verseFrom}`;
    if (range.chapterFrom !== range.chapterTo) return `${start}–${range.chapterTo}:${range.verseTo}`;
    return range.verseFrom === range.verseTo ? start : `${start}–${range.verseTo}`;
}

export function pericopeRangeHref(book: string, range: IVerseRange, codes?: string | null) {
    const query = new URLSearchParams();
    if (codes) query.set("v", codes);
    const end = range.chapterTo === range.chapterFrom ? range.verseTo : undefined;
    query.set("highlight", `${range.verseFrom}${end && end !== range.verseFrom ? `-${end}` : ""}`);
    return `/bible/${book}/${range.chapterFrom}?${query}#v${range.verseFrom}`;
}
