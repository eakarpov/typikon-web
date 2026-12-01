import {Db} from "mongodb";
import {SIGN} from "@/types/dto/days";
import {aggregationTextWithBook, getAggregationAddField} from "@/utils/database";
import {TextType} from "@/utils/texts";

const slots = [TextType.KATHISMA_1, TextType.KATHISMA_2, TextType.KATHISMA_3, TextType.SONG_3];
const festiveSigns: ReadonlySet<string> = new Set([SIGN.POLYELEOS, SIGN.VIGIL, SIGN.GREAT_VIGIL]);

interface ReadingSlot {
    items?: {text?: {_id?: string}}[];
}

type MatinsReadings = Partial<Record<TextType, ReadingSlot>>;

export async function addSeasonalMatins<T extends MatinsReadings>(
    db: Db, date: string, day: T, sign?: string,
): Promise<T> {
    const assigned = await db.collection("days").aggregate<MatinsReadings>([
        {$match: {alias: `seasonal-matins-${date}`}},
        ...aggregationTextWithBook,
        ...slots.map(slot => getAggregationAddField(slot)),
        {$project: {_id: 0, kathisma1: 1, kathisma2: 1, kathisma3: 1, song3: 1}},
    ]).next();
    if (!assigned) return day;

    const result = {...day};
    for (const slot of slots) {
        const items = assigned[slot]?.items;
        if (!items?.length) continue;
        const existing = day[slot]?.items ?? [];
        if (slot === TextType.SONG_3 && (existing.length || festiveSigns.has(sign ?? ""))) continue;

        const assignedIds = new Set(items.map(item => item.text?._id));
        result[slot] = {
            ...day[slot],
            items: [...items, ...existing.filter(item => !assignedIds.has(item.text?._id))],
        };
    }
    return result;
}
