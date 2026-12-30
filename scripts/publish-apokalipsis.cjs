// Run from typikon-web. bundle emits the checked payload for stdin on the production host.
const fs=require('node:fs'), assert=require('node:assert/strict');
const {MongoClient,ObjectId}=require(process.cwd()+'/node_modules/mongodb');
const hash=s=>require('node:crypto').createHash('sha256').update(s).digest('hex');
const alias='tolkovanie-na-apokalipsis';
const bookId=new ObjectId('6a830695bf9411b8a617d354');
function prepare(){
 const project=require('node:module').createRequire(process.cwd()+'/package.json');
 project('tsx/cjs');
 const {buildSearchFields}=project(process.cwd()+'/src/lib/search.ts');
 const rows=JSON.parse(fs.readFileSync('data/library/andrew-apokalipsis.json'));
 assert.equal(rows.length,22);
 assert.equal(rows.flatMap(r=>r.text.footnotes).length,25);
 return rows.map(({number:i,book,id,text:t},k)=>{
  assert.equal(book,alias);assert.equal(i,k+1);assert.equal(hash(t.content),t.sha256);
  const {sha256,...doc}=t;
  assert.equal(doc.alias,alias+'-glava-'+i);
  assert.equal(doc.name,'Глава '+i);
  assert.deepEqual(doc.content.match(/\{\d+\}/g)||[],doc.footnotes.map((_,j)=>'{'+(j+1)+'}'));
  assert(!/\[Статия \d+\]|^#|^>/m.test(doc.content));
  return {id,...doc,aliases:[doc.alias],readiness:'correcting',textingPriority:null,
   public:true,csSource:true,importedFrom:{source:'Киев, 1625',parallel:'РГБ, ф. 247, № 4 и ф. 7, № 12',contentSha256:sha256},
   ...buildSearchFields({...doc,author:'Андрей Кесарийский'})};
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
  assert.equal(rows.length,22);assert.deepEqual(rows.map(x=>x._id),b.texts);
  rows.forEach((r,i)=>{
   assert.equal(r.bookIndex,i+1);assert(bookId.equals(r.bookId));assert.equal(r.type,'Interpretation');
   const {id,...d}=docs[i];assert.equal(r._id.toString(),id);
   assert.equal(r.author,'Андрей Кесарийский');
   if(Object.keys(d).every(k=>same(r[k],d[k])))return;
   assert(r.content==='' && !r.alias && !r.aliases?.length && !r.footnotes.length && r.readiness==='presence');
   assert.equal(r.name,d.name);
   const former={name:r.name,description:r.description,link:r.link,ruLink:r.ruLink,textingPriority:r.textingPriority};
   set(texts,{_id:r._id,bookId,content:'',alias:null,bookIndex:i+1,readiness:'presence',footnotes:[],...former},{...d,apokalipsisPrevious:former});
  });
  const sourceUrl='https://azbyka.ru/otechnik/Pravoslavnoe_Bogosluzhenie/tipikon/48';
  for(const key of ['may-08','september-26']){
   const may=key==='may-08';
   const found=await days.find({alias:key}).toArray();
   assert.equal(found.length,1,key);
   const day=found[0];
   const items=[];
   if(may)items.push({paschal:false,description:'Великое чтение на память Иоанна Богослова. В Недели мироносиц, о расслабленном, о самаряныне и о слепом читаются Деяния.',
    cite:sourceUrl+' — 8 мая, по благословении хлебов. При совпадении с Преполовением также Откровение.',
    continuousReading:{bookSlug:'otkrovenie',fromChapter:1,sourceUrl}});
   items.push({textId:b.texts[0],paschal:false,description:may?'К чтению Откровения. Предисловие и глава 1 для пояснения':'После благословения хлебов. Предисловие и глава 1 по выбору редакции',
    cite:may?'Пояснение к Откровению, отдельного чтения толкования Типикон не предписывает.':'Типикон, глава 48, 26 сентября. Книга для великого чтения не указана.'});
   const vigil={items};
   if(same(day.vigil,vigil))continue;
   assert.equal(day.vigil,null,key);
   set(days,{_id:day._id,alias:key,vigil:null},{vigil});
  }
  return todo;
 }
 try{
  const todo=await inspect();console.log(mode,{pending:todo.length,chapters:docs.length,vigils:2});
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
 }else if(mode==='offline')console.log(docs.length);
 else run(mode,docs,process.argv[3]).catch(e=>{console.error(e.name,e.message.slice(0,160),e.stack.split('\n').filter(l=>l.includes(' at ')).slice(0,2));process.exitCode=1});
}
