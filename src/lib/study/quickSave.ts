import { readCache, writeCache } from "./cache";
import { emptyPersonal, type Continuation, type Personal } from "./core";
import { addPair, hasPair, pairBook, type ReadingHistory } from "./recommendations";

type Snapshot = { state: Personal; queue?: {entity: string}[]; conflicts?: unknown[] };
export type Reader = { owner: string; history: ReadingHistory };

async function guestSnapshot() {
  const snapshot = await readCache<Snapshot>("guest", "personal", true);
  if (snapshot && !snapshot.state?.collections) throw Error("Не удалось открыть личные подборки.");
  return snapshot ?? {state: emptyPersonal(), queue: [], conflicts: []};
}

// The ordinary reader has no live Study store. Only request history on expansion.
export async function readerHistory(): Promise<Reader> {
  const response = await fetch("/api/v2/study/personal?view=reading", {cache: "no-store"});
  const data = await response.json();
  if (response.ok && data.userId) return {owner: "user:" + data.userId, history: data.state};
  if (data.error?.code !== "session_required") throw Error("Не удалось загрузить подборки.");
  return {owner: "guest", history: (await guestSnapshot()).state};
}

export async function quickSave(owner: string, pair: Continuation): Promise<Reader> {
  // Re-read inside the lock: the opposite end of the pair may be open in another tab.
  async function save(): Promise<Reader> {
    const current = await readerHistory();
    if (current.owner !== owner) throw Error("Вход изменился. Откройте блок заново.");
    const guest = owner === "guest" ? await guestSnapshot() : null;
    const history = guest?.state ?? current.history;
    if (hasPair(pairBook(history), pair)) return {owner, history};
    let book = addPair(history, pair);
    if (!guest) {
      const local = await readCache<Snapshot>(owner, "personal");
      if (local?.queue?.some(op => op.entity === "collections") || local?.conflicts?.length)
        throw Error("Сначала синхронизируйте подборки в разделе «Моё чтение».");
      const result = await fetch("/api/v2/study/change", {
        method: "POST", headers: {"Content-Type": "application/json"},
        body: JSON.stringify({entity: "collections", value: book, revision: book.revision,
          expectedUserId: owner.slice(5), opId: crypto.randomUUID()}),
      });
      const data = await result.json();
      if (!result.ok || "user:" + data.userId !== owner)
        throw Error(result.status === 409 ? "Подборка изменилась. Попробуйте ещё раз." :
          data.error?.message ?? "Не удалось сохранить отрывки.");
      book = data.value;
    }
    const collections = [book, ...history.collections.filter(c => c.id !== book.id)];
    if (guest) await writeCache(owner, "personal", {...guest, state: {...guest.state, collections}});
    return {owner, history: {...history, collections}};
  }
  return navigator.locks ? navigator.locks.request("study-save-pair", save) : save();
}
