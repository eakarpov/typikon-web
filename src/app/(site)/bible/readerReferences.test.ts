import assert from "node:assert/strict";
import test from "node:test";
import type { ReferenceRequest } from "@znamenica/parallel-reader";
import { bibleReaderReferences } from "./[canonId]/[chapter]/readerReferences";
import { verseSelection } from "./[canonId]/[chapter]/verseSelection";

const item = (id: string, anchor: string): ReferenceRequest["items"][number] => {
    const cell = { text: "Текст", label: "1:99" };
    return { row: { id, label: anchor, anchor, cells: { "cs-eliz": cell } }, cell };
};

test("a Bible reference uses canonical numbers even when the displayed and printed numbers differ", () => {
    const refs = bibleReaderReferences({
        bookId: "pritchi", chapter: 24, editionIds: ["grc-lxx-pat", "cs-eliz"], base: "grc-lxx-pat",
    }, {
        bookId: "pritchi", sectionId: "24", columnId: "cs-eliz",
        items: [item("pritchi.30.5", "2"), item("pritchi.30.6", "3"), item("pritchi.31.9", "8")],
    });

    assert.equal(refs[0].label, "Прит 30:5–6 (по каноническому счёту)");
    assert.equal(refs[1].label, "Прит 31:9 (по каноническому счёту)");
    const first = new URL(refs[2].href!);
    const second = new URL(refs[3].href!);
    assert.equal(first.pathname, "/bible/pritchi/24");
    assert.equal(first.searchParams.get("v"), "grc-lxx-pat,cs-eliz");
    assert.equal(first.searchParams.get("base"), "grc-lxx-pat");
    assert.deepEqual(verseSelection(first.search, first.hash), { first: 2, last: 3 });
    assert.deepEqual(verseSelection(second.search, second.hash), { first: 8, last: 8 });
});

test("adjacency on screen and in the canonical reference are evaluated separately", () => {
    const refs = bibleReaderReferences({
        bookId: "1-ezdry", chapter: 1, editionIds: ["cs-eliz", "ka-mcxeta"], base: null,
    }, {
        bookId: "1-ezdry", sectionId: "1", columnId: "ka-mcxeta",
        items: [item("1-ezdry.1.2", "2"), item("1-ezdry.1.3", "4")],
    });

    assert.equal(refs[0].label, "1Езд 1:2–3 (по каноническому счёту)");
    const urls = refs.slice(1).map(({ href }) => new URL(href!));
    assert.deepEqual(urls.map((url) => url.hash), ["#v2", "#v4"]);
    assert.ok(urls.every((url) => !url.searchParams.has("base")));
});
