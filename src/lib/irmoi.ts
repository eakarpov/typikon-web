import { createHash } from "node:crypto";
import { rulesDb } from "./rulesDb";
import { normalizeQuery } from "./search";
import { BOOK_LABELS, CANON_ROLE_LABELS, SERVICE_LABELS, dayOfMonth } from "@/utils/chantLabels";
import { bookLanguageLabel } from "@/utils/bookLanguages";

export const irmoiPath = "/library/irmoi";
export type Params = Record<string, string | string[] | undefined>;
type DB = NonNullable<ReturnType<typeof rulesDb>>;
type Place = {
    edition: string | null;
    itemId: number;
    canon: string;
    memory: string | null;
    canonKey: string | null;
    month: number | null;
    day: number | null;
    book: string | null;
    tone: number | null;
    service: string;
    role: string | null;
    position: number;
    borrowed: number;
};
type Text = { language: string; ode: number; text: string };
export type Irmos = Text & { id: string; limited: boolean; places: Place[]; search: string; count: number };

const names: Record<string, string> = { grc: "Греческий", ka: "Грузинский", ja: "Японский", fr: "Французский" };
const prayers: Record<string, string> = {
    "kanon-angelu-hranitelyu": "Канон Ангелу Хранителю",
    "kanon-bogorodice": "Канон Богородице",
    "kanon-iisusu-sladchayshemu": "Канон Иисусу Сладчайшему",
    "kanon-ko-prichashcheniyu": "Канон ко Причащению",
    "kanon-pashalny": "Пасхальный канон",
    "kanon-pokayanny": "Покаянный канон",
};
export function languageLabel(code: string) {
    if (names[code]) return names[code];
    const name = bookLanguageLabel(code);
    return name.charAt(0).toUpperCase() + name.slice(1);
}
export function placeLabel(p: Pick<Place, "book" | "memory" | "day" | "month" | "canonKey" | "service" | "role" | "tone">) {
    const book = p.book && BOOK_LABELS[p.book];
    return [
        book && !p.memory?.startsWith(book) && book,
        dayOfMonth(p.day, p.month),
        p.memory || prayers[p.canonKey || ""] || "Молебный канон",
        SERVICE_LABELS[p.service] || (p.service === "kelia" ? "келейное чтение" : null),
        p.role && CANON_ROLE_LABELS[p.role],
        p.tone && !p.memory?.toLowerCase().includes("глас " + p.tone) && "глас канона " + p.tone,
    ]
        .filter(Boolean)
        .join(" · ");
}

// Read the first troparion only when two places would otherwise look identical.
export function troparionOpenings(entry: Irmos) {
    const labels = new Map<string, Set<string>>();
    for (const p of entry.places) {
        const label = placeLabel(p);
        const ids = labels.get(label) ?? new Set<string>();
        ids.add(p.canon);
        labels.set(label, ids);
    }
    const ids = [...labels.values()].filter((set) => set.size > 1).flatMap((set) => [...set]);
    const result = new Map<string, string>();
    const db = rulesDb();
    if (!ids.length || !db) return result;
    const rows = db
        .prepare(
            `SELECT c.canon_id canon,(SELECT i.text FROM content_items i
 WHERE i.canon_id=c.canon_id AND i.ode=? AND i.content_unit='troparion' AND length(trim(i.text))>0
 ORDER BY i.item_index,i.item_id LIMIT 1) opening
 FROM canons c WHERE c.canon_id IN (${ids.map(() => "?").join(",")})`,
        )
        .all(entry.ode, ...ids) as { canon: string; opening: string | null }[];
    for (const { canon, opening } of rows)
        if (opening) result.set(canon, opening.length > 76 ? opening.slice(0, 76).trimEnd() + "…" : opening);
    return result;
}

// Search tolerates spelling and punctuation. Identity retains the exact source string.
export function foldIrmos(text: string) {
    return normalizeQuery(text)
        .replace(/[^\p{L}\p{N}\p{M}]+/gu, " ")
        .trim();
}
function limited(text: string) {
    return text.trim().length < 40 || /…|\.{3}/.test(text);
}
export function irmosId(language: string, ode: number, text: string, canon: string) {
    return createHash("sha256")
        .update(JSON.stringify([language, ode, text, limited(text) ? canon : null]))
        .digest("hex")
        .slice(0, 32);
}
export function irmosLink(
    language: string,
    ode: number,
    text: string,
    canon: string,
    from: "chant" | "canon",
    id: string,
    params: Params,
) {
    const query = new URLSearchParams({ from, id });
    for (const [k, v] of Object.entries(params))
        if (typeof v === "string" && v && !k.startsWith("back.")) query.set("back." + k, v);
    return irmoiPath + "/" + irmosId(language, ode, text, canon) + "?" + query;
}
const cache = new WeakMap<DB, Map<string, Irmos>>();
export function irmoi() {
    const db = rulesDb();
    if (!db) return new Map<string, Irmos>();
    const cached = cache.get(db);
    if (cached) return cached;
    // Use the reader's one-hop resolution. Count positions before skipping unresolved references.
    const edition = db.prepare("SELECT 1 FROM sqlite_master WHERE name='editions'").get()
        ? "(SELECT e.label FROM editions e WHERE e.edition_id=c.edition_id AND e.language=i.language)"
        : "NULL";
    const rows = db
        .prepare(
            `SELECT ${edition} edition,i.item_id itemId,i.canon_id canon,i.language,i.ode,coalesce(i.text,f.text,t.text) text,
 i.text IS NULL borrowed, c.tone,c.service,c.role,c.canon_key canonKey,m.book,m.month,m.day,m.label memory
 FROM content_items i JOIN canons c USING(canon_id) LEFT JOIN memories m USING(memory_id)
 LEFT JOIN fixed_texts f ON f.text_id=i.ref_text_id AND f.language=i.language
 LEFT JOIN content_items t ON t.item_id=i.ref_item_id AND t.language=i.language AND t.ode=i.ode AND t.content_unit='irmos'
 WHERE i.content_unit='irmos' ORDER BY i.canon_id,i.ode,i.item_index,i.item_id`,
        )
        .iterate() as Iterable<Omit<Place, "position"> & Omit<Text, "text"> & { text: string | null }>;
    const groups = new Map<string, Irmos>();
    let last = "",
        position = 0;
    for (const { language, ode, text, ...place } of rows) {
        const key = place.canon + "/" + ode;
        position = last === key ? position + 1 : 1;
        last = key;
        if (!text?.trim()) continue;
        const id = irmosId(language, ode, text, place.canon);
        let group = groups.get(id);
        if (!group) {
            group = {
                id,
                language,
                ode,
                text,
                limited: limited(text),
                places: [],
                search: foldIrmos(text),
                count: 0,
            };
            groups.set(id, group);
        }
        if (group.places.at(-1)?.canon !== place.canon) group.count++;
        group.places.push({ ...place, position });
    }
    for (const entry of groups.values())
        entry.places.sort(
            (a, b) =>
                (a.book || "").localeCompare(b.book || "") ||
                (a.month || 0) - (b.month || 0) ||
                (a.day || 0) - (b.day || 0),
        );
    cache.set(db, groups);
    return groups;
}
const keys = ["q", "language", "book", "tone", "ode", "repeated", "page"] as const;
export function filters(params: Params) {
    const q = new URLSearchParams();
    for (const k of keys) {
        const v = params[k];
        if (typeof v === "string" && v.trim()) q.set(k, v.trim().slice(0, 150));
    }
    return q;
}
export function searchIrmoi(params: Params) {
    const query = filters(params);
    const q = foldIrmos(query.get("q") || "");
    const lang = query.get("language"),
        book = query.get("book"),
        tone = query.get("tone"),
        ode = query.get("ode");
    const all = [...irmoi().values()];
    const hits = all.filter(
        (i) =>
            (query.get("repeated") !== "1" || i.count > 1) &&
            (!lang || i.language === lang) &&
            (!ode || String(i.ode) === ode) &&
            (!q || i.search.includes(q)) &&
            ((!book && !tone) ||
                i.places.some((p) => (!book || p.book === book) && (!tone || String(p.tone) === tone))),
    );
    hits.sort(
        (a, b) =>
            Number(b.search.startsWith(q)) - Number(a.search.startsWith(q)) ||
            b.count - a.count ||
            a.ode - b.ode ||
            a.id.localeCompare(b.id),
    );
    const size = 20,
        pages = Math.ceil(hits.length / size);
    const page = Math.min(pages || 1, Math.max(1, Math.floor(Number(query.get("page")) || 1)));
    query.delete("page");
    const href = (n: number) => {
        const next = new URLSearchParams(query);
        if (n > 1) next.set("page", String(n));
        return irmoiPath + (next.size ? "?" + next : "");
    };
    return {
        query,
        href,
        page,
        pages,
        total: hits.length,
        items: hits.slice((page - 1) * size, page * size),
        languages: [...new Set(all.map((i) => i.language))].sort(),
        available: all.length > 0,
    };
}
