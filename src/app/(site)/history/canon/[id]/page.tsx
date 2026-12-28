import HistoryArticle from "../../HistoryArticle";
import { notFound } from "next/navigation";
import { canonHistory } from "@/lib/hymnHistory";
import { backHref } from "@/lib/textHistory";
import { bookLanguageShort } from "@/utils/bookLanguages";
import { CANON_ROLE_LABELS } from "@/utils/chantLabels";
import { Authors, service, type Props } from "../../shared";

function context(c: { service: string; role: string | null; tone: number | null }) {
    return [service(c.service), c.role && CANON_ROLE_LABELS[c.role], c.tone && `глас ${c.tone}`]
        .filter(Boolean)
        .join(" · ");
}

export const dynamic = "force-dynamic";
export const metadata = { title: "История и связи канона", robots: { index: false } };

export default function History({ params: { id }, searchParams }: Props) {
    const data = canonHistory(id);
    if (!data) notFound();
    const { canon, authors, others, irmoi } = data;
    return (
        <HistoryArticle>
            <a href={backHref("canon", id, searchParams)}>← К результатам поиска</a>
            <p className="mt-5 text-sm tracking-wide text-slate-500">История и связи</p>
            <h1>{canon.memory || "Канон"}</h1>
            <p>
                Канон · {context(canon)} · {bookLanguageShort(canon.language)}
            </p>
            <a href={`/canons/${id}`}>Читать канон →</a>
            <Authors items={authors} />
            {canon.creator && !authors.some((a) => a.evidence === canon.creator) && (
                <>
                    <h2>Надписание</h2>
                    <blockquote>{canon.creator}</blockquote>
                </>
            )}
            {canon.acrostic && (
                <>
                    <h2>Краегранесие</h2>
                    <p>
                        Фраза, которую образуют начальные буквы строф в оригинале. В переводе она может не
                        сохраниться.
                    </p>
                    <blockquote>{canon.acrostic}</blockquote>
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
