import type { DictionaryPublication } from './database';
import { civilKey } from '@/lib/cslav/core';
import { russianKey } from './dsl';
import type { Direction, SearchItem } from './types';
import { DictionaryProfileError } from './profile';

export const sensesProfile = 'senses-v1';
const senseIdentity = /^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;

export function usesSenses(url: URL, schema: 1 | 2): boolean {
    const values = url.searchParams.getAll('profile');
    if (!values.length) return false;
    if (schema !== 2 || values.length !== 1 || values[0] !== sensesProfile) {
        throw new DictionaryProfileError(400, 'unsupported_profile', 'Неизвестный профиль словаря.');
    }
    return true;
}

type PublicSense = { id: string; lexemeId: string; revision: number; order: number; definition: string };
type SenseHistory = { predecessorIds: string[]; successorIds: string[] };
export type Semantics = {
    state: 'unannotated' | 'partial' | 'annotated';
    revision: string | null;
    senses: PublicSense[];
    readings: {id: string; sourceId: string; locator: {kind: string; anchorId?: string}}[];
    correspondences: {readingId: string; senseId: string; relation: string}[];
    history: SenseHistory[];
    examples: unknown[];
};

const unannotated: Semantics = {
    state: 'unannotated', revision: null, senses: [], readings: [],
    correspondences: [], history: [], examples: [],
};

export function hasSensePublication(publication: DictionaryPublication): boolean {
    return publication.db.prepare('SELECT 1 FROM metadata WHERE key = ? AND value = ?')
        .get('semanticsFormat', sensesProfile) !== undefined;
}

export function readSemantics(publication: DictionaryPublication, lexemeId: string): Semantics {
    if (!hasSensePublication(publication)) return unannotated;
    return readPublishedSemantics(publication, lexemeId);
}

function readPublishedSemantics(publication: DictionaryPublication, lexemeId: string): Semantics {
    const row = publication.db.prepare('SELECT payload FROM sensesByLexeme WHERE lexemeId = ?')
        .get(lexemeId) as { payload: string } | undefined;
    return row ? JSON.parse(row.payload) as Semantics : unannotated;
}

type ProfiledArticle = {
    profile: typeof sensesProfile;
    semantics: Semantics;
    corpusDictionaryVersion?: string;
    senseLookup?: { state: 'active' | 'replaced' | 'retired' | 'unknown'; senseId: string; candidateIds?: string[] };
};

export function articleSenses(publication: DictionaryPublication, url: URL, lexemeId: string): ProfiledArticle {
    const requested = url.searchParams.getAll('sense');
    if (requested.length > 1 || requested.length === 1 && !senseIdentity.test(requested[0])) {
        throw new DictionaryProfileError(400, 'bad_sense', 'Проверьте адрес значения.');
    }
    const semantics = readSemantics(publication, lexemeId);
    const root = publication.db.prepare('SELECT value FROM metadata WHERE key = ?')
        .get('semanticsDictionaryRoot') as { value: string } | undefined;
    const scope: ProfiledArticle = {
        profile: sensesProfile, semantics,
        ...(root && /^[a-f0-9]{64}$/.test(root.value) && { corpusDictionaryVersion: root.value }),
    };
    const senseId = requested[0];
    if (!senseId) return scope;

    const active = new Set(semantics.senses.map((sense) => sense.id));
    if (active.has(senseId)) {
        return { ...scope, senseLookup: { state: 'active', senseId } };
    }
    const successors = new Map(semantics.history.flatMap((event) =>
        event.predecessorIds.map((from) => [from, event.successorIds] as const)));
    if (!successors.has(senseId)) {
        return { ...scope, senseLookup: { state: 'unknown', senseId } };
    }

    const visited = new Set<string>();
    const pending = [senseId];
    while (pending.length) {
        const id = pending.pop()!;
        if (visited.has(id)) continue;
        visited.add(id);
        pending.push(...(successors.get(id) ?? []));
    }
    const candidateIds = semantics.senses.filter((sense) => visited.has(sense.id)).map((sense) => sense.id);
    return {
        ...scope,
        senseLookup: { state: candidateIds.length ? 'replaced' : 'retired', senseId, candidateIds },
    };
}

type FilterOption = { id: string; label: string };
type Filters = { partsOfSpeech: FilterOption[]; sources: FilterOption[] };
const filtersByVersion = new Map<string, Filters>();

function availableFilters(publication: DictionaryPublication): Filters {
    const saved = filtersByVersion.get(publication.version);
    if (saved) return saved;
    const catalogRow = publication.db.prepare('SELECT value FROM metadata WHERE key=?')
        .get('semanticsFilterCatalog') as { value: string } | undefined;
    const baked = catalogRow ? JSON.parse(catalogRow.value) as {
        partsOfSpeech: string[]; sources: FilterOption[];
    } : null;
    const partsOfSpeech = baked ? baked.partsOfSpeech.map((id) => ({ id })) : publication.db.prepare(
        "SELECT DISTINCT pos AS id FROM articles WHERE pos <> '' ORDER BY pos",
    ).all() as { id: string }[];
    const sources = baked?.sources ?? publication.db.prepare(`
        SELECT json_extract(payload, '$.sourceCode') AS id,
               min(json_extract(payload, '$.title')) AS label
        FROM sources
        WHERE json_extract(payload, '$.sourceCode') <> ''
          AND json_extract(payload, '$.bibliographyStatus') = 'identified'
        GROUP BY json_extract(payload, '$.sourceCode')
        ORDER BY label, json_extract(payload, '$.sourceCode')
    `).all() as FilterOption[];
    const names: Record<string, string> = {
        noun: 'Существительное', adjective: 'Прилагательное', verb: 'Глагол',
        numeral: 'Числительное', pronoun: 'Местоимение', adverb: 'Наречие', other: 'Другие',
    };
    const filters = {
        partsOfSpeech: partsOfSpeech.map(({ id }) => ({ id, label: names[id] ?? id })),
        sources,
    };
    if (filtersByVersion.size >= 8) filtersByVersion.delete(filtersByVersion.keys().next().value!);
    filtersByVersion.set(publication.version, filters);
    return filters;
}

export function sensesCapabilities(publication: DictionaryPublication) {
    return {
        schemaVersion: 2 as const, profile: sensesProfile,
        dictionaryVersion: publication.version, reportsSchemaVersion: 2, filters: availableFilters(publication),
    };
}

function readFilter(url: URL, name: string, options: FilterOption[]): string | undefined {
    const values = url.searchParams.getAll(name);
    if (!values.length) return undefined;
    if (values.length !== 1 || !options.some(({ id }) => id === values[0])) {
        throw new DictionaryProfileError(400, 'bad_filter', 'Неизвестный фильтр словаря.');
    }
    return values[0];
}

function translatedSenses(
    publication: DictionaryPublication, block: Semantics, lexemeId: string, anchorId: string,
): string[] {
    if (!block.senses.length) return [];
    const anchor = publication.db.prepare('SELECT sourceId FROM anchors WHERE id=? AND lexemeId=?')
        .get(anchorId, lexemeId) as { sourceId: string } | undefined;
    if (!anchor) return [];
    const readings = new Set(block.readings.filter((r) =>
        r.sourceId === anchor.sourceId && r.locator.kind === 'anchor' && r.locator.anchorId === anchorId,
    ).map((r) => r.id));
    const mapped = new Set(block.correspondences.filter((r) =>
        readings.has(r.readingId) && ['equivalent', 'narrower'].includes(r.relation),
    ).map((r) => r.senseId));
    return block.senses.filter((s) => mapped.has(s.id)).map((s) => s.id);
}

export function searchSenses(
    publication: DictionaryPublication, url: URL, query: string, direction: Direction, size: number,
) {
    const offered = url.searchParams.has('pos') || url.searchParams.has('sourceCode')
        ? availableFilters(publication) : null;
    const pos = readFilter(url, 'pos', offered?.partsOfSpeech ?? []);
    const sourceCode = readFilter(url, 'sourceCode', offered?.sources ?? []);
    const normalized = direction === 'cu-ru' ? civilKey(query) : russianKey(query);
    if (!normalized) throw new DictionaryProfileError(400, 'bad_request', 'Проверьте запрос.');
    const filterKey = [publication.version, sensesProfile, 'search-1', direction, normalized, size, pos ?? null, sourceCode ?? null];
    const supplied = url.searchParams.getAll('cursor');
    let offset = 0;
    if (supplied.length) {
        try {
            const token = supplied[0];
            if (supplied.length !== 1 || !url.searchParams.has('version') ||
                token.length > 4096 || !/^[A-Za-z0-9_-]+$/.test(token)) throw Error();
            const [prior, position] = JSON.parse(Buffer.from(token, 'base64url').toString('utf8'));
            if (JSON.stringify(prior) !== JSON.stringify(filterKey) ||
                !Number.isSafeInteger(position) || position <= 0 || position > 100_000) throw Error();
            offset = position;
        } catch {
            throw new DictionaryProfileError(400, 'bad_cursor', 'Курсор относится к другой выдаче.');
        }
    }

    const page = publication.search(query, direction, offset, size, { pos, sourceCode, includeMatchAnchor: true });
    const hasSemantics = hasSensePublication(publication);
    return {
        ...page, schemaVersion: 2 as const, profile: sensesProfile, dictionaryVersion: publication.version,
        filters: { pos: pos ?? null, sourceCode: sourceCode ?? null },
        items: page.items.map((item: SearchItem & { matchAnchorId?: string }) => {
            const { matchAnchorId, ...hit } = item;
            if (!hasSemantics) return hit;
            const block = readPublishedSemantics(publication, hit.id);
            const senseSummaries = block.senses.map(({ id, definition }) => ({ id, definition }));
            const matchedSenseIds = hit.match === 'translation' && matchAnchorId
                ? translatedSenses(publication, block, hit.id, matchAnchorId) : [];
            return {
                ...hit,
                ...(senseSummaries.length ? { senseSummaries } : {}),
                ...(matchedSenseIds.length ? { matchedSenseIds } : {}),
            };
        }),
        nextCursor: page.nextCursor === null ? null
            : Buffer.from(JSON.stringify([filterKey, Number(page.nextCursor)])).toString('base64url'),
    };
}
