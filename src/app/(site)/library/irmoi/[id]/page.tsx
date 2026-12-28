import { irmosVariants, variantHref } from "@/lib/textVariants";
import { notFound } from "next/navigation";
import { filters, irmoi, irmoiPath, languageLabel, placeLabel, troparionOpenings, type Params } from "@/lib/irmoi";
import { historyHref } from "@/lib/textHistory";
import styles from "../irmoi.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Ирмос и его употребление в канонах", robots: { index: false } };
export default function Page({ params, searchParams: p }: { params: { id: string }; searchParams: Params }) {
    if (!/^[a-f0-9]{32}$/.test(params.id)) notFound();
    const entry = irmoi().get(params.id);
    if (!entry) notFound();
    const { language, ode, places, id, text } = entry;
    const variants = irmosVariants(entry);
    const comparison = variants && variantHref("irmos", variants, p);
    const openings = troparionOpenings(entry);
    const q = filters(p);
    const index = irmoiPath + (q.size ? "?" + q : "") + "#irmos-" + id;
    const history =
        (p.from === "canon" || p.from === "chant") &&
        typeof p.id === "string" &&
        places.some((r) => (p.from === "canon" ? r.canon === p.id : String(r.itemId) === p.id));
    const context: Record<string, string> = {};
    for (const [k, v] of Object.entries(p))
        if (k.startsWith("back.") && typeof v === "string") context[k.slice(5)] = v;
    if (p.from === "canon") context.showIrmoi = "1";
    const origin = history
        ? historyHref(p.from === "canon" ? "canon" : "chant", String(p.id), context, context.dataset) + "#irmoi"
        : index;
    const matches = (r: (typeof places)[number]) =>
        (!q.has("book") || q.get("book") === r.book) && (!q.has("tone") || q.get("tone") === String(r.tone));
    const back = new URLSearchParams({ fromIrmos: id });
    for (const [key, value] of Object.entries(p))
        if (typeof value === "string" && key !== "fromIrmos" && key !== "place") back.set(key, value);
    const selected = places.filter(matches),
        other = places.filter((r) => !matches(r));
    function list(rows: typeof places) {
        return (
            <ul>
                {rows.map((r) => (
                    <li id={"place-" + r.itemId} key={r.canon + "/" + r.position}>
                        <a
                            className="text-lg"
                            href={
                                "/canons/" +
                                encodeURIComponent(r.canon) +
                                "?" +
                                back +
                                "&place=" +
                                r.itemId +
                                "#irmos-" +
                                ode +
                                "-" +
                                r.position
                            }
                        >
                            {placeLabel(r)} →
                        </a>
                        {openings.has(r.canon) && (
                            <p>
                                Тропарь ·{" "}
                                <span lang={language.split("_")[0]} data-church={language === "cu"}>
                                    {openings.get(r.canon)}
                                </span>
                            </p>
                        )}
                        <div className={styles.meta}>
                            Песнь {ode}
                            {r.position > 1 && " · Ирмос " + r.position}
                            {!!r.borrowed && " · Текст по ссылке"}
                        </div>
                    </li>
                ))}
            </ul>
        );
    }
    return (
        <>
            <nav className="flex flex-wrap justify-between gap-3">
                <a href={origin}>{history ? "← К истории" : "← К результатам поиска"}</a>
                {history && <a href={irmoiPath}>Все ирмосы →</a>}
            </nav>
            <h1>Ирмос · Песнь {ode}</h1>
            <p className={styles.meta}>{languageLabel(language)}</p>
            <p className={styles.full} lang={language.split("_")[0]} dir="auto" data-church={language === "cu"}>
                {text}
            </p>
            <p className={styles.meta}>
                {entry.limited
                    ? "Краткая запись. По ней нельзя надёжно установить совпадение с другими канонами."
                    : "Вместе показаны только дословные совпадения на одном языке с одинаковым номером песни."}
            </p>
            {variants && comparison && (
                <p id="variants" className="scroll-mt-24">
                    <a href={comparison}>Сравнить варианты ({variants.choices.length}) →</a>
                </p>
            )}
            <h2>Где встречается</h2>
            <p className={styles.meta}>
                Канонов — {entry.count}
                {places.length !== entry.count && " · Упоминаний — " + places.length}
            </p>
            {other.length > 0 && (
                <p className="my-3">
                    {selected.length ? "По выбранным фильтрам" : "По выбранным фильтрам мест нет"}
                </p>
            )}
            {list(selected)}
            {other.length > 0 && (
                <details>
                    <summary className="cursor-pointer py-3">Другие места в канонах ({other.length})</summary>
                    {list(other)}
                </details>
            )}
        </>
    );
}
