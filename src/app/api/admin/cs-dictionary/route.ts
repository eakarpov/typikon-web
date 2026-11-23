import { NextResponse } from 'next/server';
import clientPromise from '@/lib/mongodb';
import { viewer } from '@/lib/rights-server';
import { DictionaryVersionError } from '@/lib/csDictionary/database';
import { acceptedEditorialChanges, EditorialError, editorialQueue, intakeEditorialReport, updateEditorialCase } from '@/lib/csDictionary/editorial';
import { currentDictionaryVersion, editorialArticleSources, getEditorialSource, possibleLexemes } from '@/lib/csDictionary/editorialDraft';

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
    if (!userId || !caps.has(view === 'release' ? 'dictionary.release' : 'dictionary.review')) {
        return failure(userId ? 403 : 401, 'forbidden', 'Нужен доступ к словарному кабинету.');
    }
    try {
        const version = query.get('version') ?? currentDictionaryVersion();
        if (view === 'source') return response({ source: getEditorialSource(version, query.get('id') ?? '') });
        if (view === 'article-sources') return response({ sources: editorialArticleSources(version, query.get('id') ?? '') });
        if (view === 'identity') return response({ items: possibleLexemes(version, query.get('q') ?? '') });
        if (view === 'release') return response({
            format: 'cs-editorial-release-plan/1', baseVersion: version,
            changes: await acceptedEditorialChanges(await database(), version),
        });
        const offset = Number(query.get('offset') ?? 0);
        if (!Number.isInteger(offset) || offset < 0 || offset > 10_000) {
            return failure(400, 'bad_offset', 'Проверьте номер страницы.');
        }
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
    if (request.headers.get('origin') !== new URL(request.url).origin) {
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
        const { reportId, action = 'intake', revision, ...data } = value as Record<string, unknown>;
        if (typeof reportId !== 'string') return failure(400, 'bad_report', 'Проверьте ID заявки.');
        if (action === 'intake') return response({ item: await intakeEditorialReport(await database(), reportId, userId) });
        if ((action !== 'draft' && action !== 'accept' && action !== 'reject' && action !== 'defer') ||
            typeof revision !== 'number') return failure(400, 'bad_case', 'Проверьте действие и ревизию.');
        return response({ item: await updateEditorialCase(await database(), reportId, revision, userId, action, data) });
    } catch (error) { return onError(error); }
}
