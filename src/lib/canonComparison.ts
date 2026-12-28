import { getCanon, type CanonDetail, type CanonLine } from "./canons";
import { rulesDb } from "./rulesDb";
import { rules } from "./reader/native";
import { recordIdentity } from "./comparisonLinks";
import type { Comparison } from "./textComparison";

type Link = { leftId: number; rightId: number };
export type CanonOption = { id: string; language: string; edition: string | null; direct: number };

// Only direct witnesses. A translation of a translation does not identify a pair.
const links = `FROM content_items a JOIN text_links l ON l.item_id=a.item_id OR l.other_item_id=a.item_id
 JOIN content_items b ON b.item_id=CASE WHEN l.item_id=a.item_id THEN l.other_item_id ELSE l.item_id END
 WHERE a.canon_id=? AND b.canon_id IS NOT NULL AND l.kind='translation'
 AND l.method IN ('edition','manual') AND l.confidence='certain'
 AND a.ode=b.ode AND a.content_unit=b.content_unit AND a.marker IS b.marker
 AND a.language!=b.language AND length(trim(a.text))>0 AND length(trim(b.text))>0`;

export function canonOptions(id: string): CanonOption[] {
    const db = rulesDb();
    if (!db || !db.prepare("SELECT 1 FROM sqlite_master WHERE name='text_links'").get()) return [];
    // Outside the Octoechos the same position can belong to a different commemoration.
    return db
        .prepare(
            `WITH matches AS (
 SELECT b.canon_id id,count(*) direct ${links} GROUP BY b.canon_id
 UNION ALL
 SELECT t.canon_id,0 FROM canons s JOIN canons t USING(slot_key)
 WHERE s.canon_id=? AND s.slot_key GLOB 'octoechos/*' AND t.language!=s.language
 AND (s.language!='cu' OR t.language!='cu_gr') AND (t.language!='cu' OR s.language!='cu_gr')
 AND s.service=t.service AND s.role IS t.role AND s.tone IS t.tone
 AND NOT EXISTS(SELECT 1 FROM canons c WHERE c.slot_key=s.slot_key AND c.language IN(s.language,t.language)
 AND c.canon_id NOT IN(s.canon_id,t.canon_id))
 AND EXISTS(SELECT 1 FROM content_items x JOIN content_items y USING(ode)
 WHERE x.canon_id=s.canon_id AND y.canon_id=t.canon_id AND x.content_unit='troparion' AND y.content_unit='troparion')
 )
 SELECT id,c.language,max(direct) direct,
 (SELECT e.label FROM editions e WHERE e.edition_id=c.edition_id OR
 (c.language='en' AND e.source_book LIKE 'en-%' AND c.canon_id LIKE 'en-'||e.source_book||'-%') LIMIT 1) edition
 FROM matches JOIN canons c ON c.canon_id=id GROUP BY id ORDER BY direct DESC, c.language='grc' DESC,c.language='cu_gr' DESC,c.language,id`,
        )
        .all(id, id) as CanonOption[];
}

export type Row = { left: CanonLine[]; right: CanonLine[]; paired: boolean };
export function alignOde(left: CanonLine[], right: CanonLine[], pairs: Link[]): Row[] {
    const positions = new Map(right.map((line, i) => [line.itemId, i]));
    const ids = new Map<number, number>();
    const used = new Set<number>();
    const separate = [{ left, right, paired: false }];
    for (const p of pairs) {
        const pos = positions.get(p.rightId);
        if (pos === undefined || !left.some((l) => l.itemId === p.leftId)) continue;
        if (ids.has(p.leftId) || used.has(pos)) return separate;
        ids.set(p.leftId, pos);
        used.add(pos);
    }
    const rows: Row[] = [];
    let a = 0,
        b = 0;
    function gap(i: number, j: number) {
        if (i > a || j > b) rows.push({ left: left.slice(a, i), right: right.slice(b, j), paired: false });
    }
    for (const [i, line] of left.entries()) {
        const j = ids.get(line.itemId);
        if (j === undefined) continue;
        if (j < b) return separate;
        gap(i, j);
        rows.push({ left: [line], right: [right[j]], paired: true });
        a = i + 1;
        b = j + 1;
    }
    gap(left.length, right.length);
    return rows;
}

function lines(c: CanonDetail, n: number) {
    const ode = c.odesList.find((o) => o.ode === n);
    return ode ? [...ode.irmos, ...ode.troparia] : [];
}
export function compareCanons(id: string, to: string, dataset: string) {
    const db = rulesDb();
    if (!db || !dataset || rules().datasetRevision !== dataset) return null;
    const options = canonOptions(id);
    const option = options.find((o) => o.id === to);
    const source = getCanon(id);
    if (!source || !options.length) return null;
    const target = option && getCanon(option.id);
    if (!target || !option) return { source, options, target: null, odes: [] };
    const pairs = option.direct
        ? (db.prepare(`SELECT a.item_id leftId,b.item_id rightId ${links} AND b.canon_id=?`).all(id, to) as Link[])
        : [];
    const numbers = new Set([...source.odesList, ...target.odesList].map((o) => o.ode));
    const odes = [...numbers]
        .sort((a, b) => a - b)
        .map((n) => ({
            n,
            rows: alignOde(lines(source, n), lines(target, n), pairs),
        }));
    return { source, options, target, option, odes };
}

export function canonHref(canon: string, to: string) {
    return "/library/compare/canon?" + new URLSearchParams({ canon, to, dataset: rules().datasetRevision });
}

// A record key alone can outlive a reimport. Resolve both exact book versions and blocks.
function recordCanon(href: string, book?: string) {
    const db = rulesDb(),
        r = recordIdentity(href);
    if (!db || !r || !book || !db.prepare("SELECT 1 FROM sqlite_master WHERE name='library_content_links'").get())
        return;
    const block = new URL(book, "https://library.invalid").searchParams.get("anchor");
    const rows = db
        .prepare(
            `SELECT DISTINCT i.canon_id id,i.ode FROM library_content_links l
 JOIN content_items i USING(item_id) WHERE l.record_key=? AND l.book_version=? AND l.block_id=? AND i.canon_id IS NOT NULL LIMIT 2`,
        )
        .all(r.key, r.version, block) as { id: string; ode: number }[];
    return rows.length === 1 ? rows[0] : undefined;
}
export function attachCanonLinks(data: Comparison) {
    const source = recordCanon(data.source.record, data.source.book);
    if (!source) return;
    const options = canonOptions(source.id);
    for (const choice of data.choices) {
        const dest = recordCanon(choice.record, choice.book);
        if (dest && dest.ode === source.ode && options.some((o) => o.id === dest.id))
            choice.canon = canonHref(source.id, dest.id) + "#ode-" + source.ode;
    }
}
