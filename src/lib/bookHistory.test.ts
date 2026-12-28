import { test } from "node:test";
import assert from "node:assert/strict";
import { bookHistory, matchesReading } from "./bookHistory";
import { sources } from "./textHistory";

test("в указатель не попадают книги без дополнительных сведений", () => {
    const rows = [
        { name: "Глава", author: "Автор", link: "javascript:alert(1)" },
        { name: "Другая", author: "1234" },
    ];
    assert.equal(bookHistory({ author: "Автор" }, rows), null);
    assert.equal(bookHistory({ public: false }, [{ translator: "Максим Грек" }]), null);
});

test("Пролог группируется по дню без переноса авторства всей книги на чтение", () => {
    const link = "https://viewer.rsl.ru/ru/rsl01003400546?page=164";
    const history = bookHistory({ aliases: ["prolog-mart"], author: "Составитель" }, [
        { name: "Память", bookIndex: 300, link, ruLink: "https://azbyka.ru/1", author: "7305" },
        { name: "В тот же день", bookIndex: 301, link: [link, link + "1"] },
    ]);
    assert.ok(history);
    assert.equal(history.groups.get("РГБ · 01003400546"), 2);
    assert.equal(history.rows[0].author, "");
    assert.equal(history.withRussian, 1);
    assert.ok(history.rows.every((r) => matchesReading(r, "30", history.monthly)));
    assert.equal(history.rows[0].links[0].label, "РГБ · 01003400546 · стр. 164");
});

test("номера слов Лествицы отличаются от позиций оглавления", () => {
    const history = bookHistory({ alias: "lestvica" }, [
        { name: "Предисловие", bookIndex: 8, ruLink: "https://example.org/1" },
        { name: "Слово 8. О безгневии", bookIndex: 19, ruLink: "https://example.org/2" },
    ]);
    assert.ok(history);
    assert.deepEqual(
        history.rows.filter((r) => matchesReading(r, "8", false)).map((r) => r.index === null && r.name),
        ["Слово 8. О безгневии"],
    );
});

test("подписи переводчика объединяются только у явно размеченных чтений", () => {
    const h = bookHistory({ translator: "Андрей Курбский" }, [
        { translator: "прп. Максим Грек" },
        { translator: "Максим Грек" },
        {},
    ]);
    assert.equal(h?.people.get("Переводчик · Максим Грек"), 2);
    assert.equal(h?.rows[2].translator, "");
    assert.equal(
        sources("https://lib-fond.ru/lib-rgb/304-i/f-304i-147#image-10")[0].label,
        "Ф. 304-I № 147 · изображение 10",
    );
    assert.equal(sources("https://lib-fond.ru/lib-rgb/304-i/f-305i-147")[0].manuscript, null);
});
