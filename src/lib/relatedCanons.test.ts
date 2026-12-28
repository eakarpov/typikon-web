import { test } from "node:test";
import assert from "node:assert/strict";
import { getCanon, type CanonDetail } from "./canons";
import { rules } from "./reader/native";
import { canonHistoryFlags } from "./hymnHistory";
import { songKey, distinctBodies, relatedCanons, compareRelated, relatedHref } from "./relatedCanons";

test("Песнь сопоставляется целиком, с учётом порядка и повторов", () => {
    assert.equal(songKey([]), null);
    assert.equal(songKey(["a", null]), null);
    assert.notEqual(songKey(["a", "b"]), songKey(["b", "a"]));
    assert.notEqual(songKey(["a"]), songKey(["a", "a"]));
});
test("Повторные службы и пустые записи не становятся родственными канонами", () => {
    const a = new Set(["a", "b", "c", "d", "e"]);
    assert.equal(distinctBodies(a, new Set()), false);
    assert.equal(distinctBodies(a, new Set(["a", "b", "c", "d", "f", "g"])), false);
    assert.equal(distinctBodies(new Set(["x", "a", "b", "c", "f"]), a), true);
});
test("Сверка с версией базы, повтором Богоявления и другим каноном", { skip: !process.env.RULES_DB }, () => {
    const { datasetRevision } = rules();
    const id = "mineya-04-06-1-svc1-canon1",
        other = "mineya-12-23-1-svc2-canon2";
    assert.equal(compareRelated(id, other, "obsolete"), null);
    assert.equal(compareRelated(id, id, datasetRevision), null);
    assert.equal(compareRelated("mineya-01-06-1-svc0-canon2", "mineya-01-13-1-zri06", datasetRevision), null);
    const data = compareRelated(id, other, datasetRevision);
    assert.ok(data);
    assert.deepEqual(data.match.shared, [1, 3, 4, 5, 6, 7, 8, 9]);
    assert.deepEqual(
        data.odes.filter((o) => o.status === "same").map((o) => o.n),
        data.match.shared,
    );
    const url = new URL(
        relatedHref(id, other, new URLSearchParams({ "back.q": "мученик", "back.page": "3" })),
        "https://localhost",
    );
    assert.equal(url.searchParams.get("back.q"), "мученик");
    assert.equal(url.searchParams.get("dataset"), datasetRevision);
});
test(
    "Все связи симметричны и подтверждаются полными строками читалки",
    { skip: process.env.AUDIT_RELATED !== "1" },
    () => {
        const { db } = rules();
        const ids = db.prepare("select canon_id from canons").pluck().all() as string[];
        const peers = new Map<string, ReturnType<typeof relatedCanons>>();
        const canons = new Map<string, CanonDetail>();
        for (const id of ids) {
            const choices = relatedCanons(id);
            if (!choices.length) continue;
            peers.set(id, choices);
            canons.set(id, getCanon(id)!);
        }
        const keys = [...peers.keys()];
        for (let i = 0; i < keys.length; i += 100) {
            const part = keys.slice(i, i + 100);
            assert.equal(canonHistoryFlags(part).size, part.length);
        }
        const counts: Record<number, number> = {};
        let unknownTone = 0,
            labels = 0;
        for (const [id, choices] of peers) {
            const a = canons.get(id)!;
            if (new Set(choices.map((c) => c.label)).size < choices.length) labels++;
            assert.equal(new Set(choices.map((c) => c.id)).size, choices.length);
            for (const [index, v] of choices.entries()) {
                assert.notEqual(id, v.id);
                assert.ok(v.shared.length >= 5);
                if (index) assert.ok(choices[index - 1].shared.length >= v.shared.length);
                assert.deepEqual(peers.get(v.id)?.find((p) => p.id === id)?.shared, v.shared);
                if (id > v.id) continue;
                const b = canons.get(v.id)!;
                assert.equal(a.language, b.language);
                if (a.tone && b.tone) assert.equal(a.tone, b.tone);
                else unknownTone++;
                counts[v.shared.length] = (counts[v.shared.length] ?? 0) + 1;
                for (const n of v.shared) {
                    const lines = (c: CanonDetail) =>
                        c.odesList.find((o) => o.ode === n)!.irmos.map((l) => l.text);
                    const actual = lines(a);
                    assert.ok(actual.length && actual.every((t) => t.trim().length >= 40 && !/…|\.{3}/.test(t)));
                    assert.deepEqual(actual, lines(b));
                }
            }
        }
        console.log({ canons: peers.size, counts, unknownTone, labels });
    },
);
