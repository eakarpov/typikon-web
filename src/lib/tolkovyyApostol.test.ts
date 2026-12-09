import assert from "node:assert/strict";
import {test} from "node:test";
import {civilAt, parseCivilDate} from "@/lib/menology";
import {julianToJdn, paschaJdn, weekdayOf} from "@/utils/chronology";
import {apostolGroup, apostolPosition, type ApostolRow} from "./tolkovyyApostol";

test("оба ряда укладываются в проверенные границы на 532-летнем круге", () => {
    const sizes = {sobornye: new Set<number>(), paul: new Set<number>()};
    for (let year = 2027; year < 2027 + 532; year++) {
        const opening = paschaJdn(year) + 57;
        const cross = julianToJdn({year, month: 9, day: 14});
        let sunday = cross + 1;
        while (weekdayOf(sunday) !== "воскресенье") sunday++;
        const last = paschaJdn(year + 1) - 58;
        const sobornye = apostolPosition(civilAt(opening))!;
        const paul = apostolPosition(civilAt(sunday + 1))!;

        assert.equal(sobornye.series, "sobornye");
        assert.equal(sobornye.index, 0);
        assert.equal(apostolPosition(civilAt(sunday - 1))?.index, sobornye.groups - 1);
        assert.equal(apostolPosition(civilAt(sunday)), null);
        assert.equal(paul.series, "paul");
        assert.equal(paul.index, 0);
        assert.equal(apostolPosition(civilAt(last))?.index, paul.groups - 1);
        assert.equal(apostolPosition(civilAt(last + 1)), null);
        sizes.sobornye.add(sobornye.weeks);
        sizes.paul.add(paul.weeks);
    }
    assert.deepEqual([...sizes.sobornye].sort(), [13, 14, 15, 16, 17, 18]);
    assert.deepEqual([...sizes.paul].sort(), [18, 19, 20, 21, 22, 23]);
});

test("назначения 2026/27 идут по датированной раскладке от Индикта", () => {
    assert.equal(apostolPosition("2026-09-12")?.series, "sobornye");
    const first = apostolPosition("2026-09-14");
    assert.ok(first?.dated);
    assert.equal(first.series, "paul");
    assert.equal(first.index, 0);
    assert.equal(apostolPosition("2027-03-05")?.dated, true);
    assert.equal(apostolPosition("2027-03-06"), null);
});

test("пары соединяются только ниже порога и занимают одно календарное место", () => {
    const rows: ApostolRow<number>[] = Array.from({length: 108}, (_, index) => ({textId: index + 1}));
    for (let i = 0; i < 12; i += 2) rows[i].mergeWithNext = {ifWeeksLessThan: 18, nextTextId: i + 2};
    const position = {series: "sobornye" as const, weeks: 18, index: 0, groups: 108, dated: false, transferredMemorial: false};
    assert.deepEqual(apostolGroup(position, rows), [1]);
    const shorter = {...position, weeks: 17, groups: 102};
    assert.deepEqual(apostolGroup(shorter, rows), [1, 2]);
    assert.deepEqual(apostolGroup({...shorter, index: 1}, rows), [3, 4]);
    rows[0].mergeWithNext!.nextTextId = 99;
    assert.equal(apostolGroup(shorter, rows), undefined);
});

test("перенесённая родительская суббота занимает место внутри Павлова ряда", () => {
    for (let year = 1900; year < 2132; year++) {
        const sretenie = julianToJdn({year, month: 2, day: 2});
        if (sretenie !== paschaJdn(year) - 57) continue;
        const date = civilAt(sretenie - 7);
        assert.equal(apostolPosition(date)?.transferredMemorial, true);
        assert.equal(apostolPosition(civilAt(parseCivilDate(date)! + 2))?.transferredMemorial, false);
        return;
    }
    assert.fail("В календарном промежутке нет контрольного совпадения");
});
