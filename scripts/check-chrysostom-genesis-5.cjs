// Run from typikon-web. Offline check only. --bundle emits one text for the existing card.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const project = require("node:module").createRequire(path.resolve("package.json"));
project("tsx/cjs");
const { buildSearchFields } = project("./src/lib/search.ts");
const { footnoteHref } = project("./src/lib/bible/footnoteRef.ts");
const rows = JSON.parse(fs.readFileSync("data/library/chrysostom-genesis-5.json", "utf8"));
assert.equal(rows.length, 1);
const [{number, id, book, text}] = rows;
assert.equal(id, "6a830695bf9411b8a617d1d0");
assert.equal(book, "besedy-na-bytie");
assert.equal(number, 5);
const {sha256, ...doc} = text;
assert.equal(doc.alias, book + "-5");
assert.equal(doc.name, "Беседа 5 — О собрании вод и явлении суши");
assert.equal(crypto.createHash("sha256").update(doc.content).digest("hex"), sha256);
assert.equal(doc.footnotes.length, 33);
assert.deepEqual(doc.content.match(/\{[^}]*\}/g), doc.footnotes.map((_, i) => "{" + (i+1) + "}"));
assert.deepEqual(doc.content.match(/^[IV]+$/gm), ["I","II","III","IV","V","VI"]);
let section = 0;
const plain = doc.content.replace(/\{\d+\}/g, "");
for (const p of doc.content.split("\n\n").slice(2)) {
    if (/^[IV]+$/.test(p)) continue;
    section++;
    const ref = p.match(/\{(\d+)\}$/);
    if (ref) {
        const note = doc.footnotes[Number(ref[1])-1];
        assert(note.startsWith("§ " + section + ". "));
        assert(!footnoteHref(note));
    }
}
assert.equal(section, 39);
assert(!/[{}\uE000-\uF8FF\uFFFD]/.test(plain));
for (const s of ["ᲂу҆плоди́вше","предпосла́вше бꙋ́демъ","рети́тисѧ небесѝ","ѡ҆ человѣ́честѣй зїѧ́ти похвалѣ̀","ка́кѡ и҆́же ко́ни гонѧ́щїи","А҆ми́нь."]) assert(plain.includes(s),s);
const dir = "../typikon-rules/spec/chrysostom-genesis/05/";
if (fs.existsSync(dir)) {
    assert.equal(plain, fs.readFileSync(dir+"synodal.txt","utf8").trim());
    const md=fs.readFileSync(dir+"synodal.md","utf8");
    for (const note of doc.footnotes) {
        const [,n,body]=note.match(/^§ (\d+)\. (.+)$/);
        assert(md.includes("[^"+n+"]: "+body+" [Сверка § "+n+"]"));
    }
}
const volume = JSON.parse(fs.readFileSync("data/library/chrysostom-genesis-1-32.json","utf8"));
assert.equal(volume.bookId,"69ef24e59a92a456ed64117b");
assert.equal(volume.chapters.length,32);
assert.equal(new Set(volume.chapters.map(r=>r.id)).size,32);
assert.deepEqual(volume.chapters[4],{...rows[0],state:"prepared"});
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
    console.log(JSON.stringify([{id,...doc,aliases:[doc.alias],readiness:"ready",textingPriority:null,
        public:true,csSource:true,importedFrom:{source:"Рила 4/2 по М. Спасовой, 2021",parallel:"Зограф 19 и PG 53, стб. 48–54",contentSha256:sha256},...search}]));
} else console.log({id,section,notes:doc.footnotes.length,sha256});
