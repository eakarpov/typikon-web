// Run from typikon-web. Offline check only. --bundle emits one text for the existing card.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const project = require("node:module").createRequire(path.resolve("package.json"));
project("tsx/cjs");
const { buildSearchFields } = project("./src/lib/search.ts");
const { footnoteHref } = project("./src/lib/bible/footnoteRef.ts");
const rows = JSON.parse(fs.readFileSync("data/library/chrysostom-genesis-2.json", "utf8"));
assert.equal(rows.length, 1);
const [{number, id, book, text}] = rows;
assert.equal(id, "6a830695bf9411b8a617d1cd");
assert.equal(book, "besedy-na-bytie");
assert.equal(number, 2);
const {sha256, ...doc} = text;
assert.equal(doc.alias, book + "-2");
assert.equal(doc.name, "Беседа 2 — На начало творения");
assert.equal(crypto.createHash("sha256").update(doc.content).digest("hex"), sha256);
assert.equal(doc.footnotes.length, 38);
assert.deepEqual(doc.content.match(/\{[^}]*\}/g), doc.footnotes.map((_, i) => "{" + (i+1) + "}"));
assert.deepEqual(doc.content.match(/^[IV]+$/gm), ["I","II","III","IV","V"]);

const plain = doc.content.replace(/\{\d+\}/g, "");
for (const [i,note] of doc.footnotes.entries()) {
    assert(note.startsWith("§ " + (i+1) + ". "));
    assert(!footnoteHref(note));
}
assert(!/[{}\uE000-\uF8FF\uFFFD]/.test(plain));
for (const s of ["сластопита́нїю","ᲂу҆чреди́сѧ А҆враа́мꙋ","веществꙋ̀ предбы́ти","зи́дь","а҆рти́рїи","храко́тинꙋ","мо́кроты","всѧ́кїй ми́ръ","ма́лое нѣ́кое дꙋнове́нїе и҆скꙋше́нїѧ припаде́тъ","мно́гїѧ наслади́мсѧ вы́шнїѧ по́мощи","А҆ми́нь."]) assert(plain.includes(s),s);
const dir = "../typikon-rules/spec/chrysostom-genesis/02/";
if (fs.existsSync(dir)) {
    assert.equal(plain, fs.readFileSync(dir+"synodal.txt","utf8").trim());
    const md=fs.readFileSync(dir+"synodal.md","utf8");
    for (const note of doc.footnotes) {
        const [,n,body]=note.match(/^§ (\d+)\. (.+)$/);
        assert(md.includes("[^"+n+"]: "+body+" [Сверка](index.html#s"+n+")"));
    }
}
const volume = JSON.parse(fs.readFileSync("data/library/chrysostom-genesis-1-32.json","utf8"));
assert.equal(volume.bookId,"69ef24e59a92a456ed64117b");
assert.equal(volume.chapters.length,32);
assert.equal(new Set(volume.chapters.map(r=>r.id)).size,32);
assert.deepEqual(volume.chapters[1],{...rows[0],state:"prepared"});
for (const [k,r] of volume.chapters.entries()) {
    assert.equal(r.number,k+1);
    assert.equal(r.book,book);
    assert(Array.isArray(r.text.ruLink));
    if (r.state==="empty") {
        assert.equal(r.text.content,"");
        assert.deepEqual(r.text.footnotes,[]);
    } else {
        assert(r.text.content);
        assert.equal(r.text.sha256,crypto.createHash("sha256").update(r.text.content).digest("hex"));
    }
}
const search = buildSearchFields({...doc,author:"Иоанн Златоуст"});
assert(search.searchContent.length > 10000);
if (process.argv.includes("--bundle")) {
    console.log(JSON.stringify([{id,...doc,
        importedFrom:{source:"Зограф 19 по М. Спасовой, 2020",parallel:"Рила 4/2 по М. Спасовой, 2020 и 2024, и PG 53, стб. 26–32",contentSha256:sha256},...search}]));
} else console.log({id,notes:doc.footnotes.length,sha256});
