'use client';
import { useMemo } from "react";
import { useSearchParams } from "next/navigation";
import { editQuery } from "@/lib/webQuery";
import type { OrdoOptions } from "@/lib/ordo";
import { type ViewChoice } from "@/lib/ordoView";
import { VIEW_PARAM } from "./params";

interface Props {
    options: OrdoOptions;
    choices: ViewChoice[];
    defaultView: string;
    ustav: string;
    lang: string;
    rubricLang?: string;
    hasVigil: boolean;
    razdelno: boolean;
}

const SELECT = "w-full border rounded px-1 py-0.5 text-sm font-serif bg-white";
const LABEL = "text-[11px] text-slate-500 font-serif";

const Controls = ({ options, choices, defaultView, ustav, lang, rubricLang, hasVigil, razdelno }: Props) => {
    const searchParams = useSearchParams();
    const params = useMemo(() => searchParams ?? new URLSearchParams(), [searchParams]);

    const push = (changes: Record<string, string>) => editQuery(next => {
        for (const [key, value] of Object.entries(changes)) {
            if (value) next.set(key, value); else next.delete(key);
        }
    });

    const setView = (view: string) => editQuery(next => {
        if (view === defaultView) next.delete(VIEW_PARAM); else next.set(VIEW_PARAM, view);
    }, true);

    const view = params.get(VIEW_PARAM) || defaultView;

    return (
        <div className="flex flex-col gap-2">
            <label className="flex flex-col gap-0.5">
                <span className={LABEL}>Подача</span>
                <select className={SELECT} value={view} onChange={e => setView(e.target.value)}>
                    {choices.map(c => <option key={c.key} value={c.key}>{c.label}</option>)}
                </select>
            </label>
            <label className="flex flex-col gap-0.5">
                <span className={LABEL}>Устав</span>
                {/* Смена устава сбрасывает вариант: ключи вариантов у уставов свои */}
                <select className={SELECT} value={ustav}
                        onChange={e => push({ ustav: e.target.value, variant: "", service: "", part: "" })}>
                    {options.ustavy.map(u => <option key={u.ustav} value={u.ustav}>{u.label}</option>)}
                </select>
            </label>
            <label className="flex flex-col gap-0.5">
                <span className={LABEL}>Язык богослужебных текстов</span>
                <select className={SELECT} value={lang} onChange={e => push({ lang: e.target.value })}>
                    {options.languages.map(l => <option key={l.key} value={l.key}>{l.label}</option>)}
                </select>
            </label>
            {rubricLang && (
                <label className="flex flex-col gap-0.5">
                    <span className={LABEL}>Язык указаний</span>
                    <select className={SELECT} value={rubricLang}
                            onChange={e => push({ lang, rubric_lang: e.target.value })}>
                        {options.rubricLanguages.map(l => <option key={l.key} value={l.key}>{l.label}</option>)}
                    </select>
                </label>
            )}
            <div className="flex flex-col gap-1 text-sm font-serif mt-1">
                {/* Та же строка на других языках — подстрочником. Состав службы
                    она НЕ меняет: устав решил его до переводов. */}
                <label className="flex gap-1 items-baseline"
                       title="Под каждой строкой — она же в других книгах. ⇄ — перевод заявлен издателем, ~ — только то же место">
                    <input type="checkbox" checked={!!params.get("parallel")}
                           onChange={e => push({ parallel: e.target.checked ? "all" : "" })} />
                    языки рядом
                </label>
                <label className="flex gap-1 items-baseline">
                    <input type="checkbox" checked={params.get("psalms") === "1"}
                           onChange={e => push({ psalms: e.target.checked ? "1" : "" })} />
                    тексты псалмов
                </label>
                {hasVigil && (
                    // «Идеже всенощных не бывает» (гл. 7): вечерня и утреня
                    // порознь — уставная возможность, а не наша поправка.
                    <label className="flex gap-1 items-baseline">
                        <input type="checkbox" checked={razdelno}
                               onChange={e => push({ bdenie: e.target.checked ? "0" : "" })} />
                        вечерня и утреня раздельно, без бдения
                    </label>
                )}
            </div>
        </div>
    );
};

export default Controls;
