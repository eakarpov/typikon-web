import type { rulesDb } from "./rulesDb";
type DB = NonNullable<ReturnType<typeof rulesDb>>;

export const hymnUnits =
    "'stichera','troparion','irmos','kontakion','ikos','ipakoi','prokimen','sedalen','svetilen','velichanie'";

// A shared date/position does not identify a hymn in a supplemental Russian service.
// Local commemorations whose order does not carry over to the foreign Menaia.
// Keep the book's own headings. Use memory keys, never dataset-specific item numbers.
export function sameCommemoration(memory: string) {
    return `(a.method NOT IN ('greek','romanian') OR coalesce(${memory},'') NOT IN (
        'mineya-01-02-2','mineya-01-09-2','mineya-01-17-2','mineya-01-21-3','mineya-01-23-2',
        'mineya-01-29-2','mineya-01-31-2','mineya-03-17-2','mineya-04-04-3','mineya-04-17-1',
        'mineya-07-02-2','mineya-07-04-2','mineya-07-20-2','mineya-07-28-4','mineya-08-01-2',
        'mineya-08-15-2','mineya-09-02-2','mineya-09-05-3','mineya-10-22-1','mineya-11-04-2',
        'mineya-11-23-1','mineya-11-24-3','mineya-12-12-2','mineya-12-13-2'))`;
}
export const supportedWitness = `${sameCommemoration("g.memory_id")} AND NOT (w.item_id IS NOT NULL AND coalesce(g.source_book,'') IN ('menaion-dop','patriarchia')
    AND a.method IN ('greek','romanian'))`;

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
        ((ci.content_unit='irmos' AND ci.canon_id IS NOT NULL) OR (ci.group_id IS NOT NULL AND (
          (m.book='octoechos' AND ci.content_unit='stichera' AND (length(trim(g.group_label))>0 OR g.source_url LIKE 'https://%'))
          OR length(trim(g.podoben))>0
          OR EXISTS(SELECT 1 FROM content_items o WHERE ${inSeries} AND o.item_id!=ci.item_id)
          ${
              authors
                  ? `OR EXISTS(SELECT 1 FROM works w JOIN work_attributions a USING(work_id)
              WHERE (w.item_id=ci.item_id OR (w.group_id=ci.group_id AND w.item_id IS NULL)) AND a.role='author' AND ${supportedWitness})`
                  : ""
          }
        )) OR ${links ? `EXISTS(SELECT 1 FROM ${links})` : "0"}))`;
}
