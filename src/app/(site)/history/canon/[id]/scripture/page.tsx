import { notFound } from "next/navigation";
import { canonScripture, type Parallel } from "@/lib/canonScripture";
import { getCanon } from "@/lib/canons";
import { historyHref } from "@/lib/textHistory";
import { echoesHref, verseHref } from "@/lib/citations";
import { canonBook, canonBookName } from "@/utils/bibleCanon";
import { csFontVariables } from "@/utils/font";
import HistoryArticle from "../../../HistoryArticle";
import { service, type Props } from "../../../shared";

export const dynamic = "force-dynamic";
export const metadata = { title: "Писание в каноне", robots: { index: false } };

function Highlight({ spans, code }: { spans: Parallel["source"]; code: string }) {
    const text = spans[0].text;
    const clean = (s: string) => s.replace(/\s*\/+/g, " ");
    return (
        <p
            className="text-lg leading-loose"
            lang={code === "cs-eliz" ? "cu" : "grc"}
            style={code === "cs-eliz" ? { fontFamily: "var(--cs-font,var(--font-monomakh)),serif" } : undefined}
        >
            {spans.map(({ start, end }, i) => (
                <span key={start}>
                    {clean(text.slice(spans[i - 1]?.end ?? 0, start))}
                    <mark className="bg-amber-100 text-inherit">{clean(text.slice(start, end))}</mark>
                </span>
            ))}
            {clean(text.slice(spans[spans.length - 1].end))}
        </p>
    );
}

function Passage({ line, code }: { line: Parallel; code: string }) {
    const verses = line.verses.map((v) => {
        const { canonId, chapter, verse } = v.ref;
        return (
            <blockquote key={v.address}>
                <a href={verseHref(v.ref).replace("#", "?v=" + code + "#")}>
                    {canonBookName(canonId)} {chapter}:{verse} · В главе →
                </a>
                {(v.chapter !== chapter || v.verse !== verse) && (
                    <span className="text-sm text-slate-600">
                        {" "}
                        (в издании {v.chapter}:{v.verse})
                    </span>
                )}
                <Highlight spans={[v]} code={code} />
                <a className="text-sm" href={echoesHref(v.ref)}>
                    Где ещё звучит этот стих →
                </a>
            </blockquote>
        );
    });
    return (
        <div className="py-3">
            <p className="text-sm text-slate-600">{line.label}</p>
            <Highlight spans={line.source} code={code} />
            {verses[0]}
            {verses.length > 1 && (
                <details>
                    <summary className="cursor-pointer py-2 text-red-900">
                        Ещё в Писании ·{" "}
                        {line.verses
                            .slice(1)
                            .map((v) => canonBook(v.ref.canonId)?.abbr + " " + v.ref.chapter + ":" + v.ref.verse)
                            .join(", ")}
                    </summary>
                    {verses.slice(1)}
                </details>
            )}
        </div>
    );
}

export default async function Scripture({ params: { id }, searchParams }: Props) {
    const canon = getCanon(id);
    if (!canon) notFound();
    const data = await canonScripture(canon);
    if (!data) notFound();
    return (
        <HistoryArticle>
            <a href={historyHref("canon", id, searchParams) + "#scripture"}>← История и связи</a>
            <h1>Писание в каноне</h1>
            <a href={"/canons/" + encodeURIComponent(id)}>
                {[
                    canon.memory || "Канон",
                    service(canon.service),
                    canon.tone && !canon.memory?.includes("глас " + canon.tone) && "глас " + canon.tone,
                ]
                    .filter(Boolean)
                    .join(" · ")}{" "}
                →
            </a>
            <p className="mt-3 text-slate-600">
                Выделены совпадения от пяти слов подряд. Общая фраза может встречаться в разных книгах и не всегда
                означает прямую цитату.
            </p>
            <p className="mt-1 text-sm text-slate-500">{data.title}</p>
            {data.songs.length > 1 && (
                <nav aria-label="Песни с совпадениями" className="mt-4 flex flex-wrap items-center gap-2">
                    Песни
                    {data.songs.map(({ ode }) => (
                        <a
                            key={ode}
                            aria-label={"Песнь " + ode}
                            className="rounded-full border px-4 py-2"
                            href={"#ode-" + ode}
                        >
                            {ode}
                        </a>
                    ))}
                </nav>
            )}
            <div className={csFontVariables}>
                {data.songs.map(({ ode, parallels }) => {
                    const lines = parallels.map((line) => (
                        <Passage key={line.itemId} line={line} code={data.code} />
                    ));
                    return (
                        <section key={ode} id={"ode-" + ode} className="scroll-mt-24">
                            <h2>Песнь {ode}</h2>
                            <div className="divide-y">{lines.slice(0, 3)}</div>
                            {lines.length > 3 && (
                                <details>
                                    <summary className="cursor-pointer py-2 text-red-900">
                                        Остальные строки песни ({lines.length - 3})
                                    </summary>
                                    <div className="divide-y">{lines.slice(3)}</div>
                                </details>
                            )}
                        </section>
                    );
                })}
            </div>
        </HistoryArticle>
    );
}
