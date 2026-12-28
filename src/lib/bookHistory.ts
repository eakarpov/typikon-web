import { aliasKeys, canonicalPath } from "./contentAliases";
import { sources, matchesWord } from "./textHistory";
import type { Document } from "mongodb";

const prolog = /^prolog-(yanvar|fevral|mart|aprel|may|iyun|iyul|avgust|sentyabr|oktyabr|noyabr|dekabr)$/;
function person(value: unknown) {
    return typeof value === "string" && /\p{L}/u.test(value) ? value.trim() : "";
}

export function bookHistory(book: Document, texts: Document[]) {
    if (book.public === false) return null;
    const monthly = aliasKeys(book).some((key) => prolog.test(key));
    const numberedWords = texts.some((t) => /сло́?во\s+\d/i.test(t.name));
    const rows = texts.map((t) => {
        const links = sources(t.link);
        const russian = sources(t.ruLink).filter((s) => !links.some((l) => l.href === s.href));
        const author = person(t.author);
        const translator = person(t.translator).replace(/^прп\. Максим Грек$/, "Максим Грек");
        // Monthly Prologues encode the day in the tens and the reading within that day in the units.
        const day = monthly ? Math.floor(t.bookIndex / 10) : 0;
        const groups = [...new Set(links.map((l) => l.manuscript || l.copy || l.host))];
        return {
            name: String(t.name),
            href: canonicalPath("reading", t),
            index: numberedWords ? null : t.bookIndex,
            links,
            russian,
            author,
            translator,
            groups,
            day: day >= 1 && day <= 31 ? day : 0,
        };
    });
    const informative = rows.filter(
        (r) =>
            r.groups.length || r.russian.length || r.translator || (r.author && r.author !== person(book.author)),
    );
    if (
        !informative.length ||
        (informative.length === 1 &&
            !informative[0].translator &&
            informative[0].russian.length + informative[0].links.length < 2 &&
            !informative[0].links.some((l) => l.copy || l.manuscript))
    )
        return null;

    const groups = new Map<string, number>(),
        people = new Map<string, number>();
    for (const row of rows) {
        for (const group of row.groups) groups.set(group, (groups.get(group) || 0) + 1);
        for (const key of [
            row.author && "Автор · " + row.author,
            row.translator && "Переводчик · " + row.translator,
        ]) {
            if (key) people.set(key, (people.get(key) || 0) + 1);
        }
    }
    const manuscripts = rows.filter((r) => r.links.some((l) => l.manuscript)).length;
    return {
        rows,
        monthly,
        groups,
        people,
        manuscripts,
        withLinks: rows.filter((r) => r.links.length).length,
        withRussian: rows.filter((r) => r.russian.length).length,
    };
}

export type HistoryRow = NonNullable<ReturnType<typeof bookHistory>>["rows"][number];

export function matchesReading(row: HistoryRow, query: string, monthly: boolean) {
    const q = query.trim();
    if (monthly && /^\d+$/.test(q)) return row.day > 0 && row.day === Number(q);
    if (/^\d+$/.test(q) && row.index != null) {
        const printed = /(?:зачало|беседа|глава)\s+(\d+)/i.exec(row.name);
        return (printed ? Number(printed[1]) : row.index) === Number(q);
    }
    return matchesWord(row.name, q);
}
