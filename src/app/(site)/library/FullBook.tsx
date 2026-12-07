import { Suspense } from "react";
import { notFound } from "next/navigation";
import { fullBookQuery, type BookSearch } from "@/lib/fullBooks";
import { BookResponseError, readBookFragment, readBookMetadata, type BookView } from "@/lib/fullBookData";
import { pageMetadata } from "@/lib/seo/metadata";
import FullBookClient from "./FullBookClient";

const editionDescriptions: Readonly<Partial<Record<string, string>>> = {
    "prayer-book-cv": "Православный молитвослов на чувашском языке «Кашнѝ ко̀н валлѝ кьльсѐм». 18 глав в чувашской церковной графике, с киноварью, правилами чтения и примечаниями.",
    "prayer-book-grc-zigabinos-1888": "Избранные главы греческого молитвослова Григория Зигабина (Марсель, 1888). Утренние и вечерние молитвы, последование ко Причащению и благодарственные молитвы.",
};

export async function fullBookMetadata(alias: string, search: BookSearch, view: BookView = "reader") {
    const metadataQuery = fullBookQuery({ version: search.version, anchor: search.anchor });
    const book = await readBookMetadata(alias, metadataQuery).catch(error => {
        if (error instanceof BookResponseError && error.status === 404) notFound();
        return null;
    });
    return pageMetadata({ title: book ? (view === "records" ? `Записи · ${book.title}` : book.title) : "Богослужебная книга",
        description: editionDescriptions[alias] ?? "Полная книга с киноварью и переходами к записям библиотеки.",
        path: `/library/${alias}`, noindex: view === "records" || Boolean(search.q) || !book });
}

async function InitialFragment({ alias, query, view }: { alias: string; query: string; view: BookView }) {
    const fragment = await readBookFragment(alias, query, view).catch(error => ({
        error: error instanceof BookResponseError ? error.message : "Книга сейчас недоступна",
    }));
    return <FullBookClient key={`${alias}/${view}`} alias={alias} view={view} query={query} initial={fragment} />;
}

export default function FullBook({ alias, searchParams, view = "reader" }: {
    alias: string; searchParams: BookSearch; view?: BookView;
}) {
    return <Suspense fallback={<p role="status">Загрузка раздела книги…</p>}>
        <InitialFragment alias={alias} query={fullBookQuery(searchParams)} view={view} />
    </Suspense>;
}
