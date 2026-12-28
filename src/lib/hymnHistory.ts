import { hasSticheraVariants } from "./textVariants";
import { canonOptions } from "./canonComparison";
import { chantHistorySql, inSeries, linkedHymns, supportedWitness, sameCommemoration } from "./chantHistorySql";
import { rulesDb } from "./rulesDb";
import { getCanon } from "./canons";
import { rules } from "./reader/native";
import { webLink } from "./textHistory";

type DB = NonNullable<ReturnType<typeof rulesDb>>;
type Witness = {
    scope: "series" | "text";
    method: string;
    name: string | null;
    century: string | null;
    raw: string;
    evidence: string;
    source: string | null;
    person: string | null;
};

function hasEvidence(db: DB) {
    return (
        db
            .prepare("SELECT count(*) FROM sqlite_master WHERE name IN ('works','work_attributions','persons')")
            .pluck()
            .get() === 3
    );
}

function witnesses(db: DB, canon: string | null, group: number | null, item: number | null) {
    if (!hasEvidence(db)) return [];
    return db
        .prepare(
            `SELECT CASE WHEN w.group_id IS NOT NULL AND w.item_id IS NULL THEN 'series' ELSE 'text' END scope,
        a.method, a.person_id person, p.label name, p.century, a.raw_name raw, a.evidence, a.source_url source
        FROM works w JOIN work_attributions a USING(work_id) LEFT JOIN persons p USING(person_id)
        LEFT JOIN canons wc ON wc.canon_id=w.canon_id
        LEFT JOIN content_items ci ON ci.item_id=w.item_id
        LEFT JOIN groups g ON g.group_id=ci.group_id
        WHERE a.role='author' AND ${supportedWitness} AND ${sameCommemoration("wc.memory_id")} AND (w.canon_id=? OR (w.group_id=? AND w.item_id IS NULL) OR w.item_id=?)
        ORDER BY scope, a.method`,
        )
        .all(canon, group, item) as Witness[];
}

// Only inspect the visible results. A shared liturgical context is not a translation link.
export function canonHistoryFlags(ids: string[]) {
    const db = rulesDb();
    const flags = new Map<string, number>();
    if (!db || !ids.length) return flags;
    const authors = hasEvidence(db)
        ? `(SELECT CASE WHEN count(*)>0 THEN max(1,count(DISTINCT a.person_id)) ELSE 0 END FROM works w
        JOIN work_attributions a USING(work_id) WHERE w.canon_id=c.canon_id AND a.role='author' AND ${sameCommemoration("c.memory_id")})`
        : "0";
    const rows = db
        .prepare(
            `SELECT c.canon_id id, ${authors} people,
        (length(trim(c.creator))>0 OR length(trim(c.acrostic))>0 OR EXISTS (
            SELECT 1 FROM canons o WHERE o.memory_id=c.memory_id AND o.language=c.language AND o.canon_id!=c.canon_id
        ) OR EXISTS (SELECT 1 FROM content_items i
            LEFT JOIN fixed_texts f ON f.text_id=i.ref_text_id AND f.language=i.language
            LEFT JOIN content_items t ON t.item_id=i.ref_item_id AND t.language=i.language AND t.ode=i.ode AND t.content_unit='irmos'
            WHERE i.canon_id=c.canon_id AND i.content_unit='irmos' AND length(trim(coalesce(i.text,f.text,t.text)))>0
        ) OR EXISTS (SELECT 1 FROM content_items i JOIN content_items t ON t.item_id=i.ref_item_id
            WHERE i.canon_id=c.canon_id AND i.content_unit='irmos' AND t.content_unit='irmos' AND t.canon_id!=c.canon_id)) related
        FROM canons c WHERE c.canon_id IN (${ids.map(() => "?").join(",")})`,
        )
        .all(...ids) as { id: string; people: number; related: number }[];
    for (const r of rows) if (r.related || r.people || canonOptions(r.id).length) flags.set(r.id, r.people);
    return flags;
}

type Related = { id: string; service: string; role: string | null; tone: number | null; opening: string | null };
export function canonHistory(id: string) {
    const db = rulesDb();
    if (!db || !canonHistoryFlags([id]).has(id)) return null;
    const canon = getCanon(id);
    if (!canon) return null;
    const others = db
        .prepare(
            `SELECT c.canon_id id,c.service,c.role,c.tone,
        (SELECT substr(text,1,80) FROM content_items WHERE canon_id=c.canon_id AND text IS NOT NULL
            ORDER BY ode,item_index LIMIT 1) opening
        FROM canons c WHERE c.memory_id=? AND c.language=? AND c.canon_id!=? ORDER BY c.rowid`,
        )
        .all(canon.memoryId, canon.language, id) as Related[];
    const irmoi = db
        .prepare(
            `SELECT DISTINCT i.ode,t.canon_id id,substr(t.text,1,90) opening
        FROM content_items i JOIN content_items t ON t.item_id=i.ref_item_id
        WHERE i.canon_id=? AND i.content_unit='irmos' AND t.content_unit='irmos' AND t.canon_id!=? ORDER BY i.ode`,
        )
        .all(id, id) as { ode: number; id: string; opening: string }[];
    return { canon, others, irmoi, authors: witnesses(db, id, null, null) };
}

type Hymn = {
    edition: string | null;
    role: string | null;
    id: number;
    text: string;
    groupId: number | null;
    canonId: string | null;
    ode: number | null;
    unit: string;
    label: string | null;
    source: string | null;
    memory: string | null;
    book: string | null;
    service: string;
    kind: string | null;
    language: string;
    model: string | null;
};
type Parallel = Pick<Hymn, "id" | "memory" | "service" | "kind" | "language" | "book"> & {
    text: string;
    relation: string;
    method: string;
    edition: string | null;
    ode: number | null;
    canonId: string | null;
};

export function chantHistory(id: number, dataset: string) {
    const db = rulesDb();
    if (!db || !Number.isSafeInteger(id) || !dataset || rules().datasetRevision !== dataset) return null;
    // Some AGES canons predate edition_id. Their ids contain the edition key after en-.
    const hasEditions = db.prepare("SELECT 1 FROM sqlite_master WHERE name='editions'").get();
    const edition = (alias: "ci" | "p") =>
        hasEditions
            ? `(SELECT e.label FROM editions e WHERE e.source_book=g.source_book OR
          (${alias}.language='en' AND e.source_book LIKE 'en-%' AND ${alias}.canon_id LIKE 'en-'||e.source_book||'-%') LIMIT 1)`
            : "NULL";
    const chant = db
        .prepare(
            `SELECT ci.item_id id,ci.text,ci.content_unit unit,ci.canon_id canonId,ci.ode,
        g.group_id groupId,g.group_label label,g.source_url source,m.label memory,m.book,
        coalesce(g.service,c.service) service,coalesce(g.service_kind,c.service_kind) kind,
        ${chantHistorySql(db)} available,ci.language,g.podoben model,c.role,${edition("ci")} edition
        FROM content_items ci LEFT JOIN groups g USING(group_id) LEFT JOIN canons c USING(canon_id)
        LEFT JOIN memories m ON m.memory_id=coalesce(g.memory_id,c.memory_id)
        WHERE ci.item_id=?`,
        )
        .get(id) as (Hymn & { available: number }) | undefined;
    if (!chant || (!chant.available && !(chant.unit === "stichera" && hasSticheraVariants(id)))) return null;
    const series = db
        .prepare(
            `SELECT o.item_id id,o.text,o.content_unit unit FROM content_items ci
        JOIN content_items o ON ${inSeries} WHERE ci.item_id=? ORDER BY o.item_index,o.item_id`,
        )
        .all(id) as Pick<Hymn, "id" | "text" | "unit">[];
    const links = linkedHymns(db);
    const related = links
        ? (db
              .prepare(
                  `WITH pairs AS (
        SELECT peer.item_id id,peer.group_id,peer.canon_id,peer.ode,peer.language,peer.text,l.kind relation,l.method
        FROM content_items ci, ${links} AND ci.item_id=?
    ) SELECT p.id,p.text,p.language,p.relation,p.method,m.label memory,m.book,p.canon_id canonId,p.ode,${edition("p")} edition,
        coalesce(g.service,c.service) service,coalesce(g.service_kind,c.service_kind) kind
        FROM pairs p LEFT JOIN groups g USING(group_id) LEFT JOIN canons c USING(canon_id)
        LEFT JOIN memories m ON m.memory_id=coalesce(g.memory_id,c.memory_id) ORDER BY p.id`,
              )
              .all(id) as Parallel[])
        : [];
    const repeats = related.filter((r) => r.relation === "same-text");
    // Preserve full Octoechos matches not indexed by incipit in older datasets.
    if (chant.unit === "stichera" && chant.book === "octoechos" && chant.groupId) {
        const legacy = db
            .prepare(
                `SELECT i.item_id id,i.text,m.label memory,m.book,g.service,g.service_kind kind,i.language,null ode,null canonId,null edition,
            'same-text' relation,'exact' method FROM content_items i JOIN groups g USING(group_id)
            JOIN memories m USING(memory_id) WHERE i.group_id!=? AND i.language=? AND i.content_unit='stichera'
            AND i.text=? AND m.book='octoechos' ORDER BY i.item_id`,
            )
            .all(chant.groupId, chant.language, chant.text) as Parallel[];
        for (const row of legacy) if (!repeats.some((r) => r.id === row.id)) repeats.push(row);
    }
    return {
        chant,
        series,
        repeats,
        translations: related.filter((r) => r.relation === "translation"),
        source: webLink(chant.source),
        authors: witnesses(db, null, chant.groupId, id),
    };
}
