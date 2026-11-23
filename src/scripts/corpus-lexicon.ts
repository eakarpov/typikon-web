/** Operator CLI: no action writes remotely unless --apply is present. Never activates a publication. */
import { parseArgs } from 'node:util';
import { fileSha256 } from '../lib/reader/native';
import { dirname, join } from 'node:path';
import { createReadStream, readFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { MongoClient } from 'mongodb';
import { analyzeCorpusBatch, ensureCorpusIndexes, checkCorpusWitness, intakeCorpus, storeCorpusWitness, exportCorpusSource } from '../lib/csDictionary/corpusLexicon';
import { buildCorpusSource } from '../lib/csDictionary/corpusSource';
import { currentDictionaryVersion } from '../lib/csDictionary/editorialDraft';
async function main() {
    const { values: v } = parseArgs({ options: {
        action: { type: 'string' }, input: { type: 'string' }, actor: { type: 'string' }, database: { type: 'string', default: 'typikon-csl' },
        selection: { type: 'string' }, apply: { type: 'boolean', default: false }, out: { type: 'string' }, base: { type: 'string' }, 'base-sha256': { type: 'string' },
    } });
    if (!['import', 'analyze', 'export', 'build'].includes(v.action ?? '')) throw Error('Choose --action import|analyze|export|build');
    if (!v.apply) { console.log(JSON.stringify({ action: v.action, writes: false, externalRequests: 0, message: 'Use --apply after inspecting the input. analyze accepts only a pilot manifest (max 200 IDs).' })); return; }
    const actor = v.actor?.trim() ?? '';
    if (v.action !== 'build' && !actor) throw Error('--actor is required');
    const uri = process.env.MONGODB_URI; if (!uri) throw Error('MONGODB_URI is required');
    if (!/^typikon-csl$|^cs_corpus_[a-z0-9_]+$/.test(v.database!)) throw Error('Use typikon-csl or an isolated cs_corpus_* database');
    const client = new MongoClient(uri);
    try {
        await client.connect(); const db = client.db(v.database);
        const native = client.db('typikon'), sidecarName = process.env.CS_READER_REGISTRY_DB;
        if (sidecarName && !/^typikon_reader_[a-z0-9_]+$/.test(sidecarName)) throw Error('Invalid reader registry name');
        const registry = sidecarName ? new Proxy(native, { get(target, key) {
            if (key === 'collection') return (name: string) => (name.startsWith('reader') ? client.db(sidecarName) : native).collection(name);
            const value = Reflect.get(target, key); return typeof value === 'function' ? value.bind(target) : value;
        } }) : native;
        if (v.action === 'build') {
            if (!v.base || !v.input || !v.out || !v['base-sha256']) throw Error('build requires --base --base-sha256 --input --out');
            console.log(JSON.stringify(await buildCorpusSource(v.base, JSON.parse(readFileSync(v.input, 'utf8')), v.out, v['base-sha256'], w => checkCorpusWitness(w, registry)))); return;
        }
        if (v.action === 'import') {
            if (!v.input) throw Error('--input intake.jsonl is required');
            const manifest = JSON.parse(readFileSync(join(dirname(v.input), 'manifest.json'), 'utf8'));
            if (manifest.format !== 'cs-corpus-intake/1' || manifest.intakeSha256 !== fileSha256(v.input)) throw Error('Incomplete or changed intake package');
            await ensureCorpusIndexes(db);
            let witnesses = 0, observations = 0;
            for await (const line of createInterface({ input: createReadStream(v.input), crlfDelay: Infinity })) {
                const r = JSON.parse(line);
                if (r.kind === 'witness') { await storeCorpusWitness(db, r.observationId, r.witness); witnesses++; }
                else if (r.kind === 'observation') { await intakeCorpus(db, r.observation, actor); observations++; }
                else throw Error('Unknown intake record');
            }
            console.log(JSON.stringify({ witnesses, observations, accepted: 0 }));
        } else if (v.action === 'export') {
            if (!v.out) throw Error('--out is required');
            const { writeFileSync } = await import('node:fs');
            const release = await exportCorpusSource(db, currentDictionaryVersion(), registry, v.selection ? JSON.parse(readFileSync(v.selection, 'utf8')) : undefined);
            writeFileSync(v.out, JSON.stringify(release, null, 2) + '\n', { flag: 'wx' });
            console.log(JSON.stringify({ entries: release.entries.length, sourceVersion: release.version, activated: false }));
        } else {
            if (!v.input) throw Error('--input pilot manifest is required');
            const manifest = JSON.parse(readFileSync(v.input, 'utf8'));
            const ids = manifest.pilot?.observationIds;
            if (!Array.isArray(ids) || !ids.length || ids.length > 200 || !ids.every(id => /^[a-f0-9]{64}$/.test(id))) throw Error('Expected an explicit pilot of 1–200 observation IDs');
            const endpoint = process.env.CS_CORPUS_LLM_URL, model = process.env.CS_CORPUS_LLM_MODEL, key = process.env.CS_CORPUS_LLM_KEY;
            if (!endpoint || !model || !key || new URL(endpoint).protocol !== 'https:') throw Error('Configure HTTPS CS_CORPUS_LLM_URL, CS_CORPUS_LLM_MODEL, CS_CORPUS_LLM_KEY');
            const result = await analyzeCorpusBatch(db, ids.map(id => 'DQ-CORPUS-' + id), actor, {
                model, complete: async prompt => {
                    const r = await fetch(endpoint, { method: 'POST', signal: AbortSignal.timeout(60_000), headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
                        body: JSON.stringify({ model, messages: [{ role: 'user', content: prompt }], response_format: { type: 'json_object' }, max_tokens: 1800 }) });
                    if (!r.ok) throw Error('LLM provider failed with status ' + r.status);
                    const raw = await r.text(); if (raw.length > 100_000) throw Error('Oversized LLM response');
                    const result = JSON.parse(raw); return JSON.parse(result.choices?.[0]?.message?.content ?? 'null');
                },
            }, registry); console.log(JSON.stringify(result));
        }
    } finally { await client.close(); }
}
main().catch(e => { console.error(e instanceof Error ? e.message : 'Corpus command failed'); process.exitCode = 1; });
