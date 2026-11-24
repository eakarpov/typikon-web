import { NextResponse } from 'next/server';
import { isSameOrigin } from '@/lib/csDictionary/requestOrigin';
import clientPromise from '@/lib/mongodb';
import { viewer } from '@/lib/rights-server';
import { DictionaryVersionError } from '@/lib/csDictionary/database';
import { acceptedEditorialChanges, EditorialError, editorialQueue, intakeEditorialReport, updateEditorialCase } from '@/lib/csDictionary/editorial';
import { currentDictionaryVersion, editorialArticleSources, getEditorialSource, possibleLexemes } from '@/lib/csDictionary/editorialDraft';

import { corpusLexemeMatches, confirmCorpusHypothesis, corpusDetail, corpusQueue, mergeCorpusCases, splitCorpusCase, exportCorpusSource, updateCorpusCase } from '@/lib/csDictionary/corpusLexicon';

export const dynamic = 'force-dynamic';
const response = (body: unknown, status = 200) => NextResponse.json(body, {
    status, headers: { 'Cache-Control': 'private, no-store' },
});
const failure = (status: number, code: string, message: string) => response({ error: { code, message } }, status);
const database = async () => (await clientPromise).db('typikon-csl');
function onError(error: unknown) {
    if (error instanceof EditorialError || error instanceof DictionaryVersionError) {
        return failure(error.status, error.code, error.message);
    }
    return failure(503, 'unavailable', 'Словарный кабинет временно недоступен.');
}

export async function GET(request: Request) {
    const query = new URL(request.url).searchParams;
    const view = query.get('view');
    const { userId, caps } = await viewer();
    if (!userId || !caps.has((view === 'release' || view === 'corpus-release') ? 'dictionary.release' : 'dictionary.review')) {
        return failure(userId ? 403 : 401, 'forbidden', 'Нужен доступ к словарному кабинету.');
    }
    try {
        const version = query.get('version') ?? currentDictionaryVersion();
        if (view === 'corpus-release') return response(await exportCorpusSource(await database(), version));
        if (view === 'corpus-case') return response(await corpusDetail(await database(), query.get('id') ?? ''));
        if (view === 'source') return response({ source: getEditorialSource(version, query.get('id') ?? '') });
        if (view === 'article-sources') return response({ sources: editorialArticleSources(version, query.get('id') ?? '') });
        if (view === 'corpus-links') return response({ items: corpusLexemeMatches(version, query.get('q') ?? '') });
        if (view === 'identity') return response({ items: possibleLexemes(version, query.get('q') ?? '') });
        if (view === 'release') return response({
            format: 'cs-editorial-release-plan/1', baseVersion: version,
            changes: await acceptedEditorialChanges(await database(), version),
        });
        const offset = Number(query.get('offset') ?? 0);
        if (!Number.isInteger(offset) || offset < 0 || offset > 1_000_000) {
            return failure(400, 'bad_offset', 'Проверьте номер страницы.');
        }
        if (view === 'corpus') return response({ items: await corpusQueue(await database(), offset), dictionaryVersion: version });
        return response({ items: await editorialQueue(await database(), offset), dictionaryVersion: version });
    } catch (error) { return onError(error); }
}

async function readBody(request: Request) {
    const reader = request.body?.getReader();
    const decoder = new TextDecoder('utf-8', { fatal: true });
    let size = 0, text = '';
    if (reader) try {
        for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            size += value.byteLength;
            if (size > 32_768) {
                await reader.cancel();
                throw new EditorialError(413, 'too_large', 'Черновик слишком длинный.');
            }
            text += decoder.decode(value, { stream: true });
        }
        return JSON.parse(text + decoder.decode()) as unknown;
    } catch (error) {
        if (error instanceof EditorialError) throw error;
        throw new EditorialError(400, 'bad_request', 'Не удалось прочитать запрос.');
    } finally { reader.releaseLock(); }
}

export async function POST(request: Request) {
    const { userId, caps } = await viewer();
    if (!userId || !caps.has('dictionary.review')) {
        return failure(userId ? 403 : 401, 'forbidden', 'Нужен доступ редактора словаря.');
    }
    if (!isSameOrigin(request)) {
        return failure(403, 'invalid_origin', 'Откройте редакторский кабинет на сайте.');
    }
    if (request.headers.get('content-type')?.split(';')[0].trim() !== 'application/json') {
        return failure(415, 'unsupported_media_type', 'Ожидается запрос JSON.');
    }
    try {
        const value = await readBody(request);
        if (!value || typeof value !== 'object' || Array.isArray(value)) {
            return failure(400, 'bad_case', 'Проверьте данные дела.');
        }
        const { reportId, action = 'intake', revision, caseId, ...data } = value as Record<string, unknown>;
        if (typeof action === 'string' && action.startsWith('corpus-')) {
            const operation = action.slice(7);
            if (operation === 'split' && typeof caseId === 'string' && Array.isArray(data.witnessIds) && typeof data.label === 'string') return response({ item: await splitCorpusCase(await database(), caseId, data.witnessIds as string[], data.label, userId) });
            if (operation === 'merge' && typeof caseId === 'string' && typeof revision === 'number' && Array.isArray(data.sourceIds) && typeof data.reason === 'string') return response({ item: await mergeCorpusCases(await database(), caseId, revision, data.sourceIds as string[], data.reason, userId) });
            if (operation === 'confirm' && typeof caseId === 'string' && typeof revision === 'number') return response({ item: await confirmCorpusHypothesis(await database(), caseId, revision, userId, data) });
            if (typeof caseId !== 'string' || typeof revision !== 'number' || !['draft', 'accept', 'defer', 'reject'].includes(operation)) return failure(400, 'bad_case', 'Проверьте действие и ревизию.');
            return response({ item: await updateCorpusCase(await database(), caseId, revision, userId, operation as 'draft' | 'accept' | 'defer' | 'reject', data) });
        }
        if (typeof reportId !== 'string') return failure(400, 'bad_report', 'Проверьте ID заявки.');
        if (action === 'intake') return response({ item: await intakeEditorialReport(await database(), reportId, userId) });
        if ((action !== 'draft' && action !== 'accept' && action !== 'reject' && action !== 'defer') ||
            typeof revision !== 'number') return failure(400, 'bad_case', 'Проверьте действие и ревизию.');
        return response({ item: await updateEditorialCase(await database(), reportId, revision, userId, action, data) });
    } catch (error) { return onError(error); }
}
