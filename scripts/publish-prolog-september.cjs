#!/usr/bin/env node
// Scoped, guarded publication of the thirty September readings. No collection drops.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { createRequire } = require('node:module');
const args = process.argv.slice(2);
const opt = (key, fallback) => args.includes(key) ? args[args.indexOf(key) + 1] : fallback;
const root = path.resolve(opt('--project-root', process.cwd()));
const requireProject = createRequire(path.join(root, 'package.json'));
process.env.TSX_TSCONFIG_PATH = path.join(root, 'tsconfig.json');
requireProject('tsx/cjs');
const { MongoClient, ObjectId, BSON } = requireProject('mongodb');
const { buildSearchFields } = requireProject(path.join(root, 'src/lib/search.ts'));
const mode = opt('--mode', 'check');
const payloadPath = path.resolve(opt('--payload', path.join(root, 'data/library/prolog-september-2026-12-14.json')));
const envPath = path.resolve(root, opt('--env', '.env.development'));
const hash = value => crypto.createHash('sha256').update(value).digest('hex');
const assert = (test, message) => { if (!test) throw new Error(message); };
const wire = value => BSON.EJSON.stringify(value, { relaxed: false });
async function main() {
    assert(['check', 'apply', 'verify'].includes(mode), 'Unknown mode');
    const uriLine = fs.readFileSync(envPath, 'utf8').split(/\r?\n/).find(line => /^MONGODB_URI\s*=/.test(line));
    assert(uriLine, 'MONGODB_URI missing');
    let uri = uriLine.slice(uriLine.indexOf('=') + 1).trim();
    if (uri.startsWith('\"')) uri = JSON.parse(uri);
    else if (uri.startsWith("'") && uri.endsWith("'")) uri = uri.slice(1, -1);
    assert(!uri.includes('${'), 'Interpolated MongoDB URI is not supported');
    const source = JSON.parse(fs.readFileSync(payloadPath, 'utf8'));
    assert(source.days.length === 30 && source.days.every((d, i) => d.day === i + 1), 'Expected 30 ordered days');
    assert(source.days.reduce((n, d) => n + d.footnotes.length, 0) === 142, 'Expected 142 footnotes');
    for (const d of source.days) {
        assert(hash(d.content) === d.contentSha256, `Payload hash: ${d.day}`);
        const refs = [...d.content.matchAll(/\{(\d+)\}/g)].map(m => +m[1]);
        assert(refs.length === d.footnotes.length && refs.every((n, i) => n === i + 1), `Note map: ${d.day}`);
    }
    const client = new MongoClient(uri, { serverSelectionTimeoutMS: 10000 });
    await client.connect();
    try {
        const db = client.db('typikon'), books = db.collection('books'), texts = db.collection('texts');
        const bookId = new ObjectId(source.bookId);
        const book = await books.findOne({ _id: bookId });
        assert(book?.alias === source.bookAlias, 'Book identity mismatch');
        const existing = await texts.find({ bookId }).toArray();
        const byDay = new Map(existing.map(t => [t.bookIndex, t]));
        assert(byDay.size === existing.length && existing.every(t => Number.isInteger(t.bookIndex) && t.bookIndex >= 1 && t.bookIndex <= 30), 'Unexpected book members');
        assert((book.texts ?? []).length === existing.length && existing.every(t => book.texts.some(id => String(id) === String(t._id))), 'Book list and text collection disagree');
        const planned = source.days.map(d => {
            const before = byDay.get(d.day);
            const _id = before?._id ?? new ObjectId(hash('typikon:prolog-cs:september:' + d.day).slice(0, 24));
            const alias = before?.alias || `prolog-cs-${String(d.day).padStart(2, '0')}-09`;
            const fields = {
                name: d.name, description: '', start: '', fileId: null, link: [], ruLink: [], bookId,
                content: d.content, poems: '', footnotes: d.footnotes, author: '', translator: '',
                // Texts inherit cu from the book: MongoDB's text-index language override rejects cu.
                bookIndex: d.day, csSource: true, public: true, readiness: 'ready',
                type: 'Synaxarion', newUi: false, initialPriestExclamation: null, startPhrase: null,
                saintId: '', dneslovId: '', dneslovEventId: '', dneslovType: null,
                images: [], info: '', adminInfo: '', quotes: [], mentionIds: [], mentions: [], mentionSaintIds: [],
                alias, aliases: [...new Set([...(before?.aliases ?? []), alias])],
                importedFrom: { source: source.sourceDocx, sourceSha256: source.sourceDocxSha256,
                    day: d.day, month: 9, editionDate: source.editionDate, contentSha256: d.contentSha256 },
                ...buildSearchFields({ name: d.name, content: d.content }),
            };
            return { before, _id, fields };
        });
        for (const p of planned) {
            const collision = await texts.findOne({ _id: { $ne: p._id }, $or: [{ alias: p.fields.alias }, { aliases: p.fields.alias }] }, { projection: { _id: 1 } });
            assert(!collision, `Alias collision: ${p.fields.alias}`);
            if (!p.before) assert(!await texts.findOne({ _id: p._id }), `ID collision: ${p._id}`);
        }
        const bookFields = {
            name: source.bookName, texts: planned.map(p => p._id), language: 'cu', category: 'hagiographic', public: true,
            description: 'Сентябрьская часть Пролога в церковнославянской графике синодального типа, с сохранением старой лексики и форм слов. Тексты и стихи сверены со славянскими и греческими источниками; пояснения и разночтения приведены в сносках.',
            importedFrom: { source: source.sourceDocx, sourceSha256: source.sourceDocxSha256, editionDate: source.editionDate },
        };
        if (mode === 'check') {
            console.log(JSON.stringify({ mode, bookId: source.bookId, oldName: book.name, newName: source.bookName,
                existingDays: existing.length, replacements: planned.filter(p => p.before).length,
                additions: planned.filter(p => !p.before).length, days: 30, footnotes: 142,
                sourceSha256: source.sourceDocxSha256 }, null, 2));
            return;
        }
        if (mode === 'apply') {
            const backupDir = opt('--backup-dir');
            assert(backupDir, '--backup-dir required for apply');
            fs.mkdirSync(backupDir, { recursive: true, mode: 0o700 });
            fs.writeFileSync(path.join(backupDir, 'before.ejson'), wire({ book, texts: existing }), { mode: 0o600, flag: 'wx' });
            const applied = [];
            try {
                for (const p of planned) {
                    const now = new Date();
                    if (p.before) {
                        const guard = { _id: p._id, bookId, content: p.before.content };
                        guard.updatedAt = Object.hasOwn(p.before, 'updatedAt') ? p.before.updatedAt : { $exists: false };
                        const result = await texts.updateOne(guard, { $set: { ...p.fields, updatedAt: now } });
                        assert(result.matchedCount === 1, `Concurrent edit: ${p.fields.name}`);
                    } else await texts.insertOne({ _id: p._id, ...p.fields, createdAt: now, updatedAt: now });
                    applied.push(p);
                }
                const guard = { _id: bookId, name: book.name, texts: book.texts };
                guard.updatedAt = Object.hasOwn(book, 'updatedAt') ? book.updatedAt : { $exists: false };
                assert((await books.updateOne(guard, { $set: { ...bookFields, updatedAt: new Date() } })).matchedCount === 1, 'Concurrent book edit');
            } catch (error) {
                for (const p of applied.reverse()) {
                    const guard = { _id: p._id, 'importedFrom.sourceSha256': source.sourceDocxSha256, content: p.fields.content };
                    if (p.before) await texts.replaceOne(guard, p.before); else await texts.deleteOne(guard);
                }
                throw error;
            }
        }
        const actualBook = await books.findOne({ _id: bookId });
        const actual = await texts.find({ bookId }).sort({ bookIndex: 1 }).toArray();
        assert(actual.length === 30 && actualBook.name === source.bookName && actualBook.texts.length === 30, 'Book verification failed');
        for (let i = 0; i < actual.length; i++) {
            const p = planned[i], t = actual[i];
            assert(String(t._id) === String(actualBook.texts[i]), `Book order: ${i + 1}`);
            for (const [k, v] of Object.entries(p.fields)) assert(wire(t[k]) === wire(v), `Field mismatch ${i + 1}: ${k}`);
        }
        const result = { mode, bookId: source.bookId, name: actualBook.name, sourceSha256: source.sourceDocxSha256,
            dayCount: actual.length, footnotes: actual.reduce((n, t) => n + t.footnotes.length, 0),
            texts: actual.map(t => ({ id: String(t._id), alias: t.alias, day: t.bookIndex, csSource: t.csSource,
                contentSha256: hash(t.content), notesSha256: hash(JSON.stringify(t.footnotes)), footnotes: t.footnotes.length })) };
        const report = opt('--report'); if (report) fs.writeFileSync(report, JSON.stringify(result, null, 2));
        console.log(JSON.stringify({ mode, bookId: source.bookId, dayCount: result.dayCount, footnotes: result.footnotes, verified: true }));
    } finally { await client.close(); }
}
main().catch(e => { console.error(e.message); process.exitCode = 1; });
