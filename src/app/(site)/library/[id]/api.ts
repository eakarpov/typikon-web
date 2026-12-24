import { aliasMatcher } from "@/lib/contentAliases";
import clientPromise from "@/lib/mongodb";
import {cachedTuple, CacheTag} from "@/lib/cache";
import {reportError} from "@/lib/reportError";

// Resolve canonical addresses without loading thousands of table-of-contents rows.
export const getSummary = cachedTuple(async (id: string): Promise<[any, any]> => {
    try {
        const client = await clientPromise;
        const book = await client.db("typikon").collection("books").findOne(aliasMatcher(id), { projection: { texts: 0 } });
        return [book ? { ...book, id: book._id.toString() } : null, null];
    } catch (error) {
        reportError(error, { where: "app/library/[id]/api#getSummary" });
        return [null, error];
    }
}, ["library-book-summary"], [CacheTag.BOOKS]);

const loadBook = async (id: string): Promise<[any, any]> => {
    try {
        const client = await clientPromise;
        const db = client.db("typikon");

        const books = await db
            .collection("books")
            .aggregate([
                { $match: aliasMatcher(id) },
                {
                    // Только поля оглавления. Без проекции $lookup вкладывал в книгу
                    // тексты целиком, с content и полями поиска, а весь ответ — один
                    // документ Mongo с пределом 16 МБ: книге в 4683 статьи
                    // (энциклопедия Никифора) этого уже впритык.
                    $lookup: {
                        from: "texts",
                        localField: "texts",
                        foreignField: "_id",
                        pipeline: [
                            { $match: { public: { $ne: false } } },
                            { $project: { alias: 1, name: 1, type: 1, readiness: 1, dneslovId: 1, bookIndex: 1 } },
                        ],
                        as: "texts"
                    },
                },
                {
                    $addFields: {
                        "texts": {
                            $sortArray: {
                                input: "$texts",
                                sortBy: { bookIndex: 1, _id: 1 }
                            },
                        },
                    },
                },
                {
                    $addFields: {
                        id: { $toString: "$_id" },
                    },
                },
                { $project: { _id: 0 }}
            ])
            .toArray();
        return [books[0], null];
    } catch (e: any) {
        reportError(e, { where: "app/library/[id]/api#loadBook" });
        return [null, e];
    }
};

export const getItem = cachedTuple(loadBook, ["library-book-public-v2"], [CacheTag.BOOKS, CacheTag.TEXTS]);

/**
 * Код издания Библии, если эта карточка библиотеки — издание.
 *
 * Страница книги показывает оглавление из `books.texts`, а у Библии оглавление
 * своё — по канону, а не по книгам издания. Поэтому такая карточка уводит в
 * раздел Библии; ссылки на /library/{id} уже разошлись, и обрывать их нельзя.
 */
export const getBibleEditionCode = cachedTuple(async (id: string): Promise<[string | null, any]> => {
    try {
        const client = await clientPromise;
        const book = await client.db("typikon").collection("books").findOne(aliasMatcher(id), { projection: { _id: 1 } });
        if (!book) return [null, null];
        const edition = await client.db("typikon")
            .collection("bible_editions")
            .findOne({ bookId: book._id }, { projection: { code: 1 } });
        return [(edition?.code as string) ?? null, null];
    } catch (e) {
        reportError(e, { where: "app/library/[id]/api#getBibleEditionCode" });
        return [null, null];
    }
}, ["library-bible-edition"], [CacheTag.BIBLE, CacheTag.BOOKS]);
