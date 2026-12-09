import { test } from "node:test";
import assert from "node:assert/strict";
import { calculateTipikonReadings, displacedForefathersWeek, getTipikonMemoryReadings, tipikonRegularWeeks, type ReadingAssignment } from "./tipikonReadings";
import { parseCivilDate } from "@/lib/menology";
import { SIGN } from "@/types/dto/days";
import snapshot from "@/data/bible/tipikon-readings.json";
import { computeLectionaryYear } from "@/utils/lectionaryCycle";

const jdn = (date: string) => parseCivilDate(date)!;
const regular = {
    apostleLiturgy: {items: [{pericopeId: "apostle"}]},
    gospelLiturgy: {items: [{pericopeId: "gospel"}]},
};
const run = (date: string, signs: Record<string, SIGN> = {}, movable = regular) =>
    calculateTipikonReadings({jdn: jdn(date), ranks: new Map(Object.entries(signs).map(([d, sign]) => [jdn(d), {sign}])),
        movable, loadRegular: async () => regular});
type Result = Awaited<ReturnType<typeof run>>;
const kinds = (result: Result, slot: "apostleLiturgy" | "gospelLiturgy" | "gospelMatins" = "gospelLiturgy") =>
    result[slot]?.items?.map(item => item.readingAssignment?.kind);
const numbers = (result: Result, slot: "apostleLiturgy" | "gospelLiturgy" | "gospelMatins") =>
    result[slot]?.items?.map(item => item.pericope?.number) ?? [];

test("Типикон соединяет дневное и собственное чтение с порядком по дню и периоду", async () => {
    const weekday = await run("2026-11-21", {"2026-11-21": SIGN.POLYELEOS});
    assert.deepEqual(kinds(weekday), ["saint", "regular"]);
    assert.deepEqual(kinds(weekday, "gospelMatins"), ["saint"]);
    assert.deepEqual(kinds(await run("2025-11-21")), ["regular", "saint"]);
    const lentSaturday = await run("2026-02-07");
    assert.deepEqual(kinds(lentSaturday), ["regular", "saint"]);
    assert.equal(lentSaturday.gospelMatins, undefined);
});

test("Будничное бдение вытесняет оба зачала накануне, в понедельник — вперёд", async () => {
    const saturdayVigil = {"2026-12-19": SIGN.VIGIL};
    assert.deepEqual(kinds(await run("2026-12-19", saturdayVigil)), ["saint"]);
    for (const slot of ["apostleLiturgy", "gospelLiturgy"] as const) {
        const previous = await run("2026-12-18", saturdayVigil);
        const moved = previous[slot]?.items?.find(i => i.readingAssignment?.kind === "transferred");
        assert.deepEqual(moved?.readingAssignment, {kind: "transferred", date: "2026-12-19", underSameReading: true});
    }
    const mondayVigil = {"2028-12-18": SIGN.VIGIL, "2028-12-19": SIGN.VIGIL};
    const wednesday = await run("2028-12-20", mondayVigil);
    assert.deepEqual(wednesday.gospelLiturgy?.items?.filter(i => i.readingAssignment?.kind === "transferred")
        .map(i => i.readingAssignment?.date), ["2028-12-18", "2028-12-19"]);
});

test("Воскресное бдение святому сохраняет рядовую литургию и одно утреннее Евангелие", async () => {
    const result = await run("2027-12-19", {"2027-12-19": SIGN.VIGIL});
    assert.deepEqual(kinds(result), ["regular", "saint"]);
    assert.deepEqual(kinds(result, "gospelMatins"), ["sunday"]);
    assert.notEqual(result.gospelMatins?.items?.[0].pericope?.number, 36);
    const ordinary = await run("2026-06-14");
    assert.equal(ordinary.gospelMatins?.items?.[0].readingAssignment?.sundayGospel, 2);
    assert.equal(ordinary.gospelMatins?.items?.[0].pericope?.number, 70);
});

test("Преображение в понедельник: свой понедельник и ряд под зачало в воскресенье", async () => {
    const feast = await run("2030-08-19");
    assert.deepEqual(kinds(feast), ["feast"]);
    const sunday = await run("2030-08-18");
    assert.ok(sunday.gospelLiturgy?.items?.some(i => i.readingAssignment?.date === "2030-08-19"));
    assert.deepEqual(kinds(feast, "gospelMatins"), ["feast"]);
});

test("Чтение Недели по Воздвижении стоит перед рядом", async () => {
    const result = await run("2026-10-04");
    assert.equal(result.gospelLiturgy?.items?.[0]?.pericope?.number, 37);
    assert.equal(result.apostleLiturgy?.items?.[0]?.pericope?.number, 203);
});

test("Праотцам положены только собственные зачала, а ряд 28-й недели меняет место", async () => {
    const result = await run("2027-12-26");
    assert.deepEqual(result.gospelLiturgy?.items?.map(item => item.pericope?.number), [76]);
    assert.deepEqual(result.apostleLiturgy?.items?.map(item => item.pericope?.number), [257]);
    assert.equal(displacedForefathersWeek(jdn("2027-12-19"), 28, new Map()), 29);
});

test("Глава на Индикт: оба собственных чтения и воскресное под первым", async () => {
    const sunday = await run("2025-09-14");
    assert.deepEqual(kinds(sunday), ["feast", "regular", "saint"]);
    assert.equal(sunday.gospelLiturgy?.items?.[0].pericope?.number, 13);
    assert.equal(sunday.gospelLiturgy?.items?.[1].readingAssignment?.underSameReading, true);
    assert.deepEqual(kinds(await run("2026-09-14")), ["feast", "saint"]);
});

test("Благовещение в Крестопоклонную, Великую пятницу и Кириопасху применяет разные Марковы главы", async () => {
    const cross = await run("2024-04-07");
    assert.deepEqual(kinds(cross), ["feast", "regular"]);
    assert.deepEqual(numbers(cross, "gospelMatins"), [4]);
    assert.equal(cross.gospelMatins?.items?.[0].readingAssignment?.rule, "markov");
    const friday = await run("2034-04-07");
    assert.deepEqual(numbers(friday, "gospelMatins"), [46, 58, 109, 59, 111, 67, 113, 4, 111, 61, 69, 62, 114]);
    assert.deepEqual(numbers(friday, "gospelLiturgy"), [3, 110]);
    assert.deepEqual(friday.gospelLiturgy?.items?.[1].pericope?.passages?.map(p => p.bookSlug),
        ["matfeya", "luki", "matfeya", "ioanna", "matfeya"]);
    const pascha = await run("2075-04-07");
    assert.deepEqual(kinds(pascha), ["feast", "feast"]);
    assert.deepEqual(numbers(pascha, "gospelMatins"), [4]);
    assert.equal(pascha.gospelLiturgy?.items?.[1].readingAssignment?.memoryId, "mineya-03-25-1");
});

test("Георгий с Пасхи переносится на Светлый понедельник с сохранением даты памяти", async () => {
    assert.deepEqual(kinds(await run("2040-05-06")), ["feast"]);
    const monday = await run("2040-05-07");
    assert.deepEqual(numbers(monday, "gospelMatins"), [63]);
    assert.equal(monday.gospelLiturgy?.items?.[1].readingAssignment?.date, "2040-05-06");
    assert.equal(monday.gospelLiturgy?.items?.[1].readingAssignment?.memoryId, "mineya-04-23-1");
});

test("Зимний ряд начинается после Недели по Просвещении, короткое рождественское окно соединяет субботы", async () => {
    const joined = await run("2024-01-13");
    assert.deepEqual(numbers(joined, "apostleLiturgy"), [288, 284]);
    assert.deepEqual(numbers(joined, "gospelLiturgy"), [46, 5]);
    const moved = await run("2025-01-14");
    assert.deepEqual(numbers(moved, "gospelLiturgy"), [1, 6]);
    assert.deepEqual(numbers(await run("2024-01-20"), "gospelLiturgy"), [7, 3]);
    const cycle = computeLectionaryYear(2023);
    const weeks = (day: string) =>
        tipikonRegularWeeks(jdn(day), Math.ceil((jdn(day) - jdn("2023-06-04")) / 7), cycle);
    assert.notDeepEqual(weeks("2024-01-20"), {gospel: 29, apostle: 29});
    assert.deepEqual(weeks("2024-01-22"), {gospel: 29, apostle: 29});
    assert.deepEqual(weeks("2024-02-25"), {gospel: 33, apostle: 33});
    assert.deepEqual(weeks("2024-02-11"), {gospel: 31, apostle: 31});
});

test("Июньские памяти Феодора и двух Кириллов и два назначения 1 января имеют отдельные адреса", () => {
    const readings = (id: string, month: number, day: number) =>
        getTipikonMemoryReadings(id, month, day).map(({pericope}) => pericope.number);
    assert.deepEqual(readings("mineya-05-08-1", 5, 8), [68, 61, 67]);
    assert.deepEqual(readings("mineya-06-08-1", 6, 8), [292, 36]);
    assert.deepEqual(readings("mineya-06-09-1", 6, 9), [334, 11]);
    assert.deepEqual(readings("mineya-06-09-2", 6, 9), [213, 24]);
    assert.deepEqual(readings("mineya-01-01-1", 1, 1), [254, 6]);
    assert.deepEqual(readings("mineya-01-01-2", 1, 1), [36]);
});

test("Совместная пара Варфоломея и Тита присутствует у обеих памятей один раз", async () => {
    const result = await run("2026-09-07");
    const shared = result.apostleLiturgy?.items?.filter(item => item.pericope?.number === 300);
    assert.equal(shared?.length, 1);
    assert.deepEqual(shared?.[0].readingAssignment?.memories?.map(m => m.id), ["mineya-08-25-1", "mineya-08-25-1-2"]);
    assert.deepEqual(getTipikonMemoryReadings("mineya-08-25-1-2", 8, 25).map(r => r.pericope.number), [300, 11]);
});

test("Три зачала Феодосию принадлежат отдельной февральской службе", async () => {
    const readings = getTipikonMemoryReadings("mineya-02-05-theodosius", 2, 5);
    assert.deepEqual(readings.map(({slot, pericope}) => [slot, pericope.number, pericope.bookSlug]), [
        ["apostleLiturgy", 335, "evreyam"],
        ["gospelLiturgy", 24, "luki"],
        ["gospelMatins", 36, "ioanna"],
    ]);
    assert.deepEqual(getTipikonMemoryReadings("mineya-02-05-2", 2, 5), []);
    const ordinary = await run("2025-02-18", {"2025-02-18": SIGN.POLYELEOS});
    assert.deepEqual(kinds(ordinary, "apostleLiturgy"), ["regular"]);
    assert.deepEqual(kinds(ordinary), ["regular"]);
    assert.equal(ordinary.gospelMatins, undefined);
    assert.deepEqual(kinds(await run("2024-02-18"), "gospelMatins"), ["sunday"]);
});

test("В Неделю праотцев 17 декабря добавляются общие зачала Даниилу и отрокам", async () => {
    const result = await run("2029-12-30");
    assert.deepEqual(numbers(result, "apostleLiturgy"), [257, 330]);
    assert.deepEqual(numbers(result, "gospelLiturgy"), [76, 62]);
    assert.deepEqual(getTipikonMemoryReadings("mineya-12-17-1-2", 12, 17).map(r => r.pericope.number), [330, 62]);
});

test("Навечерия берут зачала будничной литургии с вечерней по её рубрикам", async () => {
    const theophany = await run("2027-01-18");
    assert.deepEqual(numbers(theophany, "apostleLiturgy"), [143]);
    assert.equal(theophany.apostleLiturgy?.items?.[0]?.pericope?.ranges[0]?.verseFrom, 19);
    assert.deepEqual(numbers(theophany, "gospelLiturgy"), [9]);
    assert.deepEqual(numbers(await run("2026-01-18"), "gospelLiturgy"), [1, undefined]);
    assert.deepEqual(numbers(await run("2026-01-06"), "gospelLiturgy"), [5]);
    const saturday = await run("2024-01-06");
    assert.deepEqual(numbers(saturday, "apostleLiturgy"), [207]);
    assert.deepEqual(numbers(saturday, "gospelLiturgy"), [53]);
    const sunday = await run("2019-01-06");
    assert.deepEqual(numbers(sunday, "apostleLiturgy"), [328]);
    assert.deepEqual(numbers(sunday, "gospelLiturgy"), [1]);
});

test("Чтения трясения и Димитрия Мироточца адресуются разным памятям", async () => {
    const result = await run("2026-11-08");
    assert.deepEqual(numbers(result, "apostleLiturgy"), [331, 292, undefined]);
    assert.deepEqual(numbers(result, "gospelLiturgy"), [27, 52, undefined]);
    assert.deepEqual(result.gospelLiturgy?.items?.slice(0, 2).map(i => i.readingAssignment?.memoryId),
        ["mineya-10-26-1-2", "mineya-10-26-1"]);
});

test("Сретенская пара в день отдания присоединяется по воскресной рубрике", async () => {
    const publican = await run("2032-02-22");
    assert.deepEqual(numbers(publican, "apostleLiturgy"), [undefined, 316]);
    assert.deepEqual(numbers(publican, "gospelLiturgy"), [undefined, 7]);
    const moved = await run("2026-02-22");
    assert.deepEqual(numbers(moved, "apostleLiturgy"), [undefined]);
    assert.deepEqual(numbers(moved, "gospelLiturgy"), [undefined]);
});

test("Знамение, Иаков и Стефан получают полные литургийные пары", async () => {
    const james = "mineya-11-27-2";
    const stephen = "mineya-11-28-1";
    assert.deepEqual(getTipikonMemoryReadings(james, 11, 27).map(r => r.pericope.number), [233, 50]);
    assert.deepEqual(getTipikonMemoryReadings(stephen, 11, 28).map(r => r.pericope.number), [291, 37]);

    const znamenie = await run("2026-12-10", {"2026-12-10": SIGN.VIGIL});
    assert.deepEqual(numbers(znamenie, "apostleLiturgy"), [undefined, 320, 233]);
    assert.deepEqual(numbers(znamenie, "gospelLiturgy"), [undefined, 54, 50]);
    for (const slot of ["apostleLiturgy", "gospelLiturgy"] as const) {
        const assignments = znamenie[slot]?.items?.map(item => item.readingAssignment);
        assert.equal(assignments?.[1]?.underSameReading, true);
        assert.equal(assignments?.[2]?.memoryId, james);
    }
    const friday = await run("2026-12-11", {"2026-12-10": SIGN.VIGIL});
    assert.deepEqual(numbers(friday, "apostleLiturgy"), [undefined, 291]);
    assert.deepEqual(numbers(friday, "gospelLiturgy"), [undefined, 37]);
    const sunday = await run("2023-12-10");
    assert.deepEqual(numbers(sunday, "apostleLiturgy"), [undefined, 320]);
    assert.deepEqual(numbers(sunday, "gospelLiturgy"), [undefined, 54]);
    assert.deepEqual(kinds(sunday, "gospelMatins"), ["sunday"]);
});

const liturgySlots = ["apostleLiturgy", "gospelLiturgy"] as const;

const memoryIds = (assignment?: ReadingAssignment) =>
    assignment?.memories?.map(memory => memory.id) ?? (assignment?.memoryId ? [assignment.memoryId] : []);

test("Сверенные пары присутствуют в карточках памятей и календаре", async () => {
    const cases = [
        ["2025-02-25", "mineya-02-12-3", 335, 24],
        ["2026-07-01", "mineya-06-18-2", 29, 52],
        ["2026-07-18", "mineya-07-05-1", 213, 24],
        ["2026-07-18", "mineya-07-05-2", 213, 24],
        ["2026-08-14", "mineya-08-01-1-2", 330, 38],
        ["2026-10-14", "mineya-10-01-2", 21, 51],
        ["2026-11-24", "mineya-11-11-4", 29, 52],
        ["2026-01-02", "mineya-12-20-1-2", 311, 41],
    ] as const;
    for (const [date, memory, apostle, gospel] of cases) {
        const [, month, day] = memory.split("-");
        const card = getTipikonMemoryReadings(memory, Number(month), Number(day));
        const result = await run(date);
        for (const [slot, number] of [[liturgySlots[0], apostle], [liturgySlots[1], gospel]] as const) {
            assert.deepEqual(card.filter(reading => reading.slot === slot).map(reading => reading.pericope.number), [number], memory);
            assert.deepEqual(result[slot]?.items?.filter(item => memoryIds(item.readingAssignment).includes(memory))
                .map(item => item.pericope?.number), [number], date + " " + memory);
        }
    }
    const combined = await run("2026-11-24");
    for (const [slot, number, memories] of [
        ["apostleLiturgy", 213, ["mineya-11-11-2", "mineya-11-11-3"]],
        ["gospelLiturgy", 10, ["mineya-11-11-1", "mineya-11-11-2"]],
    ] as const) {
        const readings = combined[slot]?.items?.filter(item => item.pericope?.number === number);
        assert.equal(readings?.length, 1);
        assert.deepEqual(memoryIds(readings?.[0]?.readingAssignment), memories);
    }
});

test("Переходящие литургийные пары идут вместе при совпадениях", async () => {
    for (const date of ["2022-12-31", "2023-12-30", "2026-01-03"]) {
        const readings = await run(date, {[date]: SIGN.VIGIL});
        assert.equal(numbers(readings, "apostleLiturgy")[0], 205);
        assert.equal(numbers(readings, "gospelLiturgy")[0], 72);
        for (const slot of liturgySlots) {
            assert.equal(readings[slot]?.items?.[1]?.readingAssignment?.underSameReading, true);
        }
    }
    for (const date of ["2024-02-04", "2026-02-08"]) {
        const readings = await run(date);
        assert.deepEqual(numbers(readings, "apostleLiturgy"), [undefined, 99]);
        assert.deepEqual(numbers(readings, "gospelLiturgy"), [undefined, 105]);
        assert.match(readings.gospelLiturgy?.items?.[1]?.pericope?.label ?? "", /105–106$/);
    }
    assert.ok(!numbers(await run("2026-02-01"), "gospelLiturgy").includes(105));
    const fathers = await run("2028-01-02");
    assert.deepEqual(numbers(fathers, "apostleLiturgy"), [328]);
    assert.deepEqual(numbers(fathers, "gospelLiturgy"), [1]);
    const protection = await run("2029-10-14");
    assert.deepEqual(numbers(protection, "apostleLiturgy"), [undefined, 320]);
    assert.deepEqual(numbers(protection, "gospelLiturgy"), [undefined, 54]);
});

test("Годовой снимок содержит оба литургийных зачала во всех адресованных назначениях", () => {
    type Ref = { memoryId?: string; memories?: { id: string }[]; variant?: string; requiresSelection?: boolean };
    type Slots = Partial<Record<typeof liturgySlots[number], Ref[]>>;
    const compare = (key: string, slots: Slots) => {
        const assignments = liturgySlots.map(slot => new Set(slots[slot]?.flatMap(ref => {
            const ids = ref.memories?.map(memory => memory.id) ?? (ref.memoryId ? [ref.memoryId] : []);
            return ids.map(id => JSON.stringify([id, ref.variant ?? "", ref.requiresSelection ?? false]));
        })));
        assert.deepEqual(assignments[0], assignments[1], key);
    };
    for (const [date, slots] of Object.entries(snapshot.fixed)) compare(date, slots);
    for (const [id, service] of Object.entries(snapshot.services)) compare(id, service.slots);

    const numbered = new Map<string, Set<string>>();
    for (const entry of Object.values(snapshot.movable)) {
        const key = entry.rule.join(":");
        const slots = numbered.get(key) ?? new Set<string>();
        for (const slot of Object.keys(entry.slots)) slots.add(slot);
        numbered.set(key, slots);
    }
    for (const [key, slots] of numbered) {
        assert.equal(slots.has(liturgySlots[0]), slots.has(liturgySlots[1]), key);
    }
});

test("В календаре за 2024–2039 годы литургийные чтения каждой выведенной памяти имеют обе части", async () => {
    for (let day = jdn("2024-01-01"); day < jdn("2040-01-01"); day++) {
        const readings = await calculateTipikonReadings({
            jdn: day, ranks: new Map(), movable: regular, loadRegular: async () => regular,
        });
        const memories = liturgySlots.map(slot => new Set(
            readings[slot]?.items?.flatMap(item => memoryIds(item.readingAssignment)),
        ));
        assert.deepEqual(memories[0], memories[1], `Юлианский день ${day}`);
    }
});
