// Run from the portal root: node scripts/retire-reading-plans.cjs .env.development check|apply|verify
const fs = require('node:fs');
const {createHash} = require('node:crypto');
const assert = require('node:assert/strict');
const {MongoClient} = require(process.cwd()+'/node_modules/mongodb');
const [, , env = '.env.development', mode = 'check'] = process.argv;
assert(['check','apply','verify'].includes(mode));
const uri = fs.readFileSync(env,'utf8').match(/^MONGODB_URI\s*=\s*(.*)$/m)[1].trim().replace(/^["']|["']$/g,'');
const client = new MongoClient(uri);
const db = client.db('typikon'), books=db.collection('books'), texts=db.collection('texts');
const plans = [
    ['tolkovyy-apostol',326,304,'9c7df79b7ee628906ccd23eddb1b5c3d5b88a6bd9f638b4e4b15994ef177cede'],
    ['tolkovoe-evangelie-ot-luki',25,159,'0050d0f735f8181565b53819400c82e814318eec5c6d9c88ea3b537d3c47f75c']
];
const batch = 'retired-2026-08-17-reading-plan';
async function inspect([alias,count,size,digest],final) {
    const b = await books.findOne({alias});
    const rows = await texts.find({bookId:b._id}).toArray();
    const stubs = rows.filter(t => t.readiness==='presence' || t.retiredPlan?.batch===batch);
    const ids = new Set(stubs.map(t=>String(t._id)));
    assert.equal(ids.size,count);
    assert.equal(createHash('sha256').update([...ids].sort().join(',')).digest('hex'),digest);
    const kept = b.texts.filter(id=>!ids.has(String(id)));
    assert.equal(kept.length,size);
    const members = new Set(kept.map(String));
    const active = rows.filter(t=>members.has(String(t._id)));
    assert.equal(active.length,size);
    assert(active.every(t=>t.content?.trim() && t.public!==false && ['ready','texted'].includes(t.readiness)));
    const aliases = new Set(active.map(t=>t.alias));
    const series = (prefix,n)=>{
        for(let i=1;i<=n;i++) assert(aliases.has(prefix+String(i).padStart(3,'0')), prefix+i);
    };
    if (size===304) {
        series(alias+'-sobornye-',108);
        series(alias+'-pavlovy-',137);
        assert.equal(active.filter(t=>t.alias?.includes('-predislovie-')).length,22);
        assert(aliases.has(alias+'-iakov-zachalo-50'));
    } else series(alias+'-',159);
    for(const t of stubs) {
        assert(t.content==='' && !t.alias && !t.footnotes?.length && !t.fileId && !t.start);
        assert.equal(t.createdAt.toISOString().slice(0,10),'2026-08-17');
        if(final || t.retiredPlan) assert(t.retiredPlan?.batch===batch && t.public===false && !t.readiness && t.textingPriority==null);
    }
    if(final) assert.equal(b.texts.length,size);
    return {b,stubs,kept,ids};
}
async function run(){
    const before=[];
    for(const p of plans) before.push(await inspect(p,mode==='verify'));
    const retired=new Set(before.flatMap(x=>[...x.ids]));
    for(const col of ['days','weeks','dates','months']) {
        for await(const d of db.collection(col).find({})) {
            assert(!(JSON.stringify(d).match(/[0-9a-f]{24}/g)||[]).some(id=>retired.has(id)),col+' reference '+d._id);
        }
    }
    for(const {b,stubs,kept} of before) {
        const pending=stubs.filter(t=>!t.retiredPlan);
        console.log(b.alias,{pending:pending.length,contents:kept.length,removedFromIndex:b.texts.length-kept.length});
        if(mode!=='apply') continue;
        // Keep the original documents, scan links, priorities and positions for restoration.
        if(pending.length){
            const result=await texts.bulkWrite(pending.map(t=>({updateOne:{
                filter:{_id:t._id,bookId:b._id,content:'',readiness:'presence',alias:{$exists:false},
                    retiredPlan:{$exists:false},updatedAt:{$exists:false},textingPriority:t.textingPriority},
                update:{$set:{public:false,retiredPlan:{batch,readiness:t.readiness,textingPriority:t.textingPriority,
                    position:b.texts.findIndex(id=>id.equals(t._id)),date:new Date()}},
                    $unset:{readiness:'',textingPriority:''}}
            }})));
            assert.equal(result.modifiedCount,pending.length);
        }
        if(b.texts.length!==kept.length){
            const result=await books.updateOne({_id:b._id,texts:b.texts},{$set:{texts:kept,updatedAt:new Date()}});
            assert.equal(result.modifiedCount,1);
        }
    }
    if(mode!=='check') for(const p of plans) await inspect(p,true);
    console.log(mode,'OK');
}
run().catch(e=>{console.error(e.message);process.exitCode=1}).finally(()=>client.close());
