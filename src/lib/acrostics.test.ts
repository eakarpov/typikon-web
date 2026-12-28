import { test } from "node:test";
import assert from "node:assert/strict";
import { acrostics, spacedLetters, letterKey, markedLines, matchesInitial, searchAcrostics } from "./acrostics";
import { canonHistoryFlags } from "./hymnHistory";
import { rules } from "./reader/native";

test("Ключ различает языки, допускает греческие диакритики и старые славянские буквы", () => {
    assert.equal(spacedLetters("Τῇ δευτέρᾳ.", "ΤΗΔΕΥΤΕΡΑ"), "ΤΗ ΔΕΥΤΕΡΑ");
    assert.equal(letterKey("Τῇ δευτέρᾳ."), "ΤΗΔΕΥΤΕΡΑ");
    assert.equal(letterKey("Ἰωσήφ"), letterKey("ιωσήφ"));
    assert.equal(letterKey("Ѣ́сть"), letterKey("есть"));
    assert.notEqual(letterKey("Α"), letterKey("А"));
    assert.ok(matchesInitial("«Ἀρχὴ", "Α"));
    assert.ok(!matchesInitial(null, "Α"));
    assert.ok(!matchesInitial("Παῖδας", "Υ"));
});
const corpus = { skip: !process.env.RULES_DB };
test("Поиск по словам без ударений, буквам, языку, книге и странице", corpus, () => {
    const rows = searchAcrostics({ q: "ангелу своему", language: "cu_gr", kind: "exact" }).items;
    assert.ok(rows.some((r) => r.title.startsWith("А́нгелу")));
    const first = searchAcrostics({ language: "ka", book: "octoechos" });
    const second = searchAcrostics({ language: "ka", book: "octoechos", page: "2" });
    assert.equal(second.page, 2);
    assert.ok(second.items.length);
    assert.ok(
        second.items.every((r) => r.language === "ka" && r.book === "octoechos" && !first.items.includes(r)),
    );
    assert.equal(searchAcrostics({ q: "неизвестноеназвание12345" }).total, 0);
    assert.ok(searchAcrostics({ q: "ΩΣΑΝΝΑΧΡΙΣΤΟΣ", kind: "printed" }).total);
});
test("Перевод ведёт к отдельному греческому разбору, пометы и печатные буквы не смешаны", corpus, () => {
    const all = acrostics();
    const slav = all.get("oktoih-t1-voskresenie-midnight")!;
    assert.equal(slav.kind, "parallel");
    assert.equal(markedLines(slav).length, 0);
    assert.equal(all.get(slav.source!)?.language, "grc");
    assert.ok(!all.get("oktoih-t1-ponedelnik-matins-canon1")?.source);
    const printed = all.get("triod-p-m007-svc2-canon1")!;
    assert.equal(printed.kind, "printed");
    assert.ok(markedLines(printed).some((l) => l.unit === "irmos"));
    const alphabet = all.get("grc-me.m01.d03-matins-canon1")!;
    assert.ok(!alphabet.phrase && alphabet.notice);
    assert.match(alphabet.title, /Алфавитное/);
});
test("Проверка всех записей указателя и букв по текстам строф", corpus, () => {
    const all = acrostics();
    const ids = [...all.keys()];
    const db = rules().db;
    const phrases = db
        .prepare("select canon_id from canons where length(trim(acrostic))>0")
        .pluck()
        .all() as string[];
    for (const id of phrases) assert.ok(all.has(id), id);
    for (let i = 0; i < ids.length; i += 100) {
        const part = ids.slice(i, i + 100);
        assert.equal(canonHistoryFlags(part).size, part.length);
    }
    let gaps = 0;
    const counts: Record<string, number> = {};
    for (const r of all.values()) {
        counts[r.kind] = (counts[r.kind] ?? 0) + 1;
        assert.ok(r.title.trim());
        const lines = markedLines(r);
        assert.equal(lines.map((l) => l.letter).join(""), r.letters);
        if (r.kind === "parallel") {
            const source = all.get(r.source!)!;
            assert.equal(r.method, "greek");
            assert.equal(source.language, "grc");
            assert.ok(source.letters);
            assert.ok(!source.tone || !r.tone || source.tone === r.tone);
            assert.ok(!lines.length);
        }
        if (r.method === "own") {
            const mismatches = lines.filter((l) => !matchesInitial(l.text, l.letter)).length;
            gaps += mismatches;
            if (r.kind === "exact") {
                assert.equal(mismatches, 0, r.id);
                assert.equal(r.missing, 0);
                assert.equal(letterKey(r.phrase!), letterKey(r.letters));
            }
        } else assert.notEqual(r.kind, "exact");
    }
    console.log({ entries: ids.length, phrases: phrases.length, counts, gaps });
});
