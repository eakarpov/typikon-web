/** Read-only release check. Supply MONGODB_URI for the candidate corpus. */
import assert from "node:assert/strict";
import { MongoClient } from "mongodb";
import pairs from "@/data/study/continuations.json";
import pilot from "@/data/topics/pilot.json";
import additions from "@/data/topics/related-questions.json";
import { sources, resolve } from "@/lib/topics/store";
import { parseBatch } from "@/lib/topics/parse";
import { routes } from "@/lib/study/routes";
import { resolveContinuation } from "@/lib/study/continuations";
import { addPair, recommend } from "@/lib/study/recommendations";
import { emptyPersonal, href, locate, validateTarget } from "@/lib/study/core";

async function verify(client: MongoClient) {
  const db = client.db("typikon");
  const base = parseBatch(pilot, []);
  const batch = parseBatch(additions, base.concepts);
  const questions = batch.fragments.flatMap(f => f.links);
  const places = [...batch.fragments, ...base.fragments.filter(f => f.links.some(q => questions.includes(q)))];
  const steps = routes().routes.filter(r => r.topics?.length).flatMap(r => r.items);
  const map = await sources(db, [
    ...places, ...pairs.map(p => ({ addresses: p.places })),
    ...steps.map(i => ({ addresses: [{ text: i.target.id, book: i.target.edition }] })),
  ]);
  const history = emptyPersonal();
  for (const pair of pairs) {
    for (const p of pair.places) {
      const value = resolveContinuation(pair, p.text, map);
      assert(value, "Недоступен источник или изменена пара " + p.label);
      history.collections = [addPair(history, value)];
      assert(recommend(history, value), "Не найден следующий шаг для " + p.label);
      for (const f of value.fragments!) {
        const link = href(f.target);
        assert(link.length < 500 && f.target.quote, f.label);
        const t = validateTarget(JSON.parse(decodeURIComponent(link.split("target=")[1])));
        assert.equal(t.blockId, f.target.blockId);
        assert.equal(t.id, f.target.id);
      }
    }
  }
  assert.equal(history.collections[0].items.length, 30);
  for (const step of steps) {
    const t = validateTarget(step.target);
    const s = map.get(t.id);
    assert(s?.published && s.hash === t.sourceHash && s.edition === t.edition, step.source);
    assert(locate({ target: { kind: "text", id: s.id, edition: s.edition },
      title: s.name, language: s.language, sourceHash: s.hash, blocks: s.blocks,
      metadata: {}, missing: [], footnotes: [] }, t)?.exact, step.source);
  }
  assert.equal(steps.length, 18);
  for (const f of places) for (const a of f.addresses) {
    const s = map.get(a.text);
    assert(s?.published && s.hash === a.version && resolve(a, s), f.id);
  }
  const terms = await db.collection("topicConcepts").find({ id: { $in: questions } }).toArray();
  assert.equal(terms.filter(t => t.kind === "question").length, 3, "Проверьте стартовый справочник вопросов");
  console.log("Проверены 30 переходов, 18 шагов и %d мест. Решения по вопросам не изменялись.", places.length);
  for (const t of terms) console.log(t.id, t.status);
}

if (!process.env.MONGODB_URI) throw Error("Укажите MONGODB_URI для проверяемой базы.");
const client = new MongoClient(process.env.MONGODB_URI);
verify(client).finally(() => client.close());
