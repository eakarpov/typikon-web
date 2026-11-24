'use client';
import { useState, type FormEvent } from 'react';
import styles from './editorial.module.css';
import CorpusQuickReview from './CorpusQuickReview';
import { hypothesisKinds, type CorpusAnalysisView, type CorpusHypothesis, type CorpusHypothesisSummary } from '@/lib/csDictionary/corpusHypotheses';
import type { CorpusCase, CorpusWitness } from '@/lib/csDictionary/corpusLexicon';
const api = '/api/admin/cs-dictionary';
async function call(query: Record<string, string> = {}, body?: Record<string, unknown>) {
    const r = await fetch(api + '?' + new URLSearchParams(query), body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : { cache: 'no-store' });
    const data = await r.json(); if (!r.ok) throw Error(data.error?.message ?? 'Запрос не выполнен.'); return data;
}
const states: Record<string, string> = { new: 'Новое', draft: 'Черновик', accepted: 'Принято', deferred: 'Отложено', rejected: 'Отклонено' };
const confidenceNames = { high: 'Высокая', medium: 'Средняя', low: 'Низкая' };
const kinds = { 'new-lexeme': 'Новая лексема', variant: 'Вариант известной лексемы', form: 'Засвидетельствованная форма', sense: 'Новое значение', homonym: 'Отдельный омоним' };
export default function CorpusLexiconDesk({ canReview, canRelease }: { canReview: boolean; canRelease: boolean }) {
    const [rows, setRows] = useState<(CorpusCase & { hypothesis?: CorpusHypothesisSummary | null })[]>([]), [offset, setOffset] = useState(0), [version, setVersion] = useState('');
    const [item, setItem] = useState<CorpusCase>(), [witnesses, setWitnesses] = useState<CorpusWitness[]>([]);
    const [analyses, setAnalyses] = useState<CorpusAnalysisView[]>([]), [matches, setMatches] = useState<{ id: string; name: string; pos: string }[]>([]);
    const [busy, setBusy] = useState(false), [message, setMessage] = useState(''), [reason, setReason] = useState('');
    const [loaded, setLoaded] = useState(false), [proposal, setProposal] = useState<CorpusHypothesis>(), [proposalKey, setProposalKey] = useState(0);
    const [kind, setKind] = useState<keyof typeof kinds>('new-lexeme');
    async function run(fn: () => Promise<void>, propagateError = false) { if (busy) return; setBusy(true); setMessage(''); try { await fn(); } catch (e) { setMessage(e instanceof Error ? e.message : 'Ошибка.'); if (propagateError) throw e; } finally { setBusy(false); } }
    async function queue(page = 0) { const r = await call({ view: 'corpus', offset: String(page) }); setRows(r.items); setVersion(r.dictionaryVersion); setOffset(page); setLoaded(true); }
    async function open(id: string) { const r = await call({ view: 'corpus-case', id }); setItem(r.item); setWitnesses(r.witnesses); setAnalyses(r.analyses); setKind(r.item.corpusDraft?.kind ?? 'new-lexeme'); setReason(''); setMatches([]); setProposal(undefined); setProposalKey(0); }
    async function save(e: FormEvent<HTMLFormElement>) {
        e.preventDefault(); const f = new FormData(e.currentTarget), data = Object.fromEntries(f);
        await run(async () => { const r = await call({}, { action: 'corpus-draft', caseId: item!._id, revision: item!.revision, ...data, kind,
            dictionaryVersion: version, witnessIds: f.getAll('witnessIds'), reviews: Object.fromEntries(['reading', 'identity', 'lemma', 'grammar', 'meaning'].map(k => [k, f.get('review-' + k) === 'on'])) });
            setItem(r.item); setMessage('Черновик сохранён. Он не опубликован.'); });
    }
    async function decide(action: string) { const r = await call({}, { action: 'corpus-' + action, caseId: item!._id, revision: item!.revision, reason }); setItem(r.item); setMessage('Решение сохранено. Публикация — отдельный выпуск.'); }
    const d = item?.corpusDraft;
    return <section className={styles.corpus} aria-labelledby="corpus-lexicon-heading">
        <h2 id="corpus-lexicon-heading">КЛУЧ <span>Корпусный лексикон Уставных чтений</span></h2>
        <p>Собственные редакторские статьи по корпусу. Единичного употребления достаточно. Неизвестное значение можно оставить неустановленным.</p>
        {message && <p className={styles.notice} role="status">{message}</p>}
        <fieldset disabled={busy}>
            {canReview && <>
                <button onClick={() => run(() => queue())}>Корпусная очередь</button>
                {loaded && <p className={styles.meta}>На странице: {rows.length} дел · с гипотезами: {rows.filter(r => r.hypothesis).length}. Частота — в исходном срезе корпуса.</p>}
                {loaded && !rows.length && <p className={styles.empty}>На этой странице нет дел.</p>}
                {rows.length > 0 && <div className={styles.queueFrame}>
                    <div className={styles.queueHeading}><span>Исходная форма</span><span>Предложение для редактора</span><span>Дело</span></div>
                    <ul className={styles.queue}>{rows.map(r => <li key={r._id} className={item?._id === r._id ? styles.selected : undefined}>
                        <div><button aria-current={item?._id === r._id ? 'true' : undefined} className={styles.word} onClick={() => run(() => open(r._id))}>{r.observation.surface}</button>
                            <small>{r.observation.language} · {r.observation.frequency} употребл.</small></div>
                        <div className={styles.queueHypothesis}>{r.hypothesis ? <>
                            <strong>{r.hypothesis.lemma ?? 'Лемма не установлена'}</strong>
                            {r.hypothesis.candidateCount > 1 && <span className={styles.badge}>ещё {r.hypothesis.candidateCount - 1}</span>}
                            <small>{r.hypothesis.classification ? hypothesisKinds[r.hypothesis.classification] : 'Контекстная гипотеза'}</small>
                            {r.hypothesis.definition && <span>{r.hypothesis.definition}</span>}
                        </> : <span className={styles.meta}>Гипотез пока нет</span>}</div>
                        <span className={styles.badge} data-state={r.state}>{states[r.state] ?? r.state}</span>
                    </li>)}</ul>
                </div>}
                {offset > 0 && <button onClick={() => run(() => queue(Math.max(0, offset - 100)))}>Предыдущие</button>}
                {rows.length === 100 && <button onClick={() => run(() => queue(offset + 100))}>Следующие</button>}
                {item && <article className={styles.caseCard}>
                    <h3>{item.observation.surface} · {item.observation.language}</h3>
                    <p>Статья {item.entryId} · ревизия {item.revision} · {states[item.state] ?? item.state}. Свидетельств в группе: {item.observation.witnessIds.length}; показаны первые 100.</p>
                    <button type="button" onClick={() => run(() => open(item._id))}>Обновить карточку</button>
                    {!d && item.state !== 'accepted' && <CorpusQuickReview key={item._id + ':' + item.revision} witnesses={witnesses} analyses={analyses} version={version} onConfirm={data => run(async () => {
                        const r = await call({}, { action: 'corpus-confirm', caseId: item._id, revision: item.revision, ...data });
                        setItem(r.item); setRows(old => old.map(row => row._id === r.item._id ? { ...row, state: r.item.state, revision: r.item.revision } : row));
                        setMessage('Разбор подтверждён. Запись принята редактором; публикация в словаре — отдельный выпуск.');
                    }, true)} />}
                    {item.state === 'accepted' && <p className={styles.notice}>Разбор подтверждён редактором: {d?.headword}. {d?.definition ?? 'Значение не установлено.'}</p>}
                    <details><summary>Расширенное редактирование и история</summary>
                    <button onClick={() => run(() => open(item._id))}>Перечитать</button>
                    <button onClick={() => run(async () => { const r = await call({ view: 'identity', version, q: d?.headword ?? item.observation.surface }); setMatches(r.items); })}>Похожие карточки в текущем словаре</button>
                    <ul>{matches.map(m => <li key={m.id}>{m.name} · {m.pos} · {m.id}</li>)}</ul>
                    <section className={styles.hypotheses} aria-labelledby="hypotheses-heading">
                        <h4 id="hypotheses-heading">Леммы и возможные значения <span className={styles.badge}>Гипотезы</span></h4>
                        <p className={styles.meta}>Контекстный разбор ИИ. Ни лемма, ни значение не приняты редактором. Неизвестные сведения оставлены неустановленными.</p>
                        {!analyses.some(a => a.state === 'complete') && <p>Для этого дела завершённых гипотез пока нет.</p>}
                        {analyses.filter(a => a.state === 'complete' && a.output).map(a => <div key={a._id} className={styles.analysis}>
                            {a.output!.candidates.map((c, i) => <div key={i} className={styles.proposal}>
                                <div className={styles.proposalHeading}><strong>{c.lemma ?? 'Лемма не установлена'}</strong>
                                    {c.classification && <span className={styles.badge}>{hypothesisKinds[c.classification]}</span>}
                                    {c.confidence && <span className={styles.badge}>Уверенность: {confidenceNames[c.confidence]}</span>}</div>
                                <p><b>Возможное значение: </b>{c.definition ?? 'Не установлено'}</p>
                                {(c.pos || c.grammar) && <p className={styles.meta}>{c.pos && <span>Часть речи: {c.pos}. </span>}{c.grammar}</p>}
                                <p className={styles.uncertainty}><b>Что проверить: </b>{c.uncertainty}</p>
                                <small>Основание: {c.evidenceWitnessIds.map(id => witnesses.find(w => w.id === id)?.surface ?? 'свидетельство в деле').join(', ')}</small>
                                {!d && c.lemma && !['reading-review', 'segmentation', 'abbreviation'].includes(c.classification ?? '') && <button type="button" onClick={() => {
                                    setProposal(c); setProposalKey(k => k + 1);
                                    setKind(c.classification === 'known-form' ? 'form' : c.classification === 'known-variant' ? 'variant' : 'new-lexeme');
                                    setMessage('Гипотеза подставлена в форму. Черновик ещё не сохранён, редакторские проверки не отмечены.');
                                }}>Подставить в форму черновика</button>}
                            </div>)}
                            <p>{a.output!.note}</p>
                            {a.output!.references?.length ? <details><summary>Внешние справки к гипотезам</summary><ul>{a.output!.references.map(ref => <li key={ref.url}><a href={ref.url} target="_blank" rel="noopener noreferrer">{ref.title}</a></li>)}</ul></details> : null}
                            <details><summary>Происхождение гипотезы</summary><p className={styles.meta}>{a.model} · {new Date(a.createdAt).toLocaleDateString('ru-RU')}</p><p className={styles.technical}>Вход: {a.inputHash} · Промпт: {a.promptHash}</p></details>
                        </div>)}
                    </section>
                    <h4>Редакторский черновик</h4>
                    <form key={item._id + ':' + item.revision + ':' + proposalKey} onSubmit={save}>
                        <label>Вид находки <select value={kind} onChange={e => setKind(e.target.value as keyof typeof kinds)}>{Object.entries(kinds).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
                        {!['new-lexeme', 'homonym'].includes(kind) && <label>ID существующей лексемы <input name="lexemeId" required defaultValue={d?.lexemeId} maxLength={24} /></label>}
                        <label>Начальная форма <input name="headword" required maxLength={120} defaultValue={d?.headword ?? proposal?.lemma ?? ''} /></label>
                        <label>Основание формы <select name="headwordStatus" defaultValue={d?.headwordStatus ?? 'reconstructed'}><option value="reconstructed">Восстановлена по контексту</option><option value="attested">Буквально засвидетельствована</option></select></label>
                        <label>Часть речи (пусто — неизвестна) <input name="pos" maxLength={40} defaultValue={d?.pos ?? proposal?.pos ?? ''} /></label>
                        <label>Грамматика (пусто — неизвестна) <input name="grammar" maxLength={150} defaultValue={d?.grammar ?? proposal?.grammar ?? ''} /></label>
                        <label>Статус значения <select name="definitionStatus" defaultValue={d?.definitionStatus ?? (proposal?.definition ? 'proposed' : 'unknown')}><option value="unknown">Не установлено</option><option value="proposed">Гипотеза</option><option value="confirmed">Подтверждено редактором</option></select></label>
                        <label>Значение <textarea name="definition" maxLength={1200} defaultValue={d?.definition ?? proposal?.definition ?? ''} /></label>
                        <h4>Свидетельства статьи (1–20)</h4>
                        {witnesses.map((w, i) => <div key={w.id} className={styles.witness}>
                            <label><input name="witnessIds" value={w.id} type="checkbox" defaultChecked={d ? d.witnessIds.includes(w.id) : i === 0} /> {w.surface} · {w.title} · {w.readiness}</label>
                            <blockquote style={{ whiteSpace: 'pre-wrap' }}>{w.context}</blockquote>
                            <p className={styles.technical}>{w.nativeRef.namespace}:{w.nativeRef.id} · UTF-16 {JSON.stringify(w.rawRanges)} · {w.bodyRevision.slice(0, 12)}</p>
                        </div>)}
                        <label>Проверка тождества и омонимии <textarea name="identityNote" required maxLength={2000} defaultValue={d?.identityNote} /></label>
                        <label>Обоснование леммы и других утверждений <textarea name="rationale" required maxLength={2000} defaultValue={d?.rationale} /></label>
                        <p className={styles.reviewHeading}>Проверено редактором:</p>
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

                    <details><summary>История статьи</summary><ol>{item.history.map(h => <li key={h.revision}>{h.revision} · {h.actor} · {h.action} · {h.reason}</li>)}</ol></details>
                    </details>
                </article>}
            </>}
            {canRelease && <button onClick={() => run(async () => { const release = await call({ view: 'corpus-release' });
                const url = URL.createObjectURL(new Blob([JSON.stringify(release, null, 2)], { type: 'application/json' }));
                const a = document.createElement('a'); a.href = url; a.download = 'corpus-source-' + release.version.slice(0, 12) + '.json'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
                setMessage('Экспортирован проверенный источник. Действующий словарь не изменён.'); })}>Экспорт принятого корпусного источника</button>}
        </fieldset>
    </section>;
}
