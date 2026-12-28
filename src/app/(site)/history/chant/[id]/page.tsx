import { sticheraVariants, variantHref } from "@/lib/textVariants";
import { irmosLink } from "@/lib/irmoi";
import HistoryArticle from "../../HistoryArticle";
import { notFound } from "next/navigation";
import { historyComparison } from "@/lib/comparisonLinks";
import { chantHistory } from "@/lib/hymnHistory";
import { nativeChantHref } from "@/lib/reader/legacyLink";
import { bookLanguageShort } from "@/utils/bookLanguages";
import { BOOK_LABELS, UNIT_LABELS } from "@/utils/chantLabels";
import { Authors, HistoryBack, service, type Props } from "../../shared";

function opening(text: string) {
    return text.length > 85 ? text.slice(0, 85).replace(/\s+\S*$/, "") + "…" : text;
}

export const dynamic = "force-dynamic";
export const metadata = { title: "История и связи песнопения", robots: { index: false } };

export default function History({ params: { id }, searchParams }: Props) {
    if (!/^\d+$/.test(id)) notFound();
    const data = chantHistory(Number(id), searchParams.dataset || "");
    if (!data) notFound();
    const { chant, authors, series, source, repeats, translations } = data;
    const variants = chant.unit === "stichera" && sticheraVariants(Number(id), searchParams.dataset || "");
    const comparison = variants && variantHref("stichera", variants, searchParams);
    const unit = UNIT_LABELS[chant.unit] || "песнопение";
    const context = (r: typeof chant | (typeof repeats)[number]) =>
        [
            r.book && !r.memory?.startsWith(BOOK_LABELS[r.book]) && BOOK_LABELS[r.book],
            r.memory,
            service(r.service, r.kind),
            r.ode && "песнь " + r.ode,
        ]
            .filter(Boolean)
            .join(" · ");
    return (
        <HistoryArticle>
            <HistoryBack kind="chant" id={id} params={searchParams}/>
            <p className="mt-5 text-sm tracking-wide text-slate-500">История и связи</p>
            <h1>{opening(chant.text)}</h1>
            <p>
                {unit.charAt(0).toUpperCase() + unit.slice(1)} · {context(chant)} ·{" "}
                {bookLanguageShort(chant.language)}
            </p>
            <a href={nativeChantHref(id)}>Открыть песнопение →</a>
            {variants && comparison && (
                <p id="variants" className="scroll-mt-24">
                    <a href={comparison}>Сравнить варианты ({variants.choices.length}) →</a>
                </p>
            )}
            {chant.unit === "irmos" && chant.ode && chant.canonId && (
                <p id="irmoi" className="scroll-mt-24">
                    <a href={irmosLink(chant.language, chant.ode, chant.text, chant.canonId, "chant", id, searchParams)}>
                        Ирмос в указателе →
                    </a>
                </p>
            )}
            {chant.canonId && (
                <p>
                    <a href={`/canons/${chant.canonId}`}>Читать канон целиком →</a>
                </p>
            )}
            <Authors items={authors} />
            {!!translations.length && (
                <>
                    <h2>На других языках</h2>
                    {translations.some((t) => t.method === "edition") && (
                        <p>Издатель связал эти строки общим ключом в своём издании.</p>
                    )}
                    <ul>
                        {translations.map((t) => (
                            <li key={t.id} id={"translation-" + t.id} className="scroll-mt-24">
                                <a href={nativeChantHref(t.id)}>
                                    {bookLanguageShort(t.language)} · {t.edition || context(t)} →
                                </a>{" "}
                                <a className="inline-block underline underline-offset-4"
                                   href={historyComparison(id, searchParams.dataset!, t.id, searchParams)}
                                   aria-label={`Сравнить · ${t.edition || bookLanguageShort(t.language)}`}>
                                    Сравнить →
                                </a>
                            </li>
                        ))}
                    </ul>
                </>
            )}
            {chant.label && !authors.some((a) => a.evidence === chant.label) && (
                <>
                    <h2>Надписание группы</h2>
                    <blockquote>{chant.label}</blockquote>
                </>
            )}
            {chant.model && <p>Подобен · {chant.model}</p>}
            {source && !authors.some((a) => a.source === source) && (
                <p>
                    <a href={source} target="_blank" rel="noopener noreferrer">
                        Открыть источник ↗
                    </a>
                </p>
            )}
            {series.length > 1 && (
                <>
                    <h2>{chant.unit === "stichera" ? "Стихиры этой группы" : "Песнопения этой группы"}</h2>
                    <ol className="list-decimal pl-5">
                        {series.map((s) => (
                            <li key={s.id}>
                                {s.unit !== chant.unit && <span>{UNIT_LABELS[s.unit]} · </span>}
                                {s.id === chant.id ? (
                                    <strong aria-current="true">{opening(s.text)}</strong>
                                ) : (
                                    <a href={nativeChantHref(s.id)}>{opening(s.text)}</a>
                                )}
                            </li>
                        ))}
                    </ol>
                </>
            )}
            {!!repeats.length && (
                <>
                    <h2>Где ещё встречается этот текст</h2>
                    <p>Текст строки совпадает полностью.</p>
                    <ul>
                        {repeats.map((r) => (
                            <li key={r.id}>
                                <a href={nativeChantHref(r.id)}>{context(r)} →</a>
                            </li>
                        ))}
                    </ul>
                </>
            )}
        </HistoryArticle>
    );
}
