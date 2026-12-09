import { sensesProfile } from './senses';

const string = { type: 'string' };
const parameter = (name: string, place: 'path' | 'query', schema: object, required = place === 'path') => ({
    name, in: place, schema, ...(required && { required }),
});
const json = (schema: object) => ({ description: 'Успешный ответ', content: { 'application/json': { schema } } });
const morpheme = (summary: string, parameters: object[], schema: object) => ({
    get: {
        summary, security: [], parameters,
        responses: {
            200: json(schema),
            304: { description: 'Публикация не изменилась' },
            400: { description: 'Неизвестный параметр или неверный ID' },
            404: { description: 'Материал не найден' },
            409: { description: 'Запрошенная версия несовместима с публикацией' },
            429: { description: 'Лимит запросов' },
            503: { description: 'Морфемная база недоступна' },
        },
    },
});
const id = parameter('id', 'path', { ...string, minLength: 1, maxLength: 200 });
const version = parameter('version', 'query', string, true);

export const csExtraPaths = {
    '/api/v2/cs/capabilities': {
        get: {
            summary: 'Версия словаря, возможности профиля и допустимые фильтры',
            security: [],
            parameters: [
                parameter('schema', 'query', { const: '2' }, true),
                parameter('profile', 'query', { const: sensesProfile }, true),
                parameter('version', 'query', string),
            ],
            responses: {
                200: json({
                    type: 'object',
                    required: ['schemaVersion', 'profile', 'dictionaryVersion', 'reportsSchemaVersion', 'filters', 'historicalForms'],
                    properties: {
                        schemaVersion: { const: 2 }, profile: { const: sensesProfile }, dictionaryVersion: string,
                        reportsSchemaVersion: { const: 2 }, filters: { type: 'object' }, historicalForms: { type: 'boolean' },
                    },
                }),
                400: { description: 'Неверный профиль или схема' },
                409: { description: 'Запрошенная версия несовместима с публикацией' },
                429: { description: 'Лимит запросов' },
                503: { description: 'Словарь недоступен' },
            },
        },
    },
    '/api/v2/cs/historical-scan/{edition}/{page}': {
        get: {
            summary: 'Скан страницы исторического словаря',
            security: [],
            parameters: [
                parameter('edition', 'path', { ...string, pattern: '^[a-f0-9]{64}$' }),
                parameter('page', 'path', { ...string, pattern: '^[1-9][0-9]{0,3}$' }),
            ],
            responses: {
                200: { description: 'Изображение страницы', content: { 'image/jpeg': { schema: { ...string, format: 'binary' } } } },
                404: { description: 'Скан недоступен' },
            },
        },
    },
    '/api/v2/cs/lexemes/{id}/morphemes': morpheme('Морфемный разбор слова', [
        parameter('id', 'path', { ...string, pattern: '^[a-f0-9]{24}$' }),
        parameter('dictionaryVersion', 'query', string),
    ], { type: 'object', required: ['dictionaryVersion', 'morphemeVersion'], properties: { dictionaryVersion: string, morphemeVersion: string } }),
    '/api/v2/cs/morphemes/{id}': (() => {
        const path = morpheme('Карточка морфемы', [id, version, parameter('schema', 'query', { enum: ['1', '2'], default: '1' })], { type: 'object' });
        return { get: { ...path.get, responses: { ...path.get.responses, 410: { description: 'Схема 1 снята с поддержки' } } } };
    })(),
    '/api/v2/cs/morphemes/{id}/words': morpheme('Слова с выбранной морфемой', [
        id, version, parameter('cursor', 'query', string),
        parameter('limit', 'query', { type: 'integer', minimum: 1, maximum: 100, default: 20 }),
    ], {
        type: 'object', required: ['version', 'total', 'items', 'nextCursor'],
        properties: { version: string, total: { type: 'integer' }, items: { type: 'array', items: { type: 'object' } }, nextCursor: { type: ['string', 'null'] } },
    }),
};
