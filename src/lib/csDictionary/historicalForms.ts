import Database from 'better-sqlite3';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { civilKey } from '@/lib/cslav/core';
import { type DictionaryPublication, readableAnalysis } from './database';
import { DictionaryProfileError } from './profile';

function withHistory<T>(publication: DictionaryPublication, fallback: T, read: (db: Database.Database, version: string) => T): T {
    const directory = process.env.CS_HISTORICAL_DB_DIRECTORY;
    if (!directory || !/^[a-f0-9]{64}$/u.test(publication.version)) return fallback;
    const filename = join(directory, `historical-${publication.version}.sqlite`);
    if (!existsSync(filename)) return fallback;
    const db = new Database(filename, { readonly: true, fileMustExist: true });
    try {
        const get = db.prepare('SELECT value FROM metadata WHERE key=?').pluck();
        const version = get.get('historyVersion');
        if (get.get('dictionaryVersion') !== publication.version ||
            typeof version !== 'string' || !/^[a-f0-9]{64}$/u.test(version)) return fallback;
        return read(db, version);
    } finally {
        db.close();
    }
}

export function hasHistoricalForms(publication: DictionaryPublication): boolean {
    return withHistory(publication, false, () => true);
}

export function historicalArticle(publication: DictionaryPublication, lexemeId: string): unknown[] {
    return withHistory(publication, [], db => {
        const rows = db.prepare(`
            SELECT payload FROM historicalForms WHERE lexemeId=?
            ORDER BY status, id
        `).all(lexemeId) as { payload: string }[];
        return rows.map(({ payload }) => {
            const form = JSON.parse(payload);
            return {...form, grammar: readableAnalysis(form.grammar)};
        });
    });
}

const literalKey = (s: string) => s.normalize('NFC').replace(/\p{M}/gu, '').toLowerCase();
type HistoricalHit = {
    id: string; name: string; pos: string; matched: string; exactKey: string;
    searchKey: string; status: 'attested' | 'hypothesis'; historyId: string;
    grammar: string; frequency: number; editionLabel: string | null;
};

export function searchHistoricalForms(
    publication: DictionaryPublication, url: URL, query: string, limit: number,
) {
    const result = withHistory(publication, null, (db, historyVersion) =>
        search(publication.version, historyVersion, db, url, query, limit));
    if (result === null) {
        throw new DictionaryProfileError(400, 'unsupported_izvod', 'Для этой версии старомосковский поиск недоступен.');
    }
    return result;
}

function search(version: string, historyVersion: string, db: Database.Database, url: URL, query: string, limit: number) {
    const key = civilKey(query), literal = literalKey(query), upper = key + '\uffff';
    if (!key || /\s/u.test(key)) throw new DictionaryProfileError(400, 'bad_request', 'Введите одну словоформу.');
    const scope = [version, historyVersion, 'old-moscow', 'search-1', key, literal, limit];
    const cursor = url.searchParams.get('cursor');
    let offset = 0;
    if (cursor !== null) {
        try {
            if (!url.searchParams.has('version') || cursor.length > 4096 || !/^[\w-]+$/u.test(cursor)) throw Error();
            const [previous, position] = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
            if (JSON.stringify(previous) !== JSON.stringify(scope) || !Number.isSafeInteger(position) || position < 1) throw Error();
            offset = position;
        } catch {
            throw new DictionaryProfileError(400, 'bad_cursor', 'Курсор относится к другой выдаче.');
        }
    }

    const rows = db.prepare(`
        WITH candidates AS (
            SELECT h.lexemeId id, h.name, h.pos, h.id historyId, h.searchKey, h.status, h.frequency,
                   json_extract(h.payload,'$.surface') matched, h.surface exactKey,
                   json_extract(h.payload,'$.grammar') grammar,
                   json_extract(h.payload,'$.evidence.editionLabel') editionLabel,
                   row_number() OVER (PARTITION BY h.lexemeId,h.status ORDER BY
                        (h.surface=@literal) DESC,(h.searchKey=@key) DESC,h.frequency DESC,h.id) choice
            FROM historicalForms h
            WHERE coalesce(json_extract(h.payload,'$.izvod'),'old-moscow')='old-moscow'
            AND (h.status='attested' OR NOT EXISTS (
                SELECT 1 FROM historicalForms verified WHERE verified.status='attested'
                AND coalesce(json_extract(verified.payload,'$.izvod'),'old-moscow')='old-moscow'
                AND verified.lexemeId=h.lexemeId AND verified.searchKey=h.searchKey
            )) AND (h.searchKey=@key OR (h.status='attested' AND @prefix AND h.searchKey>=@key AND h.searchKey<@upper))
        )
        SELECT * FROM candidates WHERE choice=1
        ORDER BY status,(exactKey=@literal) DESC,(searchKey=@key) DESC,frequency DESC,name,id
        LIMIT @pageSize OFFSET @offset
    `).all({key, literal, upper, prefix:Number([...key].length>1), pageSize:limit+1, offset}) as HistoricalHit[];

    const items = rows.slice(0,limit).map(r=>({
        id:r.id, name:r.name, pos:r.pos, matched:r.matched,
        exact:r.searchKey===key, grammar:readableAnalysis(r.grammar),
        match:r.status==='attested'?'historical-attested':'historical-hypothesis', historyId:r.historyId,
        ...(r.editionLabel && {editionLabel:r.editionLabel}),
    }));
    return {
        version,dictionaryVersion:version,historyVersion,schemaVersion:2,
        query,direction:'cu-ru',izvod:'old-moscow',items,
        nextCursor:rows.length>limit?Buffer.from(JSON.stringify([scope,offset+limit])).toString('base64url'):null,
    };
}
