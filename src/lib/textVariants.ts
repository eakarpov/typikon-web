import { rulesDb } from "./rulesDb";
import { rules } from "./reader/native";
import { nativeChantHref } from "./reader/legacyLink";
import { irmoi, irmoiPath, placeLabel, type Irmos, type Params } from "./irmoi";
import { uniqueKey, classify, eligible, words, type VariantKind } from "./variantText";
import { BOOK_LABELS, SERVICE_LABELS, dayOfMonth } from "@/utils/chantLabels";

export type Version = { id: string; text: string; label: string; edition: string | null; href: string };
export type Alternative = Version & { kind: VariantKind };
export type Versions = { language: string; source: Version; choices: Alternative[] };
export type Genre = "irmos" | "stichera";
function compare(language: string, source: Version, others: (Version & { sameContext: boolean })[]): Versions {
    const choices: Alternative[] = [];
    if (eligible(source.text)) {
        const seen = new Set([uniqueKey(source.text)]);
        const first = words(source.text, language);
        for (const { sameContext, ...next } of others) {
            if (!eligible(next.text)) continue;
            const k = uniqueKey(next.text);
            if (seen.has(k)) continue;
            const kind = classify(first, words(next.text, language), sameContext);
            if (!kind) continue;
            seen.add(k);
            choices.push({ ...next, kind });
        }
    }
    const rank = { words: 0, spelling: 1, marks: 2 };
    choices.sort(
        (a, b) => rank[a.kind] - rank[b.kind] || a.label.localeCompare(b.label, "ru") || a.id.localeCompare(b.id),
    );
    return { language, source, choices };
}

function irmosVersion(i: Irmos): Version {
    return {
        id: i.id,
        text: i.text,
        edition: i.places[0].edition,
        href: irmoiPath + "/" + i.id,
        label: placeLabel(i.places[0]) + (i.count > 1 ? " · и ещё " + (i.count - 1) : ""),
    };
}
const buckets = new WeakMap<Map<string, Irmos>, Map<string, Irmos[]>>();
function key(i: Irmos) {
    return [i.language, i.ode, ...i.search.split(" ").slice(0, 6)].join("/");
}
export function irmosVariants(i: Irmos) {
    const index = irmoi();
    let groups = buckets.get(index);
    if (!groups) {
        groups = new Map();
        for (const entry of index.values()) {
            if (entry.limited) continue;
            const k = key(entry);
            const list = groups.get(k) ?? [];
            list.push(entry);
            groups.set(k, list);
        }
        buckets.set(index, groups);
    }
    const tones = new Set(i.places.map((p) => p.tone).filter(Boolean));
    return compare(
        i.language,
        irmosVersion(i),
        (groups.get(key(i)) ?? []).map((t) => ({
            ...irmosVersion(t),
            sameContext: t.places.some((p) => tones.has(p.tone)),
        })),
    );
}
type Sticheron = {
    edition: string | null;
    id: number;
    text: string;
    language: string;
    memoryId: string;
    memory: string;
    book: string;
    day: number | null;
    month: number | null;
    service: string;
    serviceKind: string | null;
    marker: string | null;
    tone: number | null;
    groupId: number;
};
// Start with the indexed opening. Without CROSS JOIN SQLite may scan every item of a language.
const sticheraSql = (
    edition: string,
) => `SELECT ${edition} edition,i.item_id id,i.text,i.language,i.marker,g.group_id groupId,g.tone,g.service,g.service_kind serviceKind,m.memory_id memoryId,m.label memory,m.day,m.month,m.book
 FROM text_incipits t CROSS JOIN content_items i ON i.item_id=t.item_id AND t.language=i.language
 JOIN groups g USING(group_id) JOIN memories m USING(memory_id)
 WHERE i.content_unit='stichera' AND length(trim(i.text)) BETWEEN 40 AND 3000`;
function chantVersion(t: Sticheron): Version {
    const service =
        t.serviceKind === "vespers-small"
            ? "малая вечерня"
            : t.serviceKind === "vespers-great"
              ? "великая вечерня"
              : SERVICE_LABELS[t.service] || t.service;
    const book = BOOK_LABELS[t.book];
    const label = [
        book && !t.memory?.startsWith(book) && book,
        dayOfMonth(t.day, t.month),
        t.memory,
        service,
        t.tone && !t.memory?.toLowerCase().includes("глас " + t.tone) && "глас " + t.tone,
    ]
        .filter(Boolean)
        .join(" · ");
    return { id: String(t.id), text: t.text, edition: t.edition, label, href: nativeChantHref(t.id) };
}
export function sticheraVariants(id: number, dataset: string) {
    const db = rulesDb();
    if (
        !db ||
        !Number.isSafeInteger(id) ||
        !dataset ||
        dataset !== rules().datasetRevision ||
        !db.prepare("SELECT 1 FROM sqlite_master WHERE name='text_incipits'").get()
    )
        return null;
    const edition = db.prepare("SELECT 1 FROM sqlite_master WHERE name='editions'").get()
        ? "(SELECT min(e.label) FROM editions e WHERE e.source_book=g.source_book AND e.language=i.language HAVING count(*)=1)"
        : "NULL";
    const rows = db
        .prepare(
            sticheraSql(edition) +
                ` AND (t.language,t.incipit)=(SELECT language,incipit FROM text_incipits WHERE item_id=?) ORDER BY i.item_id`,
        )
        .all(id) as Sticheron[];
    const source = rows.find((t) => t.id === id);
    if (!source) return null;
    const others = rows
        .filter((t) => t.groupId !== source.groupId && t.marker === source.marker)
        .map((t) => ({
            ...chantVersion(t),
            sameContext: t.memoryId === source.memoryId && !!t.tone && t.tone === source.tone,
        }));
    return compare(source.language, chantVersion(source), others);
}
export function hasSticheraVariants(id: number) {
    return !!sticheraVariants(id, rules().datasetRevision)?.choices.length;
}
export function variantHref(genre: Genre, v: Versions, params: Params) {
    if (!v.choices.length) return null;
    const q = new URLSearchParams({ genre, source: v.source.id, to: v.choices[0].id });
    if (genre === "stichera") q.set("dataset", rules().datasetRevision);
    for (const [key, value] of Object.entries(params))
        if (typeof value === "string" && value) q.set("return." + key, value);
    return "/library/compare/variants?" + q;
}
