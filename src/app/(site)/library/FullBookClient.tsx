"use client";

import { useEffect, useRef, useTransition, type FormEvent, type MouseEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { addRecordComparisons } from "@/lib/comparisonLinks";
import { fullBookQuery } from "@/lib/fullBooks";
import type { BookFragment, BookView } from "@/lib/fullBookData";
import { useWebQuery } from "@/lib/webQuery";
import QueryStatus from "@/app/components/QueryStatus";

const endpoint = (alias: string, view: BookView, query: string) =>
    `/api/library/reader/${alias}?view=${view}${query ? `&${query}` : ""}`;

export default function FullBookClient({ alias, view, query, initial }: {
    alias: string; view: BookView; query: string; initial: BookFragment | { error: string };
}) {
    const router = useRouter();
    const [openingBook, startNavigation] = useTransition();
    const params = useSearchParams() ?? new URLSearchParams();
    const current = fullBookQuery(Object.fromEntries(params));
    const url = endpoint(alias, view, current);
    const result = useWebQuery<BookFragment>(url, {
        url: endpoint(alias, view, query),
        ...("error" in initial ? initial : { data: initial }),
    });
    const last = useRef<BookFragment | undefined>("error" in initial ? undefined : initial);
    useEffect(() => {
        if (result.data) last.current = result.data;
    }, [result.data]);
    const book = result.data ?? last.current;
    const fragment = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (view !== "records" || !result.data || !fragment.current) return;
        return addRecordComparisons(fragment.current, alias, result.data.version, result.data.script, current);
    }, [alias, view, current, result.data]);

    useEffect(() => {
        if (!result.data) return;
        const hash = window.location.hash.slice(1);
        let target = new URLSearchParams(current).get("anchor");
        if (hash) {
            try { target = decodeURIComponent(hash); } catch { target = hash; }
        }
        if (target) document.getElementById(target)?.scrollIntoView();
    }, [result.data, current]);

    function click(event: MouseEvent<HTMLDivElement>) {
        if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        const link = (event.target as Element).closest("a[href]") as HTMLAnchorElement | null;
        if (!link || link.hasAttribute("download") || (link.target && link.target !== "_self")) return;
        const next = new URL(link.href);
        const here = window.location;
        if (next.origin !== here.origin || next.searchParams.has("asset")) return;
        if (next.pathname !== here.pathname) {
            if (!next.pathname.startsWith("/library/")) return;
            event.preventDefault();
            startNavigation(() => router.push(next.pathname + next.search + next.hash));
            return;
        }
        if (next.search === here.search) return;
        event.preventDefault();
        window.history.pushState(null, "", next);
    }

    function submit(event: FormEvent<HTMLDivElement>) {
        const form = event.target as HTMLFormElement;
        if (form.method.toLowerCase() !== "get") return;
        const next = new URL(form.action);
        if (next.origin !== location.origin || next.pathname !== location.pathname) return;
        event.preventDefault();
        next.search = new URLSearchParams(Array.from(new FormData(form), ([key, value]) => [key, String(value)])).toString();
        next.hash = "";
        window.history.pushState(null, "", next);
    }

    // Fragments come from the same internal reader as the initial server render.
    return <div className="full-book" data-book={alias} data-version={book?.version} data-script={book?.script}
        onClick={click} onSubmit={submit}>
        <QueryStatus {...result} pending={result.pending || openingBook} label="Загрузка раздела книги…" />
        {book && <style dangerouslySetInnerHTML={{ __html: book.css }} />}
        {book?.aside !== undefined && book.main !== undefined
            ? <div className="layout">
                <aside dangerouslySetInnerHTML={{ __html: book.aside }} />
                <main aria-busy={result.pending} hidden={!result.data} dangerouslySetInnerHTML={{ __html: book.main }} />
            </div>
            : book?.html && <div ref={fragment} hidden={!result.data} aria-busy={result.pending} dangerouslySetInnerHTML={{ __html: book.html ?? "" }} />}
    </div>;
}
