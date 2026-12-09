import { parseCivilDate } from "@/lib/menology";
import { julianToJdn, paschaJdn, weekdayOf } from "@/utils/chronology";

export const SERIES = {
    sobornye: "TolkovyyApostolSobornye",
    paul: "TolkovyyApostolPavlovy",
} as const;

export const MAX_APOSTOL_WEEKS = { sobornye: 18, paul: 23 } as const;

export interface ApostolPosition {
    series: keyof typeof SERIES;
    weeks: number;
    index: number;
    groups: number;
    dated: boolean;
    transferredMemorial: boolean;
}

export function apostolPosition(date: string): ApostolPosition | null {
    const day = parseCivilDate(date);
    if (day == null || weekdayOf(day) === "воскресенье") return null;
    const year = Number(date.slice(0, 4));
    const anchor = day < paschaJdn(year) ? year - 1 : year;
    const cross = julianToJdn({ year: anchor, month: 9, day: 14 });
    const mondayAfter = cross + (6 - cross % 7 || 7) + 1;
    const first = paschaJdn(anchor) + 57;
    const last = paschaJdn(anchor + 1) - 58;
    const dated = anchor === 2026;
    // The editorial schedule of 2026/27 uses the Indiction. Its dates are stored in MongoDB.
    const boundary = dated ? parseCivilDate("2026-09-14")! : mondayAfter;
    const paul = day >= boundary;
    const start = paul ? boundary : first;
    const end = paul ? last : boundary - 2;
    if (day < start || day > end) return null;
    const weeks = Math.floor((end - start) / 7) + 1;
    const offset = day - start;
    return {
        series: paul ? "paul" : "sobornye", weeks, dated,
        index: Math.floor(offset / 7) * 6 + offset % 7, groups: weeks * 6 - Number(paul),
        transferredMemorial: day + 7 === last + 1
            && last + 1 === julianToJdn({ year: anchor + 1, month: 2, day: 2 }),
    };
}

export interface ApostolRow<T> {
    textId: T;
    mergeWithNext?: { ifWeeksLessThan: number; nextTextId: T };
}

export function apostolGroup<T>(position: ApostolPosition, rows: ApostolRow<T>[]): T[] | undefined {
    if (rows.length !== MAX_APOSTOL_WEEKS[position.series] * 6 - Number(position.series === "paul")) return;
    const groups: T[][] = [];
    for (let index = 0; index < rows.length; index++) {
        const row = rows[index];
        const following = rows[index + 1];
        const group = [row.textId];
        if (row.mergeWithNext && position.weeks < row.mergeWithNext.ifWeeksLessThan) {
            if (!following || String(following.textId) !== String(row.mergeWithNext.nextTextId)) return;
            group.push(following.textId);
            index++;
        }
        groups.push(group);
    }
    if (groups.length === position.groups) return groups[position.index];
}
