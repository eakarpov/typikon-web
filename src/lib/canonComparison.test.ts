import { test } from "node:test";
import assert from "node:assert/strict";
import { alignOde, canonOptions, compareCanons, attachCanonLinks } from "./canonComparison";
import { rules } from "./reader/native";
import type { CanonDetail, CanonLine } from "./canons";
import type { Comparison } from "./textComparison";

const line = (itemId: number): CanonLine => ({
    itemId,
    unit: "troparion",
    text: "Текст",
    borrowed: false,
    reference: null,
    marker: null,
    repeat: 1,
});
const pair = (leftId: number, rightId: number) => ({ leftId, rightId });

test("Пропуск в середине песни не сдвигает следующую пару", () => {
    const a = [1, 2, 3].map(line),
        b = [4, 5, 6].map(line);
    const rows = alignOde(a, b, [pair(1, 4), pair(3, 5)]);
    assert.deepEqual(
        rows.flatMap((r) => r.left),
        a,
    );
    assert.deepEqual(
        rows.flatMap((r) => r.right),
        b,
    );
    assert.deepEqual(
        rows.map((r) => [r.left.length, r.right.length, r.paired]),
        [
            [1, 1, true],
            [1, 0, false],
            [1, 1, true],
            [0, 1, false],
        ],
    );
});
test("При пересечениях и неоднозначности сохраняется независимый порядок обеих сторон", () => {
    const left = [1, 2].map(line),
        right = [3, 4].map(line);
    for (const links of [[], [pair(1, 4), pair(2, 3)], [pair(1, 3), pair(2, 3)], [pair(1, 3), pair(1, 4)]]) {
        assert.deepEqual(alignOde(left, right, links), [{ left, right, paired: false }]);
    }
});
const corpus = { skip: !process.env.RULES_DB };
const gr = "grc-oc.m1.d1-matins-voskresny-canon1",
    cs = "oktoih-t1-voskresny-utrenya";
test("Греческий канон и три английских издания — ирмос не подменяет тропарь", corpus, () => {
    const { datasetRevision: d } = rules();
    const targets = canonOptions(gr).filter((t) => t.direct);
    for (const edition of ["Dedes", "Lash", "OCA"]) {
        const t = targets.find((t) => t.edition?.includes(edition))!;
        const comparison = compareCanons(gr, t.id, d)!;
        assert.deepEqual(
            comparison.odes.map((o) => o.n),
            [1, 3, 4, 5, 6, 7, 8, 9],
        );
        const rows = comparison.odes.flatMap((o) => o.rows);
        assert.equal(rows.filter((r) => r.paired).length, 24);
        assert.equal(rows[0].left[0].unit, "irmos");
        assert.equal(rows[0].right.length, 0);
        assert.equal(rows[1].right[0].unit, "troparion");
        assert.equal(compareCanons(t.id, gr, d)!.odes[0].rows[0].left.length, 0);
    }
});
test("Место Октоиха сопоставляет только песни и не создаёт переводы через третий язык", corpus, () => {
    const d = rules().datasetRevision;
    const data = compareCanons(cs, gr, d)!;
    assert.ok(data.target);
    assert.ok(data.odes.every((o) => o.rows.length === 1 && !o.rows[0].paired));
    assert.equal(compareCanons(cs, gr, "old"), null);
    assert.equal(
        compareCanons(cs, canonOptions(gr).find((o) => o.edition?.includes("Lash"))!.id, d)?.target,
        null,
    );
    const ja = compareCanons(cs, "octoechos-ja-t1-voskresenie-matins-canon-1", d)!;
    assert.ok(ja.odes.some((o) => o.rows[0].right.length === 0));
    assert.equal(ja.odes.length, 8);
});
test("Запись открывает нужную песнь только при совпадении обеих версий книг", corpus, () => {
    const { db } = rules();
    function witness(id: string, alias: string) {
        const row = db
            .prepare(
                "SELECT l.record_key key,l.book_version version,l.block_id block FROM library_content_links l JOIN content_items i USING(item_id) WHERE i.canon_id=? AND i.ode=5 LIMIT 1",
            )
            .get(id) as { key: string; version: string; block: string };
        return {
            record:
                "/library/" + alias + "/records?" + new URLSearchParams({ key: row.key, version: row.version }),
            book: "/library/" + alias + "?anchor=" + row.block,
        };
    }
    const data = { source: witness(cs, "octoechos-cs-gr"), choices: [witness(gr, "octoechos-grc")] } as Comparison;
    attachCanonLinks(data);
    assert.ok(data.choices[0].canon?.endsWith("#ode-5"));
    delete data.choices[0].canon;
    data.choices[0].record += "old";
    attachCanonLinks(data);
    assert.equal(data.choices[0].canon, undefined);
});

test(
    "Аудит всех пар канонов текущего снимка",
    { skip: !process.env.RULES_DB || process.env.AUDIT_CANONS !== "1" },
    (t) => {
        const { db, datasetRevision } = rules();
        const ids = db.prepare("SELECT canon_id FROM canons").pluck().all() as string[];
        const index = new Map(ids.map((id) => [id, canonOptions(id)]));
        const stats = { available: 0, direct: 0, position: 0, aligned: 0, complete: 0, shared: 0, single: 0 };
        for (const [id, options] of index) {
            if (options.length) stats.available++;
            for (const o of options) {
                assert.equal(index.get(o.id)?.find((v) => v.id === id)?.direct, o.direct);
                if (id >= o.id) continue;
                const result = compareCanons(id, o.id, datasetRevision)!;
                assert.ok(result.target);
                if (o.direct) stats.direct++;
                else stats.position++;
                const rows = result.odes.flatMap((ode) => ode.rows);
                for (const side of ["left", "right"] as const) {
                    const book: CanonDetail = side === "left" ? result.source : result.target;
                    assert.deepEqual(
                        rows.flatMap((r) => r[side]).map((l) => l.itemId),
                        book.odesList.flatMap((v) => [...v.irmos, ...v.troparia]).map((l) => l.itemId),
                    );
                }
                for (const ode of result.odes) {
                    if (ode.rows.some((r) => r.left.length) && ode.rows.some((r) => r.right.length))
                        stats.shared++;
                    else stats.single++;
                }
                const aligned = rows.filter((r) => r.paired).length;
                assert.ok(aligned <= o.direct);
                stats.aligned += aligned;
                if (aligned && rows.every((r) => r.paired)) stats.complete++;
            }
        }
        t.diagnostic(JSON.stringify({ datasetRevision, ...stats }));
    },
);
