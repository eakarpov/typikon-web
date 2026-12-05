import assert from "node:assert/strict";
import { test } from "node:test";
import { parseOrdoScripture, scriptureText } from "./ordoScripture";

test("Ordo scripture joins exact canonical ranges in the recorded order", async () => {
    const refs = parseOrdoScripture("bible:ioanna.19.6-7,19.13,ioanna.20.2");
    assert.ok(refs);
    const chapter = async (ref: typeof refs[number]) =>
        [2, 6, 7, 8, 13, 14].map(canonVerse => ({ canonVerse, content: `${ref.chapter}.${canonVerse}` }));
    assert.equal(await scriptureText(refs, chapter), "19.6\n19.7 … 19.13 … 20.2");
    assert.equal(await scriptureText(refs, async () => [{ canonVerse: 6, content: "partial" }]), null);
    assert.equal(parseOrdoScripture("bible:ioanna.1.3-2"), null);
});
