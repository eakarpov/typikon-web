import { test } from "node:test";
import assert from "node:assert/strict";
import { canonHistory, chantHistory } from "./hymnHistory";
import { rules } from "./reader/native";
import { profiles } from "./hymnographerProfiles";
import { isUncertain, hymnographers, filterWorks, matches } from "./hymnographers";

test("поиск по форме имени, ударениям и дефисам", () => {
    assert.ok(matches("иосифово", ["Ио́сифово"]));
    assert.ok(matches("маиумский косма", ["Косма-Маиумский"]));
    assert.ok(!matches("иоанн монах", ["Иоанн"]));
});

const corpus = { skip: !process.env.RULES_DB };
test("указатель и история показывают одно и то же свидетельство", corpus, () => {
    const people = hymnographers();
    assert.ok(people.length);
    const { datasetRevision } = rules();
    for (const p of people) {
        const all = [...p.works, ...p.disputed];
        assert.equal(new Set(all.map((w) => w.key)).size, all.length);
        for (const w of all) {
            const h = w.canon ? canonHistory(w.canon) : chantHistory(w.item!, datasetRevision);
            assert.ok(
                h?.authors.some((a) => a.person === p.id && w.methods.includes(a.method)),
                w.key,
            );
            assert.equal(p.disputed.includes(w), w.otherNames.length > 0);
            assert.ok(!w.canon?.startsWith("mineya-01-02-2-") || w.methods.includes("nadpisanie"));
        }
    }
});

test("фильтры надписания и спорного канона", corpus, () => {
    const people = hymnographers();
    const john = people.find((p) => p.id === "ioann-damaskin")!;
    const series = filterWorks(john.works, {
        unit: "stichera",
        book: "octoechos",
        tone: "1",
        q: "вечерния наша молитвы",
    });
    assert.ok(series.some((w) => w.series));
    const key = "mineya-01-17-1-svc3-canon2";
    assert.equal(people.filter((p) => p.disputed.some((w) => w.canon === key)).length, 2);
    assert.ok(!people.some((p) => p.works.some((w) => w.canon === key)));
});

test("справки разделяют жития, биографии и одноимённых святых", () => {
    const readings = new Set<string>();
    for (const [id, p] of Object.entries(profiles)) {
        assert.ok(p?.bio && !isUncertain(id), id);
        assert.ok(p.source || p.prologue, id);
        if (p.source) assert.equal(new URL(p.source.url).protocol, "https:");
        if (p.prologue) {
            assert.match(p.prologue, /^prolog-[a-z0-9-]+$/);
            assert.ok(!readings.has(p.prologue));
            readings.add(p.prologue);
        }
    }
    assert.equal(profiles["sofroniy-ierusalimsky"]?.saint, "sofronii-premudryi");
    assert.equal(profiles["stefan-savvait"]?.saint, undefined);
    assert.equal(profiles["feofan-nachertanny"]?.prologue, "prolog-11-10-theofan");
    assert.equal(profiles["german-konstantinopolsky"]?.prologue, "prolog-12-05-german");
});

test("справки привязаны к именам указателя, варианты имён доступны в поиске", corpus, () => {
    const people = hymnographers();
    for (const id of Object.keys(profiles))
        assert.ok(
            people.some((p) => p.id === id),
            id,
        );
    for (const [q, id] of [
        ["Кассиана", "kassia"],
        ["Феофан Писанный", "feofan-nachertanny"],
        ["Павел Аморийский", "pavel-amoreysky"],
    ]) {
        assert.ok(people.some((p) => p.id === id && matches(q, [p.name, ...p.names])));
    }
});
