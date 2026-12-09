import { canonicalPath, withSearch } from "@/lib/contentAliases";
import Content from "@/app/library/[id]/Content";
import {Suspense} from "react";
import {getBibleEditionCode, getItem, getSummary} from "@/app/library/[id]/api";
import {permanentRedirect, redirect, notFound} from "next/navigation";
import {myFont} from "@/utils/font";
import {setMeta} from "@/lib/meta";
import {Metadata} from "next";
import {breadcrumbs, pageMetadata} from "@/lib/seo/metadata";
import {bookDescription, contentSchema} from "@/lib/seo/content";
import JsonLd from "@/app/components/JsonLd";

import FullBook, { fullBookMetadata } from "@/app/library/FullBook";
import { FULL_BOOK_ALIASES } from "@/lib/fullBooks";

type Props = {
    params: { id: string }
    searchParams: Record<string, string | string[] | undefined>
}

export async function generateMetadata(
    { params, searchParams }: Props,
): Promise<Metadata> {
    if (FULL_BOOK_ALIASES.has(params.id)) return fullBookMetadata(params.id, searchParams);
    const [item, error] = await getSummary(params.id);
    if (error) throw error;
    if (!item) return { title: "Книга не найдена", robots: { index: false } };
    return pageMetadata({
        title: [item.name, item.author].filter(Boolean).join(" — "),
        description: bookDescription(item), path: canonicalPath("library", item),
        noindex: !item.alias || item.public === false,
    });
}

const Library = async ({ params: { id }, searchParams, idRoute = false }: Props & { idRoute?: boolean }) => {
    if (FULL_BOOK_ALIASES.has(id)) {
        if (idRoute) redirect(withSearch(`/library/${id}`, searchParams));
        return <FullBook alias={id} searchParams={searchParams} />;
    }
    // Оглавление издания Библии — по канону, и живёт оно в своём разделе.
    const [[bibleCode], [summary, summaryError]] = await Promise.all([getBibleEditionCode(id), getSummary(id)]);
    if (bibleCode) permanentRedirect(withSearch(`/bible?v=${bibleCode}`, searchParams));

    if (summaryError) throw summaryError;
    if (!summary) notFound();
    const canonical = canonicalPath("library", summary);
    if (canonical !== (idRoute ? `/library/id/${id}` : `/library/${id}`)) redirect(withSearch(canonical, searchParams));

    const itemPromise = getItem(id);
    const path = canonical;
    setMeta();

    return (
        <div className={myFont.variable}>
            {summary.public !== false && <>
                <JsonLd data={contentSchema("library", summary, bookDescription(summary))} />
                <JsonLd data={breadcrumbs([{name: "Главная", path: "/"}, {name: "Библиотека", path: "/library"}, {name: summary.name, path}])} />
            </>}

            <Suspense fallback={<p role="status">Загрузка оглавления…</p>}>
                <Content itemPromise={itemPromise} />
            </Suspense>
        </div>
    );
};

export default Library;
