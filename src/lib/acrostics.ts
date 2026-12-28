import { rulesDb } from "./rulesDb";
import { placeLabel, type Params } from "./irmoi";
import { sameCommemoration } from "./chantHistorySql";

export const acrosticsPath = "/library/acrostics";
export const kinds = {
    exact: "Фраза совпала",
    marked: "Частичный разбор",
    printed: "Буквы из книги",
    parallel: "Греческая параллель",
    heading: "Только надписание",
};
type Kind = keyof typeof kinds;
type DB = NonNullable<ReturnType<typeof rulesDb>>;
type Row = Parameters<typeof placeLabel>[0] & {
    id: string;
    language: string;
    creator: string | null;
    phrase: string | null;
    notice: string | null;
    method: string | null;
    source: string | null;
    missing: number | null;
    labeled: number | null;
};
type Line = { id: number; ode: number; unit: string; marker: string | null; text: string | null; letter: string };
export type Acrostic = Row & { label: string; kind: Kind; letters: string; title: string; search: string };
const cache = new WeakMap<DB, Map<string, Acrostic>>();

// Compare as in the corpus importer, without rewriting the book's text.
const equivalents: Record<string, string> = {
    Ϲ: "Σ",
    Ϛ: "Σ",
    Ѡ: "О",
    Ѿ: "О",
    Ꙋ: "У",
    Ѹ: "У",
    І: "И",
    Ї: "И",
    Й: "И",
    Ѣ: "Е",
    Є: "Е",
    Ё: "Е",
    Ѳ: "Ф",
    Ѵ: "И",
    Ꙗ: "Я",
    Ѧ: "Я",
    Ѕ: "З",
    Ꙁ: "З",
};
export function letterKey(text: string) {
    return text
        .normalize("NFD")
        .replace(/\p{M}/gu, "")
        .toUpperCase()
        .replace(/[^\p{L}]/gu, "")
        .replace(/./gu, (c) => equivalents[c] ?? c);
}
// Retain the source word boundaries only when the complete phrase was verified.
export function spacedLetters(phrase: string, letters: string) {
    const words = phrase.match(/[\p{L}\p{M}]+/gu) ?? [];
    if (!letters || letterKey(phrase) !== letterKey(letters)) return letters;
    let offset = 0;
    return words
        .map((word) => {
            const start = offset;
            offset += letterKey(word).length;
            return letters.slice(start, offset);
        })
        .filter(Boolean)
        .join(" ");
}

export function matchesInitial(text: string | null, letter: string) {
    const first = text?.match(/\p{L}/u)?.[0];
    return !!first && letterKey(first) === letterKey(letter);
}

function entries(db: DB) {
    const rich = !!db.prepare("SELECT 1 FROM sqlite_master WHERE name='canon_acrostics'").get();
    const notice = db.prepare("SELECT 1 FROM pragma_table_info('canons') WHERE name='acrostic_notice'").get()
        ? "c.acrostic_notice"
        : "NULL";
    const rows = db
        .prepare(
            `SELECT c.canon_id id,c.language,c.creator,c.service,c.role,c.tone,c.canon_key canonKey,
 m.label memory,m.day,m.month,m.book,nullif(trim(c.acrostic),'') phrase,nullif(trim(${notice}),'') notice,
 ${
     rich
         ? `a.method,a.missing,a.labeled,CASE WHEN a.method='greek' AND s.language='grc'
 AND s.memory_id=c.memory_id AND s.service=c.service AND (s.tone IS NULL OR c.tone IS NULL OR s.tone=c.tone)
 AND ${sameCommemoration("c.memory_id")} THEN s.canon_id END source`
         : "NULL method,NULL missing,NULL labeled,NULL source"
 }
 FROM canons c LEFT JOIN memories m USING(memory_id)
 ${rich ? "LEFT JOIN canon_acrostics a USING(canon_id) LEFT JOIN canons s ON s.canon_id=a.source_canon_id" : ""}
 WHERE length(trim(c.acrostic))>0 OR length(trim(${notice}))>0 ${rich ? "OR a.method IN ('printed','greek')" : ""}
 ORDER BY c.canon_id`,
        )
        .all() as Row[];
    const result = new Map<string, Acrostic>();
    const marked = new Map<string, { letters: string; valid: boolean }>();
    if (rich) {
        const items = db
            .prepare(
                `SELECT i.canon_id id,i.acrostic_letter letter,substr(i.text,1,32) text FROM content_items i
 JOIN canon_acrostics a USING(canon_id)
 WHERE a.method IN ('own','printed') AND i.acrostic_letter IS NOT NULL
 ORDER BY i.canon_id,i.ode,i.item_index,i.item_id`,
            )
            .iterate() as Iterable<{ id: string; letter: string; text: string | null }>;
        for (const i of items) {
            const group = marked.get(i.id) ?? { letters: "", valid: true };
            group.letters += i.letter;
            group.valid &&= matchesInitial(i.text, i.letter);
            marked.set(i.id, group);
        }
    }
    for (const r of rows) {
        const marks = marked.get(r.id);
        const letters = marks?.letters ?? "";
        const exact =
            r.method === "own" &&
            marks?.valid &&
            r.missing === 0 &&
            r.labeled === letters.length &&
            !!r.phrase &&
            letterKey(letters) === letterKey(r.phrase);
        const kind: Kind = letters ? (r.method === "printed" ? "printed" : exact ? "exact" : "marked") : "heading";
        const label = placeLabel(r);
        const title =
            r.phrase ||
            (r.notice
                ? letterKey(r.notice).includes("ΑΛΦΑΒΗΤ")
                    ? "Алфавитное краегранесие"
                    : "Помета о краегранесии"
                : letters);
        result.set(r.id, { ...r, kind, label, letters, title, search: "" });
    }
    for (const r of result.values()) {
        const source = r.source ? result.get(r.source) : null;
        if (source?.letters) {
            r.kind = "parallel";
            if (!r.title) r.title = source.title;
        } else r.source = null;
        if (!r.title) {
            result.delete(r.id);
            continue;
        }
        r.search = [r.title, r.notice, r.creator, r.label, r.letters, source?.title]
            .filter(Boolean)
            .map((s) => letterKey(s!))
            .join(" ");
    }
    return result;
}
export function acrostics() {
    const db = rulesDb();
    if (!db) return new Map<string, Acrostic>();
    let result = cache.get(db);
    if (!result) {
        result = entries(db);
        cache.set(db, result);
    }
    return result;
}
export function markedLines(entry: Acrostic) {
    const db = rulesDb();
    if (!db || !entry.letters) return [];
    return db
        .prepare(
            `SELECT item_id id,ode,content_unit unit,marker,text,acrostic_letter letter FROM content_items
 WHERE canon_id=? AND acrostic_letter IS NOT NULL ORDER BY ode,item_index,item_id`,
        )
        .all(entry.id) as Line[];
}
export function searchAcrostics(p: Params) {
    const all = [...acrostics().values()];
    const query = new URLSearchParams();
    for (const key of ["q", "language", "book", "kind", "tone"]) {
        const v = p[key];
        if (typeof v === "string" && v.trim()) query.set(key, v.trim().slice(0, 160));
    }
    const q = letterKey(query.get("q") || "");
    const hits = all.filter(
        (r) =>
            (!q || r.search.includes(q)) &&
            (["language", "book", "kind", "tone"] as const).every(
                (k) => !query.has(k) || query.get(k) === String(r[k]),
            ),
    );
    hits.sort(
        (a, b) =>
            (q
                ? Number(letterKey(b.title).startsWith(q)) - Number(letterKey(a.title).startsWith(q))
                : Number(b.kind === "exact") - Number(a.kind === "exact")) ||
            a.title.localeCompare(b.title, "ru") ||
            a.label.localeCompare(b.label, "ru"),
    );
    const pages = Math.ceil(hits.length / 20);
    const page = Math.min(pages || 1, Math.max(1, Math.floor(Number(p.page) || 1)));
    function params(n: number) {
        const out = new URLSearchParams(query);
        if (n > 1) out.set("page", String(n));
        return out.size ? "?" + out : "";
    }
    return { all, query, page, pages, params, total: hits.length, items: hits.slice((page - 1) * 20, page * 20) };
}
