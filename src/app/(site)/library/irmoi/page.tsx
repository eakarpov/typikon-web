import { irmosVariants } from "@/lib/textVariants";
import { irmoiPath, searchIrmoi, languageLabel, type Params } from "@/lib/irmoi";
import { BOOK_LABELS } from "@/utils/chantLabels";
import styles from "./irmoi.module.css";

export const dynamic = "force-dynamic";
export const metadata = {
    title: "Ирмосы · Библиотека",
    description: "Поиск ирмосов по словам, языку, книге, гласу канона и номеру песни.",
};

export default function Page({ searchParams }: { searchParams: Params }) {
    const { query, page, pages, total, items, href, languages, available } = searchIrmoi(searchParams);
    function select(name: string, label: string, choices: string[], caption: (s: string) => string = (s) => s) {
        return (
            <label>
                {label}
                <select name={name} defaultValue={query.get(name) || ""}>
                    <option value="">Все</option>
                    {choices.map((v) => (
                        <option key={v} value={v}>
                            {caption(v)}
                        </option>
                    ))}
                </select>
            </label>
        );
    }
    const numbers = Array.from({ length: 9 }, (_, i) => String(i + 1));
    return (
        <>
            <a href="/library">← Библиотека</a>
            <h1 id="top" className="scroll-mt-24">
                Ирмосы
            </h1>
            <p>Найдите ирмос по первым словам или фразе и посмотрите, в каких канонах он встречается.</p>
            {!available ? (
                <p className="my-4">Указатель временно недоступен.</p>
            ) : (
                <>
                    <form role="search">
                        <div className="flex gap-2">
                            <input
                                className="flex-1"
                                aria-label="Слова ирмоса"
                                placeholder="Например, Отверзу уста"
                                type="search"
                                maxLength={150}
                                name="q"
                                defaultValue={query.get("q") || ""}
                            />
                            <button>Найти</button>
                        </div>
                        <div className={styles.filters}>
                            {select("language", "Язык", languages, (s) =>
                                s === "cu_gr" ? "ЦС · гражд." : s === "cu" ? "ЦС · устав." : languageLabel(s),
                            )}
                            {select("book", "Книга", Object.keys(BOOK_LABELS), (s) => BOOK_LABELS[s])}
                            {select("tone", "Глас канона", numbers.slice(0, 8))}
                            {select("ode", "Песнь", numbers)}
                        </div>
                        <label className="flex items-center gap-2 mt-3">
                            <input
                                type="checkbox"
                                name="repeated"
                                value="1"
                                defaultChecked={query.get("repeated") === "1"}
                            />
                            Только в нескольких канонах
                        </label>
                    </form>
                    <div className={`flex justify-between gap-2 pb-3 ${styles.meta}`}>
                        <span>
                            {total ? `Найдено записей — ${total.toLocaleString("ru-RU")}` : "Совпадений нет"}
                            {pages > 1 && ` · ${page} из ${pages}`}
                        </span>
                        {query.size > 0 && <a href={irmoiPath}>Сбросить</a>}
                    </div>
                    {!total && <p>Попробуйте сократить фразу или снять один из фильтров.</p>}
                    <ul>
                        {items.map((i) => {
                            const params = new URLSearchParams(query);
                            if (page > 1) params.set("page", String(page));
                            const count = irmosVariants(i).choices.length;
                            const tones = [...new Set(i.places.map((p) => p.tone).filter(Boolean))].sort();
                            return (
                                <li key={i.id} id={"irmos-" + i.id}>
                                    <div className={styles.meta}>
                                        {[
                                            languageLabel(i.language),
                                            "Песнь " + i.ode,
                                            tones.length && "Глас канона " + tones.join(", "),
                                        ]
                                            .filter(Boolean)
                                            .join(" · ")}
                                    </div>
                                    <a
                                        className={styles.opening}
                                        lang={i.language.split("_")[0]}
                                        data-church={i.language === "cu"}
                                        dir="auto"
                                        href={irmoiPath + "/" + i.id + (params.size ? "?" + params : "")}
                                    >
                                        {i.text.length > 135
                                            ? Array.from(i.text).slice(0, 135).join("").trimEnd() + "…"
                                            : i.text}{" "}
                                        →
                                    </a>
                                    <div className={styles.meta}>
                                        {i.limited ? "Краткая запись" : "Канонов в указателе — " + i.count}
                                        {count > 0 && " · Вариантов — " + count}
                                    </div>
                                </li>
                            );
                        })}
                    </ul>
                    {pages > 1 && (
                        <nav aria-label="Страницы указателя" className="flex justify-between py-4">
                            <span>{page > 1 && <a href={href(page - 1)}>← Назад</a>}</span>
                            <a href="#top">Наверх ↑</a>
                            {page < pages && <a href={href(page + 1)}>Дальше →</a>}
                        </nav>
                    )}
                </>
            )}
        </>
    );
}
