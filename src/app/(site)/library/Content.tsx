import BookList from "./BookList";
import { readLibraryCatalog } from "@/lib/libraryCatalog";
import type { LibraryQuery } from "@/utils/libraryBooks";

export default async function Content({ itemsPromise, query }: {
    itemsPromise: Promise<[any, any]>; query: LibraryQuery;
}) {
    const initial = await readLibraryCatalog(query, itemsPromise).catch(() => ({ error: "Каталог книг недоступен" }));
    return <BookList initial={initial} initialQuery={query} />;
}
