import clientPromise from "@/lib/mongodb";
import {ObjectId} from "mongodb";
import {isTextingPaused, TextingProposalStatus} from "@/utils/texting";
import {reportError} from "@/lib/reportError";

export const getItems = async (): Promise<[any, any]> => {
    try {
        const client = await clientPromise;

        const usersDb = client.db("typikon-users");
        const proposals = await usersDb
            .collection("textingProposals")
            .aggregate([
                { $match: { status: TextingProposalStatus.PENDING } },
                { $sort: { createdAt: 1 } },
                {
                    $addFields: {
                        id: { $toString: "$_id" },
                    },
                },
                { $project: { _id: 0 } },
            ])
            .toArray();

        if (!proposals.length) {
            return [[], null];
        }

        const contentDb = client.db("typikon");
        const textIds = [...new Set(proposals.map((p: any) => p.textId))]
            .filter((id: any) => ObjectId.isValid(id))
            .map((id: any) => new ObjectId(id));

        const texts = await contentDb
            .collection("texts")
            .aggregate([
                { $match: { _id: { $in: textIds } } },
                {
                    $addFields: {
                        id: { $toString: "$_id" },
                    },
                },
                { $project: { _id: 0, id: 1, name: 1, link: 1, bookId: 1 } },
            ])
            .toArray();

        const textsById: Record<string, any> = {};
        texts.forEach((t: any) => {
            textsById[t.id] = t;
        });

        const items = proposals
            .filter(p => !isTextingPaused(textsById[p.textId]?.bookId))
            .map(p => ({
                ...p,
                text: textsById[p.textId] || null,
            }));

        return [items, null];
    } catch (e) {
        reportError(e, { where: "app/admin/texting/api#getItems" });
        return [null, e];
    }
};
