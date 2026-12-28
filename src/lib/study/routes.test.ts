import test from "node:test";
import assert from "node:assert/strict";
import { positionKey } from "./positionKey";
import { routes, topicRoutes } from "./routes";
import { validateEntity } from "./core";
import { parseBatch } from "../topics/parse";
import pilot from "../../data/topics/pilot.json";
import related from "../../data/topics/related-questions.json";

test("Из указателя открываются три маршрута, каждый можно сохранить целиком", () => {
  const links = topicRoutes();
  assert.equal(links.length, 3);
  assert.equal(new Set(links.map(l => l.id)).size, 3);
  for (const link of links) {
    const route = routes().routes.find(r => r.id === link.id)!;
    assert.equal(link.count, 6);
    assert.equal(route.items.length, link.count);
    assert(!("items" in link));
    const items = route.items.map(i => ({ ...i, kind: "source" }));
    const saved = validateEntity("collections", { ...route, items });
    assert.deepEqual(saved.items.map((i: any) => i.target), items.map(i => i.target));
    assert(items.every(i => i.target.kind === "text" && i.target.blockId && i.target.quote));
  }
});

test("Дополнительные места для вопросов используют другие книги и не заменяют решения", () => {
  const base = parseBatch(pilot, []);
  const batch = parseBatch(related, base.concepts);
  assert.equal(batch.concepts.length, 0);
  assert.equal(batch.fragments.length, 3);
  const links = topicRoutes();
  for (const r of links) {
    const f = batch.fragments.find(f => r.topics.includes(f.links[0]))!;
    assert(base.concepts.some(c => c.kind === "question" && c.id === f.links[0]));
    assert(!base.fragments.some(old => old.id === f.id));
    const original = base.fragments.filter(old => old.links.includes(f.links[0]));
    assert(original.length > 0);
    const a = f.addresses[0];
    assert(a.from && a.version && a.to);
    assert(original.every(old => old.addresses.every(p => p.book !== a.book)));
  }
});

test("Один маршрут сохраняет независимую позицию каждого читателя", () => {
  for (const r of routes().routes) {
    const id = "notebook-route-" + r.id;
    assert.notEqual(positionKey("alice", id), positionKey("bob", id));
    assert.equal(positionKey("alice", id), positionKey("alice", id));
  }
});
