import { test } from "node:test";
import assert from "node:assert/strict";
import { getCanon } from "./canons";
import { rules } from "./reader/native";
import { canonHistory, chantHistory } from "./hymnHistory";
import { foldIrmos, irmosId, irmoi, searchIrmoi, irmosLink, troparionOpenings, placeLabel } from "./irmoi";

const corpus = { skip: !process.env.RULES_DB };
test("Поиск по словам допускает ударения и знаки препинания, точное совпадение их сохраняет", () => {
    const a = "Я́ко по су́ху, пешеше́ствовав Изра́иль/ по бе́здне стопа́ми";
    const b = "яко по суху пешешествовав израиль по бездне стопами";
    assert.equal(foldIrmos(a), foldIrmos(b));
    const key = irmosId("cu_gr", 1, a, "a");
    assert.equal(key, irmosId("cu_gr", 1, a, "b"));
    assert.notEqual(key, irmosId("cu_gr", 1, b, "a"));
    assert.notEqual(key, irmosId("cu_gr", 3, a, "a"));
    assert.notEqual(key, irmosId("cu", 1, a, "a"));
    for (const fragment of ["Зачин", a + "...", a + "…"])
        assert.notEqual(irmosId("cu_gr", 1, fragment, "a"), irmosId("cu_gr", 1, fragment, "b"));
});
test("В выдаче сохраняются условия поиска и номер страницы", corpus, () => {
    const r = searchIrmoi({ q: "отверзу уста", language: "cu_gr", ode: "1", page: "2" });
    assert.equal(r.page, 2);
    assert.ok(r.items.length);
    const url = new URL(r.href(1), "https://test.invalid");
    assert.equal(url.searchParams.get("q"), "отверзу уста");
    assert.equal(url.searchParams.has("page"), false);
    assert.equal(searchIrmoi({ q: "несуществующееслово123" }).total, 0);
    assert.equal(searchIrmoi({ page: "-1" }).page, 1);
});
test("Книга и глас должны относиться к одному и тому же канону", corpus, () => {
    const r = searchIrmoi({ book: "octoechos", tone: "6", language: "cu_gr", ode: "1", q: "яко по суху" });
    assert.ok(r.items.some((i) => i.count > 1));
    for (const i of r.items) {
        assert.ok(i.places.some((p) => p.book === "octoechos" && p.tone === 6));
        assert.equal(i.ode, 1);
        assert.equal(i.language, "cu_gr");
    }
});
test("Открываются история отдельного ирмоса и несколько ирмосов в одной песни", corpus, () => {
    const { datasetRevision } = rules();
    const id = "dop-12-26-1-dop190-svc1-canon1";
    const c = canonHistory(id)!.canon;
    const first = c.odesList.find((o) => o.ode === 1)!;
    assert.ok(first.irmos.length > 1);
    for (const [position, line] of first.irmos.entries()) {
        const h = chantHistory(line.itemId, datasetRevision)!;
        assert.equal(h.chant.canonId, id);
        const href = irmosLink(c.language, first.ode, line.text, id, "chant", String(line.itemId), {
            dataset: datasetRevision,
            q: "поиск",
            page: "2",
        });
        const url = new URL(href, "https://test.invalid");
        const entry = irmoi().get(url.pathname.split("/").at(-1)!)!;
        assert.ok(entry.places.some((p) => p.canon === id && p.position === position + 1));
        assert.equal(url.searchParams.get("back.dataset"), datasetRevision);
        assert.equal(url.searchParams.get("back.q"), "поиск");
    }
});
test(
    "Каждое место в указателе ведёт к тому же тексту в читалке",
    { skip: !process.env.RULES_DB || process.env.AUDIT_IRMOI !== "1" },
    (t) => {
        const index = irmoi();
        const locations = new Map<number, string>();
        let repeated = 0,
            limited = 0,
            borrowed = 0,
            missing = 0;
        for (const i of index.values()) {
            assert.equal(i.count, new Set(i.places.map((p) => p.canon)).size);
            if (i.limited) {
                limited++;
                assert.equal(i.count, 1);
            }
            if (i.count > 1) repeated++;
            for (const p of i.places) {
                assert.ok(!locations.has(p.itemId));
                locations.set(p.itemId, i.id);
                if (p.borrowed) borrowed++;
            }
        }
        const ids = rules()
            .db.prepare(
                "SELECT DISTINCT canon_id FROM content_items WHERE canon_id IS NOT NULL AND content_unit='irmos'",
            )
            .pluck()
            .all() as string[];
        for (const id of ids) {
            const c = getCanon(id)!;
            for (const o of c.odesList)
                for (const [pos, line] of o.irmos.entries()) {
                    if (line.reference || !line.text.trim()) {
                        missing++;
                        assert.ok(!locations.has(line.itemId));
                        continue;
                    }
                    const i = index.get(locations.get(line.itemId)!)!;
                    assert.equal(i.text, line.text);
                    assert.equal(i.language, c.language);
                    assert.equal(i.ode, o.ode);
                    assert.ok(
                        i.places.some((p) => p.canon === id && p.position === pos + 1 && p.itemId === line.itemId),
                    );
                    locations.delete(line.itemId);
                }
        }
        assert.equal(locations.size, 0);
        t.diagnostic(JSON.stringify({ cards: index.size, repeated, limited, borrowed, missing }));
    },
);

test("Указатель отделяет повторы от кратких записей и различает одноимённые службы", corpus, () => {
    const repeated = searchIrmoi({ repeated: "1" });
    assert.ok(repeated.total > 0);
    assert.ok(repeated.items.every((i) => i.count > 1 && !i.limited));
    const example = repeated.items.find((i) => troparionOpenings(i).size > 1);
    assert.ok(example);
    const openings = troparionOpenings(example);
    for (const [id, value] of openings) {
        const label = placeLabel(example.places.find((p) => p.canon === id)!);
        assert.ok(example.places.some((p) => p.canon !== id && placeLabel(p) === label));
        assert.ok(value);
    }
});
