const str = { type: 'string' };
const bool = { type: 'boolean' };
const int = { type: 'integer', minimum: 0 };
const object = { type: 'object' };
const array = (items: object) => ({ type: 'array', items });
const ref = (name: string) => ({ $ref: '#/components/schemas/' + name });
const record = (properties: Record<string, object>, required = Object.keys(properties)) => ({
    type: 'object', properties, required,
});
const action = (name: string, fields: Record<string, object>) => record({ action: { const: name }, ...fields });
const response = (description: string, schema?: object) => ({
    description, ...(schema && { content: { 'application/json': { schema } } }),
});

export function pomyannikBookPaths(security: Record<string, string[]>[]) {
    const group = record({ id: str, name: str });
    const person = ref('Person');
    const groups = array(group);
    const groupList = record({ groups });
    const settings = record({ settings: object });
    const saved = record({ saved: bool });
    const backup = { type: 'object', description: 'Экспорт помянника, полученный через GET /api/v2/pomyannik/backup.' };
    const operation = (summary: string, output: object, input?: object, status = 200) => ({
        tags: ['Помянник'], summary, security,
        ...(input && { requestBody: { required: true, content: { 'application/json': { schema: input } } } }),
        responses: {
            [status]: response('Успех', output),
            400: response('Некорректный запрос'),
            401: response('unauthorized — требуется ключ API; session_required — требуется пользовательская сессия'),
            429: response('Лимит запросов'),
            500: response('Внутренняя ошибка'),
        },
    });
    const prayer = (summary: string, key: string) => {
        const op = operation(summary, record({ key: { const: key }, lang: str, day: { ...str, format: 'date' }, rotating: bool, rows: array(object) }));
        return {
            ...op,
            parameters: [
                { name: 'lang', in: 'query', schema: { enum: ['cu', 'cu_gr'], default: 'cu' } },
                { name: 'gender', in: 'query', schema: { enum: ['m', 'f'], default: 'm' } },
            ],
            responses: { ...op.responses, 503: response('Корпус недоступен') },
        };
    };
    return {
        '/api/v2/pomyannik/backup': { get: operation('Выгрузить личный помянник', backup) },
        '/api/v2/pomyannik/restore': { post: operation('Импортировать помянник из JSON объёмом до 64 МБ', object, backup) },
        '/api/v2/pomyannik/book': {
            get: operation('Открыть личный помянник с настройками и группами', record({ items: array(person), groups, settings: object })),
            put: operation('Сохранить подписи, закладку или порядок имён', saved, { oneOf: [
                action('signatures', { value: bool }),
                action('reading', { place: { type: ['object', 'null'] } }),
                action('order', { ids: array(str) }),
            ] }),
        },
        '/api/v2/pomyannik/commemoration': {
            get: operation('Настройки поминовения, группы и места чтения', record({ settings: object, groups: array(object), places: array(str) })),
            put: operation('Изменить настройки поминовения', settings, settings),
        },
        '/api/v2/pomyannik/evening': { get: prayer('Молитвы на сон грядущим с именами из помянника', 'na-son') },
        '/api/v2/pomyannik/morning': { get: prayer('Утренние молитвы с именами из помянника', 'utrennie') },
        '/api/v2/pomyannik/groups': {
            get: operation('Список групп помянника', groupList),
            post: operation('Создать группу', record({ group }), record({ name: str }), 201),
            put: operation('Изменить порядок групп', record({ saved: bool, groups }), record({ ids: array(str) })),
            delete: operation('Удалить группу', record({ deleted: bool }), record({ id: str, deletePersons: bool })),
        },
        '/api/v2/pomyannik/groups/members': {
            post: operation('Добавить имена в группу', object, record({ groupId: str, personIds: array(str) })),
        },
        '/api/v2/pomyannik/trash': {
            get: operation('Открыть корзину личного помянника', record({ items: array({ allOf: [person, record({ deletedAt: { ...str, format: 'date-time' } })] }) })),
            post: operation('Восстановить имя из корзины', record({ restored: bool }), record({ id: str })),
        },
    };
}
