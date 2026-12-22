/** Local Codex handoff. No model calls, database writes or publication. */
import { createReadStream } from "node:fs";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createInterface } from "node:readline";
import { createGunzip } from "node:zlib";
import { join } from "node:path";
import { blocksOf, fingerprint } from "@/lib/study/core";
import { parseBatch } from "@/lib/topics/parse";
import type { Batch } from "@/lib/topics/model";
import pilot from "@/data/topics/pilot.json";

async function main() {
  const [input, folder, ...books] = process.argv.slice(2);
  if (
    !input ||
    !folder ||
    !books.length ||
    !books.every((b) => /^[a-f0-9]{24}$/.test(b))
  )
    throw Error("topics.ts texts.jsonl[.gz] каталог id-книги [id-книги …]");
  await mkdir(folder, { recursive: true });
  const source = createReadStream(input);
  const lines = createInterface({
    input: input.endsWith(".gz") ? source.pipe(createGunzip()) : source,
    crlfDelay: Infinity,
  });
  const terms = parseBatch(pilot, []).concepts;
  const dictionary = createHash("sha256")
    .update(JSON.stringify(terms))
    .digest("hex")
    .slice(0, 16);
  const tasks = [];
  const packages = new Map<string, Batch>();
  for await (const line of lines) {
    if (!line.trim()) continue;
    const t = JSON.parse(line);
    if (
      !books.includes(t.bookId) ||
      !/^[a-f0-9]{24}$/.test(t._id) ||
      !t.content?.trim()
    )
      continue;
    const version = fingerprint(t.content),
      stem = t._id + "-" + version + "-" + dictionary;
    const task = {
      text: t._id,
      book: t.bookId,
      title: t.name,
      version,
      dictionary,
      stem,
    };
    const blocks = blocksOf(t.content).map(({ id, text }) => ({ id, text }));
    let stage = "ожидает анализа";
    const answer = await readFile(
      join(folder, stem + ".result.json"),
      "utf8",
    ).catch((e) => {
      if (e.code !== "ENOENT") throw e;
      return null;
    });
    if (answer) {
      const result = JSON.parse(answer);
      if (result.stage === "complete") {
        if (!Array.isArray(result.fragments))
          throw Error("Нет списка мест " + stem);
        if (result.fragments.length || result.concepts?.length) {
          const parsed = parseBatch(result, terms);
          for (const f of parsed.fragments) {
            const a = f.addresses.find(
              (a) => a.text === t._id && a.book === t.bookId,
            );
            if (a) a.version = version;
            if (
              !a ||
              (a.from &&
                (blocks.findIndex((b) => b.id === a.from) < 0 ||
                  blocks.findIndex((b) => b.id === a.to) <
                    blocks.findIndex((b) => b.id === a.from)))
            )
              throw Error("Проверьте границы " + f.id);
          }
          const pack = packages.get(t.bookId) ?? {
            concepts: [],
            fragments: [],
          };
          pack.fragments.push(...parsed.fragments);
          pack.concepts.push(...parsed.concepts);
          packages.set(t.bookId, pack);
        }
        stage = result.fragments.length
          ? "готово к проверке"
          : "проанализировано без привязок";
      } else stage = String(result.stage || "в работе");
    } else
      await writeFile(
        join(folder, stem + ".source.json"),
        JSON.stringify({ ...task, blocks }, null, 2),
      );
    tasks.push({ ...task, stage });
  }
  if (!tasks.length) throw Error("Нет текстов выбранных изданий");
  for (const [book, pack] of packages) {
    const checked = parseBatch(pack, terms);
    await writeFile(
      join(folder, book + ".import.json"),
      JSON.stringify(checked, null, 2),
    );
  }
  await writeFile(
    join(folder, "concepts.json"),
    JSON.stringify(terms, null, 2),
  );
  await writeFile(
    join(folder, "manifest.json"),
    JSON.stringify(tasks, null, 2),
  );
  console.log(
    "Произведений",
    tasks.length,
    "· ожидают анализа",
    tasks.filter((t) => t.stage === "ожидает анализа").length,
  );
}
main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
