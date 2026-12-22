import {
  validateGraph,
  type Batch,
  type Address,
  type Concept,
  type Fragment,
} from "./model";
export function line(raw: unknown, max = 500) {
  if (typeof raw !== "string" || !raw.trim() || raw.length > max)
    throw Error("Проверьте обязательные поля и длину текста");
  return raw.trim();
}
export function key(raw: unknown) {
  const s = line(raw, 100);
  if (!/^[a-z0-9][a-z0-9_-]*$/.test(s) || s in Object.prototype)
    throw Error("Неверный идентификатор");
  return s;
}
function array<T>(v: unknown, read: (x: unknown) => T, max = 100) {
  if (!Array.isArray(v) || v.length > max)
    throw Error("Неверный список или слишком много записей");
  return v.map(read);
}
function strings(v: unknown, read: (x: unknown) => string = key) {
  return Array.from(new Set(array(v, read)));
}
function object(v: unknown) {
  if (!v || typeof v !== "object" || Array.isArray(v))
    throw Error("Ожидается запись");
  return v as Record<string, unknown>;
}
export function concept(v: unknown): Concept {
  const c = object(v);
  if (c.kind !== "topic" && c.kind !== "question")
    throw Error("Неизвестный вид понятия");
  return {
    id: key(c.id),
    title: line(c.title),
    kind: c.kind,
    aliases: strings(c.aliases ?? [], (x) => line(x)),
    sections: strings(c.sections ?? [], (x) => line(x)),
    parents: strings(c.parents ?? []),
    related: strings(c.related ?? []),
    basis: line(c.basis, 2000),
  };
}
function address(v: unknown): Address {
  const a = object(v);
  const oid = (x: unknown) => {
    if (!/^[0-9a-f]{24}$/.test(key(x)))
      throw Error("Неверный адрес книги или текста");
    return key(x);
  };
  const result: Address = { text: oid(a.text), book: oid(a.book) };
  if (a.version) result.version = key(a.version);
  if (a.from) {
    result.from = key(a.from);
    result.to = key(a.to || a.from);
  } else if (a.to) throw Error("Нет начала отрывка");
  if (a.note) {
    const n = object(a.note);
    if (
      (n.side !== "left" && n.side !== "right") ||
      typeof n.line !== "number" ||
      !Number.isSafeInteger(n.line) ||
      n.line < 1
    )
      throw Error("Уточните положение пометы");
    result.note = {
      original: line(n.original),
      page: line(n.page),
      line: n.line,
      side: n.side,
    };
  }
  return result;
}
export function fragment(v: unknown): Fragment {
  const f = object(v),
    addresses = array(f.addresses, address, 40);
  if (
    !addresses.length ||
    new Set(addresses.map((a) => a.book)).size !== addresses.length
  )
    throw Error("Нужен один адрес для каждого издания");
  return {
    id: key(f.id),
    addresses,
    links: strings(f.links),
    reason: line(f.reason, 2000),
  };
}
export function parseBatch(raw: unknown, known: Concept[]): Batch {
  const b = object(raw),
    concepts = array(b.concepts ?? [], concept, 1000),
    fragments = array(b.fragments ?? [], fragment, 2000);
  if (!concepts.length && !fragments.length) throw Error("Пустой пакет");
  for (const rows of [concepts, fragments])
    if (new Set(rows.map((r) => r.id)).size !== rows.length)
      throw Error("Повтор идентификатора в пакете");
  const all = new Map([...concepts, ...known].map((c) => [c.id, c]));
  validateGraph([...all.values()]);
  for (const f of fragments)
    if (!f.links.length || f.links.some((id) => !all.has(id)))
      throw Error("Неизвестная или отсутствующая рубрика у " + f.id);
  return { concepts, fragments };
}
