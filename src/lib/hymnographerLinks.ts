import type { Db } from "mongodb";

export async function localLinks(db: Db, slug?: string, alias?: string) {
    const saint =
        slug &&
        (await db.collection("saints").findOne({ slug, public: { $ne: false } }, { projection: { slug: 1 } }));

    const text =
        alias &&
        (await db.collection("texts").findOne(
            {
                alias,
                public: { $ne: false },
                content: /\S/,
                readiness: { $in: ["ready", "texted", "correcting"] },
            },
            { projection: { bookId: 1 } },
        ));
    const book =
        text &&
        (await db
            .collection("books")
            .findOne({ _id: text.bookId, public: { $ne: false }, texts: text._id }, { projection: { _id: 1 } }));
    return { saint: saint ? slug : undefined, reading: book ? alias : undefined };
}
