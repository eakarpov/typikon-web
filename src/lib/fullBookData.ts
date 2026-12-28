import { cache } from "react";
import { FULL_BOOK_ALIASES } from "@/lib/fullBooks";

export type BookFragment = {
    title: string; html?: string; css: string; alias: string; version: string; script: string | null;
    aside?: string; main?: string;
};
export type ReaderMetadata = {
    title: string; alias: string; version: string; script: string | null;
    sections: { id: string; label: string }[];
    scripts: { id: string; label?: string }[];
};
export type BookView = "reader" | "records";

export class BookResponseError extends Error {
    constructor(readonly status: number, message: string) { super(message); }
}

async function bookRequest(alias: string, resource: string, query: string, signal?: AbortSignal) {
    if (!FULL_BOOK_ALIASES.has(alias)) throw new BookResponseError(404, "Книга недоступна");
    const base = process.env.ORDO_SERVICE_URL;
    if (!base) throw new BookResponseError(503, "Служба чтения недоступна");
    const timeout = AbortSignal.timeout(resource === "reader-meta.json" ? 3000 : 30_000);
    const response = await fetch(new URL(`/library/${alias}/${resource}?${query}`, base), {
        cache: "no-store", signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
    if (!response.ok) throw new BookResponseError(response.status === 404 ? 404 : 503,
        response.status === 404 ? "Книга или раздел недоступны" : "Служба чтения недоступна");
    const result = await response.json();
    if (result.alias !== alias || (resource !== "record.json" && typeof result.title !== "string") || typeof result.version !== "string") {
        throw new BookResponseError(502, "Получен неполный ответ читалки");
    }
    return result;
}

export const readBookMetadata = cache(async (alias: string, query: string): Promise<ReaderMetadata> =>
    bookRequest(alias, "reader-meta.json", query));

export const readBookFragment = cache(async (alias: string, query: string, view: BookView, signal?: AbortSignal): Promise<BookFragment> => {
    const params = new URLSearchParams(query);
    params.set("view", view);
    if (view === "reader") params.set("layout", "split");
    const result = await bookRequest(alias, "fragment.json", params.toString(), signal);
    const hasMarkup = typeof result.html === "string" || (typeof result.aside === "string" && typeof result.main === "string");
    if (!hasMarkup || typeof result.css !== "string") {
        throw new BookResponseError(502, "Получен неполный ответ читалки");
    }
    return result;
});

export const readBookRecord = cache(async (alias: string, query: string, signal?: AbortSignal): Promise<unknown> =>
    bookRequest(alias, "record.json", query, signal));
