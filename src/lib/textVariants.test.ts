import { test } from "node:test";
import assert from "node:assert/strict";
import { classify, words, differences, exact, uniqueKey, eligible } from "./variantText";
import { irmosVariants, sticheraVariants, variantHref, type Versions } from "./textVariants";
import { irmoi } from "./irmoi";
import { rules } from "./reader/native";
import { chantHistory } from "./hymnHistory";
import { searchChants } from "./chants";
import { chantHistorySql } from "./chantHistorySql";

const language = "cu_gr";
const a =
    "Процвела есть пустыня, яко крин, Господи, языческая неплодящая, Церковь пришествием Твоим, в нейже утвердися мое сердце.";
const b = a.replace("нейже", "немже");
const all = { stress: true, spelling: true, punctuation: true };
test("Общее начало и обрыв текста не доказывают родство", () => {
    const check = (v: string, context = true) => classify(words(a, language), words(v, language), context);
    assert.equal(check(b), "words");
    assert.equal(check(b, false), null);
    assert.equal(check(a.replace("сердце", "слово")), null);
    assert.equal(check(a.split("языческая")[0]), null);
    assert.equal(check(a.replace("языческая неплодящая", "два других")), null);
    assert.equal(check(a.replace("крин", "кри́н/")), "marks");
    assert.equal(check(a.replace("есть", "ѣсть")), "spelling");
    assert.equal(eligible(a + "…"), false);
    assert.equal(eligible("краткая запись"), false);
    assert.equal(uniqueKey("А,  Б"), uniqueKey("А,Б"));
    assert.notEqual(uniqueKey("А Б"), uniqueKey("АБ"));
});
test("Подсветка сохраняет обе строки, не сдвигается после вставки и не смешивает й с и", () => {
    const x = "Во́да,\nмои слова",
        y = "вода / мой два слова";
    const d = differences(x, y, language, all);
    assert.equal(d.left.map((v) => v.value).join(""), x);
    assert.equal(d.right.map((v) => v.value).join(""), y);
    assert.deepEqual(
        d.right.filter((v) => v.changed).map((v) => v.value),
        ["мой", "два"],
    );
    assert.equal(differences("Міръ", "мир", language, all).changed, false);
    assert.equal(differences("Міръ", "мир", language, exact).changed, true);
    assert.equal(differences("á", "a", "fr", all).changed, true);
    assert.equal(differences("а́", "а", language, { ...exact, stress: true }).changed, false);
    assert.equal(differences("а́,", "а", language, { ...exact, stress: true }).changed, true);
});
const corpus = { skip: !process.env.RULES_DB };
test("Карточка ирмоса сохраняет фильтры, варианты относятся к той же песне и языку", corpus, () => {
    const index = irmoi();
    const i = [...index.values()].find((i) => i.text === a && i.language === language);
    assert.ok(i);
    const data = irmosVariants(i);
    assert.ok(
        data.choices.some(
            (v) =>
                v.kind === "words" && words(v.text, language).bare.join(" ") === words(b, language).bare.join(" "),
        ),
    );
    for (const v of data.choices) {
        const other = index.get(v.id)!;
        assert.equal(other.ode, i.ode);
        assert.equal(other.language, i.language);
    }
    const url = new URL(variantHref("irmos", data, { q: "крин", page: "2" })!, "https://localhost");
    assert.equal(url.searchParams.get("return.q"), "крин");
    assert.equal(url.searchParams.get("return.page"), "2");
});
test("Стихиры сверяются с версией базы, совпадений с самим собой нет", corpus, () => {
    const { datasetRevision } = rules();
    const rows = searchChants("вечерния наша молитвы", { book: "octoechos", unit: "stichera" })!.items;
    const item = rows.find((r) => r.hasHistory && sticheraVariants(r.id, datasetRevision)?.choices.length);
    assert.ok(item);
    assert.equal(sticheraVariants(item.id, "old"), null);
    assert.ok(chantHistory(item.id, datasetRevision));
    const v = sticheraVariants(item.id, datasetRevision)!;
    assert.equal(new Set([v.source, ...v.choices].map((t) => uniqueKey(t.text))).size, v.choices.length + 1);
});
test("Проверка всего корпуса вариантов", { skip: !process.env.AUDIT_VARIANTS }, () => {
    const { db, datasetRevision } = rules();
    const rows = db
        .prepare(
            `WITH keys AS (SELECT t.language,t.incipit FROM text_incipits t JOIN content_items i USING(item_id) WHERE content_unit='stichera' AND group_id IS NOT NULL GROUP BY t.language,t.incipit HAVING count(distinct i.text)>1)
 SELECT ci.item_id id,${chantHistorySql(db)} available FROM keys k JOIN text_incipits t USING(language,incipit) JOIN content_items ci USING(item_id) JOIN groups g USING(group_id) JOIN memories m USING(memory_id) WHERE ci.content_unit='stichera'`,
        )
        .all() as { id: number; available: number }[];
    function audit<T>(items: T[], get: (x: T) => Versions | null) {
        let found = 0,
            lexical = 0;
        for (const x of items) {
            const v = get(x);
            if (!v?.choices.length) continue;
            found++;
            if (v.choices.some((t) => t.kind === "words")) lexical++;
            assert.equal(
                new Set([v.source, ...v.choices].map((t) => uniqueKey(t.text))).size,
                v.choices.length + 1,
            );
            for (const t of v.choices)
                assert.equal(differences(v.source.text, t.text, v.language, all).changed, t.kind === "words");
        }
        console.log({ checked: items.length, found, lexical });
    }
    audit([...irmoi().values()], irmosVariants);
    audit(rows, (r) => {
        const v = sticheraVariants(r.id, datasetRevision);
        if (v?.choices.length && !r.available) assert.ok(chantHistory(r.id, datasetRevision));
        return v;
    });
});
