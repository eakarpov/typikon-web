import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { createPublication, DictionaryPublication } from './database';
import { buildCorpusSource } from './corpusSource';
import { CORPUS_SOURCE, digest, verifyRawWitness, validateAnalysis, assertAcceptable, type CorpusDraft, type CorpusWitness } from './corpusLexicon';
const raw = '😀 и гобину держать';
function witness(surface = 'гобину'): CorpusWitness {
    const ref = { namespace: 'typikon.texts' as const, id: 'a'.repeat(24) }, ranges: [number, number][] = [[raw.indexOf(surface), raw.indexOf(surface) + surface.length]];
    const bodyRevision = digest(raw);
    return { id: digest(JSON.stringify([ref, bodyRevision, ranges])), nativeRef: ref, bodyRevision, rawRanges: ranges,
        surface, quoteSha256: digest(surface), language: 'orv', context: raw, title: 'ПВЛ', snapshot: 'b'.repeat(64), readiness: 'ready' };
}
function draft(): CorpusDraft { return { kind: 'new-lexeme', lexemeId: 'c'.repeat(24), dictionaryVersion: 'd'.repeat(64), headword: 'гобино', headwordStatus: 'reconstructed', pos: null, grammar: null,
    definition: null, definitionStatus: 'unknown', witnessIds: [witness().id], reviews: { reading: true, identity: true, lemma: true, grammar: false, meaning: false },
    identityNote: 'Не приравнивать две формы автоматически.', rationale: 'Лемма — отдельное редакторское решение.', checks: [] }; }
test('hapax uses exact UTF-16 and revision; no fuzzy reanchoring or language merging', () => {
    const w = witness(); verifyRawWitness(w, raw, 'orv');
    assert.equal(w.rawRanges[0][0], 5);
    assert.throws(() => verifyRawWitness(w, raw.replace('гобину', 'гобино'), 'orv'), /координаты/);
    assert.throws(() => verifyRawWitness(w, raw, 'cu'), /координаты/);
    assert.throws(() => verifyRawWitness({ ...w, rawRanges: [[4, 10]] }, raw, 'orv'));
});
test('unknown meaning and grammar are publishable; model proposals are never approved implicitly', () => {
    const d = draft(); assert.doesNotThrow(() => assertAcceptable(d));
    assert.throws(() => assertAcceptable({ ...d, reviews: { ...d.reviews, lemma: false } }));
    assert.throws(() => assertAcceptable({ ...d, definitionStatus: 'proposed', definition: 'догадка' }));
    assert.throws(() => assertAcceptable({ ...d, grammar: 'sg,acc' }));
    const w = witness();
    const output = validateAnalysis({ candidates: [{ lemma: 'имшти', pos: null, grammar: null, definition: null, evidenceWitnessIds: [w.id], uncertainty: 'Неуверенная реконструкция.' }], note: 'Гипотеза.' }, [w]);
    assert.equal(output.candidates[0].lemma, 'имшти'); // Storing a hypothesis does not create any editorial decision.
    assert.throws(() => validateAnalysis({ candidates: Array(4).fill({}), note: 'x' }, [w]));
    assert.throws(() => validateAnalysis({ candidates: [{ evidenceWitnessIds: ['missing'] }], note: 'x' }, [w]));
});
test('accepted first-party source becomes a NEW dictionary candidate; reconstructed lemma need not occur in citation', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'corpus-source-')), base = join(dir, 'base.sqlite');
    try {
        const db = new Database(base); createPublication(db);
        const meta = db.prepare('INSERT INTO metadata VALUES(?,?)');
        for (const [k, v] of Object.entries({ state: 'complete', format: 'cs-publication-v1', scopeChecked: '1', version: 'd'.repeat(64) })) meta.run(k, v);
        db.close(); const before = readFileSync(base), d = draft(), caseId = 'DQ-CORPUS-' + 'f'.repeat(64), revision = 3, reason = 'Проверено редактором.', actor = 'test-editor';
        const decision = { id: digest(JSON.stringify([caseId, revision, actor, 'accept', d, reason])), outcome: 'accepted', actor, reason, at: new Date('2026-11-24T00:00:00Z') };
        const content = { format: 'cs-corpus-source/1', source: CORPUS_SOURCE, baseVersion: d.dictionaryVersion,
            entries: [{ entryId: '00000000-0000-4000-8000-000000000001', revision, caseId, decision, language: 'orv' as const, draft: d, witnesses: [witness()] }] };
        const release = { ...content, version: digest(JSON.stringify(content)) };
        const { createHash } = await import('node:crypto'), hash = createHash('sha256').update(before).digest('hex');
        const out = join(dir, 'candidate');
        await buildCorpusSource(base, release, out, hash, async w => verifyRawWitness(w, raw, 'orv'));
        assert.deepEqual(readFileSync(base), before);
        const candidate = new Database(join(out, 'dictionary.sqlite'), { readonly: true });
        const p = new DictionaryPublication(candidate), article = p.article(d.lexemeId)!;
        assert.equal(article.name, 'гобино'); assert.equal(article.pos, ''); assert.equal(article.morphologyStatus, 'unassigned');
        assert.equal(article.corpusLexicon![0].definitionStatus, 'unknown');
        assert.equal(p.search('гобину', 'cu-ru').items[0].id, d.lexemeId);
        const semantics = JSON.parse((candidate.prepare('SELECT payload FROM sensesByLexeme WHERE lexemeId=?').get(d.lexemeId) as { payload: string }).payload);
        assert.equal(semantics.senses.length, 0); assert.equal(semantics.state, 'partial');
        assert.equal(p.source(article.sources[0].id)!.corpusEvidence![0].surface, 'гобину');
        const { articleV2, sourceV2, legacyArticle } = await import('./profile');
        const projected = articleV2(p, article);
        assert.equal((projected.extra as { formOrigin: string }[])[0].formOrigin, 'corpus');
        assert.equal(legacyArticle(article).extra.length, 0);
        assert.equal(sourceV2(p, p.source(article.sources[0].id)!).origin, 'editorial-corpus');
        candidate.close();
        await assert.rejects(() => buildCorpusSource(base, release, join(dir, 'stale'), hash, async w => verifyRawWitness(w, raw + '!', 'orv')));
        assert.deepEqual(readFileSync(base), before);
    } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('Mongo workflow: idempotent intake, proposed LLM, CAS, partial acceptance, stale release and appended evidence', {
    skip: !process.env.CS_CORPUS_TEST_MONGO,
}, async () => {
    const { MongoClient, ObjectId } = await import('mongodb');
    const { intakeCorpus, storeCorpusWitness, updateCorpusCase, exportCorpusSource, confirmCorpusHypothesis, analyzeCorpusBatch, corpusDetail, corpusQueue, mergeCorpusCases, splitCorpusCase } = await import('./corpusLexicon');
    const client = await new MongoClient(process.env.CS_CORPUS_TEST_MONGO!).connect();
    const db = client.db('cs_corpus_test_' + process.pid), native = client.db('cs_corpus_native_test_' + process.pid);
    const dir = mkdtempSync(join(tmpdir(), 'corpus-workflow-')), base = join(dir, 'base.sqlite'), oldPath = process.env.CS_DICTIONARY_DB;
    try {
        const sql = new Database(base); createPublication(sql);
        for (const [k, v] of Object.entries({ state: 'complete', format: 'cs-publication-v1', scopeChecked: '1', version: 'd'.repeat(64) })) sql.prepare('INSERT INTO metadata VALUES(?,?)').run(k, v);
        // A similar personal name must never consume the sea-creature context automatically.
        const personId = 'e'.repeat(24);
        const person = { id: personId, name: 'Пинна', pos: 'noun', properties: ['persn'], sources: [], extra: [], relations: [], paradigms: [], scheme: '', morphologyStatus: 'unassigned' };
        sql.prepare('INSERT INTO articles VALUES(?,?,?,?)').run(personId, 'Пинна', 'noun', JSON.stringify(person));
        sql.prepare('INSERT INTO forms VALUES(?,?,?,?,?,?)').run('пины', personId, 'пины', 'sg,gen,persn', 'stored-form', 1); sql.close();
        process.env.CS_DICTIONARY_DB = base;
        await native.collection('texts').insertOne({ _id: new ObjectId(witness().nativeRef.id), content: raw, language: 'orv', name: 'ПВЛ', readiness: 'ready' });
        const w = witness(); await storeCorpusWitness(db, 'f'.repeat(64), w);
        const observation = { id: 'f'.repeat(64), language: 'orv' as const, lane: 'unexplained-reading', surface: 'гобину', frequency: 1, witnessIds: [w.id], qualityRequiresReview: false,
            previousDisposition: 'unexplained', alternatives: [], lemma: null, snapshot: 'b'.repeat(64), checkedVersions: [], revalidation: 'required' as const };
        const attempts = await Promise.all(Array.from({ length: 4 }, () => intakeCorpus(db, observation, 'operator')));
        const initial = attempts[0];
        assert(attempts.every(row => row.entryId === initial.entryId));
        assert.equal((await intakeCorpus(db, observation, 'operator')).entryId, initial.entryId);
        let calls = 0;
        const provider = { model: 'test-stub', complete: async () => { calls++; return { candidates: [], note: 'Лемма неизвестна.' }; } };
        await analyzeCorpusBatch(db, [initial._id], 'operator', provider, native);
        await analyzeCorpusBatch(db, [initial._id], 'operator', provider, native);
        assert.equal(calls, 1); assert.equal((await corpusDetail(db, initial._id)).item.state, 'new');
        // Prepared contextual proposals have independent provenance and remain idempotent.
        const proposed = { candidates: [{ lemma: 'гобина', pos: 'noun', grammar: null, definition: 'Изобилие', evidenceWitnessIds: [w.id], uncertainty: 'Род требует проверки.', confidence: 'medium', classification: 'lexical-candidate' }], note: 'Гипотеза.', references: [{ title: 'Источник', url: 'https://example.org/source' }] };
        const prepared = { model: 'context-test', method: 'prepared-assistant-hypotheses' as const, artifactSha256: '1'.repeat(64), complete: async () => proposed };
        const caseBefore = await db.collection<{ _id: string }>('dictionaryEditorialCases').findOne({ _id: initial._id });
        const first = await analyzeCorpusBatch(db, [initial._id], 'operator', prepared, native);
        assert.equal((await analyzeCorpusBatch(db, [initial._id], 'operator', prepared, native))[0].state, 'already-requested');
        const analysis = await db.collection<{ _id: string; generation: { method: string }; reviewStatus: string; output: { candidates: { confidence: string }[] } }>('dictionaryCorpusAnalyses').findOne({ _id: first[0].id });
        assert.equal(analysis!.generation.method, 'prepared-assistant-hypotheses');
        assert.equal(analysis!.reviewStatus, 'proposed');
        assert.equal(analysis!.output.candidates[0].confidence, 'medium');
        assert.equal((await corpusQueue(db))[0].hypothesis!.lemma, 'гобина');
        assert.equal((await analyzeCorpusBatch(db, [initial._id], 'operator', { ...prepared, artifactSha256: '2'.repeat(64) }, native))[0].state, 'complete');
        assert.equal(await db.collection('dictionaryCorpusAnalyses').countDocuments({ caseId: initial._id }), 3);
        assert.deepEqual(await db.collection<{ _id: string }>('dictionaryEditorialCases').findOne({ _id: initial._id }), caseBefore);
        assert.throws(() => validateAnalysis({ ...proposed, candidates: [{ ...proposed.candidates[0], classification: 'auto-accepted' }] }, [w]));
        assert.throws(() => validateAnalysis({ ...proposed, references: [{ title: 'bad', url: 'javascript:alert(1)' }] }, [w]));
        // Compact confirmation performs one atomic, attributed editor decision, with no preliminary draft.
        const quick = await intakeCorpus(db, { ...observation, id: 'a'.repeat(64) }, 'operator');
        const quickAnalysis = (await analyzeCorpusBatch(db, [quick._id], 'operator', prepared, native))[0];
        const confirm = { analysisId: quickAnalysis.id, candidateIndex: 0, dictionaryVersion: 'd'.repeat(64), kind: 'new-lexeme', edits: { headword: 'гобина', pos: 'noun', grammar: null, definition: 'Изобилие' } };
        const attemptsConfirm = await Promise.allSettled(Array.from({ length: 2 }, () => confirmCorpusHypothesis(db, quick._id, 1, 'editor', confirm, native)));
        assert.equal(attemptsConfirm.filter(r => r.status === 'fulfilled').length, 1);
        const quickSaved = (await corpusDetail(db, quick._id)).item;
        assert.equal(quickSaved.state, 'accepted'); assert.equal(quickSaved.revision, 2);
        assert.equal(quickSaved.history.at(-1)!.action, 'confirm'); assert.equal(quickSaved.decision!.actor, 'editor');
        assert.equal(quickSaved.corpusDraft!.definitionStatus, 'confirmed');
        // Exclude this independent test entry from the later publication scenario.
        await db.collection<{ _id: string }>('dictionaryEditorialCases').deleteOne({ _id: quick._id });
        const linked = await intakeCorpus(db, { ...observation, id: '2'.repeat(64) }, 'operator');
        const linkedAnalysis = (await analyzeCorpusBatch(db, [linked._id], 'operator', prepared, native))[0];
        const linkInput = { ...confirm, analysisId: linkedAnalysis.id, kind: 'form', lexemeId: personId, edits: { ...confirm.edits, headword: 'Пинна', definition: null } };
        await assert.rejects(() => confirmCorpusHypothesis(db, linked._id, 1, 'editor', { ...linkInput, lexemeId: undefined }, native));
        await assert.rejects(() => confirmCorpusHypothesis(db, linked._id, 1, 'editor', { ...linkInput, dictionaryVersion: '0'.repeat(64) }, native));
        await assert.rejects(() => confirmCorpusHypothesis(db, linked._id, 1, 'editor', { ...linkInput, analysisId: first[0].id }, native));
        const linkedSaved = await confirmCorpusHypothesis(db, linked._id, 1, 'editor', linkInput, native);
        assert.equal(linkedSaved.corpusDraft!.lexemeId, personId); assert.equal(linkedSaved.corpusDraft!.definitionStatus, 'unknown');
        await db.collection<{ _id: string }>('dictionaryEditorialCases').deleteOne({ _id: linked._id });
        const input = { ...draft(), witnessIds: [w.id] };
        const saved = await updateCorpusCase(db, initial._id, 1, 'editor', 'draft', input, native);
        assert.notEqual(saved!.corpusDraft!.lexemeId, input.lexemeId); // New canonical identity allocated once by the server.
        await assert.rejects(() => updateCorpusCase(db, initial._id, 1, 'other', 'reject', { reason: 'stale' }, native));
        const accepted = await updateCorpusCase(db, initial._id, 2, 'editor', 'accept', { reason: 'Проверено.' }, native);
        assert.equal(accepted!.state, 'accepted');
        const release = await exportCorpusSource(db, 'd'.repeat(64), native);
        assert.equal(release.entries.length, 1); assert.equal(release.entries[0].draft.definition, null);
        assert.equal((await exportCorpusSource(db, 'd'.repeat(64), native, [initial._id])).entries.length, 1);
        await assert.rejects(() => exportCorpusSource(db, 'd'.repeat(64), native, ['DQ-CORPUS-' + '0'.repeat(64)]));
        assert.equal((await intakeCorpus(db, observation, 'again')).revision, 3);
        await storeCorpusWitness(db, observation.id, { ...w, snapshot: '8'.repeat(64), readiness: 'correcting' });
        assert.equal(await db.collection('dictionaryCorpusWitnessVersions').countDocuments({ witnessId: w.id }), 2);
        const w2 = { ...w, nativeRef: { ...w.nativeRef, id: '9'.repeat(24) } }; w2.id = digest(JSON.stringify([w2.nativeRef, w2.bodyRevision, w2.rawRanges]));
        await native.collection('texts').insertOne({ _id: new ObjectId(w2.nativeRef.id), content: raw, language: 'orv', readiness: 'ready' });
        await storeCorpusWitness(db, observation.id, w2);
        await intakeCorpus(db, { ...observation, witnessIds: [w.id, w2.id], snapshot: '8'.repeat(64) }, 'operator');
        assert.equal((await corpusDetail(db, initial._id)).item.observation.witnessIds.length, 2);
        assert.equal((await corpusDetail(db, initial._id)).item.revision, 3); // Evidence append never erases the editorial decision.
        const split = await splitCorpusCase(db, initial._id, [w2.id], 'Другая гипотеза', 'editor');
        assert.notEqual(split.entryId, initial.entryId);
        await mergeCorpusCases(db, initial._id, 3, [split._id], 'Словоформы одного слова.', 'editor');
        assert.equal((await corpusDetail(db, initial._id)).item.state, 'draft');
        assert.equal((await exportCorpusSource(db, 'd'.repeat(64), native)).entries.length, 0);
        await native.collection('texts').updateOne({ _id: new ObjectId(w.nativeRef.id) }, { $set: { content: raw + '!' } });
        await assert.rejects(() => updateCorpusCase(db, initial._id, 4, 'editor', 'accept', { reason: 'Старое чтение.' }, native));
        const staleQuick = await intakeCorpus(db, { ...observation, id: '3'.repeat(64) }, 'operator');
        const staleAnalysis = await db.collection('dictionaryCorpusAnalyses').findOne({ caseId: initial._id, state: 'complete', model: 'context-test' });
        await db.collection<{ _id: string; [key: string]: unknown }>('dictionaryCorpusAnalyses').insertOne({ ...staleAnalysis!, _id: '9'.repeat(64), caseId: staleQuick._id });
        await assert.rejects(() => confirmCorpusHypothesis(db, staleQuick._id, 1, 'editor', { ...confirm, analysisId: '9'.repeat(64) }, native));
        assert.equal((await corpusDetail(db, staleQuick._id)).item.state, 'new');
        // Exact dictionary matching is merely an alternative; a contextual homonym remains in editorial intake.
        const seaRaw = 'И пи́ны морски́я снедь подава́ют', surface = 'пи́ны', ref = { namespace: 'typikon.texts' as const, id: '7'.repeat(24) }, ranges: [number, number][] = [[2, 2 + surface.length]];
        const sea: CorpusWitness = { ...w, nativeRef: ref, language: 'cu_gr', rawRanges: ranges, surface, context: seaRaw, bodyRevision: digest(seaRaw), quoteSha256: digest(surface) };
        sea.id = digest(JSON.stringify([ref, sea.bodyRevision, ranges]));
        await native.collection('texts').insertOne({ _id: new ObjectId(ref.id), content: seaRaw, language: 'cu_gr', readiness: 'ready' });
        await storeCorpusWitness(db, '6'.repeat(64), sea);
        const seaCase = await intakeCorpus(db, { ...observation, id: '6'.repeat(64), surface, language: 'cu_gr', witnessIds: [sea.id] }, 'operator');
        assert.equal(seaCase.state, 'new');
        const seaDraft = await updateCorpusCase(db, seaCase._id, 1, 'editor', 'draft', { ...input, kind: 'homonym', headword: 'пина', witnessIds: [sea.id], identityNote: 'Морской контекст, не личное имя.' }, native);
        assert.notEqual(seaDraft!.corpusDraft!.lexemeId, personId);
        assert.equal(seaDraft!.corpusDraft!.definition, null);
        await updateCorpusCase(db, seaCase._id, 2, 'editor', 'accept', { reason: 'Морской контекст проверен, значение пока не установлено.' }, native);
        const seaRelease = await exportCorpusSource(db, 'd'.repeat(64), native);
        assert.equal(seaRelease.entries.length, 1);
        const { createHash } = await import('node:crypto');
        const before = readFileSync(base), out = join(dir, 'sea-candidate');
        const { checkCorpusWitness } = await import('./corpusLexicon');
        await buildCorpusSource(base, seaRelease, out, createHash('sha256').update(before).digest('hex'), w => checkCorpusWitness(w, native));
        const candidate = new Database(join(out, 'dictionary.sqlite'), { readonly: true }), pub = new DictionaryPublication(candidate);
        const hits = pub.search('пины', 'cu-ru').items;
        assert(hits.some(h => h.id === personId));
        assert(hits.some(h => h.id === seaDraft!.corpusDraft!.lexemeId));
        assert.equal(pub.article(personId)!.name, 'Пинна');
        assert.deepEqual(readFileSync(base), before); candidate.close();
        await assert.rejects(() => mergeCorpusCases(db, initial._id, 4, [seaCase._id], 'Разные языки.', 'editor'));
    } finally {
        if (oldPath === undefined) delete process.env.CS_DICTIONARY_DB; else process.env.CS_DICTIONARY_DB = oldPath;
        await db.dropDatabase(); await native.dropDatabase(); await client.close(); rmSync(dir, { recursive: true, force: true });
    }
});
