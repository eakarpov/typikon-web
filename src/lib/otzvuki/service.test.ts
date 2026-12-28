import test from "node:test";
import assert from "node:assert/strict";
import Database from "better-sqlite3";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ServiceEchoes from "@/app/components/ordo/ServiceEchoes";
import { echoKey, serviceEchoes } from "./service";
import type { OrdoStep } from "../ordo";

const quote = "я́ко овча́ на заколе́ние веде́ся";
const item = { address: "ordo:test/1", language: "cu_gr", edition: "book", text: "😀 " + quote };
const step = { kind: "position", label: "Стихиры", items: [item] };
const ids = { [echoKey(item)]: 7 };

function fixture(t: { after: (fn: () => void) => void }, text = item.text) {
    const db = new Database(":memory:");
    t.after(() => { db.close(); });
    db.exec(`
        CREATE TABLE content_items(item_id INTEGER PRIMARY KEY, language TEXT, text TEXT, content_unit TEXT);
        CREATE TABLE scripture_citations(item_id INTEGER, canon_ref TEXT, span_start INTEGER,
            span_end INTEGER, confidence TEXT, words INTEGER);
    `);
    db.prepare("INSERT INTO content_items VALUES(7,'cu_gr',?,'stichera')").run(text);
    const add = db.prepare("INSERT INTO scripture_citations VALUES(7,?,2,?,?,?)");
    for (const ref of ["psaltir.117.22", "psaltir.117.23", "unknown.1.1"]) {
        add.run(ref, Array.from(text).length, "certain", 5);
    }
    add.run("psaltir.117.24", 900, "certain", 5);
    add.run("psaltir.117.25", Array.from(text).length, "candidate", 5);
    add.run("psaltir.117.26", Array.from(text).length, "certain", 4);
    return db;
}

test("строгое совпадение, смещения в кодовых точках и ссылки только на известные стихи", t => {
    const db = fixture(t);
    const refs = serviceEchoes([step], db, ids);
    assert.deepEqual(refs.map(r => [r.quote, r.href]), [
        [quote, "/bible/psaltir/117#v22"], [quote, "/bible/psaltir/117#v23"],
    ]);
    for (const change of [{ address: "ordo:test/2" }, { edition: "other" }, { language: "grc" },
        { text: item.text + "." }, { absent: "rights" }, { is_biblical_verse: true }]) {
        assert.deepEqual(serviceEchoes([{ ...step, items: [{ ...item, ...change }] }], db, ids), []);
    }
    db.exec("UPDATE content_items SET text='другой текст'");
    assert.deepEqual(serviceEchoes([step], db, ids), []);
});

test("нет цитат из самих чтений, при отсутствии слоя и для коротких обрывков", t => {
    const db = fixture(t);
    db.exec("UPDATE content_items SET content_unit='paremiya'");
    assert.deepEqual(serviceEchoes([step], db, ids), []);
    db.exec("DROP TABLE scripture_citations");
    assert.deepEqual(serviceEchoes([step], db, ids), []);
    assert.deepEqual(serviceEchoes([step], null, ids), []);
    const weak = { ...item, text: "😀 и вве́л еси́ его́ в" };
    assert.deepEqual(serviceEchoes([{ ...step, items: [weak] }], fixture(t, weak.text), { [echoKey(weak)]: 7 }), []);
});

test("одна свёрнутая строка, повторы объединяются после отбора видимых шагов", t => {
    const echoes = serviceEchoes([step, step, step], fixture(t), ids);
    const html = (steps: OrdoStep[]) => renderToStaticMarkup(React.createElement(ServiceEchoes, { steps, echoes }));
    const hidden = { ...step, display: "hidden" as const, label: "Скрыто" };
    assert.equal(html([hidden, { ...step, display: "cue" }]), "");
    const output = html([hidden, step, step]);
    assert.match(output, /Писание в этой службе/);
    assert.doesNotMatch(output, /Скрыто|<details[^>]* open/);
    assert.equal(output.split(quote).length - 1, 1);
    assert.equal(output.match(/target="_blank"/g)?.length, 2);
});
