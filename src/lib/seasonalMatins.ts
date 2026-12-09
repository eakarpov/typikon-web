import type {Db, ObjectId} from "mongodb";
import {SIGN} from "@/types/dto/days";
import {aggregationTextWithBook, getAggregationAddField} from "@/utils/database";
import {TextType} from "@/utils/texts";
import {apostolGroup, apostolPosition, MAX_APOSTOL_WEEKS, SERIES, type ApostolPosition, type ApostolRow} from "./tolkovyyApostol";

const slots = [TextType.KATHISMA_1, TextType.KATHISMA_2, TextType.KATHISMA_3, TextType.SONG_3];
const festiveSigns: ReadonlySet<string> = new Set([SIGN.POLYELEOS, SIGN.VIGIL, SIGN.GREAT_VIGIL]);

interface ReadingSlot {
    items?: {text?: {_id?: string}; pericopeId?: string}[];
    joined?: boolean;
}

type MatinsReadings = Partial<Record<TextType, ReadingSlot>> & { matinsApostol?: "displaced" };

const hasReading = (slot?: ReadingSlot) =>
    slot?.items?.some(item => item.text?._id || item.pericopeId) ?? false;

async function loadApostolGroup(db: Db, position: ApostolPosition): Promise<ReadingSlot["items"]> {
    const lastWeek = MAX_APOSTOL_WEEKS[position.series];
    const weeks = await db.collection("weeks").aggregate<{
        value: number;
        rows: { weekIndex: number; song3?: { items?: ApostolRow<ObjectId>[] } }[];
    }>([
        {$match: {type: SERIES[position.series]}},
        {$sort: {value: 1}},
        {$lookup: {from: "days", localField: "days", foreignField: "_id", as: "rows",
            pipeline: [{$sort: {weekIndex: 1}}, {$project: {_id: 0, weekIndex: 1, song3: 1}}]}},
        {$project: {_id: 0, value: 1, rows: 1}},
    ]).toArray();
    if (weeks.length !== lastWeek || weeks.some(({ value, rows }, index) =>
        value !== index + 1
        || rows.length !== (position.series === "paul" && value === lastWeek ? 5 : 6)
        || rows.some((row, i) => row.weekIndex !== i + 1
            || row.song3?.items?.length !== 1 || !row.song3.items[0].textId))) return;
    const ids = apostolGroup(position, weeks.flatMap(week => week.rows.map(row => row.song3!.items![0])));
    if (!ids) return;
    const texts = await db.collection("texts").find({_id: {$in: ids}}).toArray();
    const bookIds = texts.flatMap(text => text.bookId ? [text.bookId] : []);
    const books = await db.collection("books").find({_id: {$in: bookIds}}).toArray();
    return ids.map(id => {
        const text = texts.find(doc => String(doc._id) === String(id));
        const book = text?.bookId ? books.find(doc => String(doc._id) === String(text.bookId)) : undefined;
        return {text: {...text, _id: String(id), book}};
    });
}

export async function addSeasonalMatins<T extends MatinsReadings>(
    db: Db, date: string, day: T, sign?: string,
): Promise<T & MatinsReadings> {
    const assigned = await db.collection("days").aggregate<MatinsReadings>([
        {$match: {alias: `seasonal-matins-${date}`}},
        ...aggregationTextWithBook,
        ...slots.map(slot => getAggregationAddField(slot)),
        {$project: {_id: 0, kathisma1: 1, kathisma2: 1, kathisma3: 1, song3: 1}},
    ]).next();
    const result = {...day};
    const position = apostolPosition(date);
    const festive = festiveSigns.has(sign ?? "") || position?.transferredMemorial;
    for (const slot of slots) {
        const items = assigned?.[slot]?.items;
        if (!items?.length) continue;
        const existing = day[slot]?.items ?? [];
        if (slot === TextType.SONG_3 && (hasReading(day[slot]) || festive || !hasReading(assigned?.[slot]))) continue;

        const assignedIds = new Set(items.map(item => item.text?._id));
        result[slot] = {
            ...(slot === TextType.SONG_3 ? assigned?.[slot] : day[slot]),
            items: slot === TextType.SONG_3
                ? items
                : [...items, ...existing.filter(item => !assignedIds.has(item.text?._id))],
        };
    }
    if (position && !hasReading(result.song3)) {
        if (festive) return {...result, matinsApostol: "displaced"};
        if (!position.dated) {
            const items = await loadApostolGroup(db, position);
            if (items?.length) result.song3 = {...result.song3, items, joined: items.length > 1};
        }
    }
    return result;
}
