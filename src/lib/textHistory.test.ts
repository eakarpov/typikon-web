import { test } from "node:test";
import assert from "node:assert/strict";
import { sources, matchesWord, historyHref, backHref } from "./textHistory";

test("источник слова отличает снимок от описи и внешней страницы", () => {
    const root = "https://lib-fond.ru/lib-rgb/299/f-299-582/";
    const items = sources([
        root,
        root + "#image-18",
        root + "#image-18",
        "javascript:alert(1)",
        "https://lib-fond.ru.example.org/lib-rgb/299/f-299-582/",
        "https://viewer.rusneb.ru/ru/book?page=190",
    ]);
    assert.deepEqual(
        items.map((i) => i.label),
        ["Ф. 299 № 582 · опись", "Ф. 299 № 582 · изображение 18", "lib-fond.ru.example.org", "НЭБ · стр. 190"],
    );
    assert.equal(items[2].manuscript, null);
    assert.equal(sources(root).length, 1);
});

test("номер слова берётся из названия, отдельно от номера главы", () => {
    assert.ok(matchesWord("Слово 5а", "5а"));
    assert.ok(!matchesWord("Слово 5а", "5"));
    assert.ok(matchesWord("Сло́во 67. О безгневии, глава 9", "67"));
    assert.ok(!matchesWord("Слово 68. О гневе, глава 10", "6"));
    assert.ok(!matchesWord("Слово 68. О гневе, глава 10", "10"));
    assert.ok(matchesWord("Сло́во о Авраа́мѣ и Исаа́цѣ, 107.", "слово 107"));
    assert.ok(matchesWord("Сло́во 3", "слово 3"));
    assert.ok(matchesWord("О постѣ́", "пост"));
});

test("возврат к карточке сохраняет параметры выдачи без версии корпуса", () => {
    const params = { q: "Господи & свет", page: "3", book: "octoechos" };
    const href = historyHref("chant", 1, params, "ds1_abc");
    const url = new URL(href, "https://example.org");
    assert.equal(url.searchParams.get("dataset"), "ds1_abc");
    assert.equal(
        backHref("chant", "1", Object.fromEntries(url.searchParams)),
        "/chants?" + new URLSearchParams(params) + "#chant-1",
    );
});
