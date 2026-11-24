'use client';

import styles from './editorial.module.css';
import CorpusLexiconDesk from './CorpusLexiconDesk';
import { useState, type FormEvent } from 'react';
import type { EditorialCase } from '@/lib/csDictionary/editorial';

type QueueRow = { reportId: string; query?: string; reason: string; lexemeId?: string; state: string };
type Source = { id: string; version: string; title: string; text: string;
    anchors: { id: string; number: string | null; text: string }[] };
type Lexeme = { id: string; name: string; pos: string };
type ArticleOptions = { sourceId: string; title: string; sourceVersion: string };
type Params = Record<string, string | number | boolean>;

const kinds = {
    'new-lexeme': 'Новая лексема', 'search-alias': 'Вариант написания', form: 'Форма',
    sense: 'Новое значение', 'source-sense': 'Соответствие источника', morpheme: 'Разбор', example: 'Пример из корпуса',
};
const states: Record<string, string> = {
    new: 'Новое', draft: 'Черновик', accepted: 'Принято', rejected: 'Отклонено', deferred: 'Отложено',
};
const path = '/api/admin/cs-dictionary';

async function request<T>(query: Params = {}, body?: Record<string, unknown>): Promise<T> {
    const url = path + '?' + new URLSearchParams(Object.fromEntries(Object.entries(query).map(([k, v]) => [k, String(v)])));
    const response = await fetch(url, body ? {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    } : { cache: 'no-store' });
    const display = await response.json().catch(() => null);
    if (!response.ok || !display) throw Error(display?.error?.message ?? 'Не удалось выполнить запрос к кабинету.');
    return display as T;
}

export default function EditorialDesk({ canReview, canRelease }: { canReview: boolean; canRelease: boolean }) {
    const [queue, setQueue] = useState<QueueRow[]>([]);
    const [offset, setOffset] = useState(0);
    const [queueLoaded, setQueueLoaded] = useState(false);
    const [version, setVersion] = useState('');
    const [item, setItem] = useState<EditorialCase>();
    const [kind, setKind] = useState<keyof typeof kinds>('sense');
    const [lexemeId, setLexeme] = useState('');
    const [sourceId, setSourceId] = useState('');
    const [source, setSource] = useState<Source>();
    const [options, setOptions] = useState<ArticleOptions[]>([]);
    const [anchorId, setAnchorId] = useState('');
    const [findWord, setFindWord] = useState('');
    const [similar, setSimilar] = useState<Lexeme[]>([]);
    const [reason, setReason] = useState('');
    const [accepted, setAccepted] = useState<{ caseId: string; decision: { reason: string }; draft: { kind: string; lexemeId: string } }[]>();
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');
    const reportId = item?.observation.reportId;
    const draft = item?.draft;

    async function perform(action: () => Promise<void>) {
        if (busy) return;
        setBusy(true);
        setError('');
        setNotice('');
        try { await action(); }
        catch (e) { setError(e instanceof Error ? e.message : 'Не удалось выполнить запрос.'); }
        finally { setBusy(false); }
    }

    async function loadQueue(page = 0) {
        const response = await request<{ items: QueueRow[]; dictionaryVersion: string }>({ offset: page });
        setVersion(response.dictionaryVersion);
        setQueue(response.items);
        setOffset(page);
        setQueueLoaded(true);
    }

    async function open(row: QueueRow) {
        const answer = await request<{ item: EditorialCase }>({}, { reportId: row.reportId });
        setItem(answer.item);
        setKind(answer.item.draft?.kind ?? 'sense');
        setLexeme(answer.item.draft?.lexemeId ?? answer.item.observation.lexemeId ?? '');
        setSourceId(answer.item.draft?.evidence.sourceId ?? answer.item.observation.sourceId ?? '');
        setAnchorId(answer.item.draft?.evidence.anchorId ?? '');
        setFindWord(answer.item.observation.query ?? '');
        setSimilar([]); setOptions([]); setSource(undefined); setReason('');
    }

    async function loadSource(id: string) {
        const result = await request<{ source: Source }>({ view: 'source', version, id });
        setSource(result.source); setSourceId(id);
        setAnchorId(id === draft?.evidence.sourceId ? draft.evidence.anchorId ?? '' : '');
    }

    async function loadOptions(id: string) {
        const result = await request<{ sources: ArticleOptions[] }>({ view: 'article-sources', version, id });
        setOptions(result.sources);
    }

    function showDraft(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const payload = Object.fromEntries(new FormData(event.currentTarget));
        return perform(async () => {
            const updated = await request<{ item: EditorialCase }>({}, {
                ...payload, reportId, revision: item?.revision, action: 'draft', kind, lexemeId,
                dictionaryVersion: version, sourceId, anchorId,
                sourceVersion: source?.id === sourceId ? source.version : undefined,
                identityChecked: payload.identityChecked === 'on',
            });
            setItem(updated.item);
            setLexeme(updated.item.draft?.lexemeId ?? lexemeId);
            setNotice('Черновик и ревизия свидетельства сохранены.');
        });
    }

    async function decide(action: 'accept' | 'reject' | 'defer') {
        const updated = await request<{ item: EditorialCase }>({}, { reportId, revision: item?.revision, action, reason });
        setItem(updated.item); setReason('');
        setQueue(queue.map((row) => row.reportId === reportId ? { ...row, state: updated.item.state } : row));
        setNotice('Решение записано в журнал.');
    }

    async function loadRelease(download: boolean) {
        const plan = await request<{ changes: NonNullable<typeof accepted>; baseVersion: string }>({ view: 'release' });
        setAccepted(plan.changes);
        if (download) {
            const url = URL.createObjectURL(new Blob([JSON.stringify(plan, null, 2)], { type: 'application/json' }));
            const link = document.createElement('a');
            link.href = url; link.download = 'cs-editorial-' + plan.baseVersion.slice(0, 12) + '.json';
            link.click();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
        }
    }

    return <main className={styles.desk}>
        <h1>Словарный кабинет</h1>
        <CorpusLexiconDesk canReview={canReview} canRelease={canRelease} />
        {error && <p role="alert">{error}</p>}
        {notice && <p role="status">{notice}</p>}
        <fieldset disabled={busy}>
            {canReview && <>
                <h2>Очередь заявок</h2>
                <button type="button" onClick={() => perform(() => loadQueue(offset))}>{queueLoaded ? 'Обновить очередь' : 'Открыть очередь'}</button>
                {queueLoaded && queue.length === 0 && <p>На этой странице нет заявок.</p>}
                <ul>{queue.map((row) => <li key={row.reportId}>
                    <button type="button" onClick={() => perform(() => open(row))}>{row.query ?? row.lexemeId ?? row.reportId}</button>
                    {' '}{states[row.state] ?? row.state}
                </li>)}</ul>
                {offset > 0 && <button type="button" onClick={() => perform(() => loadQueue(Math.max(0, offset - 100)))}>Назад</button>}
                {queue.length === 100 && <button type="button" onClick={() => perform(() => loadQueue(offset + 100))}>Дальше</button>}
                {item && <section aria-labelledby="case-heading">
                    <h2 id="case-heading">Дело {item._id}</h2>
                    <p>{item.observation.query} {item.observation.comment}</p>
                    <p>{states[item.state]} · ревизия {item.revision}</p>
                    <button type="button" onClick={() => perform(() => open({ reportId: item.observation.reportId, reason: '', state: '' }))}>Перечитать дело</button>

                    <h3>Проверка похожих карточек</h3>
                    <label>Написание <input value={findWord} onChange={(e) => setFindWord(e.target.value)} maxLength={120} /></label>
                    <button type="button" onClick={() => perform(async () => {
                        const result = await request<{ items: Lexeme[] }>({ view: 'identity', version, q: findWord });
                        setSimilar(result.items);
                        if (!result.items.length) setNotice('В этой выдаче похожие карточки не найдены.');
                    })}>Найти</button>
                    <ul>{similar.map((entry) => <li key={entry.id}>
                        <button type="button" onClick={() => perform(async () => {
                            setLexeme(entry.id); await loadOptions(entry.id);
                        })}>{entry.name} · {entry.pos} · {entry.id}</button>
                    </li>)}</ul>

                    <h3>Правка и свидетельство</h3>
                    <form key={item._id + ':' + item.revision} onSubmit={showDraft}>
                        <label>Вид правки <select value={kind} onChange={(e) => setKind(e.target.value as keyof typeof kinds)}>
                            {Object.entries(kinds).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
                        </select></label>
                        {kind !== 'new-lexeme' && <div>
                            <label>ID лексемы <input value={lexemeId} onChange={(e) => { setLexeme(e.target.value); setOptions([]); }} required maxLength={24} /></label>
                            <button type="button" onClick={() => perform(() => loadOptions(lexemeId))}>Источники лексемы</button>
                        </div>}
                        {kind === 'new-lexeme' && <div>
                            <label>Часть речи <input name="pos" required defaultValue={draft?.pos} maxLength={40} /></label>
                            <label><input type="checkbox" name="identityChecked" required /> Проверены похожие карточки</label>
                        </div>}
                        {['new-lexeme', 'search-alias', 'form', 'morpheme'].includes(kind) &&
                            <div><label>Точное написание <input name="surface" defaultValue={draft?.surface} required maxLength={120} /></label></div>}
                        {kind === 'form' && <div><label>Грамматическая ячейка <input name="grammar" defaultValue={draft?.grammar} required maxLength={150} /></label></div>}
                        {(kind === 'sense' || kind === 'new-lexeme') &&
                            <div><label>Объяснение <textarea name="definition" defaultValue={draft?.definition} required maxLength={1200} /></label></div>}
                        {(kind === 'source-sense' || kind === 'example') &&
                            <div><label>ID значения <input name="senseId" defaultValue={draft?.senseId} required maxLength={36} /></label></div>}
                        {kind === 'source-sense' && <div><label>Отношение чтения к значению <select name="relation" defaultValue={draft?.relation}>
                            <option value="equivalent">Эквивалентное</option><option value="narrower">Уже</option>
                            <option value="broader">Шире</option><option value="partial">Частичное</option>
                            <option value="contradicts">Противоречит</option>
                        </select></label></div>}
                        {kind === 'morpheme' && <div>
                            <label>ID разбора <input name="analysisId" defaultValue={draft?.analysisId} required /></label>
                            <label>Сегменты через | <input name="segments" defaultValue={draft?.segments?.join('|')} required /></label>
                        </div>}
                        {kind === 'example' && <div><label>ID принятой корпусной привязки <input name="corpusBindingId" defaultValue={draft?.corpusBindingId} required /></label></div>}
                        {options.length > 0 && <div><label>Выбрать источник <select value="" onChange={(e) => {
                            const id = e.target.value;
                            if (id) void perform(() => loadSource(id));
                        }}><option value="">Источники статьи</option>{options.map((entry) =>
                            <option key={entry.sourceId} value={entry.sourceId}>{entry.title}</option>)}</select></label></div>}
                        <div><label>ID статьи источника <input value={sourceId} onChange={(e) => {
                            setSourceId(e.target.value); setSource(undefined); setAnchorId('');
                        }} required maxLength={64} /></label>
                        <button type="button" onClick={() => perform(() => loadSource(sourceId))}>Прочитать источник</button></div>
                        {source && <div>
                            <p>{source.title} · {source.version}</p>
                            <label>Локатор <select value={anchorId} onChange={(e) => setAnchorId(e.target.value)}>
                                <option value="">Статья целиком</option>
                                {source.anchors.map((anchor, index) => <option key={anchor.id} value={anchor.id}>{anchor.number ?? index + 1} · {anchor.text.slice(0, 64)}</option>)}
                            </select></label>
                            <blockquote style={{ whiteSpace: 'pre-wrap' }}>{source.anchors.find((anchor) => anchor.id === anchorId)?.text ?? source.text}</blockquote>
                        </div>}
                        <div><label>Редакторское обоснование <textarea name="rationale" defaultValue={draft?.rationale} maxLength={2000} required /></label></div>
                        <button type="submit" disabled={source?.id !== sourceId}>Сохранить черновик</button>
                    </form>

                    {draft && <details open><summary>Правка для проверки</summary>
                        <p>{kinds[draft.kind]} · {draft.lexemeId}</p>
                        <p>{draft.surface} {draft.definition} {draft.grammar}</p>
                        <p>{draft.evidence.title} · {draft.evidence.anchorId ?? 'вся статья'}</p>
                        <blockquote>{draft.evidence.excerpt}</blockquote>
                        <p>{draft.rationale}</p>
                    </details>}
                    <h3>Решение</h3>
                    <label>Причина <textarea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={2000} /></label>
                    <div>
                        <button type="button" disabled={!draft || !reason.trim()} onClick={() => perform(() => decide('accept'))}>Принять</button>
                        <button type="button" disabled={!reason.trim()} onClick={() => perform(() => decide('defer'))}>Отложить</button>
                        <button type="button" disabled={!reason.trim()} onClick={() => perform(() => decide('reject'))}>Отклонить</button>
                    </div>
                    <h3>История</h3>
                    <ol>{item.history.map((event) => <li key={event.revision}>
                        {event.revision} · {({ intake: 'Приём', draft: 'Черновик', accept: 'Принято', defer: 'Отложено', reject: 'Отклонено' })[event.action]}
                        {' · '}{new Date(event.at).toLocaleString('ru')}{event.reason && ' · ' + event.reason}
                        {event.draft && <details><summary>Правка этой ревизии</summary>
                            {kinds[event.draft.kind]} · {event.draft.lexemeId} · {event.draft.rationale}
                        </details>}
                    </li>)}</ol>
                </section>}
            </>}
            {canRelease && <section aria-labelledby="release-heading">
                <h2 id="release-heading">Принятые правки</h2>
                <button type="button" onClick={() => perform(() => loadRelease(false))}>Проверить план</button>
                <button type="button" onClick={() => perform(() => loadRelease(true))}>Скачать план</button>
                {accepted?.length === 0 && <p>Для текущей версии принятых правок нет.</p>}
                <ul>{accepted?.map((row) => <li key={row.caseId}>{row.caseId} · {row.draft.kind} · {row.draft.lexemeId} · {row.decision.reason}</li>)}</ul>
            </section>}
        </fieldset>
    </main>;
}
