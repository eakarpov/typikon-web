import { MongoClient } from "mongodb";
import { CHINESE_NT_EDITION, chineseNtMarkers, markerCanonRef, matchingMarkerParts } from "@/lib/bible/chineseNtMarkers";
import { BIBLE_CANON } from "@/utils/bibleCanon";
import { formatCanonRef } from "@/lib/bible/refs";
import type { IVerseRange } from "@/utils/verses";

interface Pericope {
    source: string;
    bookSlug: string;
    number: number;
    label: string;
    variant: string | null;
    ranges: IVerseRange[];
}

async function main() {
    const uri = process.env.MONGODB_URI;
    if (!uri || !["127.0.0.1", "localhost", "[::1]"].includes(new URL(uri).hostname)) {
        throw new Error("Set MONGODB_URI to a local audit database");
    }
    const client = new MongoClient(uri);
    try {
        const db = client.db(process.env.CHINESE_NT_AUDIT_DB || "typikon");
        const edition = await db.collection("bible_editions").findOne({ code: CHINESE_NT_EDITION });
        if (!edition) throw new Error("Chinese NT edition missing");
        const verses = await db.collection("bible_verses").find({ editionId: edition._id })
            .project({ canonId: 1, chapter: 1, verse: 1, canonRef: 1 }).toArray();
        const verseIndex = new Map(verses.map(v => [`${v.canonId}.${v.chapter}.${v.verse}`, v.canonRef]));
        const pericopes = await db.collection<Pericope>("pericopes").find({ source: { $in: ["gospel", "apostle"] } })
            .sort({ bookSlug: 1, number: 1, variant: 1 }).toArray();
        const byNumber = new Map<string, Pericope[]>();
        for (const pericope of pericopes) {
            const key = `${pericope.bookSlug}.${pericope.number}`;
            const series = byNumber.get(key) ?? [];
            series.push(pericope);
            byNumber.set(key, series);
        }

        const rows = BIBLE_CANON.flatMap(book => chineseNtMarkers(book.id)).map(marker => {
            const canon = markerCanonRef(marker);
            const canonRef = formatCanonRef(canon.canonId, canon.chapter, canon.verse);
            const storedCanonRef = verseIndex.get(`${canon.canonId}.${marker.chapter}.${marker.verse}`);
            const candidates = byNumber.get(`${canon.canonId}.${marker.number}`) ?? [];
            const matches = candidates.flatMap(candidate => matchingMarkerParts(marker, candidate.ranges)
                .map(part => ({ label: candidate.label, part: part + 1 })));
            const status = !storedCanonRef ? "verse_missing" : storedCanonRef !== canonRef ? "versification_differs"
                : matches.length ? "matched" : candidates.length ? "different_boundary" : "number_missing";
            return { ...marker, canonRef, status, matches,
                ...(status === "versification_differs" && { storedCanonRef }),
                ...(status !== "matched" && { candidates: candidates.map(({ label, ranges }) => ({ label, ranges })) }),
            };
        });
        if (rows.length !== 707) throw new Error(`Unexpected audit size: ${rows.length}`);
        const totals: Record<string, number> = {};
        for (const row of rows) totals[row.status] = (totals[row.status] ?? 0) + 1;
        console.log(JSON.stringify({ edition: edition.code, totals, rows }, null, 2));
    } finally {
        await client.close();
    }
}

main().catch(error => {
    console.error(error);
    process.exitCode = 1;
});
