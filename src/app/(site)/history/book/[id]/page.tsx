import HistoryArticle from "../../HistoryArticle";
import { notFound } from "next/navigation";
import { canonicalPath } from "@/lib/contentAliases";
import { matchesReading } from "@/lib/bookHistory";
import { loadHistory } from "../api";
import type { Props } from "../../shared";

export const dynamic = "force-dynamic";
export const metadata = { title: "История и связи книги", robots: { index: false } };

export default async function BookHistory({ params: { id }, searchParams }: Props) {
    const data = await loadHistory(id);
    if (!data) notFound();
    const { book, rows, monthly, groups, people, manuscripts, withLinks, withRussian } = data;
    const source = typeof searchParams.source === "string" ? searchParams.source : "";
    const person = typeof searchParams.person === "string" ? searchParams.person : "";
    const q = typeof searchParams.q === "string" ? searchParams.q : "";
    const day = monthly && typeof searchParams.day === "string" ? searchParams.day : "";
    const days = [...new Set(rows.map((r) => r.day).filter(Boolean))].sort((a, b) => a - b);
    const filtered = rows.filter(
        (r) =>
            (!source ||
                (source === "other"
                    ? !r.links.some((l) => l.manuscript)
                    : source === "ru"
                      ? r.russian.length > 0
                      : r.groups.includes(source))) &&
            (!person ||
                (r.author && person === "Автор · " + r.author) ||
                (r.translator && person === "Переводчик · " + r.translator)) &&
            (!day || String(r.day) === day) &&
            matchesReading(r, q, monthly),
    );
    const total = filtered.length;
    const size = 50;
    const page = Math.min(
        Math.max(1, Math.floor(Number(searchParams.page) || 1)),
        Math.max(1, Math.ceil(total / size)),
    );
    const href = (n: number) => "?" + new URLSearchParams({ source, person, day, q, page: String(n) });
    const placeholder = monthly ? "День или название" : "Номер или название";
    const quickSources = manuscripts > 0 && groups.size > 1 && groups.size <= 6 && !monthly && !people.size;
    const choices: [string, string, number][] = [["", "Все чтения", rows.length]];
    for (const [key, count] of groups) choices.push([key, key, count]);
    if (manuscripts && manuscripts < rows.length)
        choices.push(["other", "Без привязки к рукописи", rows.length - manuscripts]);
    if (withRussian) choices.push(["ru", "С русским материалом", withRussian]);
    return (
        <HistoryArticle>
            <a href={canonicalPath("library", book)}>← К книге</a>
            <h1>{book.name}</h1>
            <p>История и связи · Чтений в книге — {rows.length}</p>
            <h2>{withLinks ? "Источники чтений" : withRussian ? "Связанные материалы" : "Авторство чтений"}</h2>
            {manuscripts > 0 && (
                <p>
                    Для {manuscripts} из {rows.length} чтений каталог указывает рукописи из собраний РГБ. Номер
                    изображения относится к цифровой копии. На одном снимке могут начинаться несколько слов.
                </p>
            )}
            {withRussian > 0 && (
                <p className="my-2">
                    Русские материалы к чтениям могут отличаться по составу и объёму. Среди них есть
                    самостоятельные произведения.
                </p>
            )}
            <form className="flex flex-col gap-2 my-4" role="search">
                {monthly && (
                    <label>
                        День по книге
                        <select className="block min-w-0 max-w-full border p-2 rounded w-full" name="day" defaultValue={day}>
                            <option value="">Весь месяц</option>
                            {days.map((n) => (
                                <option key={n} value={n}>
                                    {n}
                                </option>
                            ))}
                        </select>
                    </label>
                )}
                {quickSources ? (
                    <>
                        {source && <input type="hidden" name="source" value={source} />}
                        <nav aria-label="Отбор по источнику" className="flex flex-wrap gap-2">
                            {choices.map(([key, label, count]) => (
                                <a
                                    key={key}
                                    href={"?" + new URLSearchParams({ source: key, q })}
                                    aria-current={key === source ? "page" : undefined}
                                    className={`border rounded px-2 py-1 ${key === source ? "bg-red-50 border-red-800" : ""}`}
                                >
                                    {label} · {count}
                                </a>
                            ))}
                        </nav>
                    </>
                ) : groups.size > 1 ||
                  (withLinks && withLinks < rows.length) ||
                  (withRussian && withRussian < rows.length) ? (
                    <label>
                        Источник
                        <select name="source" defaultValue={source} className="block min-w-0 max-w-full border p-2 rounded w-full">
                            {choices.map(([key, label, count]) => (
                                <option key={key} value={key}>
                                    {label} · {count}
                                </option>
                            ))}
                        </select>
                    </label>
                ) : null}
                {people.size > 0 && (
                    <label>
                        Атрибуция отдельного чтения
                        <select className="block min-w-0 max-w-full border p-2 rounded w-full" name="person" defaultValue={person}>
                            <option value="">Все имена</option>
                            {Array.from(people, ([name, count]) => (
                                <option key={name} value={name}>
                                    {name} · {count}
                                </option>
                            ))}
                        </select>
                    </label>
                )}
                <div className="flex gap-2">
                    <input
                        className="min-w-0 flex-1 border rounded px-2"
                        type="search"
                        defaultValue={q}
                        name="q"
                        aria-label={placeholder}
                        placeholder={placeholder}
                    />
                    <button type="submit" className="rounded border border-red-900 text-red-900 px-3 py-1">
                        Найти
                    </button>
                </div>
                {(source || day || person || q) && <a href="?">Сбросить фильтры</a>}
            </form>
            <h2>Чтения · {total}</h2>
            {!total && <p>Чтений по этому запросу нет.</p>}
            <ul className="divide-y">
                {filtered.slice((page - 1) * size, page * size).map((row) => (
                    <li key={row.href}>
                        {row.day > 0 && <span className="text-sm text-slate-600">{row.day} день · </span>}
                        <a href={row.href}>{row.name} →</a>
                        {row.author && <p>Автор по каталогу · {row.author}</p>}
                        {row.translator && <p>Перевод · {row.translator}</p>}
                        <div className="flex flex-wrap gap-x-4 text-sm">
                            {row.links.map((l, i) => (
                                <a key={l.href} href={l.href} target="_blank" rel="noopener noreferrer">
                                    {l.label}
                                    {row.links.length > 1 && !l.manuscript && !l.copy ? " · " + (i + 1) : ""} ↗
                                </a>
                            ))}
                            {row.russian.map((l, i) => (
                                <a key={l.href} href={l.href} target="_blank" rel="noopener noreferrer">
                                    Русский материал{row.russian.length > 1 ? " " + (i + 1) : ""} · {l.host} ↗
                                </a>
                            ))}
                            {!row.links.length && !row.russian.length && !row.author && !row.translator && (
                                <span className="text-slate-500">Источник в каталоге не указан</span>
                            )}
                        </div>
                    </li>
                ))}
            </ul>
            {total > size && (
                <nav aria-label="Страницы чтений" className="flex flex-wrap gap-4 my-4">
                    {page > 1 && <a href={href(page - 1)}>← Назад</a>}
                    <span>
                        {page} из {Math.ceil(total / size)}
                    </span>
                    {page * size < total && <a href={href(page + 1)}>Дальше →</a>}
                </nav>
            )}
        </HistoryArticle>
    );
}
