'use client';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { hypothesisKinds, type CorpusAnalysisView, type CorpusHypothesis } from '@/lib/csDictionary/corpusHypotheses';
import type { CorpusWitness } from '@/lib/csDictionary/corpusLexicon';
import styles from './editorial.module.css';
type Match = { id: string; name: string; pos: string; preview?: string };
const kinds = { 'new-lexeme': 'Самостоятельная лексема / имя', form: 'Форма известного слова', variant: 'Вариант известного слова' };
const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('ru');
export default function CorpusQuickReview({ witnesses, analyses, version, onConfirm }: {
    witnesses: CorpusWitness[]; analyses: CorpusAnalysisView[]; version: string;
    onConfirm: (data: Record<string, unknown>) => Promise<void>;
}) {
    const analysis = analyses.find(a => a.state === 'complete' && a.output?.candidates.length);
    const [index, setIndex] = useState(0);
    if (!analysis?.output) return <p>Готового разбора нет. Откройте расширенное редактирование.</p>;
    return <section className={styles.quick} aria-label="Быстрая проверка">
        {analysis.output.candidates.length > 1 && <label>Вариант разбора <select value={index} onChange={e => setIndex(Number(e.target.value))}>
            {analysis.output.candidates.map((c, n) => <option key={n} value={n}>{n + 1}. {c.lemma ?? 'Лемма не установлена'} — {c.definition ?? 'значение неизвестно'}</option>)}
        </select></label>}
        <QuickForm key={analysis._id + ':' + index} candidate={analysis.output.candidates[index]} witnesses={witnesses} version={version}
            onConfirm={data => onConfirm({ ...data, analysisId: analysis._id, candidateIndex: index })} />
    </section>;
}
function QuickForm({ candidate: c, witnesses, version, onConfirm }: {
    candidate: CorpusHypothesis; witnesses: CorpusWitness[]; version: string; onConfirm: (data: Record<string, unknown>) => Promise<void>;
}) {
    const [editing, setEditing] = useState(false), [kind, setKind] = useState<keyof typeof kinds>(c.classification === 'known-form' ? 'form' : c.classification === 'known-variant' ? 'variant' : 'new-lexeme');
    const [headword, setHeadword] = useState(c.lemma ?? ''), [pos, setPos] = useState(c.pos ?? ''), [grammar, setGrammar] = useState(c.grammar ?? ''), [definition, setDefinition] = useState(c.definition ?? '');
    const [query, setQuery] = useState(c.lemma ?? ''), [matches, setMatches] = useState<Match[]>([]), [selected, setSelected] = useState<Match>();
    const [searching, setSearching] = useState(false), [error, setError] = useState('');
    const [pending, setPending] = useState(false), [confirmationError, setConfirmationError] = useState('');
    const request = useRef(0), linked = kind !== 'new-lexeme';
    async function search(q: string, suggest = false) {
        const seq = ++request.current; setSearching(true); setSelected(undefined); setError(''); setMatches([]);
        try {
            const r = await fetch('/api/admin/cs-dictionary?' + new URLSearchParams({ view: 'corpus-links', version, q }), { cache: 'no-store' });
            const data = await r.json(); if (!r.ok) throw Error(data.error?.message ?? 'Поиск недоступен.');
            if (seq !== request.current) return;
            setMatches(data.items);
            const exact = (data.items as Match[]).filter(m => plain(m.name) === plain(q));
            if (suggest && exact.length === 1) setSelected(exact[0]);
        } catch (e) { if (seq === request.current) setError(e instanceof Error ? e.message : 'Ошибка поиска.'); }
        finally { if (seq === request.current) setSearching(false); }
    }
    function invalidateSearch() { ++request.current; }
    useEffect(() => {
        if (linked && c.lemma) void search(c.lemma, true);
        else { ++request.current; setSearching(false); setSelected(undefined); setMatches([]); setError(''); }
        return invalidateSearch;
        // Search is scoped to this proposal and dictionary version; typing does not choose a link.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [linked, version]);
    async function confirm(e: FormEvent) {
        e.preventDefault();
        if (pending) return;
        setPending(true); setConfirmationError('');
        try { await onConfirm({ kind, ...(linked && { lexemeId: selected?.id }), dictionaryVersion: version,
            edits: { headword, pos: pos || null, grammar: grammar || null, definition: definition || null } });
        } catch (e) { setConfirmationError(e instanceof Error ? e.message : 'Не удалось подтвердить разбор.'); }
        finally { setPending(false); }
    }
    return <>
        <div className={styles.proposalHeading}><h4>{headword || 'Лемма не установлена'}</h4><span className={styles.badge}>{c.classification ? hypothesisKinds[c.classification] : 'Контекстный разбор'}</span></div>
        <p>{definition || 'Значение не установлено'}</p>
        {(pos || grammar) && <p className={styles.meta}>{[pos, grammar].filter(Boolean).join(' · ')}</p>}
        {witnesses.filter(w => c.evidenceWitnessIds.includes(w.id)).map(w => <div key={w.id}><small>{w.surface} · {w.title}</small><blockquote>{w.context}</blockquote></div>)}
        <p className={styles.uncertainty}>{c.uncertainty}</p>
        <button type="button" aria-expanded={editing} onClick={() => setEditing(!editing)}>{editing ? 'Свернуть поля' : 'Редактировать'}</button>
        {editing && <div className={styles.quickFields}>
            <label>Тип записи <select value={kind} onChange={e => setKind(e.target.value as keyof typeof kinds)}>{Object.entries(kinds).map(([id, title]) => <option key={id} value={id}>{title}</option>)}</select></label>
            <label>Лемма <input value={headword} maxLength={120} onChange={e => setHeadword(e.target.value)} /></label>
            <label>Значение <textarea value={definition} maxLength={1200} onChange={e => setDefinition(e.target.value)} /></label>
            <label>Часть речи <input value={pos} maxLength={40} onChange={e => setPos(e.target.value)} /></label>
            <label>Грамматика <input value={grammar} maxLength={150} onChange={e => setGrammar(e.target.value)} /></label>
        </div>}
        {linked && <div className={styles.linkPicker}>
            <form onSubmit={e => { e.preventDefault(); void search(query); }}><label>Связать со словарной статьёй <input value={query} maxLength={120} onChange={e => { ++request.current; setSearching(false); setQuery(e.target.value); setSelected(undefined); setMatches([]); }} /></label><button type="submit" disabled={searching || !query.trim()}>Найти в словаре</button></form>
            {searching && <p role="status">Поиск статьи…</p>}{error && <p role="alert">{error}</p>}
            {selected ? <p className={styles.linked}><b>Связь: {selected.name}</b> · {selected.pos}{selected.preview && <small>{selected.preview}</small>} <button type="button" onClick={() => { setSelected(undefined); setEditing(true); }}>Выбрать другую</button></p> : matches.length ? <fieldset><legend>Выберите статью</legend>{matches.map(m => <label key={m.id}><input type="radio" name="quick-lexeme" value={m.id} onChange={() => setSelected(m)} />{m.name} · {m.pos}{m.preview && <small>{m.preview}</small>}<small>{m.id}</small></label>)}</fieldset> : !searching && !error && <p className={styles.meta}>Статья не выбрана. Найдите её по лемме или измените тип записи.</p>}
        </div>}
        <form onSubmit={confirm}>
            <p className={styles.meta}>Подтверждая, вы принимаете показанные лемму, грамматику, значение и связь. Пустое значение останется неизвестным. Публикация в словаре — отдельный выпуск.</p>
            <button type="submit" disabled={pending || !headword.trim() || linked && (!selected || searching)}>{pending ? 'Подтверждаем…' : 'Подтвердить разбор'}</button>
            {pending && <p role="status">Сохраняем решение редактора…</p>}
            {confirmationError && <p className={styles.notice} role="alert">{confirmationError}</p>}
        </form>
    </>;
}
