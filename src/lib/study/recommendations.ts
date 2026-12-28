import { targetKey, validateEntity, type Continuation, type Notebook, type Personal, type Target } from "./core";

export type ReadingHistory = Pick<Personal, "collections" | "positions"> & {
  legacyPositions?: { textId: string; paragraph: number; total: number }[];
};

export const pairPrefix = "reading-pairs-";
export const pairTitle = "Связанные чтения";

export function pairBook(history: ReadingHistory) {
  return history.collections.find(c => c.id.startsWith(pairPrefix));
}

function contains(book: Notebook | undefined, target: Target) {
  return book?.items.some(i => i.kind === "source" && i.target &&
    targetKey(i.target) === targetKey(target) && i.target.blockId === target.blockId &&
    i.target.quote === target.quote);
}

export function hasPair(book: Notebook | undefined, pair: Continuation) {
  return !!pair.fragments?.every(f => contains(book, f.target));
}

// Keep the existing order, custom title, annotations and item IDs. A deleted
// half of a pair can be restored without adding the surviving half twice.
export function addPair(history: ReadingHistory, pair: Continuation, id = () => crypto.randomUUID()): Notebook {
  if (pair.fragments?.length !== 2) throw Error("Обновите чтение для сохранения отрывков.");
  const book = pairBook(history) ?? {
    id: pairPrefix + id(), title: pairTitle, revision: 0, items: [],
  };
  if (hasPair(book, pair)) return book;
  const items = [...book.items];
  for (const f of pair.fragments) {
    if (contains(book, f.target)) continue;
    items.push({ id: id(), kind: "source", title: f.label, target: f.target, comment: pair.question });
  }
  if (items.length > 200) throw Error("В подборке недостаточно места для двух отрывков.");
  const value = validateEntity("collections", { ...book, items });
  return { ...value, revision: book.revision };
}

// A saved passage is evidence of interest, not proof the reader finished it.
export function recommend(history: ReadingHistory, pair: Continuation) {
  const route = pair.route;
  if (!route || !pair.fragments) return;
  const position = history.positions.find(p => p.collectionId === "route-" + route.id);
  if (position?.status === "deferred" || position?.status === "read") return;
  const inPair = new Set(pair.fragments.map(f => f.target.id));
  const same = (t: Target, id: string) => t.kind === "text" && !t.statia && t.id === id;
  const progress = (id: string) => history.positions.find(p => !p.collectionId && same(p.target, id));
  const saved = (id: string) => history.collections.some(c => c.items.some(i => i.target && same(i.target, id)));
  const mark = (id: string) => history.legacyPositions?.find(p => p.textId === id && p.total > 0);
  const started = (id: string) => progress(id)?.status === "reading" || !!mark(id);
  const at = route.steps.findIndex(s => s.id === position?.itemId && position && same(position.target, s.text));
  const available = route.steps.filter(s => {
    const status = progress(s.text)?.status;
    const legacy = mark(s.text);
    return !inPair.has(s.text) && status !== "read" && status !== "deferred" &&
      !(legacy && legacy.total > 1 && legacy.paragraph >= legacy.total - 1);
  });
  const result = (step: typeof route.steps[number], reason: string) =>
    ({ route: route.id, step, reason });
  if (at >= 0) {
    const next = route.steps.slice(at).find(s => available.includes(s));
    if (next) return result(next, next === route.steps[at] ? "Продолжить маршрут" : "Дальше по маршруту");
    return;
  }
  const current = available.find(s => started(s.text));
  if (current) return result(current, "Вы начали читать");
  const kept = available.find(s => saved(s.text));
  if (kept) return result(kept, "Из ваших подборок");
  if (available.length && [...inPair].some(id => saved(id) || progress(id)?.status === "read" || started(id)))
    return result(available[0], "По теме вашего чтения");
}
