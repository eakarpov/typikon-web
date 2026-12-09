import data from "@/data/bible/tipikon-readings.json";
import { bibleBook } from "@/utils/bibleBooks";
import { TextType } from "@/utils/texts";
import { SIGN } from "@/types/dto/days";
import { civilAt } from "@/lib/menology";
import { gregorianToJdn, jdnToGregorian, jdnToJulian, julianToJdn } from "@/utils/chronology";
import { orthodoxEaster } from "date-easter";
import type { IVerseRange } from "@/utils/verses";
import { gospelBeforeBlock, type ILectionaryYear } from "@/utils/lectionaryCycle";

const APOSTLE = TextType.APOSTLE_LITURGY;
const GOSPEL = TextType.GOSPEL_LITURGY;
const MATINS = TextType.GOSPEL_MATINS;
export const TIPIKON_READINGS_REVISION = "tipikon-scripture-v8";
export const TIPIKON_SCRIPTURE_SLOTS = [APOSTLE, GOSPEL, MATINS] as const;
type Slot = typeof TIPIKON_SCRIPTURE_SLOTS[number];
const liturgySlots = [APOSTLE, GOSPEL] as const;
const vigil = new Set<string>([SIGN.VIGIL, SIGN.GREAT_VIGIL]);
const polyeleos = new Set<string>([...vigil, SIGN.POLYELEOS]);

interface Reference {
    address: string;
    number: number;
    numberEnd?: number;
    letter: string | null;
    half: boolean;
    title: string;
    source: string | null;
    memoryId?: string;
    memories?: ReadingMemory[];
    variant?: string;
    requiresSelection?: boolean;
}
type FixedReadings = Partial<Record<Slot, Reference[]>>;
const fixed: Record<string, FixedReadings> = data.fixed;
const regularRefs: Record<string, FixedReadings> = data.regular;
const services = Object.values(data.services);
const lordFeasts = new Set(["01-06", "08-06", "09-14", "12-25"]);
const majorWeekdays = new Set([...lordFeasts, "02-02", "03-25", "08-15", "09-08", "11-21"]);
const INDICTION = "09-01";
// Гл. 48, 5 ноября: зачала отдельного Собора Ионы не входят в основную службу.
const generalLiturgyOnly = new Set(["11-05"]);
const movableReadings = Object.values(data.movable).map(({rule, slots}) => ({
    rule: rule[0] as string, month: Number(rule[1]), day: Number(rule[2]), slots: slots as FixedReadings,
}));
const CHAPTER_48 = "https://azbyka.ru/otechnik/Pravoslavnoe_Bogosluzhenie/tipikon/48";

interface DayRank { sign?: string; }
interface ReadingMemory {id: string; title: string;}
export interface ReadingAssignment {
    kind: "regular" | "saint" | "feast" | "sunday" | "transferred";
    date: string;
    underSameReading?: boolean;
    sundayGospel?: number;
    lectionaryWeek?: number;
    title?: string;
    sourceUrl?: string;
    memoryId?: string;
    memories?: ReadingMemory[];
    rule?: "markov";
}
interface Passage {bookSlug: string; ranges: IVerseRange[];}
interface Item {
    pericopeId?: string;
    text?: {_id?: string};
    pericope?: Passage & {source: string; number: number; label: string; passages?: Passage[]};
    readingAssignment?: ReadingAssignment;
}
type ReadingSlots = Partial<Record<Slot, {items?: Item[]}>>;
const weekdayNames = ["nedelya", "ponedelnik", "vtornik", "sreda", "chetverg", "pyatnitsa", "subbota"];
const weekday = (jdn: number) => (jdn + 1) % 7;
const fixedKey = (jdn: number) => {
    const {month, day} = jdnToJulian(jdn);
    return `${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
};
const pascha = (year: number) => {
    return gregorianToJdn(orthodoxEaster(year));
};
const paschalOffset = (jdn: number) => jdn - pascha(jdnToGregorian(jdn).year);
const actualItems = (day: ReadingSlots | undefined, slot: Slot) =>
    (day?.[slot]?.items ?? []).filter(i => i.pericopeId || i.pericope || i.text?._id);

// Гл. 54 и 63: столп на дату и глас от Недели Фоминой.
// Цветная Триодь и особые утрени обслуживаются их собственным шаблоном.
function sundayGospelNumber(jdn: number) {
    const year = jdnToGregorian(jdn).year;
    const thisPascha = pascha(year);
    if (jdn >= thisPascha && jdn <= thisPascha + 56) return null;
    const anchorYear = jdn >= thisPascha ? year : year - 1;
    const start = pascha(anchorYear);
    const {month, day} = jdnToJulian(start);
    const leap = anchorYear % 4 === 0 && (anchorYear % 100 !== 0 || anchorYear % 400 === 0);
    const starts = data.beginnings.filter(([m, d]) => m === month && d === day);
    const active = starts.filter(([, , , m, d, lm, ld]) => {
        const sm = leap && lm != null ? lm : m!;
        const sd = leap && lm != null ? ld! : d!;
        return julianToJdn({year: sm >= 5 ? anchorYear : anchorYear + 1, month: sm, day: sd}) <= jdn;
    }).at(-1);
    const tone = Math.floor((jdn - start - 7) / 7) % 8 + 1;
    return data.stolpy.find(([stolp, t]) => stolp === active?.[2] && t === tone)?.[2] ?? null;
}

const sundayLessons = [
    ["matfeya", 116, 28, 16, 20], ["marka", 70, 16, 1, 8], ["marka", 71, 16, 9, 20],
    ["luki", 112, 24, 1, 12], ["luki", 113, 24, 12, 35], ["luki", 114, 24, 36, 53],
    ["ioanna", 63, 20, 1, 10], ["ioanna", 64, 20, 11, 18], ["ioanna", 65, 20, 19, 31],
    ["ioanna", 66, 21, 1, 14], ["ioanna", 67, 21, 15, 25],
] as const;

function passage(address: string): Passage | undefined {
    const match = /^bible:([a-z0-9-]+)\.(.+)$/.exec(address);
    if (!match) return;
    const bookSlug = match[1];
    const book = bibleBook(bookSlug);
    if (!book) return;
    const ranges: IVerseRange[] = [];
    for (const piece of match[2].split(",")) {
        const span = /^(\d+)\.(\d+)(?:-(?:(\d+)\.)?(\d+))?$/.exec(piece);
        if (!span) return;
        const [, from, verseFrom, to = from, verseTo = verseFrom] = span;
        ranges.push({chapterFrom: +from, chapterTo: +to, verseFrom: +verseFrom, verseTo: +verseTo});
    }
    return {bookSlug, ranges};
}

function fromReference(ref: Reference, slot: Slot): Item[] {
    const first = passage(ref.address);
    if (!first) return [];
    const book = bibleBook(first.bookSlug)!;
    return [{pericope: {...first, number: ref.number,
        source: slot === APOSTLE ? "apostle" : "gospel",
        label: `${book.abbr} ${ref.number}${ref.numberEnd ? `–${ref.numberEnd}` : ""}${ref.letter ?? ""}${ref.half ? " от полу" : ""}`}}];
}

export function getTipikonMemoryReadings(memoryId: string, month: number, day: number) {
    const key = `${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    const service = (data.services as Record<string, {slots: FixedReadings}>)[memoryId];
    return TIPIKON_SCRIPTURE_SLOTS.flatMap(slot => {
        const refs = (fixed[key]?.[slot] ?? []).filter(ref => hasMemory(ref, memoryId));
        const unique = new Map((refs.length ? refs : service?.slots[slot] ?? []).map(ref => [ref.address, ref]));
        return [...unique.values()].flatMap(ref => fromReference(ref, slot).map(item =>
            ({slot, pericope: item.pericope!, sourceUrl: ref.source})));
    });
}

function hasMemory(ref: Reference, memoryId: string) {
    return ref.memoryId === memoryId || ref.memories?.some(memory => memory.id === memoryId);
}

function isAppointed(ref: Reference, jdn: number) {
    const wd = weekday(jdn);
    if (ref.variant === "meetingLeaveTaking") return wd === 0 && paschalOffset(jdn) <= -63;
    if (ref.variant === "nativityEveSaturday") return wd === 6;
    if (ref.variant === "theophanyEve" || ref.variant === "nativityEveWeekday") return wd > 0 && wd < 6;
    return true;
}

export function completeRegularReadings(
    day: ReadingSlots | undefined, jdn: number, gospelWeek: number, apostleWeek: number,
): ReadingSlots {
    const weekdayName = weekdayNames[weekday(jdn)];
    const carried = {...day};
    for (const [slot, week] of [[APOSTLE, apostleWeek], [GOSPEL, gospelWeek]] as const) {
        const existing = actualItems(day, slot);
        const refs = regularRefs[`${week}:${weekdayName}`]?.[slot] ?? [];
        const assignment = {kind: "regular", date: civilAt(jdn), lectionaryWeek: week} as const;
        const items = existing.length ? withAssignment(existing, assignment)
            : refs.flatMap(ref => withAssignment(fromReference(ref, slot), {
                ...assignment, ...(ref.source && {sourceUrl: ref.source}),
            }));
        if (items.length) carried[slot] = {items};
    }
    return carried;
}

function withAssignment(items: Item[], value: ReadingAssignment) {
    return items.map(item => ({...item, readingAssignment: {...item.readingAssignment, ...value}}));
}

export function tipikonWeek(jdn: number): number[] {
    const monday = jdn - (weekday(jdn) + 6) % 7;
    return Array.from({length: 6}, (_, i) => monday + i);
}

function movablePriority(offset: number) {
    return (offset >= -8 && offset <= 7) || [39, 49, 50, 56].includes(offset);
}

// Гл. 48, 7 января, последнее «зри». Граница — первая седмица после
// Недели по Просвещении. Апостол и Евангелие считаются вместе от Триоди.
export function tipikonRegularWeeks(jdn: number, week: number, cycle: ILectionaryYear) {
    const theophany = julianToJdn({year: cycle.year + 1, month: 1, day: 6});
    const after = theophany + 7 - weekday(theophany);
    const publican = pascha(cycle.year + 1) - 70;
    if (jdn > after && jdn < publican) {
        const row = 33 - Math.floor((publican - jdn) / 7);
        return {gospel: row, apostle: row};
    }
    // У прежней карты граница возврата могла захватывать дни до Недели
    // по Просвещении. До границы продолжается Апостол и Лукин ряд.
    if (week >= cycle.januaryBlockStart) {
        return {gospel: gospelBeforeBlock(week, cycle.elevationWeekNumber), apostle: Math.min(33, week)};
    }
    return {gospel: displacedForefathersWeek(jdn, week, cycle.gospelWeekMap),
        apostle: cycle.apostleWeekMap.get(week) ?? week};
}

// Гл. 48, 26 декабря: когда между праздниками не хватает субботы или
// воскресенья, их зачала читаются в указанные месяцесловом дни.
const shortChristmasWindows: Partial<Record<number, Record<number, string[]>>> = {
    0: {1: ["12:nedelya_po"], 6: ["12:subbota_po", "1:subbota_pred"], 7: ["1:nedelya_pred"]},
    1: {5: ["12:subbota_po", "1:subbota_pred"], 6: ["12:nedelya_po"], 7: ["1:nedelya_pred"]},
    2: {4: ["12:subbota_po"], 5: ["12:nedelya_po"], 7: ["1:nedelya_pred"], 11: ["1:subbota_pred"]},
    6: {1: ["12:nedelya_po"], 6: ["12:subbota_po"], 7: ["1:subbota_pred"], 8: ["1:nedelya_pred"]},
};

function christmasWindow(jdn: number) {
    const {year, month} = jdnToJulian(jdn);
    const christmas = julianToJdn({year: month === 1 ? year - 1 : year, month: 12, day: 25});
    const diff = jdn - christmas;
    if (diff < 1 || diff > 11) return;
    const window = shortChristmasWindows[weekday(christmas)];
    return window && (window[diff] ?? []);
}

function numberedFeastReadings(jdn: number) {
    const winter = christmasWindow(jdn);
    if (winter) return winter.flatMap(key => movableReadings.filter(entry => `${entry.month}:${entry.rule}` === key));
    const wd = weekday(jdn);
    if (wd !== 0 && wd !== 6) return [];
    const {year} = jdnToJulian(jdn);
    const candidates = movableReadings.filter(entry => {
        const saturday = entry.rule.startsWith("subbota");
        if (saturday !== (wd === 6)) return false;
        if (entry.month === 12 && entry.rule === "subbota_pred") return isSaturdayBeforeNativity(jdn);
        const span = saturday && !(entry.month === 1 && entry.rule === "subbota_po") ? 6 : 7;
        return [year - 1, year, year + 1].some(anchorYear => {
            const diff = jdn - julianToJdn({year: anchorYear, month: entry.month, day: entry.day});
            if (entry.rule.endsWith("_pred")) return diff >= -span && diff < 0;
            if (entry.rule === "sunday_in") return diff >= 0 && diff <= 6;
            if (entry.rule === "sunday_near") return Math.abs(diff) <= 3;
            return diff > 0 && diff <= span;
        });
    });
    return candidates;
}

function isSaturdayBeforeNativity(jdn: number) {
    const {month, day} = jdnToJulian(jdn);
    return weekday(jdn) === 6 && month === 12 && day >= 17 && day <= 23;
}

function replacesRegular(jdn: number, rank?: DayRank) {
    const offset = paschalOffset(jdn);
    if (movablePriority(offset)) return false;
    const key = fixedKey(jdn);
    if (key === "11-27" || isSaturdayBeforeNativity(jdn)) return false;
    return lordFeasts.has(key) || (weekday(jdn) !== 0
        && (key === INDICTION || majorWeekdays.has(key) || vigil.has(rank?.sign ?? "")));
}

export function displacedForefathersWeek(jdn: number, week: number, gospelWeeks: ReadonlyMap<number, number>) {
    const effective = gospelWeeks.get(week) ?? week;
    if (effective !== 28 || weekday(jdn) !== 0) return effective;
    const {year} = jdnToJulian(jdn);
    const anchor = julianToJdn({year, month: 12, day: 11});
    const forefathers = anchor + (7 - weekday(anchor)) % 7;
    const delta = (forefathers - jdn) / 7;
    return Math.abs(delta) <= 5 && delta !== 0 ? gospelWeeks.get(week + delta) ?? week + delta : effective;
}

function transferTarget(source: number, ranks: ReadonlyMap<number, DayRank>): number | undefined {
    const week = tipikonWeek(source);
    if (weekday(source) === 0 || markovDate(source, fixedKey(source)) !== source
        || !replacesRegular(source, ranks.get(source))) return;
    if (weekday(source) === 1 && fixedKey(source) === "08-06") return source - 1;
    // Обычное вытеснение переходит на накануне, в начале седмицы — вперёд.
    const candidates = [...week.filter(d => d < source).reverse(), ...week.filter(d => d > source)];
    return candidates.find(d => !replacesRegular(d, ranks.get(d))
        && !movablePriority(paschalOffset(d))
        && !(paschalOffset(d) >= -48 && paschalOffset(d) <= -9 && weekday(d) !== 6));
}

function chapterLesson(jdn: number, slot: Slot, number: number, title: string, ...locations: string[]) {
    const passages = locations.map(location => passage(`bible:${location}`));
    if (passages.some(part => !part)) throw new Error(`Invalid Tipikon reading: ${locations.join(", ")}`);
    const items = fromReference({address: `bible:${locations[0]}`, number, title,
        letter: null, half: false, source: CHAPTER_48}, slot);
    if (passages.length > 1) items[0].pericope!.passages = passages as Passage[];
    return withAssignment(items, {kind: "feast", date: civilAt(jdn), title, sourceUrl: CHAPTER_48});
}

// Синодальный Типикон, гл. 48, 25 марта: в Великий пяток
// зачало Благовещения читается между 7-м и 8-м Евангелиями Страстей.
const passionGospels = [
    [46, "ioanna.13.31-18.1"], [58, "ioanna.18.1-28"], [109, "matfeya.26.57-75"],
    [59, "ioanna.18.28-19.16"], [111, "matfeya.27.3-32"], [67, "marka.15.16-32"],
    [113, "matfeya.27.33-54"], [111, "luki.23.32-49"], [61, "ioanna.19.25-37"],
    [69, "marka.15.43-47"], [62, "ioanna.19.38-42"], [114, "matfeya.27.62-66"],
] as const;

function annunciationReadings(jdn: number, offset: number, slot: Slot, row: Item[], feast: Item[]) {
    if (slot === MATINS) {
        if (offset === -7) return row;
        if (offset === -2) {
            const passion = passionGospels.flatMap(([n, location], i) =>
                chapterLesson(jdn, MATINS, n, `${i + 1}-е Евангелие Страстей`, location));
            return [...passion.slice(0, 7), ...feast, ...passion.slice(7)];
        }
        if (offset === -1) return [...feast, ...chapterLesson(jdn, MATINS, 114, "Великая суббота", "matfeya.27.62-66")];
        return feast;
    }
    if (offset === -2 && slot === GOSPEL) {
        row = chapterLesson(jdn, GOSPEL, 110, "Великий пяток",
            "matfeya.27.1-38", "luki.23.39-43", "matfeya.27.39-54", "ioanna.19.31-37", "matfeya.27.55-61");
    }
    if (offset === -3 && slot === GOSPEL) {
        row = chapterLesson(jdn, GOSPEL, 107, "Великий четверг",
            "matfeya.26.2-20", "ioanna.13.3-17", "matfeya.26.21-39", "luki.22.43-45", "matfeya.26.40-27.2");
    }
    if (offset === -8 && slot === APOSTLE) {
        row = withAssignment(fromReference({address: "bible:evreyam.12.28-13.8", number: 333,
            letter: null, half: true, title: "", source: CHAPTER_48}, APOSTLE),
        {kind: "feast", date: civilAt(jdn), title: "Лазарева суббота", sourceUrl: CHAPTER_48});
    }
    if ([-21, -14, -3, -1, 0].includes(offset)) return [...row, ...feast];
    if ([-28, -8, -7, -2, 1, 2, 3].includes(offset)
        || (slot === GOSPEL && offset >= -6 && offset <= -4)) return [...feast, ...row];
    return feast;
}

// Переносы из Марковых глав. Для двух допустимых дней по умолчанию
// выбирается суббота первой седмицы; храмовые варианты сюда не входят.
function markovDate(jdn: number, key: string) {
    const offset = paschalOffset(jdn);
    if (key === "02-02" && offset === -48) return jdn - 1;
    if (key === "02-24") {
        if ([-57, -52, -50, -48].includes(offset)) return jdn - 1;
        // Во вторник — пятницу первой седмицы глава допускает также
        // Сыропустную неделю. По умолчанию берётся ближайшая суббота.
        if (offset >= -47 && offset <= -44) return jdn + (-43 - offset);
    }
    if (key === "03-09") {
        if ([-25, -17].includes(offset)) return jdn - (offset === -25 ? 1 : 2);
        if (offset === -15) return jdn + 1;
    }
    if (key === "04-23" && offset >= -2 && offset <= 0) return jdn + 1 - offset;
    if (key === "01-30" && offset === -57) return jdn - 1;
    if (key === "05-25") {
        if ([48, 49].includes(offset)) return jdn + 46 - offset;
        if (offset === 47) return jdn + 1;
        if (offset === 56) return jdn - 2;
    }
    return jdn;
}

export async function calculateTipikonReadings(input: {
    jdn: number;
    movable?: ReadingSlots;
    fixed?: ReadingSlots;
    ranks: ReadonlyMap<number, DayRank>;
    loadRegular: (jdn: number) => Promise<ReadingSlots | undefined>;
}): Promise<ReadingSlots> {
    const {jdn, movable, ranks, loadRegular} = input;
    const date = civilAt(jdn);
    const sunday = weekday(jdn) === 0;
    const key = fixedKey(jdn);
    const offset = paschalOffset(jdn);
    const special = movablePriority(offset);
    const anniversary = Array.from({length: 8}, (_, i) => jdn + i - 4)
        .find(origin => origin !== jdn && markovDate(origin, fixedKey(origin)) === jdn);
    const ownDate = anniversary ?? jdn;
    const ownKey = fixedKey(ownDate);
    const movedAway = markovDate(jdn, key) !== jdn;
    const lord = lordFeasts.has(key) && !special;
    const displaced = !movedAway && replacesRegular(jdn, ranks.get(jdn));
    const numbered = special || lord ? [] : numberedFeastReadings(jdn);
    const forefathers = numbered.some(entry => entry.rule === "sunday_in");
    const officeHasLiturgy = sunday || weekday(jdn) === 6 || offset < -48 || offset >= -8
        || liturgySlots.some(slot => actualItems(movable, slot).length > 0) || key === "03-25";
    const own = (slot: Slot, memoryId?: string, origin = jdn) => {
        const sourceKey = fixedKey(origin);
        const printed = fixed[sourceKey]?.[slot] ?? [];
        const {month, day} = jdnToJulian(origin);
        const individual = services.filter(service => service.month === month && service.day === day)
            .flatMap(service => (service.slots as FixedReadings)[slot] ?? []);
        // The Sobornik groups the appointed memories. Individual Menaion references
        // supply a missing appointment where the printed index has none.
        const refs = (printed.length ? printed : individual)
            .filter(ref => (memoryId ? hasMemory(ref, memoryId) : !ref.requiresSelection) && isAppointed(ref, jdn));
        const unique = new Map<string, Reference>();
        for (const ref of refs) {
            const previous = unique.get(ref.address);
            if (!previous) {
                unique.set(ref.address, ref);
            } else if (slot !== MATINS && !memoryId) {
                const memoriesOf = (entry: Reference) => entry.memories
                    ?? (entry.memoryId ? [{id: entry.memoryId, title: entry.title}] : []);
                const memories = [...new Map([...memoriesOf(previous), ...memoriesOf(ref)]
                    .map(memory => [memory.id, memory])).values()];
                if (memories.length > 1) {
                    unique.set(ref.address, {...previous, memoryId: undefined, memories,
                        title: memories.map(memory => memory.title).join(" / ")});
                }
            }
        }
        const items = [...unique.values()].flatMap(ref => {
            const indiction = key === INDICTION && (slot === APOSTLE ? ref.number === 282 : ref.number === 13);
            return withAssignment(fromReference(ref, slot), {
                kind: lord || ref.variant || ["02-02", "03-25"].includes(sourceKey) || indiction ? "feast" : "saint", date: civilAt(origin),
                title: ref.title, ...(ref.source && {sourceUrl: ref.source}), ...(ref.memoryId && {memoryId: ref.memoryId}),
                ...(ref.memories && {memories: ref.memories})});
        });
        if (key === INDICTION) items.sort((a, b) =>
            Number(b.readingAssignment?.kind === "feast") - Number(a.readingAssignment?.kind === "feast"));
        return printed.length || items.length || memoryId || origin !== jdn
            ? items
            : withAssignment(actualItems(input.fixed, slot), {kind: lord ? "feast" : "saint", date});
    };

    const george = ownKey === "04-23" && ((offset >= 1 && offset <= 8) || [14, 21, 24, 28].includes(offset));
    const john = key === "05-08" && [24, 28, 38, 39, 42].includes(offset);
    const thirdFinding = ownKey === "05-25" && !movedAway && [42, 46, 48, 54, 55].includes(offset);
    const finding = ownKey === "02-24" && offset >= -70 && offset <= -25 && !movedAway;
    const martyrs = ownKey === "03-09" && offset >= -49 && offset <= -14 && !movedAway;
    const meeting = ownKey === "02-02" && offset >= -70 && offset <= -49 && !movedAway;
    const markovMemory = george ? "mineya-04-23-1" : john ? "mineya-05-08-1"
        : thirdFinding ? "mineya-05-25-1" : finding ? "mineya-02-24-1"
        : martyrs ? "mineya-03-09-1" : meeting ? "mineya-02-02-1"
        : anniversary ? `mineya-${ownKey}-1` : undefined;
    const annunciation = key === "03-25";

    const sources = [...(sunday ? [jdn + 1] : tipikonWeek(jdn))]
        .filter(d => transferTarget(d, ranks) === jdn);
    const incoming = await Promise.all(sources.map(async d => ({date: civilAt(d), day: await loadRegular(d)})));
    const result: ReadingSlots = {};
    for (const slot of liturgySlots) {
        const regular = withAssignment(actualItems(movable, slot), {kind: special ? "feast" : "regular", date});
        const carried = regular.length ? incoming.flatMap(day => withAssignment(actualItems(day.day, slot),
            {kind: "transferred", date: day.date, underSameReading: true})) : [];
        const saint = !special && officeHasLiturgy && !generalLiturgyOnly.has(key) && !movedAway ? own(slot) : [];
        // Гл. 49: от Мытаря и фарисея до Всех святых суббота читает ряд первой.
        const saintFirst = weekday(jdn) === 6 && (offset < -70 || offset > 56);
        const specialRows = numbered.flatMap(entry => (entry.slots[slot] ?? []).flatMap(ref =>
            withAssignment(fromReference(ref, slot), {kind: "feast", date, title: ref.title,
                sourceUrl: entry.rule !== "sunday_near" && (entry.month === 1 || entry.month === 12) ? CHAPTER_48 : ref.source ?? CHAPTER_48})));
        const council = numbered.some(entry => entry.month === 7 || entry.month === 10 || entry.rule === "sunday_near");
        const elevation = numbered.some(entry => entry.month === 9);
        // Гл. 48: при особом чтении Воздвиженского окна оно идёт первым.
        // В субботу пред ним ряд присоединяется под зачало. В Неделю по
        // Воздвижении читается святому, а если собственного нет — ряд.
        const elevationBefore = numbered.some(entry => entry.month === 9 && entry.rule.endsWith("_pred"));
        const beforeNativity = isSaturdayBeforeNativity(jdn) && specialRows.length > 0;
        const includeRow = !displaced && (!specialRows.length || council || beforeNativity
            || (elevation && (elevationBefore || !saint.length)));
        const row = includeRow ? [...regular, ...carried] : [];
        let items: Item[] = forefathers && specialRows.length
            ? [...specialRows, ...(key === "12-17" ? saint : [])]
            : key === INDICTION && sunday && saint.length
                ? [saint[0], ...withAssignment(row, {kind: "regular", date, underSameReading: true}), ...saint.slice(1)]
            : specialRows.length && !council && !forefathers ? [...specialRows, ...row, ...saint]
            : saintFirst ? [...saint, ...row, ...specialRows] : [...row, ...specialRows, ...saint];
        const afterNativity = numbered.some(entry => entry.month === 12 && entry.rule === "nedelya_po");
        if (afterNativity && ["12-26", "12-31"].includes(key)) items = specialRows;
        if (beforeNativity) {
            items = [...specialRows, ...withAssignment(regular, {kind: "regular", date, underSameReading: true}), ...carried, ...saint];
        }
        // Гл. 48: в воскресное соединение с Покровом зачала Анании снимаются.
        if (key === "10-01" && sunday) {
            items = [...regular, ...saint.filter(item => item.readingAssignment?.memoryId === "mineya-10-01-1")];
        }
        if (key === "12-20" && numbered.some(entry => entry.month === 12 && entry.rule === "nedelya_pred")) {
            items = specialRows;
        }
        if (key === "01-01" && !sunday && weekday(jdn) === 6 && specialRows.length) items = [...saint, ...specialRows];
        if (key === "12-24") items = sunday ? specialRows : saint;
        if (key === "01-05" && (sunday || weekday(jdn) === 6) && specialRows.length) items = [...specialRows, ...regular];
        if (key === "01-05" && weekday(jdn) > 0 && weekday(jdn) < 6) items = saint;
        if (key === "10-26" && sunday) {
            items = [...saint, ...withAssignment(regular, {kind: "regular", date, underSameReading: true})];
        }
        // Гл. 48, 27 ноября. В соединённой службе вне воскресенья
        // зачало Знамению присоединяется к рядовому, затем читается Иакову.
        if (key === "11-27" && saint.length) {
            const icon = saint.filter(item => item.readingAssignment?.memoryId === "mineya-11-27-1");
            const james = saint.filter(item => item.readingAssignment?.memoryId === "mineya-11-27-2");
            items = [...regular, ...carried, ...icon.map(item => ({
                ...item, readingAssignment: {...item.readingAssignment!, underSameReading: !sunday && regular.length > 0},
            })), ...(sunday ? [] : james)];
        }
        if (annunciation) items = annunciationReadings(jdn, offset, slot, regular, own(slot, "mineya-03-25-1"));
        else if (markovMemory) {
            const feast = own(slot, markovMemory, ownDate);
            if (meeting && (!sunday && offset !== -50)) items = feast;
            else if ((meeting || finding) && offset === -50) items = [...feast, ...regular];
            else if ((finding || martyrs) && offset >= -48 && !sunday && weekday(jdn) !== 6) items = feast;
            else items = [...regular, ...feast];
        }
        if (items.length) result[slot] = {items};
    }

    const movableMatins = actualItems(movable, MATINS);
    if (annunciation) {
        const items = annunciationReadings(jdn, offset, MATINS, withAssignment(movableMatins,
            {kind: "feast", date, sourceUrl: CHAPTER_48}), own(MATINS, "mineya-03-25-1"));
        if (items.length) result[MATINS] = {items};
    } else if (george && offset === 7) {
        result[MATINS] = {items: chapterLesson(jdn, MATINS, 116, "Неделя Фомина", "matfeya.28.16-20")};
    } else if (markovMemory && ((!sunday && !(john && offset === 39)) || meeting)) {
        const items = own(MATINS, markovMemory, ownDate);
        if (items.length) result[MATINS] = {items};
    } else if (sunday && !lord) {
        const number = sundayGospelNumber(jdn);
        const lesson = number && sundayLessons[number - 1];
        // Особые утрени Триоди и предпраздничные воскресенья остаются в своём шаблоне.
        const usePillar = lesson && (offset < -70 || offset > 56 || (!movableMatins.length && !special));
        const items = usePillar
            ? fromReference({address: `bible:${lesson[0]}.${lesson[2]}.${lesson[3]}-${lesson[4]}`,
                number: lesson[1], title: "", half: false, letter: null, source: null}, MATINS)
            : movableMatins;
        const sundayItems = withAssignment(items, {kind: "sunday", date, ...(usePillar && {sundayGospel: number})});
        // Рождество в субботу: на воскресной утрене 2 января первым
        // читается зачало Недели пред Просвещением (гл. 48, 26 декабря).
        const beforeTheophany = key === "01-02" && numbered.some(entry => entry.month === 1 && entry.rule === "nedelya_pred")
            ? chapterLesson(jdn, MATINS, 1, "Неделя пред Просвещением", "marka.1.1-8") : [];
        if (beforeTheophany.length || sundayItems.length) result[MATINS] = {items: [...beforeTheophany, ...sundayItems]};
    } else {
        const sign = ranks.get(jdn)?.sign ?? "";
        const appointed = !movedAway && (lord || majorWeekdays.has(key) || polyeleos.has(sign));
        const items = special || !appointed
            ? withAssignment(movableMatins, {kind: "feast", date})
            : own(MATINS);
        if (items.length) result[MATINS] = {items};
    }
    if (annunciation || markovMemory || (forefathers && key === "12-17") || (sunday && ["02-09", "10-26"].includes(key))) {
        for (const slot of TIPIKON_SCRIPTURE_SLOTS) {
            for (const item of result[slot]?.items ?? []) {
                if (item.readingAssignment) item.readingAssignment.rule = "markov";
            }
        }
    }
    return result;
}
