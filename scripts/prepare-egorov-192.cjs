// Run from typikon-web. Offline only. No database or calendar writes.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {createHash} = require('node:crypto');
const project = require('node:module').createRequire(process.cwd()+'/package.json');
const {ObjectId,BSON} = project('mongodb');
project('tsx/cjs');
const {buildSearchFields} = project(process.cwd()+'/src/lib/search.ts');
const read = name => JSON.parse(fs.readFileSync('data/library/'+name+'.json','utf8'));
const hash = data => createHash('sha256').update(data).digest('hex');
const rows = read('egorov-192');
const issues = [], drafts = [], ids = new Set();
const seq = n => Array.from({length:n},(_,i)=>i+1);
assert.deepEqual(rows.map(d=>d.number),[...seq(53),...seq(47).map(i=>88+i)]);
assert.equal(rows.reduce((a,d)=>a+d.rows,0),36477);
let notes=0;
for (const d of rows) {
  const {sha256,...p}=d.text;
  const n=d.number, lent=n<=53;
  const bookId=new ObjectId(lent?'67bdad4c6d0a6a67d91e0154':'64ab000c3b382e95ab11b46d');
  assert.equal(d.book,lent?'torzhestvennik-triodnyy-postnyy':'torzhestvennik-mineynyy');
  assert.equal(d.part,lent?'Постная часть':'Минейная часть');
  assert.equal(hash(p.content),sha256);
  assert(p.name.trim() && p.content.trim() && !/[¬⟨⟩�✝]/.test(p.content));
  assert.deepEqual([...p.content.matchAll(/\{(\d+)\}/g)].map(m=>Number(m[1])),seq(p.footnotes.length));
  assert.equal(p.footnotes.length,d.sources.length);
  notes+=p.footnotes.length;
  d.sources.forEach((s,i)=>{
    assert(p.footnotes[i].trim());
    if(s.issue){issues.push(s.issue); assert(p.footnotes[i].includes('№ '+s.issue+'.'));}
  });
  const _id=new ObjectId(hash('typikon:'+p.alias).slice(0,24));
  ids.add(String(_id));
  assert.equal(d.existing,n===16);
  if(d.existing){
    assert.deepEqual(d.text,read('feodor-tiron'));
    continue;
  }
  assert.equal(p.alias,'torzhestvennik-egorov-'+String(n).padStart(3,'0'));
  const doc={...p,_id,bookId,bookIndex:10000+n,aliases:[p.alias],type:'Teaching',csSource:true,
    public:false,readiness:'correcting',textingPriority:null,author:'',translator:'',ruLink:[],
    importedFrom:{source:'РГБ, ф. 98, № 192',inventoryNumber:n,folios:d.folios,contentSha256:sha256,sources:d.sources},
    ...buildSearchFields(p)};
  const raw=BSON.serialize(doc);
  assert(raw.length<16*1024*1024);
  assert.equal(BSON.deserialize(raw).content,p.content);
  drafts.push(doc);
}
assert.equal(ids.size,100);
assert.equal(drafts.length,99);
assert.equal(notes,123);
assert.deepEqual(issues.sort((a,b)=>a-b),seq(100));
if(process.argv.length>2){
  assert(process.argv.length===4 && process.argv[2]==='--out');
  fs.writeFileSync(process.argv[3],BSON.EJSON.stringify(drafts),{flag:'wx'});
}
console.log({texts:rows.length,notes,issues:issues.length,existing:1,drafts:drafts.length});
