import clientPromise from "@/lib/mongodb";
import { aliasMatcher } from "@/lib/contentAliases";
import { bookHistory } from "@/lib/bookHistory";
import { cachedTuple, CacheTag } from "@/lib/cache";
import { reportError } from "@/lib/reportError";

export async function loadHistory(id: string) {
    const db = (await clientPromise).db("typikon");
    const book = await db
        .collection("books")
        .findOne(
            { ...aliasMatcher(id), public: { $ne: false } },
            { projection: { texts: 1, alias: 1, aliases: 1, name: 1, author: 1, translator: 1 } },
        );
    if (!book?.texts?.length) return null;
    const texts = await db
        .collection("texts")
        .find(
            {
                _id: { $in: book.texts },
                bookId: book._id,
                public: { $ne: false },
                readiness: { $in: ["ready", "texted", "correcting"] },
                content: /\S/,
            },
            { projection: { alias: 1, name: 1, bookIndex: 1, link: 1, ruLink: 1, translator: 1, author: 1 } },
        )
        .sort({ bookIndex: 1, _id: 1 })
        .toArray();
    const history = bookHistory(book, texts);
    return history && { book, ...history };
}

// Keep source lists out of the reader's shared table of contents.
export const hasBookHistory = cachedTuple(
    async (id: string): Promise<[boolean, unknown]> => {
        try {
            return [!!(await loadHistory(id)), null];
        } catch (error) {
            reportError(error, { where: "history/book/hasBookHistory" });
            return [false, error];
        }
    },
    ["book-history-available"],
    [CacheTag.BOOKS, CacheTag.TEXTS],
);
