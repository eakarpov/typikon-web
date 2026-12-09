import { test } from "node:test";
import assert from "node:assert/strict";
import { BIBLE_CANON } from "@/utils/bibleCanon";
import { chineseNtMarkers, matchingMarkerParts, printedMarkerHref } from "./chineseNtMarkers";

const range = (verseFrom: number, verseTo: number) => ({
    chapterFrom: 21, chapterTo: 21, verseFrom, verseTo,
});

test("Matthew 83 preserves the two printed markers and links each to its own variant", () => {
    const [first, second] = chineseNtMarkers("matfeya").filter(mark => mark.number === 83);
    assert.deepEqual([first, second].map(mark => [mark.chapter, mark.verse, mark.occurrence]), [[21, 1, 1], [21, 12, 2]]);
    assert.deepEqual(matchingMarkerParts(first, [range(1, 11), range(15, 17)]), [0]);
    assert.deepEqual(matchingMarkerParts(second, [range(1, 11), range(15, 17)]), []);
    assert.deepEqual(matchingMarkerParts(second, [range(12, 14), range(17, 20)]), [0]);
    assert.match(printedMarkerHref(second), /base=zh-1910#v12$/);
});

test("the imported layer has 707 markers without assuming a printed Revelation", () => {
    assert.equal(BIBLE_CANON.flatMap(book => chineseNtMarkers(book.id)).length, 707);
    assert.deepEqual(chineseNtMarkers("otkrovenie"), []);
    assert.deepEqual(chineseNtMarkers("ioanna").filter(mark => mark.chapter === 1).map(mark => mark.verse), [1, 18, 29, 35, 43]);
});
