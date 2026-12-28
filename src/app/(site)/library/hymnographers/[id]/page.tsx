import { notFound } from "next/navigation";
import {
    filterWorks,
    hymnographers,
    indexPath,
    personPath,
    genre,
    bookLabel,
    isUncertain,
    type Work,
    type Filters,
} from "@/lib/hymnographers";
import { historyHref } from "@/lib/textHistory";
import { rules } from "@/lib/reader/native";
import { dayOfMonth } from "@/utils/chantLabels";
import { service } from "@/app/history/shared";
import { myFont } from "@/utils/font";
import Related from "../related";

type Props = { params: { id: string }; searchParams: Filters };
export const dynamic = "force-dynamic";
const lookup = (id: string) => hymnographers().find((p) => p.id === id);
export function generateMetadata({ params: { id } }: Props) {
    const person = lookup(id);
    if (!person) notFound();
    return { title: person.name + " · Песнописцы" };
}

function WorkRow({ work: w, params }: { work: Work; params: Filters }) {
    const kind = w.canon ? "canon" : "chant";
    const id = w.canon || String(w.item);
    const dataset = w.canon ? undefined : rules().datasetRevision;
    const read = w.canon ? "/canons/" + encodeURIComponent(w.canon) : "/chants/" + id + "?dataset=" + dataset;
    const evidence = w.methods.map(
        (m) =>
            (
                ({
                    nadpisanie: "надписание книги",
                    greek: "греческое издание",
                    romanian: "румынское издание",
                }) as Record<string, string>
            )[m] || "каталог",
    );
    const context = [
        bookLabel(w),
        dayOfMonth(w.day, w.month),
        service(w.service),
        genre(w),
        w.tone && "глас " + w.tone,
    ]
        .filter(Boolean)
        .join(" · ");
    return (
        <li id={kind + "-" + id} className="scroll-mt-24 py-4 border-t">
            <p className="text-sm text-slate-600">{context}</p>
            <h3 className="my-1 text-lg">
                <a href={read}>{w.memory}</a>
            </h3>
            {w.opening && (
                <p dir="auto">
                    {w.opening.length >= 100 ? w.opening.slice(0, 98).replace(/\s+\S*$/, "") + "…" : w.opening}
                </p>
            )}
            <p className="mt-2 text-sm text-slate-600">
                {w.series ? "Общее надписание группы" : "Основание"} · {evidence.join(", ")}
            </p>
            {w.unresolved && <p className="text-sm">Одно из надписаний пока не удалось связать с именем.</p>}
            {!!w.otherNames.length && <p>Другая атрибуция · {w.otherNames.join(", ")}</p>}
            <div className="mt-2 flex gap-x-5 gap-y-2 flex-wrap">
                <a href={read}>{w.series ? "К первому песнопению" : "Читать"} →</a>
                <a href={historyHref(kind, id, params, dataset)}>История и связи →</a>
            </div>
        </li>
    );
}

export default function Person({ params: { id }, searchParams }: Props) {
    const p = lookup(id);
    if (!p) notFound();
    const filters: Filters = {};
    for (const key of ["book", "tone", "unit", "q", "names"]) {
        const value = searchParams[key];
        if (typeof value === "string" && value.trim()) filters[key] = value.trim();
    }
    const all = [...p.works, ...p.disputed];
    const direct = p.works.filter((w) => w.methods.includes("nadpisanie"));
    const indirect = p.works.filter((w) => !w.methods.includes("nadpisanie"));
    const other = !!indirect.length && (!direct.length || searchParams.source === "other");
    if (other) filters.source = "other";
    const visible = other ? indirect : direct;
    const available = [...visible, ...p.disputed];
    // Switching editions can remove a genre or a book from the available options.
    for (const key of ["book", "unit", "tone"] as const) {
        if (filters[key] && !available.some((w) => w[key] && String(w[key]) === filters[key])) delete filters[key];
    }
    const main = filterWorks(visible, filters);
    const switchSource = new URLSearchParams(filters as Record<string, string>);
    if (other) switchSource.delete("source");
    else switchSource.set("source", "other");
    const disputed = filterWorks(p.disputed, filters);
    const size = 20;
    const pages = Math.max(1, Math.ceil(main.length / size));
    const page = Math.min(pages, Math.max(1, Math.floor(Number(searchParams.page) || 1)));
    const from = { ...filters, page: String(page), fromAuthor: p.id };
    const pageLink = (n: number) =>
        personPath(id) +
        "?" +
        new URLSearchParams({ ...filters, page: String(n) } as Record<string, string>) +
        "#works";
    const clear =
        personPath(id) +
        "?" +
        new URLSearchParams({ ...(filters.names && { names: filters.names }), ...(other && { source: "other" }) });
    const options = (key: "book" | "unit" | "tone", label: string, format: (w: Work) => string) => {
        const choices = new Map(available.filter((w) => w[key]).map((w) => [String(w[key]), format(w)]));
        if (choices.size <= 1 && !filters[key]) return null;
        return (
            <select
                name={key}
                aria-label={label}
                defaultValue={filters[key] || ""}
                className="min-w-0 border rounded px-2 py-2 flex-auto"
            >
                <option value="">{label}</option>
                {[...choices]
                    .sort((a, b) => a[1].localeCompare(b[1], "ru"))
                    .map(([value, name]) => (
                        <option value={value} key={value}>
                            {name}
                        </option>
                    ))}
            </select>
        );
    };
    return (
        <div className={myFont.variable}>
            <article className="mx-auto max-w-2xl font-serif py-4 leading-relaxed break-words [&_a]:text-red-900 hover:[&_a]:underline">
                <a
                    href={
                        indexPath + (filters.names ? "?q=" + encodeURIComponent(filters.names) : "") + "#" + p.id
                    }
                >
                    ← Песнописцы
                </a>
                <h1 className="mt-4 text-3xl">{p.name}</h1>
                {isUncertain(id) ? (
                    <p className="text-red-900">Личность не установлена</p>
                ) : (
                    p.century && <p className="text-slate-600">{p.century} век</p>
                )}
                <Related id={id} />
                {p.note && <p className="mt-2">{p.note}</p>}
                <h2 className="mt-6 mb-2 text-xl scroll-mt-24" id="works">
                    Песнопения и каноны
                </h2>
                <p className="text-sm text-slate-600">
                    Надписания книги · {direct.length} · По другим изданиям · {indirect.length}
                    {!!p.disputed.length && " · отдельно со спорным авторством " + p.disputed.length}
                </p>
                {!!p.works.length && (
                    <h3 className="mt-4 text-lg">{other ? "По другим изданиям" : "Надписания книги"}</h3>
                )}
                {!!direct.length && !!indirect.length && (
                    <a className="underline" href={personPath(id) + "?" + switchSource + "#works"}>
                        {other ? "К надписаниям книги" : "Посмотреть сопоставления с другими изданиями"} →
                    </a>
                )}
                {other && (
                    <p className="mt-2">
                        Имя найдено только в другом издании. Состав и порядок служб могут отличаться. Эти
                        сопоставления требуют сверки с текстом.
                    </p>
                )}
                {(all.length > 1 || Object.keys(filters).some((k) => k !== "names")) && (
                    <form role="search" action={personPath(id) + "#works"} className="my-4 flex flex-wrap gap-2">
                        {other && <input type="hidden" name="source" value="other" />}
                        {filters.names && <input type="hidden" name="names" value={filters.names} />}
                        <input
                            type="search"
                            name="q"
                            aria-label="Поиск по памяти и началу текста"
                            placeholder="Праздник, имя или начало текста"
                            className="border rounded min-w-0 w-full px-3 py-2"
                            defaultValue={filters.q}
                        />
                        {options("book", "Все книги", bookLabel)}
                        {options("unit", "Все жанры", genre)}
                        {options("tone", "Все гласы", (w) => "глас " + w.tone)}
                        <button className="border border-red-900 text-red-900 px-4 rounded min-h-11">Найти</button>
                        {(filters.q || filters.tone || filters.unit || filters.book) && (
                            <a className="self-center" href={clear}>
                                Сбросить
                            </a>
                        )}
                    </form>
                )}
                {(filters.q || filters.book || filters.unit || filters.tone) && (
                    <p className="my-2">
                        {!main.length && !disputed.length ? (
                            "Совпадений нет. Измените запрос или сбросьте фильтры."
                        ) : (
                            <>
                                Найдено · {main.length + disputed.length}
                                {!!disputed.length && " · из них со спорным авторством " + disputed.length}
                            </>
                        )}
                    </p>
                )}
                <ul>
                    {main.slice((page - 1) * size, page * size).map((w) => (
                        <WorkRow key={w.key} work={w} params={from} />
                    ))}
                </ul>
                {pages > 1 && (
                    <nav aria-label="Страницы" className="flex gap-4 my-4">
                        {page > 1 && <a href={pageLink(page - 1)}>← Назад</a>}
                        <span>
                            {page} из {pages}
                        </span>
                        {page < pages && <a href={pageLink(page + 1)}>Дальше →</a>}
                    </nav>
                )}
                {!!disputed.length && (
                    <>
                        <h2 className="text-xl my-3">Спорное авторство</h2>
                        <p className="mb-3">
                            В изданиях указаны разные имена. Порядок текстов может отличаться. Откройте «Историю и
                            связи», чтобы сопоставить свидетельства.
                        </p>
                        <ul>
                            {disputed.map((w) => (
                                <WorkRow key={w.key} work={w} params={from} />
                            ))}
                        </ul>
                    </>
                )}
            </article>
        </div>
    );
}
