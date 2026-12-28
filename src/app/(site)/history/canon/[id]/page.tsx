import { historyWithScripture } from "@/lib/canonScripture";
import { acrostics, acrosticsPath } from "@/lib/acrostics";
import { relatedCanons, relatedHref } from "@/lib/relatedCanons";
import { irmosLink } from "@/lib/irmoi";
import { canonHref, canonOptions } from "@/lib/canonComparison";
import HistoryArticle from "../../HistoryArticle";
import { notFound } from "next/navigation";
import { bookLanguageShort } from "@/utils/bookLanguages";
import { CANON_ROLE_LABELS } from "@/utils/chantLabels";
import { Authors, HistoryBack, service, type Props } from "../../shared";

function context(c: { service: string; role: string | null; tone: number | null }) {
    return [service(c.service), c.role && CANON_ROLE_LABELS[c.role], c.tone && `глас ${c.tone}`]
        .filter(Boolean)
        .join(" · ");
}

export const dynamic = "force-dynamic";
export const metadata = { title: "История и связи канона", robots: { index: false } };

export default async function History({ params: { id }, searchParams }: Props) {
    const data = await historyWithScripture(id);
    if (!data) notFound();
    const { canon, authors, others, irmoi, scripture } = data;
    const acrostic = acrostics().get(id);
    const first = canonOptions(id)[0];
    const entries = canon.odesList.flatMap(o => o.irmos.flatMap((line, i) =>
        line.reference || !line.text.trim() ? [] : [{ ode: o.ode, line, position: i + 1 }]
    ));
    const related = entries.length >= 5 ? relatedCanons(id) : [];
    const query = new URLSearchParams();
    const contextParams = new URLSearchParams();
    for (const [k,v] of Object.entries(searchParams)) {
        if (typeof v === "string" && v) {
            query.set("back." + k, v);
            contextParams.set(k, v);
        }
    }
    return (
        <HistoryArticle>
            <HistoryBack kind="canon" id={id} params={searchParams}/>
            <p className="mt-5 text-sm tracking-wide text-slate-500">История и связи</p>
            <h1>{canon.memory || "Канон"}</h1>
            <p>
                Канон · {context(canon)} · {bookLanguageShort(canon.language)}
            </p>
            <a href={`/canons/${id}`}>Читать канон →</a>
            {first && <a className="ml-4 inline-block" id="compare" href={canonHref(id,first.id)+(query.size?"&"+query:"")}>
                Сравнить на других языках →
            </a>}
            {scripture && (
                <p id="scripture" className="mt-3 scroll-mt-24">
                    <a href={`/history/canon/${encodeURIComponent(id)}/scripture` + (contextParams.size ? "?" + contextParams : "")}>
                        Писание в каноне →
                    </a>
                </p>
            )}
            {!!entries.length && (
                <details id="irmoi" className="mt-4 scroll-mt-24" open={searchParams.showIrmoi === "1"}>
                    <summary className="cursor-pointer">Ирмосы канона ({entries.length})</summary>
                    <ul className="divide-y">
                        {entries.map(({ ode, line, position }) => (
                            <li key={line.itemId}>
                                <a href={irmosLink(canon.language, ode, line.text, id, "canon", id, searchParams)}>
                                    Песнь {ode}{position > 1 && " · Ирмос " + position} · {line.text.length > 78 ? line.text.slice(0, 78) + "…" : line.text} →
                                </a>
                            </li>
                        ))}
                    </ul>
                </details>
            )}
            {related.length > 0 && (
                <p id="related" className="mt-3 scroll-mt-24">
                    <a href={relatedHref(id, related[0].id, query)}>
                        Родственные каноны по ирмосам ({related.length}) →
                    </a>
                </p>
            )}
            <Authors items={authors} />
            {canon.creator && !authors.some((a) => a.evidence === canon.creator) && (
                <>
                    <h2>Надписание</h2>
                    <blockquote>{canon.creator}</blockquote>
                </>
            )}
            {acrostic && (
                <>
                    <h2 id="acrostic" className="scroll-mt-24">Краегранесие</h2>
                    {acrostic.phrase && <blockquote>{acrostic.phrase}</blockquote>}
                    <a href={acrosticsPath + "/" + encodeURIComponent(id) + "?from=history" + (query.size ? "&" + query : "")}>
                        {acrostic.kind === "parallel" ? "Посмотреть греческую параллель" :
                            acrostic.letters ? "Разобрать по строфам" : "Открыть в указателе"} →
                    </a>
                </>
            )}
            {!!irmoi.length && (
                <>
                    <h2>Ирмосы из других канонов</h2>
                    <ul>
                        {irmoi.map((i) => (
                            <li key={i.ode + i.id}>
                                <a href={`/canons/${i.id}`}>
                                    Песнь {i.ode} · {i.opening || "Открыть канон"} →
                                </a>
                            </li>
                        ))}
                    </ul>
                </>
            )}
            {!!others.length && (
                <>
                    <h2>Другие каноны той же памяти</h2>
                    <ul className="divide-y">
                        {others.map((c) => (
                            <li key={c.id}>
                                <p className="text-sm text-slate-600">{context(c)}</p>
                                <a href={`/canons/${c.id}`}>{c.opening || "Читать канон"} →</a>
                            </li>
                        ))}
                    </ul>
                </>
            )}
        </HistoryArticle>
    );
}
