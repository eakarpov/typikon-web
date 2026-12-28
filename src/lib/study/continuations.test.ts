import test from "node:test";
import assert from "node:assert/strict";
import pairs from "../../data/study/continuations.json";
import type { Source } from "../topics/store";
import { continuationFor, resolveContinuation } from "./continuations";
import { validateTarget } from "./core";

function fixture(pair: typeof pairs[number]) {
  return new Map<string, Source>(pair.places.map(p => [p.text, {
    id: p.text, edition: p.book, published: true, hash: p.version,
    name: p.label, book: "", author: "", language: "cu",
    blocks: [{ id: p.from, hash: p.from.split("-")[1], text: "Фрагмент", index: 0, heading: false }],
  }]));
}

test("Пять пар на тему, один переход из каждого текста в другую книгу и обратно", () => {
  const seen = new Set<string>();
  for (const topic of ["wrath", "prayer", "affliction"])
    assert.equal(pairs.filter(p => p.topic === topic).length, 5);
  for (const pair of pairs) {
    assert.equal(pair.places.length, 2);
    const map = fixture(pair);
    for (const [i, p] of pair.places.entries()) {
      assert(!seen.has(p.text));
      seen.add(p.text);
      const other = pair.places[1-i];
      assert.notEqual(p.book, other.book);
      const value = resolveContinuation(pair, p.text, map);
      assert(value?.topic && value.question && value.label);
      assert.deepEqual(validateTarget(value.target), {
        kind: "text", id: other.text, edition: other.book,
        sourceHash: other.version, blockId: other.from,
      });
    }
  }
  assert.equal(seen.size, 30);
});

test("Скрываем оба направления при утрате доступа, смене версии, книги или абзаца", () => {
  const pair = pairs[0];
  for (const place of pair.places) {
    for (const invalid of [{ published: false }, { hash: "changed" }, { edition: "other" }, { blocks: [] }]) {
      const map = fixture(pair);
      Object.assign(map.get(place.text)!, invalid);
      for (const p of pair.places) assert.equal(resolveContinuation(pair, p.text, map), undefined);
    }
  }
});

test("Статии, прочие тексты и устаревшие копии не требуют запросов", async () => {
  const p = pairs[0].places[0];
  const target = {kind: "text" as const, id: p.text, edition: p.book};
  let requests = 0;
  const db = async () => { requests++; throw Error(); };
  for (const t of [{...target, statia: 1}, {...target, id: "another"}, {...target, edition: "other"}])
    assert.equal(await continuationFor(db, t, {sourceHash: p.version}), undefined);
  assert.equal(await continuationFor(db, target, {content: "Другая редакция"}), undefined);
  assert.equal(requests, 0);
});
