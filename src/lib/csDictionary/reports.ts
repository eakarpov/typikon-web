import { createHash } from 'node:crypto';
import { MongoServerError, ObjectId, type Collection } from 'mongodb';
import type { Target } from '@/lib/study/core';

const reasons = ['missing', 'inaccurate', 'morphology', 'source', 'other'] as const;
type Reason = typeof reasons[number];
type Direction = 'cu-ru' | 'ru-cu';
type ReportContext = { quote?: string; target?: Target };
type ReportPayload = {
    requestId: string; reason: Reason; comment: string; query?: string;
    direction?: Direction; lexemeId?: string; sourceId?: string;
    dictionaryVersion?: string; sourceVersion?: string; context?: ReportContext;
};
export type ReportDocument = Omit<ReportPayload, 'query' | 'lexemeId'> & {
    _id: ObjectId; schemaVersion: 2; payloadSha256: string;
    query: string | null; lexemeId: string | null; status: 'new'; createdAt: Date;
};

export class ReportError extends Error {
    constructor(readonly status: number, readonly code: string, message: string) { super(message); }
}
function invalid(): never {
    throw new ReportError(400, 'bad_request', 'Проверьте поля сообщения.');
}
function object(value: unknown, keys: string[]): Record<string, unknown> {
    if (!value || typeof value !== 'object' || Array.isArray(value) ||
        Object.keys(value).some((key) => !keys.includes(key))) invalid();
    return value as Record<string, unknown>;
}
function string(value: unknown, max: number, optional = true): string | undefined {
    if (value === undefined && optional) return;
    if (typeof value !== 'string' || [...value].length > max || value.includes('\0') ||
        /[\uD800-\uDFFF]/u.test(value)) invalid();
    return value;
}
function identifier(value: unknown, expression: RegExp, optional = true): string | undefined {
    if (value === undefined && optional) return;
    if (typeof value !== 'string' || !expression.test(value)) invalid();
    return value;
}
const hex24 = /^[a-f0-9]{24}$/;
const hex64 = /^[a-f0-9]{64}$/;
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;

function context(value: unknown): ReportContext | undefined {
    if (value === undefined) return;
    const input = object(value, ['quote', 'target']);
    const quote = string(input.quote, 1000);
    if (input.target === undefined) return quote === undefined ? undefined : { quote };
    const textFields = ['edition', 'blockId', 'endBlockId', 'quote', 'prefix', 'suffix', 'sourceHash'] as const;
    const numberFields = ['chapter', 'verseFrom', 'verseTo', 'occurrence', 'statia'] as const;
    const raw = object(input.target, ['id', 'kind', ...textFields, ...numberFields]);
    if (raw.kind !== 'text' && raw.kind !== 'bible' && raw.kind !== 'chant') invalid();
    const id = string(raw.id, 160, false);
    if (!id?.trim()) invalid();
    const target: Target = { kind: raw.kind, id };
    for (const key of textFields) {
        const item = string(raw[key], key === 'quote' ? 1000 : 160);
        if (item !== undefined) target[key] = item;
    }
    for (const key of numberFields) {
        const item = raw[key];
        if (item === undefined) continue;
        if (typeof item !== 'number' || !Number.isSafeInteger(item) ||
            item < (key === 'occurrence' ? 0 : 1) || item > 100000) invalid();
        target[key] = item;
    }
    if (target.verseFrom !== undefined && target.verseTo !== undefined && target.verseTo < target.verseFrom) invalid();
    return { quote, target };
}

export function parseReport(value: unknown): ReportPayload {
    const j = object(value, ['requestId', 'reason', 'comment', 'query', 'direction', 'lexemeId',
        'sourceId', 'dictionaryVersion', 'sourceVersion', 'context']);
    const requestId = identifier(j.requestId, uuid, false)!;
    if (!reasons.includes(j.reason as Reason)) invalid();
    const reason = j.reason as Reason;
    const query = string(j.query, 120);
    const comment = string(j.comment, 2000)?.trim() ?? '';
    if (reason === 'missing' ? !query?.trim() : [...comment].length < 3) invalid();
    if (j.direction !== undefined && j.direction !== 'cu-ru' && j.direction !== 'ru-cu') invalid();
    return {
        requestId: requestId.toLowerCase(), reason, comment, query, direction: j.direction as Direction | undefined,
        lexemeId: identifier(j.lexemeId, hex24), sourceId: identifier(j.sourceId, hex64),
        dictionaryVersion: identifier(j.dictionaryVersion, hex64), sourceVersion: identifier(j.sourceVersion, hex64),
        context: context(j.context),
    };
}
function hash(value: string): string {
    return createHash('sha256').update(value).digest('hex');
}

export async function acceptReport(
    collection: Pick<Collection<ReportDocument>, 'findOne' | 'findOneAndUpdate'>,
    payload: ReportPayload,
) {
    // A random client UUID maps to the existing Mongo _id uniqueness guarantee.
    // Keeping the full UUID in the stored row also detects an ObjectId collision.
    const id = new ObjectId(hash('cs-report-v2:' + payload.requestId).slice(0, 24));
    const payloadSha256 = hash(JSON.stringify(payload));
    const document: ReportDocument = {
        ...payload, _id: id, payloadSha256, schemaVersion: 2,
        query: payload.query ?? null, lexemeId: payload.lexemeId ?? null,
        status: 'new', createdAt: new Date(),
    };
    let stored;
    try {
        stored = await collection.findOneAndUpdate({ _id: id }, { $setOnInsert: document },
            { upsert: true, returnDocument: 'after' });
    } catch (error) {
        if (!(error instanceof MongoServerError) || error.code !== 11000) throw error;
        stored = await collection.findOne({ _id: id });
    }
    if (!stored) throw Error('Report receipt was not returned');
    if (stored.requestId !== payload.requestId || stored.payloadSha256 !== payloadSha256) {
        throw new ReportError(409, 'idempotency_conflict', 'Этот запрос уже использован для другого сообщения.');
    }
    return { schemaVersion: 2, accepted: true, reportId: id.toHexString() };
}
