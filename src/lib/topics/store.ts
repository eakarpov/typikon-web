import { createHash } from "node:crypto";
import { ObjectId, type Db } from "mongodb";
import { blocksOf, fingerprint, type Block } from "../study/core";
import {
  fold,
  validateGraph,
  type Catalog,
  type Entry,
  type RecordItem,
  type ReviewAddress,
  type Reading,
  type Fragment,
} from "./model";
import { parseBatch, concept, fragment } from "./parse";

export type Source = {
  id: string;
  edition: string;
  name: string;
  book: string;
  author: string;
  language: string;
  blocks: Block[];
  hash: string;
  published: boolean;
};
export function resolve(a: ReviewAddress, s?: Source) {
  if (!s || a.book !== s.edition || a.text !== s.id || !s.blocks.length) return;
  const start = a.from ? s.blocks.findIndex((b) => b.id === a.from) : 0;
  const end = a.to
    ? s.blocks.findIndex((b) => b.id === a.to)
    : s.blocks.length - 1;
  if (start < 0 || end < start) return;
  const selected = s.blocks.slice(start, end + 1);
  const body = selected.map((b) => b.text).join("\n\n");
  const first = selected[0],
    last = selected[selected.length - 1];
  // Identical passages can change ordinal when another occurrence is inserted.
  const ambiguous =
    a.from &&
    s.blocks.some(
      (b) =>
        (b.id !== first.id && b.hash === first.hash) ||
        (b.id !== last.id && b.hash === last.hash),
    );
  const seal = createHash("sha256")
    .update(
      JSON.stringify([
        a.text,
        a.book,
        a.from,
        a.to,
        body,
        ambiguous ? s.hash : null,
      ]),
    )
    .digest("hex");
  const reading: Reading = {
    title: s.name,
    book: s.book,
    author: s.author,
    language: s.language,
    locator: !a.from
      ? "Целиком"
      : start === end
        ? "Фрагмент " + (start + 1)
        : "Фрагменты " + (start + 1) + "–" + (end + 1),
    excerpt:
      body.length > 240
        ? body.slice(0, 240).replace(/\s+\S*$/u, "") + "…"
        : body,
    truncated: body.length > 240,
    whole: !a.from,
    note: a.note,
    target: {
      kind: "text",
      id: s.id,
      edition: s.edition,
      sourceHash: s.hash,
      blockId: first.id,
      ...(a.from && start !== end ? { endBlockId: last.id } : {}),
    },
  };
  return { reading, seal, body };
}
export async function sources(db: Db, rows: Pick<Fragment, "addresses">[]) {
  const addresses = rows.flatMap((r) => r.addresses);
  const ids = (field: "book" | "text") =>
    Array.from(
      new Set(addresses.map((a) => a[field])),
      (id) => new ObjectId(id),
    );
  const books = new Map(
    (
      await db
        .collection("books")
        .find(
          { _id: { $in: ids("book") } },
          {
            projection: {
              name: 1,
              author: 1,
              editionTitle: 1,
              language: 1,
              public: 1,
            },
          },
        )
        .toArray()
    ).map((b) => [String(b._id), b]),
  );
  const map = new Map<string, Source>();
  for await (const t of db.collection("texts").find(
    { _id: { $in: ids("text") } },
    {
      projection: {
        bookId: 1,
        content: 1,
        public: 1,
        readiness: 1,
        author: 1,
        language: 1,
        name: 1,
      },
    },
  )) {
    const id = String(t._id),
      edition = String(t.bookId),
      b = books.get(edition);
    if (!b || typeof t.content !== "string" || !t.content.trim()) continue;
    map.set(id, {
      id,
      edition,
      book: b.editionTitle || b.name,
      name: t.name,
      author: t.author || b.author || "",
      language: t.language || b.language || "cu_gr",
      blocks: blocksOf(t.content),
      hash: fingerprint(t.content),
      published:
        b.public !== false &&
        t.public !== false &&
        ["ready", "correcting", "texted"].includes(t.readiness),
    });
  }
  return map;
}
export function project(
  terms: Entry[],
  rows: RecordItem[],
  map: Map<string, Source>,
  full = false,
  directory = false,
): Catalog {
  const approved = terms.filter((t) => t.status === "accepted");
  const valid = new Set(
    approved.filter((t) => t.kind === "topic").map((t) => t.id),
  );
  for (const t of approved)
    if (t.kind === "question" && t.parents.some((x) => valid.has(x)))
      valid.add(t.id);
  const hits: Catalog["hits"] = [],
    used = new Set<string>();
  for (const row of rows) {
    if (row.status !== "accepted") continue;
    const links = row.links.filter((id) => valid.has(id));
    if (!links.length) continue;
    const readings: Reading[] = [];
    for (const a of row.addresses) {
      const s = map.get(a.text);
      if (!s?.published || !a.seal) continue;
      const found = resolve(a, s);
      if (!found || found.seal !== a.seal) continue;
      if (full) {
        found.reading.excerpt = found.body;
        found.reading.truncated = false;
      }
      readings.push(found.reading);
    }
    if (readings.length) {
      hits.push({ id: row.id, links, readings });
      links.forEach((x) => used.add(x));
    }
  }
  // The directory includes approved headings even before the first reading.
  if (directory)
    for (const t of approved) if (t.kind === "topic") used.add(t.id);
  const index = new Map(approved.map((t) => [t.id, t]));
  for (const id of used)
    for (const p of index.get(id)?.parents ?? []) if (valid.has(p)) used.add(p);
  const concepts = approved
    .filter((t) => used.has(t.id))
    .map(({ id, kind, title, aliases, sections, parents, related }) => ({
      id,
      kind,
      title,
      aliases,
      sections,
      basis: "",
      parents: parents.filter((x) => used.has(x)),
      related: related.filter((x) => used.has(x)),
    }));
  return { concepts, hits };
}
const terms = (db: Db) => db.collection<Entry>("topicConcepts");
const places = (db: Db) => db.collection<RecordItem>("topicFragments");
export async function catalog(
  db: Db,
  filter: { text?: string; place?: string } = {},
) {
  const rows = await places(db)
    .find({
      status: "accepted",
      ...(filter.text ? { "addresses.text": filter.text } : {}),
      ...(filter.place ? { id: filter.place } : {}),
    })
    .toArray();
  const data = project(
    await terms(db).find({ status: "accepted" }).toArray(),
    rows,
    await sources(db, rows),
    !!filter.place,
    !filter.place && !filter.text,
  );
  if (filter.text) {
    data.hits = data.hits.filter((h) =>
      h.readings.some((r) => r.target.id === filter.text),
    );
    const links = new Set(data.hits.flatMap((h) => h.links));
    data.concepts = data.concepts.filter((c) => links.has(c.id));
  }
  return data;
}
export async function ingest(db: Db, raw: unknown) {
  const known = await terms(db).find().toArray();
  const batch = parseBatch(raw, known);
  await terms(db).createIndex({ id: 1 }, { unique: true });
  await places(db).createIndex({ id: 1 }, { unique: true });
  await places(db).createIndex({ status: 1, "addresses.text": 1 });
  const map = await sources(db, batch.fragments);
  const unresolved = batch.fragments
    .filter((f) =>
      f.addresses.some(
        (a) =>
          !resolve(a, map.get(a.text)) ||
          (a.version && a.version !== map.get(a.text)?.hash),
      ),
    )
    .map((f) => f.id);
  const initial = { status: "pending" as const, revision: 0 };
  let added = 0;
  for (const c of batch.concepts)
    added += (
      await terms(db).updateOne(
        { id: c.id },
        { $setOnInsert: { ...c, ...initial } },
        { upsert: true },
      )
    ).upsertedCount;
  for (const f of batch.fragments)
    added += (
      await places(db).updateOne(
        { id: f.id },
        { $setOnInsert: { ...f, ...initial } },
        { upsert: true },
      )
    ).upsertedCount;
  return {
    added,
    existing: batch.concepts.length + batch.fragments.length - added,
    unresolved,
  };
}
export async function context(db: Db, id: string) {
  const row = await places(db).findOne({ id });
  if (!row) throw Error("Фрагмент не найден");
  const map = await sources(db, [row]);
  return Object.fromEntries(
    Array.from(map, ([key, s]) => [
      key,
      {
        name: s.name,
        book: s.book,
        published: s.published,
        hash: s.hash,
        blocks: s.blocks.map(({ id, text }) => ({ id, text })),
      },
    ]),
  );
}
export async function queue(db: Db) {
  const concepts = await terms(db)
    .find({}, { projection: { _id: 0 } })
    .toArray();
  const fragments = await places(db)
    .find({}, { projection: { _id: 0 } })
    .toArray();
  const map = await sources(db, fragments);
  const stale = fragments
    .filter(
      (f) =>
        f.status === "accepted" &&
        f.addresses.some(
          (a) => !a.seal || resolve(a, map.get(a.text))?.seal !== a.seal,
        ),
    )
    .map((f) => f.id);
  const position = (f: RecordItem) => {
    const a = f.addresses[0],
      source = map.get(a.text);
    return [
      source?.book,
      source?.name,
      String(a.from ? source?.blocks.findIndex((b) => b.id === a.from) : 0),
    ].join(" ");
  };
  fragments.sort((a, b) =>
    position(a).localeCompare(position(b), "ru", { numeric: true }),
  );
  const info = Object.fromEntries(
    Array.from(map, ([id, s]) => [
      id,
      { name: s.name, book: s.book, published: s.published, hash: s.hash },
    ]),
  );
  return { concepts, fragments, stale, sources: info };
}
export async function review(
  db: Db,
  action: string,
  raw: unknown,
  reviewer: string,
) {
  const input = raw as {
    revision: number;
    status: string;
    versions?: Record<string, string>;
  };
  const status = input.status;
  if (
    !Number.isSafeInteger(input.revision) ||
    (status !== "accepted" && status !== "rejected")
  )
    throw Error("Проверьте решение");
  const decision = {
    status,
    reviewer,
    date: new Date().toISOString(),
    revision: input.revision + 1,
  } as const;
  const list = await terms(db).find().toArray();
  if (action === "concept") {
    const c = concept(raw);
    if (!list.some((t) => t.id === c.id && t.kind === c.kind))
      throw Error("Понятие отсутствует");
    validateGraph(list.map((t) => (t.id === c.id ? c : t)));
    if (
      status === "accepted" &&
      list.some(
        (t) =>
          t.id !== c.id &&
          t.status === "accepted" &&
          t.kind === c.kind &&
          fold(t.title) === fold(c.title),
      )
    )
      throw Error("Название уже используется");
    const result = await terms(db).updateOne(
      { id: c.id, revision: input.revision },
      { $set: { ...c, ...decision } },
    );
    if (!result.matchedCount) throw Error("Обновите очередь перед сохранением");
  } else if (action === "fragment") {
    const f = fragment(raw);
    if (
      status === "accepted" &&
      (!f.links.length ||
        f.links.some(
          (id) => !list.some((t) => t.id === id && t.status !== "rejected"),
        ))
    )
      throw Error("Выберите действующие темы или вопросы");
    const old = await places(db).findOne({
      id: f.id,
      revision: input.revision,
    });
    if (!old) throw Error("Обновите очередь перед сохранением");
    if (
      old.addresses.length !== f.addresses.length ||
      old.addresses.some(
        (a, i) =>
          a.text !== f.addresses[i].text || a.book !== f.addresses[i].book,
      )
    )
      throw Error("Издание изменилось. Обновите очередь");
    const map = await sources(db, [f]);
    const addresses = f.addresses.map((a) => {
      const source = map.get(a.text),
        hit = resolve(a, source);
      if (
        status === "accepted" &&
        (!hit || !source || input.versions?.[a.text] !== source.hash)
      )
        throw Error("Обновите исходный текст и уточните границы");
      return status === "accepted" ? { ...a, seal: hit!.seal } : a;
    });
    const result = await places(db).updateOne(
      { id: f.id, revision: input.revision },
      { $set: { ...f, addresses, ...decision } },
    );
    if (!result.matchedCount) throw Error("Обновите очередь перед сохранением");
  } else throw Error("Неизвестная операция");
  return { saved: true };
}
