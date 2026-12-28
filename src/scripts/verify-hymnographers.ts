// Read-only acceptance check against the candidate's actual MongoDB and RULES_DB.
import assert from "node:assert/strict";
import clientPromise from "@/lib/mongodb";
import { hymnographers, isUncertain } from "@/lib/hymnographers";
import { profiles } from "@/lib/hymnographerProfiles";
import { localLinks } from "@/lib/hymnographerLinks";
import { canonHistory, chantHistory } from "@/lib/hymnHistory";
import { rules } from "@/lib/reader/native";

async function verify() {
    const client = await clientPromise;
    try {
        const db = client.db("typikon");
        const people = hymnographers();
        const { datasetRevision } = rules();
        const disputed = new Set<string>();
        let direct = 0,
            indirect = 0,
            saints = 0,
            lives = 0;
        for (const [id, profile] of Object.entries(profiles)) {
            assert.ok(profile && people.some((p) => p.id === id) && !isUncertain(id), id);
            const { saint, reading } = await localLinks(db, profile.saint, profile.prologue);
            assert.equal(saint, profile.saint, id);
            assert.equal(reading, profile.prologue, id);
            if (saint) saints++;
            if (reading) lives++;
        }
        for (const p of people) {
            for (const w of [...p.works, ...p.disputed]) {
                const history = w.canon ? canonHistory(w.canon) : chantHistory(w.item!, datasetRevision);
                assert.ok(
                    history?.authors.some((a) => a.person === p.id && w.methods.includes(a.method)),
                    p.id + " " + w.key,
                );
                if (w.otherNames.length) disputed.add(w.key);
                else if (w.methods.includes("nadpisanie")) direct++;
                else indirect++;
            }
        }
        console.log({ people: people.length, saints, lives, direct, indirect, disputed: disputed.size });
    } finally {
        await client.close();
    }
}
verify().catch((error) => {
    console.error(error);
    process.exitCode = 1;
});
