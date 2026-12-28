import { profiles } from "./hymnographerProfiles";
import { hymnUnits, supportedWitness, sameCommemoration } from "./chantHistorySql";
import { rulesDb } from "./rulesDb";
import { BOOK_LABELS, UNIT_LABELS } from "@/utils/chantLabels";

type DB = NonNullable<ReturnType<typeof rulesDb>>;
export const indexPath = "/library/hymnographers";
export function personPath(id: string) {
    return indexPath + "/" + encodeURIComponent(id);
}

// These names identify a heading, but do not establish the person's identity.
const uncertain = new Set(["anatoly", "vizantiy", "ignatiy", "kiprian"]);
export const isUncertain = (id: string) => uncertain.has(id);

// Reader-facing summaries of rules/hymnographers.yaml. Omit internal notes,
// obsolete corpus statistics and dates inferred from disputed identifications.
const notes: Record<string, string> = {
    anatoly:
        "В книгах встречается надписание «Анатолиевы». Его связывают и с патриархом Анатолием Константинопольским, и с более поздним студийским монахом.",
    vizantiy: "Надписание «Византиевы» может указывать на имя песнописца или на происхождение из Константинополя.",
    ignatiy:
        "Встречаются надписания «Игнатиево» и «монаха Игнатия». Само имя не позволяет уверенно отождествить автора с Игнатием Диаконом.",
    kiprian:
        "Имя сохранилось в греческом надписании «Ποίημα Κυπριανοῦ». Какой именно Киприан имеется в виду, неизвестно.",
    "ioann-damaskin":
        "Надписание «Иоанна монаха» условно отнесено к Иоанну Дамаскину. В отдельных случаях оно может относиться к другому Иоанну.",
    "iosif-pesnopisets": "В надписаниях встречаются формы «господина Иосифа», «кир Иосифа» и «Иосифово».",
    "lev-premudry": "В надписаниях встречаются слова «благочестиваго царя» и «владыки».",
};

export type Work = {
    key: string;
    canon: string | null;
    item: number | null;
    unit: string;
    series: boolean;
    book: string;
    memory: string;
    month: number | null;
    day: number | null;
    tone: number | null;
    service: string;
    opening: string;
    methods: string[];
    otherNames: string[];
    unresolved: boolean;
};
export type Hymnographer = {
    id: string;
    name: string;
    century: string | null;
    note: string | undefined;
    names: Set<string>;
    works: Work[];
    disputed: Work[];
};
type Row = Omit<Work, "methods" | "otherNames" | "unresolved" | "series"> & {
    series: number;
    id: string | null;
    name: string | null;
    century: string | null;
    method: string;
    raw: string | null;
};

const cache = new WeakMap<DB, Hymnographer[]>();
export function hymnographers(): Hymnographer[] {
    const db = rulesDb();
    if (!db) return [];
    const cached = cache.get(db);
    if (cached) return cached;
    if (
        db
            .prepare("SELECT count(*) FROM sqlite_master WHERE name IN ('works','work_attributions','persons')")
            .pluck()
            .get() !== 3
    )
        return [];

    // A group has one attribution, regardless of its number of stanzas.
    // The parser uses stichera-series for other genres too. Use the actual unit.
    const rows = db
        .prepare(
            `SELECT w.work_id AS key, w.canon_id canon, i.item_id item,
        CASE WHEN c.canon_id IS NOT NULL THEN 'canon' ELSE i.content_unit END unit,
        (w.group_id IS NOT NULL AND w.item_id IS NULL) series,
        m.book,m.label memory,m.month,m.day,coalesce(c.tone,g.tone) tone,coalesce(c.service,g.service) service,
        coalesce(substr(i.text,1,100),(SELECT substr(t.text,1,100) FROM content_items t
          WHERE t.canon_id=w.canon_id AND t.content_unit='troparion' AND length(trim(t.text))>0
          ORDER BY t.ode,t.item_index LIMIT 1), w.incipit,'') opening,
        p.person_id id,p.label name,p.century,a.method,a.raw_name raw
        FROM work_attributions a JOIN works w USING(work_id)
        LEFT JOIN persons p USING(person_id)
        LEFT JOIN canons c ON c.canon_id=w.canon_id
        LEFT JOIN content_items i ON i.item_id=coalesce(w.item_id,(
          SELECT s.item_id FROM content_items s WHERE s.group_id=w.group_id AND length(trim(s.text))>0
          ORDER BY s.item_index,s.item_id LIMIT 1))
        LEFT JOIN groups g ON g.group_id=i.group_id
        JOIN memories m ON m.memory_id=coalesce(c.memory_id,g.memory_id)
        WHERE a.role='author' AND (c.canon_id IS NOT NULL AND ${sameCommemoration("c.memory_id")} OR
          (i.content_unit IN (${hymnUnits})
          AND length(trim(i.text))>0 AND ${supportedWitness}))
        ORDER BY m.book,m.month,m.day,m.tone,m.pascha_offset,m.label,w.work_id,a.method`,
        )
        .all() as Row[];
    const grouped = new Map<string, Row[]>();
    for (const row of rows) {
        const group = grouped.get(row.key) || [];
        group.push(row);
        grouped.set(row.key, group);
    }
    const people = new Map<string, Hymnographer>();
    for (const group of grouped.values()) {
        const ids = new Set(group.map((r) => r.id).filter(Boolean));
        for (const id of ids) {
            if (!id) continue;
            const own = group.filter((r) => r.id === id);
            const first = own[0];
            if (!people.has(id))
                people.set(id, {
                    id,
                    name: first.name!,
                    century: isUncertain(id) ? null : first.century,
                    note: notes[id],
                    names: new Set(profiles[id]?.aliases),
                    works: [],
                    disputed: [],
                });
            const person = people.get(id)!;
            for (const r of own) if (r.raw) person.names.add(r.raw);
            const { key, canon, item, unit, series, book, memory, month, day, tone, service, opening } = first;
            const work: Work = {
                key,
                canon,
                item,
                unit,
                series: !!series,
                book,
                memory,
                month,
                day,
                tone,
                service,
                opening,
                methods: [...new Set(own.map((r) => r.method))],
                otherNames: [...new Set(group.flatMap((r) => (r.name && r.id !== id ? [r.name] : [])))],
                unresolved: group.some((r) => !r.id),
            };
            (ids.size > 1 ? person.disputed : person.works).push(work);
        }
    }
    if (db.prepare("SELECT 1 FROM sqlite_master WHERE name='person_names'").get()) {
        const keys = db.prepare("SELECT person_id id,name_key name FROM person_names").all() as {
            id: string;
            name: string;
        }[];
        for (const k of keys) people.get(k.id)?.names.add(k.name);
    }
    const list = [...people.values()].sort((a, b) => a.name.localeCompare(b.name, "ru"));
    cache.set(db, list);
    return list;
}

export const genre = (w: Work) => (w.canon ? "канон" : UNIT_LABELS[w.unit] || w.unit);
export const bookLabel = (w: Work) => BOOK_LABELS[w.book] || w.book;
export function matches(query: string, fields: string[]) {
    const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/[-‐‑]/g, " ");
    const hay = fold(fields.join(" "));
    return fold(query)
        .trim()
        .split(/\s+/)
        .every((word) => hay.includes(word));
}
export type Filters = Record<string, string | undefined>;
export function filterWorks(works: Work[], filters: Filters) {
    return works.filter(
        (w) =>
            (!filters.book || filters.book === w.book) &&
            (!filters.unit || filters.unit === w.unit) &&
            (!filters.tone || filters.tone === String(w.tone)) &&
            (!filters.q || matches(filters.q, [w.memory, w.opening, genre(w), bookLabel(w)])),
    );
}
