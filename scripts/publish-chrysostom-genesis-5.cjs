// From typikon-web: node scripts/publish-chrysostom-genesis-5.cjs bundle | node - check
// The generated program accepts check, apply or verify. Its only write fills card 5.
async function publish(mode, payload) {
    const assert = require("node:assert/strict");
    const { MongoClient, ObjectId } = require(process.cwd()+"/node_modules/mongodb");
    const fs = require("node:fs");
    assert(["check","apply","verify"].includes(mode));
    assert.equal(payload.length,1);
    const {id,...doc}=payload[0];
    assert.equal(id,"6a830695bf9411b8a617d1d0");
    assert.equal(doc.alias,"besedy-na-bytie-5");
    assert.equal(doc.footnotes.length,33);
    assert.equal(require("node:crypto").createHash("sha256").update(doc.content).digest("hex"),doc.importedFrom.contentSha256);
    const uri=fs.readFileSync(".env.production","utf8").match(/^MONGODB_URI\s*=\s*(.*)$/m)[1].trim().replace(/^["']|["']$/g,"");
    const client=new MongoClient(uri,{serverSelectionTimeoutMS:8000});
    const db=client.db("typikon"), texts=db.collection("texts");
    const bookId=new ObjectId("69ef24e59a92a456ed64117b");
    const target={_id:new ObjectId(id),bookId,bookIndex:5,type:"Teaching",author:"Иоанн Златоуст",name:doc.name};
    async function inspect() {
        const b=await db.collection("books").findOne({_id:bookId,alias:"besedy-na-bytie"});
        assert.equal(b.texts.length,67);
        assert.equal(String(b.texts[4]),id);
        assert.equal(await texts.countDocuments({_id:{$ne:target._id},$or:[{alias:doc.alias},{aliases:doc.alias},{bookId,bookIndex:5}]}),0);
        const t=await texts.findOne(target);
        assert(t);
        if(Object.entries(doc).every(([k,v])=>JSON.stringify(t[k])===JSON.stringify(v))) return null;
        assert.equal(t.readiness,"presence");
        assert.equal(t.content,"");
        assert(!t.alias && !t.aliases?.length && !t.footnotes.length && !t.genesis5Previous);
        assert.deepEqual(t.ruLink,doc.ruLink);
        assert.deepEqual(t.link,["https://lib-fond.ru/lib-rgb/mk-rgb/svyatitel-ioann-zlatoust-besedy-na-bytie-ch-1/"]);
        return t;
    }
    try {
        const prev=await inspect();
        if (prev && mode==="apply") {
            const previous=Object.fromEntries(Object.keys(doc).filter(k=>k in prev).map(k=>[k,prev[k]]));
            const guard={...target,genesis5Previous:{$exists:false}};
            for (const k of [...Object.keys(doc),"updatedAt"]) guard[k]=k in prev?prev[k]:{$exists:false};
            const result=await texts.updateOne(guard,{$set:{...doc,genesis5Previous:previous,updatedAt:new Date()}});
            assert.equal(result.modifiedCount,1);
        }
        if(mode!=="check")assert.equal(await inspect(),null);
        console.log({mode,id,alias:doc.alias,wasEmpty:!!prev,notes:doc.footnotes.length,sha256:doc.importedFrom.contentSha256});
    } finally {await client.close();}
}
if(process.argv[2]!=="bundle")throw Error("Expected bundle");
const json=require("node:child_process").execFileSync(process.execPath,["scripts/check-chrysostom-genesis-5.cjs","--bundle"]);
const data=require("node:zlib").gzipSync(json).toString("base64");
console.log(publish.toString()+'\npublish(process.argv[2],JSON.parse(require("node:zlib").gunzipSync(Buffer.from("'+data+'","base64")))).catch(e=>{console.error(e.name,e.code,e.stack?.split("\\n").find(x=>x.includes("at publish")||x.includes("at inspect")));process.exitCode=1})');
