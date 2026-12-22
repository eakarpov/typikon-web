import test from "node:test";
import assert from "node:assert/strict";
import { MongoClient, ObjectId } from "mongodb";
import { blocksOf } from "../study/core";
import { catalog, ingest, queue, review, context } from "./store";

const port = process.env.TOPICS_TEST_PORT;
test(
  "Импорт, независимое одобрение понятий и фрагментов, снятие с публикации",
  { skip: !port },
  async () => {
    if (!port || !/^\d{4,5}$/.test(port) || port === "27017")
      throw Error("Нужна отдельная локальная тестовая MongoDB");
    const client = new MongoClient("mongodb://127.0.0.1:" + port, {
      serverSelectionTimeoutMS: 3000,
    });
    const db = client.db("topics_test_" + new ObjectId().toHexString());
    try {
      const text = new ObjectId(),
        book = new ObjectId();
      const content = "Первый абзац\n\nВторой абзац";
      await db.collection("books").insertOne({ _id: book, name: "Книга" });
      await db
        .collection("texts")
        .insertOne({
          _id: text,
          name: "Слово",
          bookId: book,
          content,
          readiness: "ready",
          public: false,
        });
      const pack = {
        concepts: [
          { id: "prayer", kind: "topic", title: "Молитва", basis: "Проверка" },
          {
            id: "how",
            kind: "question",
            title: "Как молиться?",
            parents: ["prayer"],
            basis: "Проверка",
          },
        ],
        fragments: blocksOf(content).map((b, i) => ({
          id: "f" + i,
          reason: "Проверка",
          links: ["prayer", "how"],
          addresses: [{ book: String(book), text: String(text), from: b.id }],
        })),
      };
      assert.equal((await ingest(db, pack)).added, 4);
      const q = await queue(db),
        sources = await context(db, "f0");
      assert.equal(sources[String(text)].blocks.length, 2);
      const action = {
        versions: { [String(text)]: sources[String(text)].hash },
        status: "accepted",
      };
      const first = q.fragments.find((f) => f.id === "f0")!;
      await review(db, "fragment", { ...first, ...action }, "editor");
      await assert.rejects(
        review(db, "fragment", { ...first, ...action }, "editor"),
      );
      await review(
        db,
        "fragment",
        { ...q.fragments.find((f) => f.id === "f1"), status: "rejected" },
        "editor",
      );
      const approve = (id: string) =>
        review(
          db,
          "concept",
          { ...q.concepts.find((c) => c.id === id), ...action },
          "editor",
        );
      await approve("prayer");
      assert.equal((await catalog(db)).hits.length, 0);
      await db
        .collection("texts")
        .updateOne({ _id: text }, { $set: { public: true } });
      assert.deepEqual((await catalog(db)).hits[0].links, ["prayer"]);
      await approve("how");
      assert.equal((await ingest(db, pack)).added, 0);
      assert.deepEqual(
        (await catalog(db)).hits.map((f) => f.links),
        [["prayer", "how"]],
      );
      assert.equal(
        (await queue(db)).fragments.find((f) => f.id === "f1")?.status,
        "rejected",
      );
      await db
        .collection("texts")
        .updateOne(
          { _id: text },
          { $set: { content: "Правка\n\nВторой абзац" } },
        );
      assert.deepEqual((await queue(db)).stale, ["f0"]);
      const stale = await catalog(db);
      assert.deepEqual(stale.hits, []);
      assert.deepEqual(stale.concepts.map((t) => t.id), ["prayer"]);
    } finally {
      await db.dropDatabase();
      await client.close();
    }
  },
);
