import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MongoClient, ObjectId } from 'mongodb';
import { acceptedEditorialChanges, EditorialError, intakeEditorialReport, updateEditorialCase } from './editorial';
import { currentDictionaryVersion, editorialArticleSources, getEditorialSource } from './editorialDraft';

test('editorial draft, reviewed decision, release preview and intake are consistent', {
    skip: !process.env.CS_REPORT_TEST_MONGO || !process.env.CS_DICTIONARY_DB,
}, async () => {
    const client = await new MongoClient(process.env.CS_REPORT_TEST_MONGO!).connect();
    const db = client.db('cs_sp2_editorial_test_' + process.pid);
    const id = new ObjectId();
    const lexemeId = '68399a217310e32be5d783bb';
    const dictionaryVersion = currentDictionaryVersion();
    const options = editorialArticleSources(dictionaryVersion, lexemeId);
    const edition = options.find((r) => r.title.includes('1847'));
    assert.ok(edition);
    const source = getEditorialSource(dictionaryVersion, edition.sourceId);
    const anchor = source.anchors.find((row) => row.number === '6');
    assert.ok(anchor);
    try {
        await db.collection('dictionaryContentReports').insertOne({
            _id: id, reason: 'inaccurate', query: 'земля', comment: 'Тест карточки', lexemeId, createdAt: new Date(),
        });
        const reportId = id.toHexString();
        const initial = await intakeEditorialReport(db, reportId, 'reviewer');
        const input = { kind: 'sense', dictionaryVersion, lexemeId, sourceId: source.id, sourceVersion: source.version,
            anchorId: anchor.id, definition: 'Почва, верхний слой земли.', rationale: 'Сверка смысла в пункте 6.' };
        await assert.rejects(() => updateEditorialCase(db, reportId, initial.revision, 'reviewer', 'draft',
            { ...input, sourceVersion: 'e'.repeat(64) }), (error: unknown) => error instanceof EditorialError && error.code === 'stale_witness');
        const saved = await updateEditorialCase(db, reportId, initial.revision, 'reviewer', 'draft', input);
        assert.equal(saved.draft?.evidence.anchorId, anchor.id);
        assert.ok(saved.draft?.senseId);
        await assert.rejects(() => updateEditorialCase(db, reportId, initial.revision, 'other', 'reject',
            { reason: 'Устаревшая правка.' }), (error: unknown) => error instanceof EditorialError && error.code === 'stale_case');
        const approved = await updateEditorialCase(db, reportId, saved.revision, 'reviewer', 'accept', { reason: 'Свидетельство проверено.' });
        assert.equal(approved.state, 'accepted');
        assert.deepEqual(approved.history.map((row) => row.action), ['intake', 'draft', 'accept']);
        const release = await acceptedEditorialChanges(db, dictionaryVersion);
        assert.equal(release.length, 1);
        assert.equal(release[0].draft.senseId, saved.draft?.senseId);
        assert.ok(!('excerpt' in release[0].draft.evidence));
        assert.equal(release[0].decision.id, approved.decision?.id);
        assert.deepEqual(await intakeEditorialReport(db, reportId, 'second-editor'), approved);
        const attempts = await Promise.allSettled([
            updateEditorialCase(db, reportId, approved.revision, 'reviewer', 'defer', { reason: 'Перепроверка.' }),
            updateEditorialCase(db, reportId, approved.revision, 'other', 'reject', { reason: 'Перепроверка.' }),
        ]);
        assert.equal(attempts.filter((row) => row.status === 'fulfilled').length, 1);
        assert.deepEqual(await acceptedEditorialChanges(db, dictionaryVersion), []);
    } finally {
        await db.dropDatabase();
        await client.close();
    }
});
