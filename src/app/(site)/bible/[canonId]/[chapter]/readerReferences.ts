import type { ReferenceRequest, ReaderReference } from "@znamenica/parallel-reader";
import { parseCanonRef } from "@/lib/bible/refs";
import { bibleBook } from "@/utils/bibleBooks";
import { SITE_URL } from "@/utils/site";

interface BibleView {
    bookId: string;
    chapter: number;
    editionIds: readonly string[];
    base: string | null;
}

function contiguousRanges<T>(
    items: readonly T[],
    adjacent: (previous: T, next: T) => boolean,
): Array<{ first: T; last: T }> {
    const ranges: Array<{ first: T; last: T }> = [];
    for (const item of items) {
        const range = ranges[ranges.length - 1];
        if (range && adjacent(range.last, item)) range.last = item;
        else ranges.push({ first: item, last: item });
    }
    return ranges;
}

export function bibleReaderReferences(
    view: BibleView, { items }: ReferenceRequest,
): ReaderReference[] {
    const canon = items.flatMap(({ row }) => {
        const ref = parseCanonRef(row.id);
        return ref ? [ref] : [];
    });
    const labels = contiguousRanges(canon, (a, b) =>
        a.canonId === b.canonId && a.chapter === b.chapter && a.verse + 1 === b.verse,
    ).map(({ first, last }) => {
        const name = bibleBook(first.canonId)?.abbr ?? first.canonId;
        const verses = first.verse === last.verse ? first.verse : `${first.verse}–${last.verse}`;
        return { label: `${name} ${first.chapter}:${verses} (по каноническому счёту)` };
    });

    const displayed = items.map(({ row }) => Number(row.anchor));
    const addresses = contiguousRanges(displayed, (a, b) => a + 1 === b).map(({ first, last }) => {
        const url = new URL(`/bible/${encodeURIComponent(view.bookId)}/${view.chapter}`, SITE_URL);
        // Keep the displayed order and numbering, including the leading edition.
        url.searchParams.set("v", view.editionIds.join(","));
        if (view.base) url.searchParams.set("base", view.base);
        url.searchParams.set("highlight", first === last ? String(first) : `${first}-${last}`);
        url.hash = `v${first}`;
        return { href: url.href };
    });
    return [...labels, ...addresses];
}
