// From typikon-web: node scripts/publish-feodor-tiron.cjs offline|check|apply|verify [.env.development]
// A single new text, its membership in the existing book and the second kathisma only.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { createHash } = require('node:crypto');
const root = process.cwd();
const project = require('node:module').createRequire(root + '/package.json');
const { MongoClient, ObjectId, BSON } = project('mongodb');
const [, , mode = 'check', env = '.env.development'] = process.argv;
const hash = data => createHash('sha256').update(data).digest('hex');
const eq = (a,b) => BSON.EJSON.stringify(a) === BSON.EJSON.stringify(b);
const alias = 'torzhestvennik-egorov-feodor-tiron';
const bookId = new ObjectId('67bdad4c6d0a6a67d91e0154');
const id = new ObjectId(hash('typikon:' + alias).slice(0,24));
const dayId = new ObjectId('661edf8f8f74dae6ceca1b8b');
const nektary = new ObjectId('67b2351959e97267fa52fe0a');
const item = { textId:id, cite:'После седальнов второй кафизмы, перед псалмом 50', paschal:true };
const slot = {items:[item]};
function document() {
    const raw = fs.readFileSync(root + '/data/library/feodor-tiron.json');
    assert.equal(hash(raw),'fc3d736f9f9d9452bd19fa6e159bdfdb1b87528795fb73dce6d42353c0fe38c3','Review payload changes before importing');
    const {sha256, ...p} = JSON.parse(raw);
    assert.equal(p.alias,alias);
    assert.equal(hash(p.content),sha256);
    assert(p.content.startsWith('{k|Стра́сти') && p.content.endsWith('Ами́нь.'));
    assert(!/[⟨⟩]/.test(p.content));
    assert.deepEqual([...p.content.matchAll(/\{(\d+)\}/g)].map(m=>Number(m[1])),[1,2,3,4,5,6,7,8,9]);
    assert(p.footnotes.length===9 && p.footnotes.every(x=>x.trim()));
    const plain=p.content.replaceAll('́','');
    assert(plain.includes('раздрѣшивъ поясъ') && plain.includes('съзади связанѣ'));
    project('tsx/cjs');
    const {buildSearchFields}=project(root+'/src/lib/search.ts');
    return {...p,_id:id,bookId,bookIndex:12,aliases:[alias],type:'Teaching',csSource:true,
        public:true,readiness:'ready',textingPriority:null,author:'',translator:'',ruLink:[],
        importedFrom:{source:'РГБ, ф. 98, № 192',chapter:12,folios:'110 об.19–117 об.11',contentSha256:sha256},
        ...buildSearchFields(p)};
}
async function inspect(db,doc) {
    const books=db.collection('books'), texts=db.collection('texts'), days=db.collection('days');
    const book=await books.findOne({_id:bookId,alias:'torzhestvennik-triodnyy-postnyy'});
    const day=await days.findOne({_id:dayId,alias:'post-1-sb'});
    assert(book && day && day.song3?.items?.some(i=>nektary.equals(i.textId)),'Book, day or Nectarius changed');
    assert(await texts.findOne({_id:nektary,alias:'zlatoustnik-14'}),'Nectarius missing');
    const existing=await texts.find({$or:[{_id:id},{alias},{aliases:alias},{bookId,bookIndex:12},{bookId,name:doc.name}]}).toArray();
    assert(existing.length<=1,'Duplicate chapter or alias');
    if(existing.length) for(const [key,value] of Object.entries(doc))
        assert(eq(existing[0][key],value) || (key==='bookIndex' && existing[0].bookIndex===2016 && book.texts.some(x=>id.equals(x))), 'Existing field differs: '+key);
    const prev=await texts.findOne({bookId,alias:'torzestvennik-lention',bookIndex:10});
    const pos=book.texts.findIndex(x=>prev?._id.equals(x));
    assert(pos>=0 && new Set(book.texts.map(String)).size===book.texts.length,'Book order changed');
    const member=book.texts.some(x=>id.equals(x));
    assert(!member || existing.length,'Dangling member');
    assert(day.kathisma2===null || eq(day.kathisma2,slot),'Second kathisma occupied');
    return {book,day,pos,insert:!existing.length,attach:!member,assign:day.kathisma2===null};
}
async function run(){
    assert(['offline','check','apply','verify'].includes(mode));
    const doc=document();
    console.log(mode,alias,doc.content.split('\n\n').length,'paragraphs,',doc.footnotes.length,'notes');
    if(mode==='offline') return;
    const uri=fs.readFileSync(env,'utf8').match(/^MONGODB_URI\s*=\s*(.*)$/m)[1].trim().replace(/^["']|["']$/g,'');
    const client=new MongoClient(uri,{serverSelectionTimeoutMS:8000});
    try {
        const db=client.db('typikon');
        const {book,day,pos,insert,attach,assign}=await inspect(db,doc);
        console.log({insert,attach,assign,bookSize:book.texts.length,day:day.alias,field:'kathisma2'});
        if(mode==='check') return;
        if(mode==='verify') return assert(!insert && !attach && !assign,'Not fully imported');
        const now=new Date();
        if(insert) await db.collection('texts').insertOne({...doc,createdAt:now,updatedAt:now});
        if(attach) assert.equal((await db.collection('books').updateOne({_id:bookId,texts:book.texts},
            {$push:{texts:{$each:[id],$position:pos+1}},$set:{updatedAt:now}})).matchedCount,1);
        if(assign) assert.equal((await db.collection('days').updateOne({_id:dayId,alias:day.alias,kathisma2:{$type:10},song3:day.song3},
            {$set:{kathisma2:slot,updatedAt:now}})).matchedCount,1);
        const after=await inspect(db,doc);
        assert(!after.insert && !after.attach && !after.assign && eq(day.song3,after.day.song3));
    } finally {await client.close();}
}
run().catch(e=>{console.error(e.name,e.message);process.exitCode=1;});
