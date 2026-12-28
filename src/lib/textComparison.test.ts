import { test } from "node:test";
import assert from "node:assert/strict";
import { bookPair, historyPair } from "./textComparison";
import { historyComparison, recordIdentity } from "./comparisonLinks";
import { chantHistory } from "./hymnHistory";
import { rules } from "./reader/native";

const alias = "octoechos-cs-gr";
const query = "key=source&version=v1&block=verse";
function pointer(alias: string, key: string, block: string, script = "") {
    const params = new URLSearchParams({ version: "v1", ...(script ? { script } : {}) });
    return {
        record_key: key,
        block_id: block,
        record_url: `/library/${alias}/records?key=${key}&${params}`,
        book_url: `/library/${alias}?anchor=${block}&${params}#${block}`,
    };
}
const dest = pointer("octoechos-ka", "peer", "hymn", "Geok");
const target = {
    record_key: "peer",
    display_text: "საგალობელი",
    script: "Geok",
    language: "ka",
    book_label: "Октоих",
    record_url: dest.record_url,
    sources: [dest],
    basis: "address",
};
const book = {
    alias,
    version: "v1",
    record: { record_key: "source", content_unit: "troparion", language: "cu_gr", service: "matins", ode: 5 },
    display_text: "Тропарь",
    sources: [pointer(alias, "source", "intro"), pointer(alias, "source", "verse")],
    parallel: [target],
};

test("Сравнение сохраняет абзац исходной книги, графику и основание сопоставления", () => {
    const result = bookPair(book, alias, query)!;
    assert.ok(result.source.book?.endsWith("#verse"));
    assert.equal(result.back, "/library/" + alias + "/records?" + query);
    assert.equal(result.choices[0].basis, "address");
    assert.equal(result.choices[0].book, dest.book_url);
    assert.equal(result.choices[0].script, "Geok");
    assert.match(result.context, /Песнь 5/);
});
test("Устаревший адрес, чужой абзац или другая графика не подменяют исходный текст", () => {
    for (const bad of ["version=v2", "key=peer", "script=church", "block=other"]) {
        const p = new URLSearchParams(query);
        const [key, value] = bad.split("=");
        p.set(key, value);
        assert.equal(bookPair(book, alias, p.toString()), null);
    }
    assert.equal(recordIdentity("https://example.org" + dest.record_url), null);
    assert.equal(recordIdentity("/library/missing/records?key=k&version=v1"), null);
});
test("Повреждённые параллели пропускаются независимо от основной записи", () => {
    const parallel = [
        { ...target, display_text: "  " },
        { ...target, record_url: "//example.org" },
        { ...target, basis: "unknown" },
        { ...target, script: "Geor" },
        { ...target, sources: [{ ...dest, book_url: "https://example.org" }] },
        null,
    ];
    const result = bookPair({ ...book, parallel }, alias, query)!;
    assert.equal(result.source.text, book.display_text);
    assert.deepEqual(result.choices, []);
    const valid = bookPair({ ...book, parallel: [...parallel, { ...target, basis: "confirmed" }] }, alias, query)!;
    assert.deepEqual(
        valid.choices.map((t) => t.basis),
        ["confirmed"],
    );
});
test("Возврат в историю сохраняет параметры выдачи отдельно от идентификаторов пары", () => {
    const url = new URL(
        historyComparison("42", "current", 7, { q: "два слова", page: "2", dataset: "old", to: "123" }),
        "https://example.org",
    );
    assert.equal(url.searchParams.get("to"), "7");
    assert.equal(url.searchParams.get("dataset"), "current");
    assert.equal(url.searchParams.get("back.q"), "два слова");
    assert.equal(url.searchParams.get("back.page"), "2");
});
test("Один греческий тропарь и несколько независимых английских изданий", { skip: !process.env.RULES_DB }, () => {
    const { db, datasetRevision } = rules();
    const id = db
        .prepare("SELECT item_id FROM library_content_links WHERE record_key=?")
        .pluck()
        .get("content:octoechos-grc-ages:existing/oc.m1.d1/ocMA.OdeS5C12") as number;
    const h = chantHistory(id, datasetRevision)!;
    const pair = historyPair(h, datasetRevision, "/history/chant/" + id);
    assert.equal(pair.source.lang, "grc");
    for (const edition of ["Dedes", "Lash", "OCA"]) {
        const t = pair.choices.find((t) => t.label.includes(edition));
        assert.ok(t?.text && t.lang === "en" && t.basis === "edition");
        assert.ok(t.record.endsWith(datasetRevision));
    }
    assert.equal(pair.choices.length, new Set(pair.choices.map((t) => t.id)).size);
    assert.equal(chantHistory(id, "stale"), null);
});
