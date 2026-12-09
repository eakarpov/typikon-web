import { getItems } from "@/app/library/api";
import { isoDate } from "@/lib/seo/metadata";
import { BOOK_CATEGORIES, bookCategoryLabel, bookPresentation, paginateLibraryBooks,
    type LibraryBook, type LibraryQuery } from "@/utils/libraryBooks";

export async function readLibraryCatalog(query: LibraryQuery, itemsPromise = getItems()) {
    const [items, error] = await itemsPromise;
    if (error || !items) throw new Error("Каталог книг недоступен");
    const books: LibraryBook[] = items.map((book: any) => ({
        id: book._id.toString(), name: book.name, alias: book.alias, author: book.author,
        description: book.description, language: book.language, category: book.category,
        bibleCode: book.bibleCode, workKey: book.workKey, editionTitle: book.editionTitle,
        updatedAt: isoDate(book.updatedAt),
    }));
    const page = paginateLibraryBooks(books, query);
    const languages = new Map<string, string>();
    const scripts = new Map<string, string>();
    const categories = new Map(Object.entries(BOOK_CATEGORIES));
    const editionCounts = new Map<string, number>();
    for (const book of books) {
        const info = bookPresentation(book.language);
        languages.set(info.lang, info.label);
        scripts.set(info.script, info.scriptLabel);
        if (book.category && !categories.has(book.category)) {
            categories.set(book.category, bookCategoryLabel(book.category));
        }
        if (book.workKey) {
            editionCounts.set(book.workKey, (editionCounts.get(book.workKey) ?? 0) + 1);
        }
    }
    categories.set("uncategorized", "Не указана");
    const optionsByLabel = (options: Map<string, string>) => [...options].sort((a, b) => a[1].localeCompare(b[1], "ru"));

    return {
        ...page,
        languages: optionsByLabel(languages),
        scripts: optionsByLabel(scripts),
        categories: [...categories],
        editionCounts: Object.fromEntries(editionCounts),
    };
}

export type LibraryCatalog = Awaited<ReturnType<typeof readLibraryCatalog>>;
