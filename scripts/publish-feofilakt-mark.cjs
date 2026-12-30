// Run from typikon-web. bundle emits the checked payload for stdin on the production host.
const fs=require('node:fs'), assert=require('node:assert/strict');
const {MongoClient,ObjectId}=require(process.cwd()+'/node_modules/mongodb');
const hash=s=>require('node:crypto').createHash('sha256').update(s).digest('hex');
const alias='tolkovoe-evangelie-ot-marka';
const bookId=new ObjectId('6a830695bf9411b8a617d162');
const series=[[7,0,1],[8,2,3],[9,4,5],[10,6],[12,7,8],[15,9],[16,10],[17,11],[19,12],[22,13],[24,14],[25,15],[26,16]];
const feast='august-29', word=new ObjectId('668d9437b367e82a14233781');
function prepare(){
 const project=require('node:module').createRequire(process.cwd()+'/package.json');
 project('tsx/cjs');
 const {buildSearchFields}=project(process.cwd()+'/src/lib/search.ts');
 const {readingParts}=project(process.cwd()+'/src/lib/readingParts.ts');
 const rows=JSON.parse(fs.readFileSync('data/library/feofilakt-mark.json'));
 assert.deepEqual(series.flatMap(([, ...chapters])=>chapters),Array.from({length:17},(_,i)=>i));
 assert.equal(rows.length,17);
 return rows.map(({number:i,book,text:t},k)=>{
  assert.equal(book,alias);assert.equal(i,k);assert.equal(hash(t.content),t.sha256);
  const {sha256,link,...doc}=t;
  assert.equal(doc.alias,alias+(i?'-glava-'+i:'-predislovie'));
  if(i===6){
   const cuts=['Евангеліе.\n\nИ услышавъ царь Иродъ','Евангеліе.\n\nИ приключьшуся дни','Евангеліе И събрашася апостоли'];
   cuts.forEach((start,j)=>{
    assert.equal(doc.content.split(start).length,2);
    doc.content=doc.content.replace(start,'[Статия '+(j+2)+']'+start);
   });
   const parts=readingParts(doc.content);
   assert.equal(parts.length,4);assert.equal(hash(parts.join('')),sha256);
   assert(parts[1].includes('Иродіа')&&parts[2].includes('Усѣкнуша'));
   doc.description+=' Статии 2 и 3 выделены для Усекновения главы Иоанна Предтечи.';
  }
  return {...doc,link:link.slice(0,3),aliases:[doc.alias],readiness:'correcting',textingPriority:null,
   public:true,csSource:true,importedFrom:{source:'РГБ, ф. 304.I, № 108',parallel:'РГБ, ф. 98, № 9',sourceSha256:sha256,contentSha256:hash(doc.content)},
   ...buildSearchFields({...doc,author:'Феофилакт Болгарский'})};
 });
}
async function run(mode,docs,env='.env.production'){
 assert(['check','apply','verify'].includes(mode));
 const uri=fs.readFileSync(env,'utf8').match(/^MONGODB_URI\s*=\s*(.*)$/m)[1].trim().replace(/^["']|["']$/g,'');
 const client=new MongoClient(uri,{serverSelectionTimeoutMS:8000});
 const db=client.db('typikon'),texts=db.collection('texts'),days=db.collection('days');
 const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 async function inspect(){
  const todo=[];
  const set=(c,q,v)=>todo.push(async()=>assert.equal((await c.updateOne(q,{$set:{...v,updatedAt:new Date()}})).matchedCount,1));
  const b=await db.collection('books').findOne({_id:bookId,alias});
  const names=docs.map(d=>d.alias);
  const rows=await texts.find({$or:[{bookId},{alias:{$in:names}},{aliases:{$in:names}}]}).sort({bookIndex:1}).toArray();
  assert.equal(rows.length,17);assert.deepEqual(rows.map(x=>x._id),b.texts);
  rows.forEach((r,i)=>{
   assert.equal(r.bookIndex,i);assert(bookId.equals(r.bookId));assert.equal(r.type,'Interpretation');
   const d=docs[i];
   if(Object.keys(d).every(k=>same(r[k],d[k])))return;
   assert(r.content==='' && !r.alias && !r.aliases?.length && !r.footnotes.length && r.readiness==='presence');
   assert.equal(r.name,i?'Глава '+i:'Предисловие');
   const former={name:r.name,description:r.description,link:r.link,textingPriority:r.textingPriority};
   set(texts,{_id:r._id,bookId,content:'',alias:null,bookIndex:i,readiness:'presence',...former},{...d,markPrevious:former});
  });
  const reading=(i,statia)=>({textId:b.texts[i],cite:'',description:statia?(statia===2?'Мк. 6, 14–20':'Мк. 6, 21–29'):i?'Глава '+i:'Предисловие',paschal:false,...(statia?{statia}:{readingSeries:'mark'})});
  const f=await days.findOne({alias:feast});
  const homily=await texts.findOne({_id:word,alias:'torzestvennik-29-08-ioann-ioann'});
  assert(homily.content.startsWith('Я́коже се муж'));
  const old={items:[{cite:'',textId:word,paschal:false}]};
  const fixed={kathisma1:{items:[reading(6,2)]},kathisma2:{items:[reading(6,3)]},polyeleos:old};
  if(!Object.keys(fixed).every(k=>same(f[k],fixed[k]))){
   assert(same(f.kathisma1,old)&&f.kathisma2===null&&f.polyeleos===null);
   set(days,{_id:f._id,kathisma1:old,kathisma2:null,polyeleos:null},fixed);
  }
  for(const [date,...nums] of series){
   const iso='2026-09-'+String(date).padStart(2,'0'),key='seasonal-matins-'+iso;
   const matches=await days.find({alias:key}).toArray();
   assert.equal(matches.length,1,key);
   const x=matches[0],kathisma1={items:nums.map(n=>reading(n))};
   assert.equal(x.readingDate,iso);assert.equal(x.readingCycle,'2026/27');
   if(same(kathisma1,x.kathisma1))continue;
   assert.equal(x.kathisma1,undefined,key);
   set(days,{_id:x._id,alias:key,kathisma1:{$exists:false}},{kathisma1});
  }
  return todo;
 }
 try{
  const todo=await inspect();console.log(mode,{pending:todo.length,chapters:docs.length-1,matins:series.length,feast});
  if(mode==='verify')assert.equal(todo.length,0);
  if(mode==='apply'){for(const op of todo)await op();assert.equal((await inspect()).length,0);console.log('Verified');}
 }finally{await client.close()}
}
if(require.main===module){
 const docs=prepare(),mode=process.argv[2]||'offline';
 if(mode==='bundle'){
  const payload=require('node:zlib').gzipSync(JSON.stringify(docs)).toString('base64');
  console.log(fs.readFileSync(__filename,'utf8').split('if(require.main===module)')[0]+
   'run(process.argv[2],JSON.parse(require("node:zlib").gunzipSync(Buffer.from("'+payload+'","base64")).toString())).catch(e=>{console.error(e.name,e.message.slice(0,160));process.exitCode=1})');
 }else if(mode==='offline')console.log(docs.length,series.length);
 else run(mode,docs,process.argv[3]).catch(e=>{console.error(e.name,e.message.slice(0,160),e.stack.split('\n').filter(l=>l.includes(' at ')).slice(0,2));process.exitCode=1});
}
