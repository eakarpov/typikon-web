import React from "react";
import type { OrdoStep } from "@/lib/ordo";
import type { ServiceEcho } from "@/lib/ordoWeb";

export default function ServiceEchoes({ steps, echoes }: { steps: OrdoStep[]; echoes?: ServiceEcho[] }) {
    if (!echoes?.length) return null;
    // applyView keeps the original step indices. Deduplicate only after
    // filtering, so a hidden first occurrence never hides a visible repeat.
    const groups = new Map<string, { part?: string; refs: Map<string, string> }>();
    for (const { step, quote, href, label } of echoes) {
        const source = steps[step];
        if (!source || source.display === "hidden" || source.display === "cue") continue;
        const group = groups.get(quote) ?? { part: source.label, refs: new Map<string, string>() };
        group.refs.set(href, label);
        groups.set(quote, group);
    }
    if (!groups.size) return null;

    return <details key={Array.from(groups.keys()).join("\n")} className="my-3 font-serif text-sm print:hidden">
        <summary className="cursor-pointer py-2 text-slate-600">Писание в этой службе</summary>
        <p className="text-xs text-slate-500">«Отзвуки» нашли дословные совпадения от пяти слов в песнопениях.
            Стихи откроются в новой вкладке.</p>
        <ul className="mt-2 space-y-3">
            {Array.from(groups, ([quote, { part, refs }]) => <li key={quote}>
                {part && <div className="text-xs text-slate-500">{part}</div>}
                <blockquote className="my-1 break-words">«{quote}»</blockquote>
                <div className="flex flex-wrap gap-x-3 gap-y-1">
                    {Array.from(refs, ([href, label]) => <a key={href} href={href} target="_blank"
                        rel="noopener noreferrer" className="text-sky-800 underline underline-offset-2">{label}</a>)}
                </div>
            </li>)}
        </ul>
    </details>;
}
