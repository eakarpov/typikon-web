import { test } from "node:test";
import assert from "node:assert/strict";
import { canonHistory, canonHistoryFlags, chantHistory } from "./hymnHistory";
import { searchChants } from "./chants";
import { rules } from "./reader/native";

const corpus = { skip: !process.env.RULES_DB };

test("Октоих — надписание серии и проверка версии корпуса", corpus, () => {
    const { datasetRevision } = rules();
    const results = searchChants("вечерния наша молитвы", { book: "octoechos", unit: "stichera" });
    const first = results?.items.find((i) => i.memoryId === "oktoih-tone-1-voskresenie" && i.hasHistory);
    assert.ok(first);
    assert.equal(chantHistory(first.id, "old"), null);
    const history = chantHistory(first.id, datasetRevision);
    assert.ok(history);
    assert.ok(history.authors.some((a) => a.scope === "series" && a.person === "ioann-damaskin"));
    assert.equal(history.series.length, 3);
    assert.ok(history.series.some((s) => s.id === first.id));
});

test("каноны — поиск и история различают одно имя и расхождение", corpus, () => {
    const cross = "oktoih-t1-krestovoskresny-utrenya";
    const disputed = "mineya-01-17-1-svc3-canon2";
    const flags = canonHistoryFlags([cross, disputed, "missing"]);
    assert.equal(flags.get(cross), 1);
    assert.equal(flags.get(disputed), 2);
    assert.ok(!flags.has("missing"));
    const history = canonHistory(cross);
    assert.ok(history);
    assert.ok(history.authors.some((a) => a.method === "greek" && a.person === "kosma-mayumsky"));
    assert.ok(history.others.length > 0 && history.others.every((c) => c.id !== cross));
    assert.equal(new Set(canonHistory(disputed)?.authors.map((a) => a.person)).size, 2);
});

test("подтверждённые параллели доступны в обе стороны, структурные кандидаты скрыты", corpus, () => {
    const { db, datasetRevision } = rules();
    const id = db
        .prepare(
            `SELECT t.item_id FROM text_links t JOIN content_items i ON i.item_id=t.item_id
        WHERE t.method='edition' AND i.canon_id IS NOT NULL AND i.content_unit='troparion'
        AND EXISTS(SELECT 1 FROM text_links l WHERE l.item_id=t.item_id AND l.confidence='candidate')
        GROUP BY t.item_id HAVING count(*)>=2 LIMIT 1`,
        )
        .pluck()
        .get() as number;
    const history = chantHistory(id, datasetRevision);
    assert.ok(history);
    assert.ok(history.translations.length >= 2);
    for (const t of history.translations) {
        assert.ok(chantHistory(t.id, datasetRevision)?.translations.some((r) => r.id === id));
        assert.ok(
            db
                .prepare("SELECT 1 FROM text_links WHERE item_id=? AND other_item_id=? AND confidence='certain'")
                .get(id, t.id),
        );
    }
});

test("кондак Минеи получает собственное свидетельство об авторе", corpus, () => {
    const { db, datasetRevision } = rules();
    const id = db
        .prepare(
            `SELECT i.item_id FROM content_items i JOIN groups g USING(group_id) JOIN memories m USING(memory_id)
        JOIN works w ON w.item_id=i.item_id JOIN work_attributions a USING(work_id)
        WHERE m.book='menaion' AND i.content_unit='kontakion' AND a.role='author' LIMIT 1`,
        )
        .pluck()
        .get() as number;
    const h = chantHistory(id, datasetRevision);
    assert.ok(h?.authors.some((a) => a.scope === "text"));
});
