import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MongoClient, type Collection } from 'mongodb';
import { acceptReport, parseReport, ReportError, type ReportDocument } from './reports';
import { csReport } from './http';
import { editorialQueue, intakeEditorialReport, type EditorialCase } from './editorial';
import { capsOf } from '@/lib/rights';

const first = 'd42895c5-7397-4bf8-a7ef-ef39f3024681';
const missing = { requestId: first, reason: 'missing', query: 'субота', direction: 'cu-ru' };
const body = (input: unknown, schema: string) => new Request('https://example.test/reports?schema=' + schema, {
    method: 'POST', body: JSON.stringify(input),
});

test('schema=2 validates literal query, limits, context and exact typed IDs', () => {
    assert.equal(parseReport({ ...missing, query: ' субота ' }).query, ' субота ');
    assert.equal(parseReport(missing).comment, '');
    const withTarget = parseReport({
        ...missing, context: { quote: 'слово', target: { kind: 'text', id: 'chapter-1', statia: 1 } },
    });
    assert.equal(withTarget.context?.target?.statia, 1);
    for (const bad of [
        { ...missing, requestId: 'duplicate' },
        { ...missing, query: ' ' },
        { ...missing, reason: 'morphology', comment: 'х' },
        { ...missing, lexemeId: {} },
        { ...missing, query: '\ud800' },
        { ...missing, ip: '127.0.0.1' },
        { ...missing, context: { target: { kind: 'url', id: 'external' } } },
    ]) assert.throws(() => parseReport(bad), (e: unknown) => e instanceof ReportError && e.status === 400);
});

test('schema negotiation and invalid reports return the HTTP contract without accessing Mongo', async () => {
    const invalid = await csReport(body({ ...missing, query: '' }, '2'));
    assert.equal(invalid.status, 400);
    assert.equal((await invalid.json()).error.code, 'bad_request');
    const wrongSchema = await csReport(body(missing, '3'));
    assert.equal(wrongSchema.status, 400);
    assert.equal((await wrongSchema.json()).error.code, 'unsupported_schema');
    const oversized = await csReport(body({ ...missing, comment: 'я'.repeat(5000) }, '2'));
    assert.equal(oversized.status, 413);
});

test('concurrent retry in Mongo has one receipt, preserves the original and conflicts on changed content', {
    skip: !process.env.CS_REPORT_TEST_MONGO,
}, async () => {
    const mongo = await new MongoClient(process.env.CS_REPORT_TEST_MONGO!).connect();
    const database = mongo.db('cs_sp2_report_test_' + process.pid);
    try {
        const rows: Collection<ReportDocument> = database.collection('dictionaryContentReports');
        const input = parseReport(missing);
        const receipts = await Promise.all(Array.from({ length: 8 }, () => acceptReport(rows, input)));
        assert.equal(await rows.countDocuments(), 1);
        assert.equal(new Set(receipts.map((receipt) => receipt.reportId)).size, 1);
        assert.equal(receipts[0].schemaVersion, 2);
        await assert.rejects(() => acceptReport(rows, parseReport({ ...missing, query: 'иной запрос' })),
            (e: unknown) => e instanceof ReportError && e.code === 'idempotency_conflict');
        assert.equal((await rows.findOne())?.query, 'субота');
        const different = await acceptReport(rows, parseReport({ ...missing, requestId: 'dd279167-eb34-49fb-819a-049d3ea6bc40' }));
        assert.notEqual(different.reportId, receipts[0].reportId);
        assert.equal(await rows.countDocuments(), 2);
        const reportId = receipts[0].reportId;
        const cases = await Promise.all(Array.from({ length: 8 }, () =>
            intakeEditorialReport(database, reportId, 'fixture-editor')));
        assert.equal(new Set(cases.map((item) => item._id)).size, 1);
        assert.equal(cases[0].observation.schemaVersion, 2);
        assert.equal(cases[0].observation.direction, 'cu-ru');
        assert.equal(cases[0].history.length, 1);
        await database.collection<EditorialCase>('dictionaryEditorialCases')
            .updateOne({ _id: cases[0]._id }, { $set: { state: 'accepted', revision: 2 } });
        const imported = await intakeEditorialReport(database, reportId, 'other-editor');
        assert.equal(imported.revision, 2);
        assert.equal(imported.state, 'accepted');
        assert.equal((await editorialQueue(database)).find((row) => row.reportId === reportId)?.state, 'accepted');
    } finally {
        await database.dropDatabase();
        await mongo.close();
    }
});

test('dictionary editor and dictionary publisher have separate capabilities', () => {
    const editor = capsOf({ roles: ['dictionary-editor'] });
    const publisher = capsOf({ roles: ['dictionary-publisher'] });
    assert.ok(editor.has('dictionary.review'));
    assert.ok(!editor.has('dictionary.release'));
    assert.ok(publisher.has('dictionary.release'));
    assert.ok(!publisher.has('dictionary.review'));
    assert.ok(!capsOf({ roles: ['parish-moderator'] }).has('dictionary.review'));
});
