import { test } from "node:test";
import assert from "node:assert/strict";
import { candidates, confirmParallels } from "./canonScripture";

const quote = "Ка́мень, его́же небрего́ша зи́ждущии, Се́й";
const text = "😀 " + quote + " бысть";
function fixture(content = text, language = "cu_gr") {
    return {
        language,
        odesList: [
            {
                ode: 3,
                irmos: [
                    {
                        unit: "irmos",
                        itemId: 42,
                        text: content,
                        borrowed: false,
                        reference: null,
                        marker: null,
                        repeat: 1,
                    },
                ],
                troparia: [],
            },
        ],
    };
}
const row = {
    item_id: 42,
    canon_id: "psaltir",
    canon_ref: "psaltir.117.22",
    canon_sort: 11700022,
    span_start: 2,
    span_end: 2 + Array.from(quote).length,
    words: 5,
};
const verse = {
    canonRef: row.canon_ref,
    canonChapter: 117,
    canonVerse: 22,
    chapter: 117,
    verse: 22,
    content: "«Камень, егоже небрегоша зиждущии, сей» бысть",
};
const items = candidates(fixture(), [row], "cs-eliz");

test("Подсветка сохраняет ударения и учитывает символы вне BMP", () => {
    const [song] = confirmParallels(items, [verse], false);
    assert.equal(song.ode, 3);
    const [p] = song.parallels;
    const [s] = p.source;
    assert.equal(s.text.slice(s.start, s.end), quote);
    const [v] = p.verses;
    assert.equal(v.text.slice(v.start, v.end), "Камень, егоже небрегоша зиждущии, сей");
});

test("Неверный адрес, обрыв слова, короткий оборот и чужой ирмос отбрасываются", () => {
    const rows = [
        { canon_id: "luki" },
        { canon_ref: "foo.117.22" },
        { canon_sort: 0 },
        { span_start: 3 },
        { span_end: 999 },
        { words: 4 },
    ];
    assert.deepEqual(
        candidates(
            fixture(),
            rows.map((x) => ({ ...row, ...x })),
            "cs-eliz",
        ),
        [],
    );
    const c = fixture();
    c.odesList[0].irmos[0].borrowed = true;
    assert.deepEqual(candidates(c, [row], "cs-eliz"), []);
    const short = "и ввел еси его в";
    assert.deepEqual(candidates(fixture("😀 " + short), [{ ...row, span_end: 2 + short.length }], "cs-eliz"), []);
});

test("Пропущенный, изменённый и неоднозначный стих не показываются", () => {
    for (const data of [
        [],
        [verse, verse],
        [{ ...verse, canonVerse: 23 }],
        [{ ...verse, content: verse.content.replace("егоже", "егоже уже") }],
    ]) {
        assert.deepEqual(confirmParallels(items, data, false), []);
    }
});

test("Общая фраза выводится один раз со всеми разными адресами", () => {
    const other = { ...row, canon_id: "luki", canon_ref: "luki.20.17", canon_sort: 2000017 };
    const list = candidates(fixture(), [row, row, other], "cs-eliz");
    const [song] = confirmParallels(
        list,
        [verse, { ...verse, canonRef: other.canon_ref, canonChapter: 20, canonVerse: 17 }],
        false,
    );
    assert.equal(song.parallels.length, 1);
    assert.equal(song.parallels[0].source.length, 1);
    assert.deepEqual(
        song.parallels[0].verses.map((v) => v.address),
        [row.canon_ref, other.canon_ref],
    );
});

test("Греческие надстрочные знаки и конечная сигма, исключение ненадёжной главы", () => {
    const phrase = "Λίθον ὃν ἀπεδοκίμασαν οἱ οἰκοδομοῦντες";
    const c = fixture("😀 " + phrase, "grc");
    const r = { ...row, span_end: 2 + Array.from(phrase).length };
    const list = candidates(c, [r], "grc-lxx-pat");
    assert.equal(
        confirmParallels(list, [{ ...verse, content: "ΛΙΘΟΝ ΟΝ ΑΠΕΔΟΚΙΜΑΣΑΝ ΟΙ ΟΙΚΟΔΟΜΟΥΝΤΕΣ" }], true).length,
        1,
    );
    assert.deepEqual(
        candidates(c, [{ ...r, canon_ref: "psaltir.114.22", canon_sort: 11400022 }], "grc-lxx-pat"),
        [],
    );
});

test("Несколько фрагментов в одной строке и отдельные песни сохраняют порядок", () => {
    const c = fixture(text + " " + quote);
    const line = c.odesList[0].irmos[0];
    c.odesList.push({ ode: 7, irmos: [{ ...line, itemId: 77 }], troparia: [] });
    const offset = Array.from(text + " ").length - 2;
    const list = candidates(
        c,
        [
            { ...row, item_id: 77 },
            row,
            { ...row, span_start: row.span_start + offset, span_end: row.span_end + offset },
        ],
        "cs-eliz",
    );
    const songs = confirmParallels(list, [verse], false);
    assert.deepEqual(
        songs.map((s) => s.ode),
        [3, 7],
    );
    assert.equal(songs[0].parallels[0].source.length, 2);
    assert.equal(songs[0].parallels[0].verses.length, 1);
});

test("Славянские сокращения и указания зачал не разрывают совпадение", () => {
    const phrase = "благословите вся дела Господня Господа";
    const list = candidates(fixture("😀 " + phrase), [{ ...row, span_end: 2 + phrase.length }], "cs-eliz");
    assert.equal(
        confirmParallels(list, [{ ...verse, content: "Благослови́те [Зач. 1] всѧ́ дѣла́ гдⷭ҇нѧ гдⷭ҇а" }], false)
            .length,
        1,
    );
});
