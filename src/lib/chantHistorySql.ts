import type { rulesDb } from "./rulesDb";
type DB = NonNullable<ReturnType<typeof rulesDb>>;

export const hymnUnits =
    "'stichera','troparion','irmos','kontakion','ikos','ipakoi','prokimen','sedalen','svetilen','velichanie'";

// text_links stores both directions in one row. Restrict both the search flag
// and the page to the same set of supported, verifiable relationships.
export function linkedHymns(db: DB) {
    if (!db.prepare("SELECT 1 FROM sqlite_master WHERE name='text_links'").get()) return null;
    return `text_links l JOIN content_items peer
        ON peer.item_id=CASE WHEN l.item_id=ci.item_id THEN l.other_item_id ELSE l.item_id END
        WHERE (l.item_id=ci.item_id OR l.other_item_id=ci.item_id)
          AND l.confidence='certain' AND peer.content_unit=ci.content_unit
          AND length(trim(peer.text))>0 AND (peer.group_id IS NOT NULL OR peer.canon_id IS NOT NULL)
          AND ((l.kind='translation' AND l.method IN ('edition','manual') AND peer.language!=ci.language)
            OR (l.kind='same-text' AND peer.language=ci.language AND peer.text=ci.text
                AND length(trim(ci.text))>=40 AND (peer.group_id IS NOT ci.group_id OR peer.canon_id IS NOT ci.canon_id)))`;
}

export const inSeries = `o.group_id=ci.group_id AND o.language=ci.language AND length(trim(o.text))>0
    AND (o.content_unit=ci.content_unit OR (ci.content_unit IN ('kontakion','ikos') AND o.content_unit IN ('kontakion','ikos')))`;

// Correlated checks use only the page of hits, after LIMIT and OFFSET.
export function chantHistorySql(db: DB) {
    const links = linkedHymns(db);
    const authors =
        db
            .prepare("SELECT count(*) FROM sqlite_master WHERE name IN ('works','work_attributions','persons')")
            .pluck()
            .get() === 3;
    return `(ci.content_unit IN (${hymnUnits}) AND length(trim(ci.text))>0 AND
        ((ci.group_id IS NOT NULL AND (
          (m.book='octoechos' AND ci.content_unit='stichera' AND (length(trim(g.group_label))>0 OR g.source_url LIKE 'https://%'))
          OR length(trim(g.podoben))>0
          OR EXISTS(SELECT 1 FROM content_items o WHERE ${inSeries} AND o.item_id!=ci.item_id)
          ${
              authors
                  ? `OR EXISTS(SELECT 1 FROM works w JOIN work_attributions a USING(work_id)
              WHERE (w.item_id=ci.item_id OR (w.group_id=ci.group_id AND w.item_id IS NULL)) AND a.role='author')`
                  : ""
          }
        )) OR ${links ? `EXISTS(SELECT 1 FROM ${links})` : "0"}))`;
}
