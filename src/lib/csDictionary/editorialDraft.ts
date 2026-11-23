import { createHash, randomUUID } from 'node:crypto';
import { ObjectId } from 'mongodb';
import { withDictionaryPublication } from './database';
import { readSemantics } from './senses';
import { morphemePublication } from './morphemes';
import { configuredSensesPair, sensesDictionaryVersion } from './profile';

export class EditorialError extends Error {
    constructor(readonly status: number, readonly code: string, message: string) { super(message); }
}

export const changeKinds = ['new-lexeme', 'search-alias', 'form', 'sense', 'source-sense', 'morpheme', 'example'] as const;
type ChangeKind = typeof changeKinds[number];
export type Evidence = {
    sourceId: string; sourceVersion: string; anchorId?: string;
    fragmentSha256: string; excerpt: string; title: string;
};
export type Draft = {
    kind: ChangeKind; dictionaryVersion: string; lexemeId: string;
    surface?: string; pos?: string; grammar?: string; definition?: string;
    senseId?: string; relation?: string; analysisId?: string; analysisVersion?: string; segments?: string[];
    corpusBindingId?: string; corpusWitness?: Record<string, unknown>;
    evidence: Evidence; rationale: string;
};

function bad(message: string): never { throw new EditorialError(400, 'invalid_change', message); }
function value(input: Record<string, unknown>, key: string, limit: number, optional = false) {
    const text = input[key];
    if (optional && (text === undefined || text === '')) return;
    if (typeof text !== 'string' || !text.trim() || text.length > limit || /[\uD800-\uDFFF\0]/u.test(text)) {
        bad('Проверьте поле «' + key + '».');
    }
    return text;
}
const hex = (text: string, length: number) => text.length === length && /^[a-f0-9]+$/.test(text);
const digest = (text: string) => createHash('sha256').update(text).digest('hex');

export function currentDictionaryVersion() {
    return withDictionaryPublication(sensesDictionaryVersion(null), (publication) => publication.version);
}

export function getEditorialSource(version: string, sourceId: string) {
    return withDictionaryPublication(version, (dictionary) => {
        const source = dictionary.source(sourceId);
        if (!source) throw new EditorialError(404, 'source_not_found', 'Источник недоступен в этой версии.');
        return { id: source.id, version: source.version, title: source.title, text: source.text,
            anchors: source.anchors.map(({ id, number, text }) => ({ id, number, text })) };
    });
}

export function editorialArticleSources(version: string, lexemeId: string) {
    return withDictionaryPublication(version, (dictionary) => {
        const article = dictionary.article(lexemeId);
        if (!article) throw new EditorialError(404, 'lexeme_not_found', 'Лексема недоступна в этой версии.');
        return article.sources.filter((r) => r.mappingStatus === 'verified').flatMap((r) => {
            const source = dictionary.source(r.id);
            return source ? [{ sourceId: r.id, title: source.title, sourceVersion: source.version }] : [];
        });
    });
}

export function possibleLexemes(version: string, query: string) {
    if (!query.trim() || query.length > 120 || !/[\p{L}\p{N}]/u.test(query)) bad('Введите слово для поиска.');
    return withDictionaryPublication(version, (dictionary) => dictionary.search(query, 'cu-ru', 0, 12).items);
}

export async function createDraft(input: Record<string, unknown>, prior?: Draft): Promise<Draft> {
    const kind = input.kind as ChangeKind;
    if (!changeKinds.includes(kind)) bad('Выберите вид правки.');
    const version = value(input, 'dictionaryVersion', 64)!;
    const sourceId = value(input, 'sourceId', 64)!;
    const sourceVersion = value(input, 'sourceVersion', 64)!;
    if (![version, sourceId, sourceVersion].every((id) => hex(id, 64))) bad('Проверьте версии и адрес источника.');
    const anchorId = value(input, 'anchorId', 160, true);
    const rationale = value(input, 'rationale', 2000)!;
    const proposedLexeme = value(input, 'lexemeId', 24, kind === 'new-lexeme');
    const lexemeId = kind === 'new-lexeme'
        ? prior?.kind === kind ? prior.lexemeId : new ObjectId().toHexString()
        : proposedLexeme!;
    if (!hex(lexemeId, 24)) bad('Укажите постоянный ID лексемы.');
    const surface = ['new-lexeme', 'search-alias', 'form', 'morpheme'].includes(kind)
        ? value(input, 'surface', 120)! : undefined;
    const grammar = kind === 'form' ? value(input, 'grammar', 150)! : undefined;
    const pos = kind === 'new-lexeme' ? value(input, 'pos', 40)! : undefined;
    const definition = kind === 'sense' || kind === 'new-lexeme' ? value(input, 'definition', 1200)! : undefined;
    const senseId = kind === 'sense' ? prior?.kind === 'sense' && prior.lexemeId === lexemeId
        ? prior.senseId : randomUUID() : kind === 'source-sense' || kind === 'example'
        ? value(input, 'senseId', 36)! : undefined;
    const relation = kind === 'source-sense' ? value(input, 'relation', 40)! : undefined;
    if (relation && !['equivalent', 'narrower', 'broader', 'partial', 'contradicts'].includes(relation)) bad('Выберите отношение к значению.');
    const analysisId = kind === 'morpheme' ? value(input, 'analysisId', 128)! : undefined;
    const segments = analysisId ? value(input, 'segments', 150)!.split('|') : undefined;
    if (segments && (segments.some((s) => !s.length) || segments.join('') !== surface)) {
        bad('Морфемы должны вместе давать точное написание слова.');
    }
    let analysisVersion;
    if (analysisId) {
        const pair = configuredSensesPair();
        const publication = morphemePublication(pair && version === pair.dictionaryVersion ? pair.morphemeVersion : undefined);
        try {
            if (publication.dictionaryVersion !== version) {
                throw new EditorialError(409, 'stale_analysis', 'Публикация разборов относится к другой версии словаря.');
            }
            const analyses = publication.word(lexemeId)?.analyses;
            if (!Array.isArray(analyses) || !analyses.some((row) => row?.id === analysisId && row?.form === surface)) {
                bad('Указанный разбор и написание не найдены для лексемы.');
            }
            analysisVersion = publication.version;
        } finally {
            if (publication.db.name !== process.env.CS_MORPHEME_DB) publication.db.close();
        }
    }
    const corpusBindingId = kind === 'example' ? value(input, 'corpusBindingId', 128)! : undefined;
    const evidence = withDictionaryPublication(version, (dictionary) => {
        const article = dictionary.article(lexemeId);
        if (kind !== 'new-lexeme' && !article) bad('Лексема отсутствует в выбранной версии словаря.');
        if (kind === 'new-lexeme' && (article || !pos || input.identityChecked !== true)) {
            bad('Для новой лексемы подтвердите проверку похожих карточек.');
        }
        if ((kind === 'source-sense' || kind === 'example') &&
            !readSemantics(dictionary, lexemeId).senses.some((sense) => sense.id === senseId)) {
            bad('Значение отсутствует в выбранной лексеме.');
        }
        const source = dictionary.source(sourceId);
        if (!source || source.version !== sourceVersion) throw new EditorialError(409, 'stale_witness', 'Ревизия источника изменилась.');
        const anchor = anchorId ? source.anchors.find((a) => a.id === anchorId) : undefined;
        if (anchorId && !anchor) bad('Локатор отсутствует в источнике.');
        if (article && !['source-sense'].includes(kind) && !article.sources.some((r) => r.id === sourceId && r.mappingStatus === 'verified')) {
            bad('У этой лексемы нет проверенной привязки к указанному источнику.');
        }
        const fragment = anchor?.text ?? source.text;
        if (!fragment.trim()) bad('Свидетельство не содержит текста.');
        if (surface && !fragment.includes(surface)) {
            bad('Указанное написание отсутствует в выбранном свидетельстве.');
        }
        return { sourceId, sourceVersion, ...(anchorId && { anchorId }),
            fragmentSha256: digest(fragment), excerpt: fragment.slice(0, 500), title: source.title };
    });

    let corpusWitness;
    if (corpusBindingId) {
        const { configuredIndex } = await import('@/lib/reader/index/store');
        const index = configuredIndex();
        try {
            const row = index.db.prepare(`
                SELECT r.payload review,p.payload placement FROM accepted_links a
                JOIN reviews r ON r.id=a.review_id JOIN placements p ON p.occurrence_id=a.occurrence_id
                WHERE a.lexeme_id=? AND r.id=?
            `).get(lexemeId, corpusBindingId) as { review: string; placement: string } | undefined;
            if (!row) bad('У примера нет принятой лексемной привязки.');
            const review = JSON.parse(row.review);
            const placement = JSON.parse(row.placement);
            const address = placement.aliases.find((a: { address: { sourceId: string; sourceRevision: string } }) =>
                a.address.sourceId === review.sourceId && a.address.sourceRevision === review.sourceRevision)?.address;
            if (!address) bad('Адрес принятого места недоступен.');
            corpusWitness = { indexRevision: index.manifest.indexRevision, corpusRelease: index.manifest.corpusRelease,
                address, bodyId: review.bodyId, bodyRevision: review.bodyRevision, occurrenceId: review.occurrenceId,
                tokenIds: review.tokenIds, rawRanges: review.rawRanges, dictionaryVersion: review.dictionaryVersion };
        } finally { index.db.close(); }
    }

    return { kind, dictionaryVersion: version, lexemeId, evidence, rationale,
        ...(surface && { surface }), ...(pos && { pos }), ...(grammar && { grammar }),
        ...(definition && { definition }), ...(senseId && { senseId }), ...(relation && { relation }),
        ...(analysisId && { analysisId, analysisVersion, segments }), ...(corpusBindingId && { corpusBindingId, corpusWitness }) };
}

export async function verifyDraft(draft: Draft): Promise<void> {
    if (currentDictionaryVersion() !== draft.dictionaryVersion) {
        throw new EditorialError(409, 'stale_dictionary', 'Версия словаря сменилась. Перепроверьте свидетельство.');
    }
    const fresh = await createDraft({
        ...draft, ...draft.evidence, identityChecked: true,
        ...(draft.segments && { segments: draft.segments.join('|') }),
    }, draft);
    if (fresh.evidence.fragmentSha256 !== draft.evidence.fragmentSha256 ||
        fresh.analysisVersion !== draft.analysisVersion ||
        JSON.stringify(fresh.corpusWitness) !== JSON.stringify(draft.corpusWitness)) {
        throw new EditorialError(409, 'stale_witness', 'Свидетельство изменилось после подготовки правки.');
    }
}
