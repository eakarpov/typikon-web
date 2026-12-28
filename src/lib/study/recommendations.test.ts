import test from "node:test";
import assert from "node:assert/strict";
import { addPair, hasPair, recommend, type ReadingHistory } from "./recommendations";
import { blocksOf, emptyPersonal, href, type Continuation, type Position, type Target } from "./core";
import { quickSave } from "./quickSave";
import { writeCache, readCache } from "./cache";

function fragment(id: string) {
  const quote = "Слово ".repeat(400).trim();
  const target: Target = {kind: "text", id, edition: "book-" + id, quote,
    blockId: blocksOf(quote)[0].id, sourceHash: "checked"};
  return { label: "Книга " + id, target };
}
const fragments = [fragment("a"), fragment("b")];
const pair: Continuation = {
  fragments, topic: "Гнев", question: "Вопрос", label: fragments[1].label,
  target: fragments[1].target, route: { id: "anger", steps: ["a", "b", "c", "d", "e"].map(text =>
    ({ id: "step-" + text, text, title: text })) },
};
const position = (id: string, status: Position["status"]): Position => ({
  id, status, target: fragment(id).target, title: id, revision: 1,
});

test("Два точных места за один раз, повтор с другой стороны и восстановление одного места", () => {
  const book = addPair(emptyPersonal(), pair);
  assert.deepEqual(book.items.map(i => i.target), fragments.map(f => f.target));
  assert.equal(book.items[0].comment, pair.question);
  const state = {collections: [book], positions: []};
  const reverse = {...pair, fragments: [...fragments].reverse()};
  assert.equal(addPair(state, reverse), book);
  const first = book.items[0];
  book.items.pop();
  book.title = "Моё название";
  book.revision = 8;
  const restored = addPair(state, reverse);
  assert.equal(restored.items.length, 2);
  assert.equal(restored.title, book.title);
  assert.equal(restored.revision, 8);
  assert.equal(restored.items[0].id, first.id);
  assert(hasPair(restored, pair));
  assert.equal(book.items.length, 1);
});

test("Полный абзац остаётся в подборке, ссылка компактна. Частичная цитата не теряется", () => {
  const t = fragments[0].target;
  assert(href(t).length < 500);
  assert(t.quote!.length > 2000);
  assert(decodeURIComponent(href({...t, quote: "Слово"})).includes("Слово"));
});

test("Незнакомая история не даёт подсказки, сохранённая пара даёт один новый шаг", () => {
  const h: ReadingHistory = emptyPersonal();
  assert.equal(recommend(h, pair), undefined);
  h.collections.push(addPair(h, pair));
  assert.equal(recommend(h, pair)?.step.text, "c");
  h.positions = [position("c","read"), position("d","deferred")];
  assert.equal(recommend(h, pair)?.step.text, "e");
  h.legacyPositions = [{textId: "e", paragraph: 9, total: 10}];
  assert.equal(recommend(h, pair), undefined);
});

test("Маршрут имеет приоритет, нет повторов и перехода к началу после последнего шага", () => {
  const h = emptyPersonal();
  h.positions = [position("c","reading"), {...position("d","reading"), collectionId:"route-anger",itemId:"step-d"}];
  assert.equal(recommend(h, pair)?.step.text, "d");
  h.positions.push(position("d","read"));
  assert.equal(recommend(h, pair)?.step.text, "e");
  h.positions.push(position("e","read"));
  assert.equal(recommend(h, pair), undefined);
  h.positions[1].status = "deferred";
  assert.equal(recommend(h, pair), undefined);
});

test("Гость сохраняет оба фрагмента без потери заметок. Смена владельца блокирует запись", async t => {
  const bucket = new Map<string, Response>();
  const original = Object.getOwnPropertyDescriptor(globalThis, "caches");
  Object.defineProperty(globalThis, "caches", {configurable:true, value:{
    open: async () => ({ put: async (k:string,v:Response) => bucket.set(k,v),
      match: async (k:string) => bucket.get(k)?.clone() }),
  }});
  t.after(() => {
    if (original) Object.defineProperty(globalThis, "caches", original);
    else Reflect.deleteProperty(globalThis, "caches");
  });
  const snapshot = {state: {...emptyPersonal(), records:[{note:"Запись"}]}, queue:[],conflicts:[]};
  await writeCache("guest","personal",snapshot);
  const fetcher = t.mock.method(globalThis, "fetch", async () =>
    Response.json({error:{code:"session_required"}}, {status:401}));
  await quickSave("guest",pair);
  await quickSave("guest",pair);
  const cached = await readCache<typeof snapshot>("guest","personal");
  assert.deepEqual(cached?.state.records,snapshot.state.records);
  assert.equal(cached?.state.collections.length,1);
  assert.equal(cached?.state.collections[0].items.length,2);
  fetcher.mock.mockImplementation(async () => Response.json({userId:"new",state:emptyPersonal()}));
  await assert.rejects(quickSave("guest",pair),/Вход изменился/);
  assert.equal(fetcher.mock.calls.filter(call => call.arguments[1]?.method === "POST").length,0);
});

test("Владелец сохраняет пару одной версионной операцией", async t => {
  let changes=0;
  t.mock.method(globalThis,"fetch",async (url:string, init?:RequestInit) => {
    if (!init?.method) return Response.json({userId:"alice",state:emptyPersonal()});
    const body = JSON.parse(String(init.body));
    changes++;
    assert.equal(url,"/api/v2/study/change");
    assert.equal(body.expectedUserId,"alice");
    assert.equal(body.value.items.length,2);
    assert.equal(body.revision,0);
    return Response.json({userId:"alice",value:{...body.value,revision:1}});
  });
  const result = await quickSave("user:alice",pair);
  assert.equal(changes,1);
  assert.equal(result.history.collections[0].revision,1);
});
