import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { MongoClient, ObjectId, type Document } from "mongodb";
import { buildSearchFields } from "@/lib/search";

const readings = [
    {
        id: "6a830695bf9411b8a617d1cd",
        book: "69ef24e59a92a456ed64117b",
        alias: "besedy-na-bytie-2",
        name: "Беседа 2 — На начало творения",
        file: "chrysostom-genesis-2.md",
        boundary: "Бесѣ́да втора́ѧ",
        description: "Читательская церковнославянская редакция по набору владельца. Сверена с московским изданием 1767 года, РГБ VI-0550, развороты 16–20. Формы редакции набора сохранены.",
        link: "https://lib-fond.ru/lib-rgb/mk-rgb/svyatitel-ioann-zlatoust-besedy-na-bytie-ch-1/#image-16",
    },
    {
        id: "6a830695bf9411b8a617d20f",
        book: "63e0a18f61c39059532d1f2e",
        alias: "tolkovyy-apostol-iakov-zachalo-50",
        name: "Послание Иакова с толкованиями — зачало 50",
        file: "apostol-iakov-50.md",
        boundary: "## Фотография 277",
        description: "Иак. 1:1–18 по почаевскому Толковому Апостолу, фотографии 277–284. Титла раскрыты, переносы сняты. В печатной маргиналии сохранено буквенное чтение «ні».",
        link: "https://kp.rusneb.ru/item/material/apostol-tolkovyy-3",
    },
] as const;

async function main() {
    const [directory, action = "--check"] = process.argv.slice(2);
    const uri = process.env.MONGODB_URI;
    if (!uri || !directory || !["--check", "--apply"].includes(action)) {
        throw new Error("Usage: publish-release-6.9-readings <source-directory> [--check | --apply]");
    }
    const client = await MongoClient.connect(uri);
    try {
        const db = client.db("typikon");
        const texts = db.collection("texts");
        const prepared = [];
        for (const spec of readings) {
            const _id = new ObjectId(spec.id);
            const bookId = new ObjectId(spec.book);
            const before = await texts.findOne({ _id, bookId });
            if (!before || before.public === false || !await db.collection("books").findOne({
                _id: bookId, public: { $ne: false },
            })) throw new Error(`Card or public book missing: ${spec.alias}`);
            if (await texts.findOne({ _id: { $ne: _id }, alias: spec.alias })) {
                throw new Error(`Alias already in use: ${spec.alias}`);
            }

            const source = await readFile(join(directory, spec.file), "utf8");
            const boundary = source.indexOf(spec.boundary);
            if (boundary < 0) throw new Error(`Missing reading boundary: ${spec.file}`);
            const content = source.slice(boundary)
                .replace(/-\n\n## Фотография \d+\n\n/g, "")
                .replace(/\n\n## Фотография \d+\n\n(?=[а-яѣ])/g, " ")
                .replace(/^## Фотография \d+\n\n/gm, "")
                .replace(/\*\*/g, "")
                .trim();
            if (content.length < 4000 || content.includes("⟦")) {
                throw new Error(`Incomplete reading: ${spec.file}`);
            }

            const sourceSha256 = createHash("sha256").update(source).digest("hex");
            const fields = {
                name: spec.name, alias: spec.alias, description: spec.description, content,
                link: [spec.link, ...(before.link ?? []).filter((link: string) => link !== spec.link)],
                readiness: "ready", importedFrom: { source: spec.file, sourceSha256 },
                ...buildSearchFields({ name: spec.name, description: spec.description, content, author: before.author }),
            };
            if (before.importedFrom?.sourceSha256 === sourceSha256
                && before.alias === spec.alias && before.content === content) continue;
            if (before.readiness !== "presence" || before.alias || before.content?.trim()) {
                throw new Error(`Existing text would be overwritten: ${spec.alias}`);
            }
            prepared.push({ before, fields });
        }

        console.log(`Readings ready to publish: ${prepared.length}`);
        if (action === "--check" || !prepared.length) return;
        const backup = join(directory, "reading-backup.json");
        await writeFile(backup, JSON.stringify(prepared.map(({ before }) => before), null, 2), {
            flag: "wx", mode: 0o600,
        });

        const applied: typeof prepared = [];
        try {
            for (const entry of prepared) {
                const { before, fields } = entry;
                const guard: Document = { _id: before._id, bookId: before.bookId, readiness: "presence" };
                for (const key of ["content", "alias", "updatedAt"]) {
                    guard[key] = Object.hasOwn(before, key) ? before[key] : { $exists: false };
                }
                const result = await texts.updateOne(guard, { $set: { ...fields, updatedAt: new Date() } });
                if (result.matchedCount !== 1) throw new Error(`Card changed during publication: ${fields.alias}`);
                applied.push(entry);
            }
        } catch (error) {
            for (const { before, fields } of applied.reverse()) {
                const restored = await texts.replaceOne({
                    _id: before._id, "importedFrom.sourceSha256": fields.importedFrom.sourceSha256,
                    alias: fields.alias, content: fields.content,
                }, before);
                if (restored.matchedCount !== 1) {
                    console.error(`Card changed after publication. Backup retained at ${backup}`);
                }
            }
            throw error;
        }
        console.log(`Published: ${applied.map(({ fields }) => fields.alias).join(", ")}`);
    } finally {
        await client.close();
    }
}

main().catch(error => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
});
