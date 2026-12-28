import { acrosticsPath, kinds, searchAcrostics } from "@/lib/acrostics";
import { languageLabel, type Params } from "@/lib/irmoi";
import { BOOK_LABELS } from "@/utils/chantLabels";
import styles from "../irmoi/irmoi.module.css";
export const dynamic = "force-dynamic";
export const metadata = {
    title: "Краегранесия · Библиотека",
    description: "Акростихи канонов и начальные буквы строф по песням.",
};
export default function Page({ searchParams }: { searchParams: Params }) {
    const { all, items, query, page, pages, total, params } = searchAcrostics(searchParams);
    function select(name: "language" | "book" | "kind" | "tone", label: string, caption: (v: string) => string) {
        const values = [...new Set(all.map((r) => String(r[name] || "")).filter(Boolean))].sort((a, b) =>
            caption(a).localeCompare(caption(b), "ru"),
        );
        return (
            <label>
                {label}
                <select name={name} defaultValue={query.get(name) || ""}>
                    <option value="">Все</option>
                    {values.map((v) => (
                        <option key={v} value={v}>
                            {caption(v)}
                        </option>
                    ))}
                </select>
            </label>
        );
    }
    return (
        <>
            <a href="/library">← Библиотека</a>
            <h1 id="top" className="scroll-mt-24">
                Краегранесия
            </h1>
            <p>
                Краегранесие, или акростих, — фраза, которую образуют начальные буквы строф. В переводе она может
                сохраниться только в надписании канона.
            </p>
            {!all.length ? (
                <p className="mt-4">Указатель временно недоступен.</p>
            ) : (
                <>
                    <form role="search">
                        <div className="flex gap-2">
                            <input
                                name="q"
                                type="search"
                                className="flex-1"
                                aria-label="Слова краегранесия или название памяти"
                                maxLength={160}
                                placeholder="Фраза или название памяти"
                                defaultValue={query.get("q") || ""}
                            />
                            <button>Найти</button>
                        </div>
                        <div className={styles.filters}>
                            {select("kind", "Разбор", (v) => kinds[v as keyof typeof kinds])}
                            {select("language", "Язык канона", languageLabel)}
                            {select("book", "Книга", (v) => BOOK_LABELS[v] || v)}
                            {select("tone", "Глас", (v) => v)}
                        </div>
                    </form>
                    <div className={`flex justify-between pb-3 gap-3 ${styles.meta}`}>
                        <span>
                            {total ? "Канонов — " + total : "Совпадений нет"}
                            {pages > 1 && " · " + page + " из " + pages}
                        </span>
                        {!!query.size && <a href={acrosticsPath}>Сбросить</a>}
                    </div>
                    <ul>
                        {items.map((r) => (
                            <li id={"acrostic-" + r.id} key={r.id}>
                                <div className={styles.meta}>
                                    {languageLabel(r.language)} · {kinds[r.kind]}
                                </div>
                                <a
                                    href={acrosticsPath + "/" + encodeURIComponent(r.id) + params(page)}
                                    className={styles.opening}
                                    lang={r.phrase ? r.language.split("_")[0] : undefined}
                                >
                                    {r.title}&nbsp;→
                                </a>
                                <p className={styles.meta}>{r.label}</p>
                            </li>
                        ))}
                    </ul>
                    {pages > 1 && (
                        <nav aria-label="Страницы указателя" className="flex justify-between py-4">
                            <span>{page > 1 && <a href={acrosticsPath + params(page - 1)}>← Назад</a>}</span>
                            <a href="#top">Наверх ↑</a>
                            <span>{page < pages && <a href={acrosticsPath + params(page + 1)}>Дальше →</a>}</span>
                        </nav>
                    )}
                </>
            )}
        </>
    );
}
