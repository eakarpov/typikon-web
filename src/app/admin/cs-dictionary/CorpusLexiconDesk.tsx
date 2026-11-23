'use client';
import { useState, type FormEvent } from 'react';
import type { CorpusCase, CorpusWitness } from '@/lib/csDictionary/corpusLexicon';
const api = '/api/admin/cs-dictionary';
async function call(query: Record<string, string> = {}, body?: Record<string, unknown>) {
    const r = await fetch(api + '?' + new URLSearchParams(query), body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : { cache: 'no-store' });
    const data = await r.json(); if (!r.ok) throw Error(data.error?.message ?? 'Запрос не выполнен.'); return data;
}
const kinds = { 'new-lexeme': 'Новая лексема', variant: 'Вариант известной лексемы', form: 'Засвидетельствованная форма', sense: 'Новое значение', homonym: 'Отдельный омоним' };
export default function CorpusLexiconDesk({ canReview, canRelease }: { canReview: boolean; canRelease: boolean }) {
    const [rows, setRows] = useState<CorpusCase[]>([]), [offset, setOffset] = useState(0), [version, setVersion] = useState('');
    const [item, setItem] = useState<CorpusCase>(), [witnesses, setWitnesses] = useState<CorpusWitness[]>([]);
    const [analyses, setAnalyses] = useState<unknown[]>([]), [matches, setMatches] = useState<{ id: string; name: string; pos: string }[]>([]);
    const [busy, setBusy] = useState(false), [message, setMessage] = useState(''), [reason, setReason] = useState('');
    const [kind, setKind] = useState<keyof typeof kinds>('new-lexeme');
    async function run(fn: () => Promise<void>) { if (busy) return; setBusy(true); setMessage(''); try { await fn(); } catch (e) { setMessage(e instanceof Error ? e.message : 'Ошибка.'); } finally { setBusy(false); } }
    async function queue(page = 0) { const r = await call({ view: 'corpus', offset: String(page) }); setRows(r.items); setVersion(r.dictionaryVersion); setOffset(page); }
    async function open(id: string) { const r = await call({ view: 'corpus-case', id }); setItem(r.item); setWitnesses(r.witnesses); setAnalyses(r.analyses); setKind(r.item.corpusDraft?.kind ?? 'new-lexeme'); setReason(''); setMatches([]); }
    async function save(e: FormEvent<HTMLFormElement>) {
        e.preventDefault(); const f = new FormData(e.currentTarget), data = Object.fromEntries(f);
        await run(async () => { const r = await call({}, { action: 'corpus-draft', caseId: item!._id, revision: item!.revision, ...data, kind,
            dictionaryVersion: version, witnessIds: f.getAll('witnessIds'), reviews: Object.fromEntries(['reading', 'identity', 'lemma', 'grammar', 'meaning'].map(k => [k, f.get('review-' + k) === 'on'])) });
            setItem(r.item); setMessage('Черновик сохранён. Он не опубликован.'); });
    }
    async function decide(action: string) { const r = await call({}, { action: 'corpus-' + action, caseId: item!._id, revision: item!.revision, reason }); setItem(r.item); setMessage('Решение сохранено. Публикация — отдельный выпуск.'); }
    const d = item?.corpusDraft;
    return <section aria-labelledby="corpus-lexicon-heading">
        <h2 id="corpus-lexicon-heading">Корпусный лексикон Уставных чтений</h2>
        <p>Собственные редакторские статьи по корпусу. Единичного употребления достаточно. Неизвестное значение можно оставить неустановленным.</p>
        {message && <p role="status">{message}</p>}
        <fieldset disabled={busy}>
            {canReview && <>
                <button onClick={() => run(() => queue())}>Корпусная очередь</button>
                <ul>{rows.map(r => <li key={r._id}><button onClick={() => run(() => open(r._id))}>{r.observation.surface}</button> · {r.observation.language} · {r.observation.frequency} употребл. · {r.state}</li>)}</ul>
                {offset > 0 && <button onClick={() => run(() => queue(Math.max(0, offset - 100)))}>Предыдущие</button>}
                {rows.length === 100 && <button onClick={() => run(() => queue(offset + 100))}>Следующие</button>}
                {item && <article>
                    <h3>{item.observation.surface} · {item.observation.language}</h3>
                    <p>Статья {item.entryId} · ревизия {item.revision} · {item.state}. Свидетельств в группе: {item.observation.witnessIds.length}; показаны первые 100.</p>
                    <button onClick={() => run(() => open(item._id))}>Перечитать</button>
                    <button onClick={() => run(async () => { const r = await call({ view: 'identity', version, q: d?.headword ?? item.observation.surface }); setMatches(r.items); })}>Похожие карточки в текущем словаре</button>
                    <ul>{matches.map(m => <li key={m.id}>{m.name} · {m.pos} · {m.id}</li>)}</ul>
                    <form key={item._id + ':' + item.revision} onSubmit={save}>
                        <label>Вид находки <select value={kind} onChange={e => setKind(e.target.value as keyof typeof kinds)}>{Object.entries(kinds).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
                        {!['new-lexeme', 'homonym'].includes(kind) && <label>ID существующей лексемы <input name="lexemeId" required defaultValue={d?.lexemeId} maxLength={24} /></label>}
                        <label>Начальная форма <input name="headword" required maxLength={120} defaultValue={d?.headword ?? ''} /></label>
                        <label>Основание формы <select name="headwordStatus" defaultValue={d?.headwordStatus ?? 'reconstructed'}><option value="reconstructed">Восстановлена по контексту</option><option value="attested">Буквально засвидетельствована</option></select></label>
                        <label>Часть речи (пусто — неизвестна) <input name="pos" maxLength={40} defaultValue={d?.pos ?? ''} /></label>
                        <label>Грамматика (пусто — неизвестна) <input name="grammar" maxLength={150} defaultValue={d?.grammar ?? ''} /></label>
                        <label>Статус значения <select name="definitionStatus" defaultValue={d?.definitionStatus ?? 'unknown'}><option value="unknown">Не установлено</option><option value="proposed">Гипотеза</option><option value="confirmed">Подтверждено редактором</option></select></label>
                        <label>Значение <textarea name="definition" maxLength={1200} defaultValue={d?.definition ?? ''} /></label>
                        <h4>Свидетельства статьи (1–20)</h4>
                        {witnesses.map((w, i) => <div key={w.id}>
                            <label><input name="witnessIds" value={w.id} type="checkbox" defaultChecked={d ? d.witnessIds.includes(w.id) : i === 0} /> {w.surface} · {w.title} · {w.readiness}</label>
                            <blockquote style={{ whiteSpace: 'pre-wrap' }}>{w.context}</blockquote>
                            <p>{w.nativeRef.namespace}:{w.nativeRef.id} · UTF-16 {JSON.stringify(w.rawRanges)} · {w.bodyRevision.slice(0, 12)}</p>
                        </div>)}
                        <label>Проверка тождества и омонимии <textarea name="identityNote" required maxLength={2000} defaultValue={d?.identityNote} /></label>
                        <label>Обоснование леммы и других утверждений <textarea name="rationale" required maxLength={2000} defaultValue={d?.rationale} /></label>
                        <p>Проверено редактором:</p>
                        {Object.entries({ reading: 'Чтение', identity: 'Тождество лексемы', lemma: 'Начальная форма', grammar: 'Грамматика', meaning: 'Значение' }).map(([k, label]) => <label key={k}><input type="checkbox" name={'review-' + k} defaultChecked={d?.reviews[k as keyof typeof d.reviews]} /> {label} </label>)}
                        <button type="submit">Сохранить черновик</button>
                    </form>
                    <details><summary>Группировка словоформ</summary>
                        <form onSubmit={e => { e.preventDefault(); const f = new FormData(e.currentTarget); void run(async () => {
                            const r = await call({}, { action: 'corpus-merge', caseId: item._id, revision: item.revision, sourceIds: String(f.get('sourceIds')).trim().split(/\s+/), reason: String(f.get('mergeReason')) }); await open(r.item._id);
                        }); }}><label>ID других дел через пробел <textarea name="sourceIds" required /></label><label>Почему одна лексема <textarea name="mergeReason" required maxLength={2000} /></label><button>Объединить свидетельства для проверки</button></form>
                        <form onSubmit={e => { e.preventDefault(); const f = new FormData(e.currentTarget); void run(async () => {
                            const r = await call({}, { action: 'corpus-split', caseId: item._id, label: String(f.get('label')), witnessIds: [String(f.get('witnessId'))] }); await open(r.item._id);
                        }); }}><label>Метка отдельной гипотезы <input name="label" required maxLength={120} /></label><label>Свидетельство <select name="witnessId">{witnesses.map(w => <option key={w.id} value={w.id}>{w.surface} · {w.title}</option>)}</select></label><button>Создать отдельное дело</button></form>
                        <p>Объединение не принимает статьи. Исходные дела и чтения сохраняются; их решения оформляются отдельно.</p>
                    </details>
                    <label>Основание решения <textarea value={reason} maxLength={2000} onChange={e => setReason(e.target.value)} /></label>
                    {['accept', 'defer', 'reject'].map((a, i) => <button key={a} disabled={!reason.trim() || a === 'accept' && !d} onClick={() => run(() => decide(a))}>{['Принять статью', 'Отложить', 'Отклонить гипотезу'][i]}</button>)}
                    <details><summary>Прежние автоматические разборы (исторический срез)</summary><pre>{JSON.stringify(item.observation.alternatives, null, 2)}</pre></details>
                    <details><summary>Автоматические гипотезы (не решения)</summary><pre>{JSON.stringify(analyses, null, 2)}</pre></details>
                    <details><summary>История статьи</summary><ol>{item.history.map(h => <li key={h.revision}>{h.revision} · {h.actor} · {h.action} · {h.reason}</li>)}</ol></details>
                </article>}
            </>}
            {canRelease && <button onClick={() => run(async () => { const release = await call({ view: 'corpus-release' });
                const url = URL.createObjectURL(new Blob([JSON.stringify(release, null, 2)], { type: 'application/json' }));
                const a = document.createElement('a'); a.href = url; a.download = 'corpus-source-' + release.version.slice(0, 12) + '.json'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
                setMessage('Экспортирован проверенный источник. Действующий словарь не изменён.'); })}>Экспорт принятого корпусного источника</button>}
        </fieldset>
    </section>;
}
