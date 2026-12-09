import assert from "node:assert/strict";
import { test } from "node:test";
import { zipSync, strToU8 } from "fflate";
import { convertOrdo } from "./dist/index.js";

const address = "ordo:jerusalem/example/1";
const bible = "bible:ioanna.19.6-11,19.13-20";
const formula = "formula:chasoslov/utrenya/secret";
const item = (step, index, language, body, rest = {}) => ({
    service: "matins", step, item: index, language, address, body, ...rest,
});
const pkg = (version = "1.1", internal = false) => {
    const service = { key: "matins", label: "MATINS", ukazaniya: [
        { kind: "p", runs: [{ s: "plain", t: "DIRECTIONS" }] },
    ], steps: [
        { kind: "include", label: "BLOCK" },
        { kind: "position", role: "sung", label: "HYMNS", items: [{}, {}] },
        { kind: "text", role: "prayers", voiced: "secret", language: "cu", address: formula, body_absent: "omitted" },
        { kind: "psalmody", label: "PSALM", items: [{}] },
        { kind: "table", label: "TABLE", items: [{}, {}, {}] },
    ] };
    const texts = [{ text: "А҃ ꙋ́" }, { text: "Ⴀⴀ აბ Ა" }, { text: "奉神禮 ひらがな 𠀀" }];
    const lines = [
        item(1, 0, "cu", { absent: "omitted" }, { part: "first-half" }),
        item(1, 1, "cu", { absent: "omitted" }, { part: "first-half" }),
        item(3, 0, "cu", { absent: "external" }, { address: bible }),
        item(4, 0, "cu", { in: "texts/x.jsonl", line: 0 }),
        item(4, 1, "ka", { in: "texts/x.jsonl", line: 1 }),
        item(4, 2, "ja", { in: "texts/x.jsonl", line: 2 }),
    ];
    const legacy = version === "1.0";
    const files = {
        "manifest.json": { format: "posledovanie", spec_version: version, default_view: "full",
            gates: internal ? "none" : "rights", scope: legacy ? { service: "matins" } : { services: ["vespers", "matins"] } },
        "ordo.json": legacy ? service : {},
        "addresses.json": { lines },
    };
    if (!legacy) {
        files["services/matins.json"] = service;
        files["services/vespers.json"] = { key: "vespers", label: "VESPERS", steps: [] };
    }
    const zipped = Object.fromEntries(Object.entries(files).map(([name, value]) => [name, strToU8(JSON.stringify(value))]));
    zipped["texts/x.jsonl"] = strToU8(texts.map(value => JSON.stringify(value)).join("\n"));
    return zipSync(zipped);
};

test("offline, service selection, versions, all presentations and Unicode", async () => {
    const fetch = async () => assert.fail("offline export used the network");
    const result = await convertOrdo(pkg("1.8", true), { fetch });
    assert.ok(result.rtf.indexOf("VESPERS") < result.rtf.indexOf("MATINS"));
    for (const font of ["Monomakh", "DejaVu Sans", "Noto Serif Georgian", "Noto Serif JP"]) {
        assert.ok(result.fonts.includes(font));
    }
    assert.ok(result.rtf.includes("\\u1155?")); // Cyrillic titlo
    assert.ok(result.rtf.includes("\\u-10176?\\u-9216?")); // U+20000
    assert.ok(result.rtf.includes(address));
    assert.ok(result.diagnostics.length);
    assert.ok((await convertOrdo(pkg("1.0"), { services: ["matins"] })).rtf.includes("MATINS"));
    assert.ok((await convertOrdo(pkg(), { view: "ukazaniya" })).rtf.includes("DIRECTIONS"));
    assert.ok(!(await convertOrdo(pkg(), { view: "positions" })).rtf.includes("PSALM"));
    for (const view of ["schema", "role:prayers", "role:sung", "role:read", "role:proclaimer", "role:sluzhitel"]) {
        assert.ok((await convertOrdo(pkg(), { view })).rtf.includes("BLOCK"));
    }
    await assert.rejects(convertOrdo(pkg("2.0")), /2.0/);
    await assert.rejects(convertOrdo(pkg(), { services: ["liturgy"] }), /liturgy/);
});

test("online deduplicates requests, preserves occurrences, skips secret prayers", async () => {
    let calls = 0;
    const fetch = async (_url, init) => {
        calls++;
        const { queries } = JSON.parse(init.body);
        assert.equal(queries.filter(q => q.address === address).length, 1);
        assert.ok(!queries.some(q => q.address === formula));
        return Response.json({ results: queries.map(q => {
            if (q.address === bible) return { status: "unavailable" };
            assert.equal(q.part, "first-half");
            return { status: "ok", text: "SAME HALF", language: "cu", edition: "test" };
        }) });
    };
    const result = await convertOrdo(pkg(), { services: ["matins"], view: "role:sung", online: true, fetch });
    assert.equal(calls, 1);
    assert.equal([...result.rtf.matchAll(/SAME HALF/g)].length, 2);
    assert.ok(result.rtf.includes(bible));
    assert.ok(result.diagnostics.some(message => message.includes("Провайдер не ответил")));
});
