import Database from 'better-sqlite3';
import { copyFileSync, chmodSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { civilKey } from '@/lib/cslav/core';
import { russianKey } from './dsl';
import { fileSha256 } from '@/lib/reader/native';
import { DictionaryPublication } from './database';
import { CORPUS_SOURCE, assertAcceptable, checkCorpusWitness, digest, type exportCorpusSource, type CorpusWitness } from './corpusLexicon';
import type { Article, SourceEntry } from './types';
type Release = Awaited<ReturnType<typeof exportCorpusSource>>;
const uuid = (s: string) => { const h = digest(s); return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`; };
function require(ok: unknown, message: string): asserts ok { if (!ok) throw Error(message); }
const fileHash = fileSha256;
/** A candidate only. Live raw validation is deliberately repeated after source export. */
export async function buildCorpusSource(base: string, release: Release, output: string, expectedBaseSha256: string,
    check: (w: CorpusWitness) => Promise<unknown> = checkCorpusWitness) {
    require(!existsSync(output), 'Candidate directory already exists');
    require(resolve(base) !== resolve(output), 'Candidate must not overwrite base');
    require(fileHash(base) === expectedBaseSha256, 'Base hash mismatch');
    const { version: sourceVersion, ...content } = release;
    require(release.format === 'cs-corpus-source/1' && digest(JSON.stringify(content)) === sourceVersion, 'Source manifest hash mismatch');
    require(JSON.stringify(release.source) === JSON.stringify(CORPUS_SOURCE), 'Unknown first-party source');
    require(release.entries.length > 0 && release.entries.length <= 2000, 'Release must contain 1–2000 accepted entries');
    const seen = new Set<string>();
    for (const e of release.entries) {
        require(!seen.has(e.entryId), 'Duplicate entry'); seen.add(e.entryId);
        require(e.decision?.outcome === 'accepted' && e.decision.actor && e.decision.reason && e.draft.dictionaryVersion === release.baseVersion, 'Unaccepted or stale entry');
        require(e.decision.id === digest(JSON.stringify([e.caseId, e.revision, e.decision.actor, 'accept', e.draft, e.decision.reason])), 'Decision digest mismatch');
        assertAcceptable(e.draft);
        require(e.witnesses.length === e.draft.witnessIds.length && new Set(e.witnesses.map(w => w.id)).size === e.witnesses.length &&
            e.witnesses.every(w => e.draft.witnessIds.includes(w.id) && w.language === e.language), 'Witness set mismatch');
        for (const w of e.witnesses) await check(w);
        if (e.draft.headwordStatus === 'attested') require(e.witnesses.some(w => w.surface === e.draft.headword), 'Headword is not literally attested');
    }
    mkdirSync(output, { recursive: false });
    const temporary = join(output, '.candidate.sqlite'), target = join(output, 'dictionary.sqlite');
    try {
        copyFileSync(base, temporary); chmodSync(temporary, 0o600);
        require(fileHash(temporary) === expectedBaseSha256, 'Base changed while copying');
        const db = new Database(temporary);
        try {
            const publication = new DictionaryPublication(db);
            require(publication.version === release.baseVersion, 'Dictionary version mismatch');
            const version = digest(JSON.stringify({ format: 'cs-corpus-candidate/1', baseSha256: expectedBaseSha256, sourceVersion }));
            db.transaction(() => {
                db.exec(`CREATE TABLE IF NOT EXISTS corpusLexiconEntries(entryId TEXT PRIMARY KEY,revision INTEGER NOT NULL,payload TEXT NOT NULL);
                    CREATE TABLE IF NOT EXISTS sensesByLexeme(lexemeId TEXT PRIMARY KEY,payload TEXT NOT NULL);`);
                for (const e of release.entries) {
                    const d = e.draft, isNew = ['new-lexeme', 'homonym'].includes(d.kind), id = d.lexemeId;
                    const prior = db.prepare('SELECT payload FROM corpusLexiconEntries WHERE entryId=?').get(e.entryId) as { payload: string } | undefined;
                    const article = publication.article(id);
                    require(isNew ? !article || !!prior && article.id === JSON.parse(prior.payload).draft.lexemeId : !!article, 'Lexeme identity collision');
                    // Reapplying an identical source entry is harmless; a replacement must have a later reviewed revision.
                    if (prior) { const old = JSON.parse(prior.payload); require(old.revision <= e.revision && (old.revision < e.revision || JSON.stringify(old) === JSON.stringify(e)), 'Entry revision conflict'); }
                    const sourceId = digest('corpus-entry:' + e.entryId), sourceRevision = digest(JSON.stringify(e));
                    const definition = d.definitionStatus === 'confirmed' ? d.definition : null;
                    const body = [d.headword, definition, ...e.witnesses.map(w => w.surface + ' — ' + w.title + ': ' + w.context)].filter(Boolean).join('\n');
                    const anchorId = digest('corpus-anchor:' + e.entryId);
                    const source: SourceEntry = { id: sourceId, entryId: e.entryId, sourceCode: CORPUS_SOURCE.code, title: CORPUS_SOURCE.title,
                        bibliographyStatus: 'identified', version: sourceRevision, text: body,
                        paragraphs: body.split('\n').map(text => ({ runs: [{ text, kind: 'text' as const }] })),
                        anchors: [{ id: anchorId, sourceId, sourceVersion: sourceRevision, text: body, translation: definition, number: null, status: 'unsegmented' }],
                        origin: CORPUS_SOURCE.origin, headwordStatus: d.headwordStatus, definitionStatus: d.definitionStatus,
                        corpusEvidence: e.witnesses, editorial: { entryId: e.entryId, revision: e.revision, decisionId: e.decision.id } };
                    db.prepare('INSERT OR REPLACE INTO sources VALUES(?,?)').run(sourceId, JSON.stringify(source));
                    const a: Article = article ?? { id, name: d.headword, originalName: d.headword, properties: [], pos: d.pos ?? '', scheme: '',
                        morphologyStatus: 'unassigned', izvod: e.language, paradigms: [], extra: [], sources: [], relations: [], etymologies: [], usage: [], composition: [] };
                    a.sources = a.sources.filter(s => s.id !== sourceId);
                    a.sources.push({ id: sourceId, title: source.title, sourceCode: source.sourceCode, preview: body.slice(0, 200), mappingStatus: 'verified' });
                    a.corpusLexicon = [...(a.corpusLexicon ?? []).filter(x => x.entryId !== e.entryId), { entryId: e.entryId, sourceId, headword: d.headword,
                        headwordStatus: d.headwordStatus, definitionStatus: d.definitionStatus, language: e.language }];
                    const origin = { sourceId, title: source.title, origin: CORPUS_SOURCE.origin, attribution: 'Редакция Уставных чтений; корпусные свидетельства', carrierVersionId: sourceRevision };
                    a.provenance ??= { lexeme: [], scheme: [] };
                    a.provenance.lexeme = [...a.provenance.lexeme.filter(p => p.sourceId !== sourceId), origin];
                    for (const w of e.witnesses) if (!a.extra.some(f => f.value === w.surface && f.provenance?.some(p => p.sourceId === sourceId))) a.extra.push({ value: w.surface,
                        grammar: d.grammar ?? '', origin: 'stored', formOrigin: 'corpus', reviewStatus: 'verified', evidence: [w], segments: null, provenance: [origin] });
                    db.prepare('INSERT OR REPLACE INTO articles VALUES(?,?,?,?)').run(id, a.name, a.pos, JSON.stringify(a));
                    const form = db.prepare('INSERT OR IGNORE INTO forms VALUES(?,?,?,?,?,?)');
                    form.run(civilKey(d.headword), id, d.headword, '', isNew ? 'lemma' : 'source-variant', isNew ? 0 : 2);
                    for (const w of e.witnesses) form.run(civilKey(w.surface), id, w.surface, d.grammar ?? '', 'stored-form', 1);
                    db.prepare('INSERT OR REPLACE INTO anchors VALUES(?,?,?,?,?,?)').run(anchorId, id, sourceId, body, definition, null);
                    db.prepare('DELETE FROM translations WHERE lexemeId=? AND anchorId=?').run(id, anchorId);
                    if (definition) {
                        db.prepare('INSERT INTO translations VALUES(?,?,?,?)').run(russianKey(definition), id, anchorId, definition);
                        db.prepare('INSERT INTO explanations VALUES(?,?)').run(id, russianKey(definition));
                    }
                    const saved = db.prepare('SELECT payload FROM sensesByLexeme WHERE lexemeId=?').get(id) as { payload: string } | undefined;
                    const semantics = saved ? JSON.parse(saved.payload) : { state: 'partial', revision: null, senses: [], readings: [], correspondences: [], history: [], examples: [] };
                    const readingId = uuid('corpus-reading:' + e.entryId), senseId = uuid('corpus-sense:' + e.entryId);
                    semantics.readings = semantics.readings.filter((r: { id: string }) => r.id !== readingId);
                    semantics.readings.push({ id: readingId, sourceId, locator: { kind: 'anchor', anchorId } });
                    semantics.senses = semantics.senses.filter((s: { id: string }) => s.id !== senseId);
                    semantics.correspondences = semantics.correspondences.filter((r: { readingId: string }) => r.readingId !== readingId);
                    if (definition) {
                        semantics.senses.push({ id: senseId, lexemeId: id, revision: e.revision, order: semantics.senses.length, definition });
                        semantics.correspondences.push({ readingId, senseId, relation: 'partial' });
                    }
                    if (semantics.state === 'unannotated') semantics.state = 'partial';
                    semantics.revision = version;
                    db.prepare('INSERT OR REPLACE INTO sensesByLexeme VALUES(?,?)').run(id, JSON.stringify(semantics));
                    db.prepare('INSERT OR REPLACE INTO corpusLexiconEntries VALUES(?,?,?)').run(e.entryId, e.revision, JSON.stringify(e));
                }
                const metadata = db.prepare('INSERT OR REPLACE INTO metadata VALUES(?,?)');
                metadata.run('version', version); metadata.run('corpusLexiconSourceVersion', sourceVersion);
                metadata.run('corpusLexiconParentVersion', release.baseVersion); metadata.run('semanticsFormat', 'senses-v1');
                // Recompute filter catalog from candidate contents, including our source and unknown POS.
                const partsOfSpeech = (db.prepare("SELECT DISTINCT pos FROM articles WHERE pos<>'' ORDER BY pos").all() as { pos: string }[]).map(r => r.pos);
                const sources = db.prepare("SELECT json_extract(payload,'$.sourceCode') id,min(json_extract(payload,'$.title')) label FROM sources WHERE json_extract(payload,'$.bibliographyStatus')='identified' GROUP BY id ORDER BY label,id").all();
                metadata.run('semanticsFilterCatalog', JSON.stringify({ partsOfSpeech, sources }));
            })();
            require((db.pragma('integrity_check') as { integrity_check: string }[])[0].integrity_check === 'ok', 'SQLite integrity failed');
            const report = { format: 'cs-corpus-candidate/1', version, baseVersion: release.baseVersion, baseSha256: expectedBaseSha256,
                sourceVersion, entries: release.entries.length, activated: false };
            writeFileSync(join(output, 'manifest.json'), JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
        } finally { db.close(); }
        require(fileHash(base) === expectedBaseSha256, 'Base changed during build');
        renameSync(temporary, target); chmodSync(target, 0o444);
        writeFileSync(join(output, 'source.json'), JSON.stringify(release, null, 2) + '\n', { flag: 'wx' });
        writeFileSync(join(output, 'sha256.json'), JSON.stringify({ dictionary: fileHash(target), source: fileHash(join(output, 'source.json')) }, null, 2) + '\n', { flag: 'wx' });
        return JSON.parse(readFileSync(join(output, 'manifest.json'), 'utf8'));
    } catch (e) { rmSync(output, { recursive: true, force: true }); throw e; }
}
