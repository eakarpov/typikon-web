import { normalizeChurchSlavonic } from "@/utils/churchSlavonic";
import { TITLA_STEMS, TITLA_WORDS } from "./cslav/titla";
import { isUnmappable } from "./bible/mappings";
import { canonSort, parseKnownCanonRef, type CanonRef } from "./bible/refs";
import { editionsByCodes, versesForCanonRanges, type ResolvedVerse } from "./bible/query";
import { getCanon, type CanonDetail } from "./canons";
import { canonHistory, canonHistoryFlags } from "./hymnHistory";
import { reportError } from "./reportError";
import { rulesDb } from "./rulesDb";

const stems = Object.keys(TITLA_STEMS).sort((a, b) => b.length - a.length);
function key(raw: string, greek: boolean) {
    if (greek)
        return raw
            .normalize("NFD")
            .toLowerCase()
            .replace(/[^α-ω0-9]/g, "")
            .replace(/ς/g, "σ");
    const word = normalizeChurchSlavonic(raw).replace(/[^а-я0-9]|[ъь]/g, "");
    if (!/[\u0483\u0487\ua66f\u2de0-\u2dff]/u.test(raw)) return word;
    const stem = stems.find((s) => word.includes(s));
    return TITLA_WORDS[word] ?? (stem ? word.replace(stem, TITLA_STEMS[stem]) : word);
}

// Offsets below are JS string indices. The corpus stores Unicode code points.
function tokens(text: string, greek: boolean) {
    const result = [];
    for (const m of text.matchAll(/\S+/gu)) {
        const raw = m[0].replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}\p{M}]+$/gu, "");
        const word = key(raw, greek);
        if (!word) continue;
        const start = m.index! + m[0].indexOf(raw);
        result.push({ word, start, end: start + raw.length });
    }
    return result;
}

type Span = { text: string; start: number; end: number };
type Row = {
    item_id: number;
    canon_id: string;
    canon_ref: string;
    canon_sort: number;
    span_start: number;
    span_end: number;
    words: number;
};
type Candidate = {
    itemId: number;
    ode: number;
    label: string;
    source: Span;
    phrase: string[];
    ref: CanonRef;
    address: string;
};
type Verse = Pick<ResolvedVerse, "canonRef" | "canonChapter" | "canonVerse" | "content" | "chapter" | "verse">;
export type Parallel = {
    itemId: number;
    label: string;
    source: Span[];
    verses: (Span & { address: string; ref: CanonRef; chapter: number; verse: number })[];
};

export function candidates(canon: Pick<CanonDetail, "language" | "odesList">, rows: Row[], edition: string) {
    const byItem = new Map<number, Row[]>();
    for (const row of rows) {
        const list = byItem.get(row.item_id) ?? [];
        list.push(row);
        byItem.set(row.item_id, list);
    }
    const result: Candidate[] = [];
    for (const { ode, irmos, troparia } of canon.odesList) {
        if (!Number.isInteger(ode) || ode < 1 || ode > 9) continue;
        for (const line of [...irmos, ...troparia]) {
            if (line.borrowed || line.reference || !byItem.has(line.itemId)) continue;
            const text = line.text,
                chars = Array.from(text),
                words = tokens(text, canon.language === "grc");
            for (const r of byItem.get(line.itemId)!) {
                const ref = parseKnownCanonRef(r.canon_ref);
                if (
                    !ref ||
                    ref.canonId !== r.canon_id ||
                    canonSort(ref.chapter, ref.verse) !== r.canon_sort ||
                    isUnmappable(edition, ref.canonId, ref.chapter)
                )
                    continue;
                const { span_start: a, span_end: b } = r;
                if (
                    !Number.isInteger(a) ||
                    !Number.isInteger(b) ||
                    a < 0 ||
                    b <= a ||
                    b > chars.length ||
                    r.words < 5
                )
                    continue;
                const start = chars.slice(0, a).join("").length,
                    end = start + chars.slice(a, b).join("").length;
                const phrase = words.filter((w) => w.start >= start && w.end <= end);
                if (
                    phrase.length !== r.words ||
                    phrase[0].start !== start ||
                    phrase[phrase.length - 1].end !== end
                )
                    continue;
                const letters =
                    text
                        .slice(start, end)
                        .normalize("NFD")
                        .replace(/\p{M}/gu, "")
                        .match(/\p{L}+/gu) ?? [];
                if (letters.length < 5 || letters.filter((w) => w.length >= 4).length < 3) continue;
                const group = line.unit === "irmos" ? irmos : troparia;
                const label =
                    (line.unit === "irmos" ? "Ирмос" : "Тропарь") +
                    (group.length > 1 ? " " + (group.indexOf(line) + 1) : "");
                result.push({
                    ode,
                    itemId: line.itemId,
                    label,
                    source: { text, start, end },
                    phrase: phrase.map((w) => w.word),
                    ref,
                    address: r.canon_ref,
                });
            }
        }
    }
    return result;
}

export function confirmParallels(items: Candidate[], verses: Verse[], greek: boolean) {
    const groups = new Map<number, Parallel>(),
        songs = new Map<number, Parallel[]>();
    for (const { ode, itemId, label, source, phrase, ref, address } of items) {
        const matches = verses.filter(
            (v) => v.canonRef === address && v.canonChapter === ref.chapter && v.canonVerse === ref.verse,
        );
        if (matches.length !== 1) continue;
        const { content, chapter, verse } = matches[0];
        const text = content.replace(/\[\s*За[\u0300-\u036f\u0483-\u0489\u2de0-\u2dff]*[^\]]*\]/gu, " ").trim();
        const words = tokens(text, greek);
        const i = words.findIndex((_, index) => phrase.every((w, j) => words[index + j]?.word === w));
        if (i < 0) continue;

        let group = groups.get(itemId);
        if (!group) {
            group = { itemId, label, source: [], verses: [] };
            groups.set(itemId, group);
            const list = songs.get(ode) ?? [];
            list.push(group);
            songs.set(ode, list);
        }
        const prev = group.source[group.source.length - 1];
        if (prev && prev.end >= source.start) prev.end = Math.max(prev.end, source.end);
        else group.source.push({ ...source });
        if (!group.verses.some((v) => v.address === address))
            group.verses.push({
                address,
                ref,
                chapter,
                verse,
                text,
                start: words[i].start,
                end: words[i + phrase.length - 1].end,
            });
    }
    return Array.from(songs, ([ode, parallels]) => ({ ode, parallels }));
}

// Some canons have no other history. Only add an entry for these when a
// public edition actually confirms at least one match.
export async function historyFlagsWithScripture(ids: string[]) {
    const flags = canonHistoryFlags(ids);
    const missing = ids.filter((id) => !flags.has(id));
    if (!missing.length) return flags;
    const rows = scriptureRows(missing);
    for (const id of new Set(rows.map((r) => r.id))) {
        const canon = getCanon(id);
        if (!canon) continue;
        const matches = rows.filter((row) => row.id === id);
        if (await canonScripture(canon, matches)) flags.set(id, 0);
    }
    return flags;
}

export async function historyWithScripture(id: string) {
    const history = canonHistory(id);
    const canon = history?.canon ?? getCanon(id);
    if (!canon) return null;
    const scripture = await canonScripture(canon);
    if (!history && !scripture) return null;
    return {
        canon,
        scripture,
        authors: history?.authors ?? [],
        others: history?.others ?? [],
        irmoi: history?.irmoi ?? [],
    };
}

function scriptureRows(ids: string[]) {
    const db = rulesDb();
    if (
        !ids.length ||
        !db ||
        !db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='scripture_citations'").get()
    )
        return [];
    return db
        .prepare(
            `SELECT i.canon_id id,s.item_id,s.canon_id,s.canon_ref,s.canon_sort,s.span_start,s.span_end,s.words
            FROM canons c JOIN content_items i ON i.canon_id=c.canon_id AND i.language=c.language
            JOIN scripture_citations s ON s.item_id=i.item_id
            WHERE i.canon_id IN (${ids.map(() => "?").join(",")}) AND i.language IN ('cu_gr','grc') AND i.content_unit IN ('irmos','troparion')
            AND s.confidence='certain' AND s.words>=5
            ORDER BY s.span_start,s.words DESC,s.canon_ref`,
        )
        .all(...ids) as (Row & { id: string })[];
}

export async function canonScripture(canon: CanonDetail, rows: Row[] = scriptureRows([canon.id])) {
    const code = canon.language === "grc" ? "grc-lxx-pat" : canon.language === "cu_gr" ? "cs-eliz" : null;
    if (!code || !rows.length) return null;
    const items = candidates(canon, rows, code);
    if (!items.length) return null;
    try {
        const { default: client } = await import("./mongodb");
        const bible = (await client).db("typikon");
        const [edition] = await editionsByCodes(bible, [code]);
        if (!edition) return null;
        const books = new Set(items.map((x) => x.ref.canonId));
        const verses = await Promise.all(
            Array.from(books, (book) =>
                versesForCanonRanges(
                    bible,
                    edition._id,
                    book,
                    items
                        .filter((x) => x.ref.canonId === book)
                        .map(({ ref: { chapter, verse } }) => ({
                            chapterFrom: chapter,
                            chapterTo: chapter,
                            verseFrom: verse,
                            verseTo: verse,
                        })),
                ),
            ),
        );
        const songs = confirmParallels(items, verses.flat(), canon.language === "grc");
        return songs.length ? { songs, code, title: edition.title } : null;
    } catch (error) {
        reportError(error, { where: "canonScripture" });
        return null;
    }
}
