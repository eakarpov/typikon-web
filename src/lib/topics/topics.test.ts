import test from "node:test";
import assert from "node:assert/strict";
import pilot from "@/data/topics/pilot.json";
import { blocksOf, fingerprint } from "../study/core";
import {
  lookup,
  matches,
  validateGraph,
  type Entry,
  type RecordItem,
} from "./model";
import { parseBatch } from "./parse";
import { resolve, project, type Source } from "./store";

const batch = parseBatch(pilot, []);
const terms: Entry[] = batch.concepts.map((c) => ({
  ...c,
  revision: 1,
  status: "accepted",
}));
const source = (content: string, id = "a"): Source => ({
  id,
  edition: id,
  name: "Слово",
  book: "Сборник",
  author: "Автор",
  language: "ru",
  blocks: blocksOf(content),
  hash: fingerprint(content),
  published: true,
});
const a = source("Начало\n\nЗдесь\n\nДалее\n\nКонец");
const b = source("Другой перевод", "b");
const address = {
  text: "a",
  book: "a",
  from: a.blocks[0].id,
  to: a.blocks[2].id,
};
const alt = { text: "b", book: "b" };
const row: RecordItem = {
  id: "one",
  revision: 1,
  status: "accepted",
  links: ["renew", "baptism", "q-repent"],
  reason: "Проверка",
  addresses: [
    { ...address, seal: resolve(address, a)!.seal },
    { ...alt, seal: resolve(alt, b)!.seal },
  ],
};
const map = new Map([
  ["a", a],
  ["b", b],
]);
test("Предложения не могут назначить себе одобрение и обойти проверку ссылок", () => {
  const f = batch.fragments[0];
  const data = parseBatch(
    { fragments: [{ ...f, status: "accepted", revision: 2, reviewer: "x" }] },
    terms,
  );
  assert.equal("status" in data.fragments[0], false);
  assert.throws(() =>
    parseBatch({ fragments: [{ ...f, links: ["missing"] }] }, terms),
  );
  assert.throws(() =>
    parseBatch(
      { fragments: [{ ...f, addresses: [{ book: {}, text: null }] }] },
      terms,
    ),
  );
  assert.throws(() =>
    validateGraph(
      terms.map((c) => (c.id === "repent" ? { ...c, parents: ["renew"] } : c)),
    ),
  );
  assert(matches(terms.find((c) => c.id === "repent")!, "Покаѧ́нїе"));
});
test("Одно место в нескольких темах и переводах. Подтемы по запросу", () => {
  const index = project(terms, [row], map);
  assert.equal(lookup(index, "repent").length, 0);
  assert.equal(lookup(index, "repent", true).length, 1);
  assert.equal(lookup(index, "baptism")[0].readings.length, 2);
  assert.deepEqual(lookup(index, "q-repent"), lookup(index, "renew"));
  assert.equal(JSON.stringify(index).includes("reviewer"), false);
  assert.equal(
    project(terms, [{ ...row, status: "pending" }], map).hits.length,
    0,
  );
  const limited = project(
    terms.map((t) => (t.id === "q-repent" ? { ...t, status: "pending" } : t)),
    [row],
    map,
  );
  assert.deepEqual(limited.hits[0].links, ["renew", "baptism"]);
  assert(!limited.concepts.some((t) => t.id === "q-repent"));
});
test("Правка середины диапазона, повтор начала и закрытие перевода", () => {
  const altered = source("Начало\n\nПравка\n\nДалее\n\nКонец");
  assert.notEqual(resolve(address, altered)?.seal, row.addresses[0].seal);
  assert.equal(
    resolve(address, source("Начало\n\nЗдесь\n\nДалее\n\nПравка"))?.seal,
    row.addresses[0].seal,
  );
  assert.notEqual(
    resolve(address, source("Начало\n\nЗдесь\n\nДалее\n\nНачало"))?.seal,
    row.addresses[0].seal,
  );
  const other = new Map(map).set("a", altered);
  assert.deepEqual(
    project(terms, [row], other).hits[0].readings.map((r) => r.target.id),
    ["b"],
  );
  other.set("b", { ...b, published: false });
  assert.deepEqual(project(terms, [row], other), { concepts: [], hits: [] });
});

test("В справочнике видны принятые темы без мест, вопросы без мест скрыты", () => {
  const data = project(terms, [], new Map(), false, true);
  assert.deepEqual(data.concepts.map(c => c.id), terms.filter(t => t.kind === "topic").map(t => t.id));
  assert.deepEqual(data.hits, []);
});
