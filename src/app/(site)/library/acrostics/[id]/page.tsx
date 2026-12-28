import { notFound } from "next/navigation";
import { acrostics, acrosticsPath, markedLines, matchesInitial, spacedLetters } from "@/lib/acrostics";
import { languageLabel, type Params } from "@/lib/irmoi";
import { historyHref } from "@/lib/textHistory";
import { canonHistory } from "@/lib/hymnHistory";
import { MARKER_LABELS } from "@/utils/chantLabels";
import { Authors } from "../../../history/shared";
import styles from "../../irmoi/irmoi.module.css";
import local from "../acrostics.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Краегранесие канона", robots: { index: false } };
export default function Page({
    params: { id },
    searchParams: p,
}: {
    params: { id: string };
    searchParams: Params;
}) {
    const all = acrostics(),
        r = all.get(id);
    if (!r) notFound();
    const history = canonHistory(id);
    const source = r.source ? all.get(r.source) : null;
    const via = typeof p.via === "string" ? all.get(p.via) : null;
    const back: Record<string, string> = {},
        query = new URLSearchParams();
    for (const [k, v] of Object.entries(p))
        if (typeof v === "string") {
            if (k.startsWith("back.")) back[k.slice(5)] = v;
            if (k !== "via") query.set(k, v);
        }
    const origin = via && (via.source === id || r.source === via.id) ? via : null;
    const parallels = r.language === "grc" ? [...all.values()].filter((item) => item.source === id) : [];
    const index = new URLSearchParams();
    for (const key of ["q", "language", "kind", "tone", "page", "book"])
        if (query.has(key)) index.set(key, query.get(key)!);
    const href = origin
        ? acrosticsPath + "/" + encodeURIComponent(origin.id) + (query.size ? "?" + query : "") + "#parallel"
        : p.from === "history"
          ? historyHref("canon", id, back) + "#acrostic"
          : acrosticsPath + (index.size ? "?" + index : "") + "#acrostic-" + encodeURIComponent(id);
    query.set("via", id);
    const lines = markedLines(r);
    const printed = r.kind === "printed";
    const songs = new Map<number, typeof lines>();
    for (const line of lines) {
        const group = songs.get(line.ode) ?? [];
        group.push(line);
        songs.set(line.ode, group);
    }
    const read = (line: (typeof lines)[number]) =>
        printed || matchesInitial(line.text, line.letter) ? line.letter : "?";
    const letters = lines.map(read).join("");
    const lang = r.language.split("_")[0];
    return (
        <>
            <nav className="flex flex-wrap justify-between gap-3">
                <a href={href}>
                    ←{" "}
                    {origin
                        ? origin.language === "grc"
                            ? "К греческой записи"
                            : "К славянской записи"
                        : p.from === "history"
                          ? "К истории"
                          : "К результатам поиска"}
                </a>
                {(origin || p.from === "history") && <a href={acrosticsPath}>Все краегранесия →</a>}
            </nav>
            <h1>Краегранесие</h1>
            <p className={styles.meta}>
                {languageLabel(r.language)} · {r.label}
            </p>
            {r.phrase && (
                <p className={styles.full} lang={lang}>
                    {r.phrase}
                </p>
            )}
            {r.notice && (
                <details className="my-3" open={!r.phrase}>
                    <summary className="cursor-pointer">Помета греческой книги</summary>
                    <p lang="grc">{r.notice}</p>
                </details>
            )}
            {source && (
                <section id="parallel" className="scroll-mt-24">
                    <h2>Греческая параллель</h2>
                    <p className={styles.full} lang={source.phrase ? "grc" : "ru"}>
                        {source.title}
                    </p>
                    <p>
                        Пара подобрана по месту в службе той же памяти. Буквы относятся к греческому канону. Для
                        проверки откройте его строфы.
                    </p>
                    {!origin && (
                        <a
                            className="inline-block py-3"
                            href={acrosticsPath + "/" + encodeURIComponent(source.id) + "?" + query}
                        >
                            Открыть греческую запись →
                        </a>
                    )}
                </section>
            )}
            {r.kind === "heading" && (
                <p className="my-4">
                    В книге есть надписание. Надёжно сопоставить его с начальными буквами строф по этой записи пока
                    нельзя.
                </p>
            )}
            {lines.length > 0 && (
                <>
                    <h2>{printed ? "Буквы из книги" : "Начальные буквы строф"}</h2>
                    <p className={styles.meta}>
                        {printed
                            ? "Греческие буквы напечатаны при строфах славянского текста. Они не обязаны совпадать с его начальными буквами."
                            : r.kind === "exact"
                              ? "В отмеченных строфах фраза совпала целиком. При сверке не учитываются знаки, ударения и варианты написания букв."
                              : "Показаны только отмеченные в базе строфы. По ним нельзя подтвердить надписание целиком."}
                    </p>
                    <p className={local.letters} lang={printed ? "grc" : lang}>
                        {r.kind === "exact" && r.phrase ? spacedLetters(r.phrase, letters) : letters}
                    </p>
                    {letters.includes("?") && (
                        <p className={styles.meta}>
                            Знак «?» означает, что начальную букву не удалось подтвердить по тексту.
                        </p>
                    )}
                    <h2>По песням</h2>
                    {[...songs].map(([n, group], i) => (
                        <details key={n} className={local.song} open={i === 0}>
                            <summary>
                                <span>Песнь {n}</span>
                                <b lang={printed ? "grc" : lang}>{group.map(read).join("")}</b>
                            </summary>
                            {group.map((line) => (
                                <div key={line.id} className={local.line}>
                                    <span className={local.letter}>{read(line)}</span>
                                    <div>
                                        <small className={styles.meta}>
                                            {line.unit === "irmos"
                                                ? "Ирмос"
                                                : MARKER_LABELS[line.marker || ""] || "Тропарь"}
                                        </small>
                                        <p lang={lang}>{line.text || "Текст строфы недоступен"}</p>
                                    </div>
                                </div>
                            ))}
                        </details>
                    ))}
                </>
            )}
            {!origin && parallels.length > 0 && (
                <section id="parallel" className="scroll-mt-24">
                    <h2>Славянские параллели</h2>
                    <p className={styles.meta}>Возможное соответствие по месту в службе той же памяти.</p>
                    {parallels.map((item) => (
                        <a
                            key={item.id}
                            className={styles.opening}
                            href={acrosticsPath + "/" + encodeURIComponent(item.id) + "?" + query}
                        >
                            {item.phrase || item.label}&nbsp;→
                        </a>
                    ))}
                </section>
            )}
            <div className="my-5 flex flex-wrap gap-4">
                <a href={"/canons/" + encodeURIComponent(id)}>Читать канон →</a>
                {history && (origin || p.from !== "history") && (
                    <a href={historyHref("canon", id, {}) + "#acrostic"}>История и связи →</a>
                )}
            </div>
            {history && <Authors items={history.authors} />}
            {!history?.authors.length && r.creator && <p>{r.creator}</p>}
        </>
    );
}
