/** Read-only acceptance check against the two databases used by the running portal. */
import assert from "node:assert/strict";
import clientPromise from "@/lib/mongodb";
import { loadHistory } from "@/app/history/book/api";
import { matchesReading } from "@/lib/bookHistory";
import { rules } from "@/lib/reader/native";
import { chantHistorySql } from "@/lib/chantHistorySql";
import { canonHistory, canonHistoryFlags, chantHistory } from "@/lib/hymnHistory";

async function verify() {
    const client = await clientPromise;
    try {
        const books = await client
            .db("typikon")
            .collection("books")
            .find({ public: { $ne: false } }, { projection: { _id: 1 } })
            .toArray();
        let available = 0,
            months = 0;
        for (const book of books) {
            const h = await loadHistory(book._id.toString());
            if (!h) continue;
            available++;
            if (h.monthly) months++;
            assert.equal(new Set(h.rows.map((r) => r.href)).size, h.rows.length, h.book.name);
        }
        assert.equal(months, 12, "Проверить месяцы Пролога");
        const march = await loadHistory("prolog-mart");
        assert.ok(march?.rows.some((r) => r.day === 30 && r.href === "/reading/prolog-30-03-ioann"));
        const words = await loadHistory("parenesis");
        assert.ok(words && words.manuscripts > 0);
        const ladder = await loadHistory("lestvica");
        assert.deepEqual(
            ladder?.rows.filter((r) => matchesReading(r, "8", false)).map((r) => r.href),
            ["/reading/lestvica-paisie-19"],
        );
        const talks = await loadHistory("besedy-na-evangelie-ot-ioanna");
        assert.ok(talks?.rows.some((r) => r.translator === "Максим Грек"));
        assert.ok(talks?.rows.some((r) => r.translator === "Андрей Курбский"));
        const { db, datasetRevision } = rules();
        const units = db
            .prepare(
                `SELECT ci.content_unit unit,min(ci.item_id) id,count(*) n
            FROM content_items ci LEFT JOIN groups g USING(group_id) LEFT JOIN canons c USING(canon_id)
            LEFT JOIN memories m ON m.memory_id=coalesce(g.memory_id,c.memory_id)
            WHERE ${chantHistorySql(db)} GROUP BY ci.content_unit`,
            )
            .all() as { unit: string; id: number; n: number }[];
        assert.equal(units.length, 10, "Проверить покрытие видов песнопений");
        for (const { id, unit } of units) {
            const h = chantHistory(id, datasetRevision);
            assert.ok(h && h.chant.unit === unit, unit);
            assert.equal(chantHistory(id, "stale"), null);
            assert.ok(
                h.source ||
                    h.authors.length ||
                    h.chant.label ||
                    h.chant.model ||
                    h.series.length > 1 ||
                    h.repeats.length ||
                    h.translations.length,
                unit,
            );
        }
        const ids = db.prepare("SELECT canon_id FROM canons").pluck().all() as string[];
        let canons = 0,
            disputed = 0;
        for (let i = 0; i < ids.length; i += 100) {
            const flags = canonHistoryFlags(ids.slice(i, i + 100));
            canons += flags.size;
            for (const [id, count] of flags) {
                if (count < 2) continue;
                disputed++;
                const h = canonHistory(id);
                assert.equal(new Set(h?.authors.map((a) => a.person).filter(Boolean)).size, count, id);
            }
        }
        assert.ok(canonHistory("oktoih-t1-krestovoskresny-utrenya")?.authors.length);
        console.log({ books: available, months, units, canons, disputed });
    } finally {
        await client.close();
    }
}

verify().catch((error) => {
    console.error(error);
    process.exitCode = 1;
});
