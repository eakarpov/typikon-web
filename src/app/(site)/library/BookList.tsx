"use client";

import Link from "next/link";
import {
    bookCategoryLabel, bookPresentation, libraryBookHref, libraryHref, readLibraryQuery,
    type LibraryQuery,
} from "@/utils/libraryBooks";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";
import type { LibraryCatalog } from "@/lib/libraryCatalog";
import { followQuery, useWebQuery } from "@/lib/webQuery";
import QueryStatus from "@/app/components/QueryStatus";
import LibraryFilters from "./LibraryFilters";

const dateFormat = new Intl.DateTimeFormat("ru-RU", { dateStyle: "medium", timeZone: "Europe/Moscow" });
const pageLink = "rounded border border-stone-300 px-3 py-2 hover:underline";

const endpoint = (query: LibraryQuery) => libraryHref(query).replace("/library", "/api/library/catalog");

export default function BookList({ initial, initialQuery }: {
    initial: LibraryCatalog | { error: string }; initialQuery: LibraryQuery;
}) {
    const query = readLibraryQuery(Object.fromEntries(useSearchParams() ?? []));
    const result = useWebQuery<LibraryCatalog>(endpoint(query), {
        url: endpoint(initialQuery), ...("error" in initial ? initial : { data: initial }),
    });
    const last = useRef<LibraryCatalog | undefined>("error" in initial ? undefined : initial);
    useEffect(() => {
        if (!result.data) return;
        last.current = result.data;
        if (window.location.hash === "#library-results") document.getElementById("library-results")?.scrollIntoView();
    }, [result.data]);
    const options = result.data ?? last.current;
    const link = (query: LibraryQuery, hash = "") => {
        const href = libraryHref(query) + hash;
        return { href, prefetch: false, onClick: (event: React.MouseEvent<HTMLAnchorElement>) => followQuery(event, href) };
    };

    return <div className="mt-4 font-serif">
        <LibraryFilters query={query}
            languages={options?.languages ?? []} scripts={options?.scripts ?? []} categories={options?.categories ?? []} />
        <QueryStatus {...result} label="Загрузка результатов…" />
        {result.data && <Results catalog={result.data} query={query} link={link} />}
    </div>;
}

function Results({ catalog, query, link }: {
    catalog: LibraryCatalog; query: LibraryQuery;
    link: (query: LibraryQuery, hash?: string) => {
        href: string; prefetch: boolean; onClick: (event: React.MouseEvent<HTMLAnchorElement>) => void;
    };
}) {
    const { books: visible, total, page, pages, offset, editionCounts } = catalog;
    return (
        <div>
            {query.work && <p className="mb-2 text-sm text-stone-600">Редакции произведения: {query.work}</p>}
            <p id="library-results" role="status" className="mb-3 scroll-mt-4 text-sm text-stone-600">
                {total ? `Книги ${offset + 1}–${offset + visible.length} из ${total}` : "Книги не найдены"}
            </p>
            {visible.length > 0 && (
                <ol start={offset + 1} className="list-inside list-decimal space-y-4">
                    {visible.map(book => {
                        const info = bookPresentation(book.language);
                        const editions = book.workKey ? editionCounts[book.workKey] ?? 0 : 0;
                        return (
                            <li key={book.id}>
                                <Link className="font-bold hover:text-red-900" href={libraryBookHref(book)}>
                                    {book.name}{book.author ? ` (${book.author})` : ""}
                                </Link>
                                <div className="mt-1 flex flex-wrap gap-2 text-xs text-stone-600">
                                    <span className="rounded bg-stone-100 px-1.5 py-0.5">{info.label}</span>
                                    <span className="rounded bg-stone-100 px-1.5 py-0.5">{info.scriptLabel}</span>
                                    <span className="rounded bg-stone-100 px-1.5 py-0.5">{bookCategoryLabel(book.category)}</span>
                                    {book.editionTitle && <span className="py-0.5">{book.editionTitle}</span>}
                                    {book.updatedAt && (
                                        <span className="py-0.5">Обновлено <time dateTime={book.updatedAt}>{dateFormat.format(new Date(book.updatedAt))}</time></span>
                                    )}
                                </div>
                                {book.description && <p className="text-stone-600">{book.description}</p>}
                                {book.workKey && editions > 1 && (
                                    <Link className="text-sm text-red-900 hover:underline" {...link({ work: book.workKey, sort: "name", page: 1 })} scroll={false}>
                                        Все редакции ({editions})
                                    </Link>
                                )}
                            </li>
                        );
                    })}
                </ol>
            )}
            {pages > 1 && (
                <nav aria-label="Страницы библиотеки" className="my-5 flex flex-wrap items-center gap-3 text-sm">
                    {page > 1 && <Link rel="prev" className={pageLink} {...link({ ...query, page: page - 1 }, "#library-results")}>Назад</Link>}
                    <span>Страница {page} из {pages}</span>
                    {page < pages && <Link rel="next" className={pageLink} {...link({ ...query, page: page + 1 }, "#library-results")}>Далее</Link>}
                </nav>
            )}
        </div>
    );
}
