// typikon-web root: node scripts/publish-egorov-192.cjs offline|check|apply|verify [env]
// "bundle check|apply|verify" emits a self-contained stdin script for the production host.
const assert=require('node:assert/strict'), fs=require('node:fs'), crypto=require('node:crypto');
const {BSON,ObjectId,MongoClient}=require(process.cwd()+'/node_modules/mongodb');
const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
const cuts={
  27:['по прехожденїиⷯ, ати'],
  41:['дожьхлѣ, и прїими раи','иже ѿ пути млⷭ҇тыню г҃лахѡⷨ'],
  43:['приближисѧ миро','тече ꙗкр звана'],
  46:['тогда прїдоша оученицы тогда когда'],
  121:['ѡ д҃вочⷭ҇т҇аѧ и прпⷣбнаѧ','ѡ дв҃це, великыи ц҃рковныи']
};
const mapping={
  "cards": {
    "2": {
      "id": "6a830695bf9411b8a617d36b",
      "name": "Слово в Неделю о мытаре и фарисее, о смирении и гордыне"
    },
    "3": {
      "id": "6a830695bf9411b8a617d36c",
      "name": "Слово о блудном сыне"
    },
    "26": {
      "id": "6a830695bf9411b8a617d376",
      "name": "Житие и подвиги преподобной матери нашей Марии Египетской"
    },
    "31": {
      "id": "6a830695bf9411b8a617d377",
      "name": "Слово на воскрешение праведного Лазаря"
    },
    "36": {
      "id": "6a830695bf9411b8a617d378",
      "name": "Слово на Вход Господень во Иерусалим"
    },
    "46": {
      "id": "6a830695bf9411b8a617d37a",
      "name": "Слово о предательстве Иуды"
    },
    "49": {
      "id": "6a830695bf9411b8a617d37b",
      "name": "Слово на плач Пресвятой Богородицы у Креста"
    },
    "51": {
      "id": "6a830695bf9411b8a617d37d",
      "name": "Слово на Великую субботу (о сошествии Христа во ад)"
    }
  },
  "books": {
    "torzhestvennik-mineynyy": {
      "id": "64ab000c3b382e95ab11b46d",
      "members": [
        "64ab9dad055f7215ed9e2f92",
        "64b30e4b6c39fdf93af89d30",
        "64c2bd242294458ded9a5ebf",
        "64c2be882294458ded9a5ec0",
        "64c2c1f22294458ded9a5ec2",
        "64de84eba9caeb5a7ce22fe9",
        "64de9913a9caeb5a7ce22feb",
        "650ab6a7d2af06a9e8407813",
        "6511d504f9e1fc96d3921512",
        "651dd4fa38d412b583199630",
        "6526fca91d936f318a3dd6cc",
        "653123dae72b5dacd64ef347",
        "653d5c7804c6222586f5cd09",
        "65440d0e72949a78b5383142",
        "65440d1072949a78b5383143",
        "654bfa3215e6c896c3e35b49",
        "655a545aef823e31ee19f3d8",
        "655b229619aaf1a48ec41db9",
        "6563ae502979769d9cfa01d3",
        "6565e26a9f24c11b64d146dc",
        "656602119d1c76b98290b540",
        "65673b3542e38b3e8a1f0aa7",
        "65673b3742e38b3e8a1f0aa8",
        "658e993f79b286ae95884313",
        "658e996f79b286ae95884314",
        "6597007279b286ae9588432d",
        "65a3c48c84ef077a81b66c50",
        "65a3ca4584ef077a81b66c51",
        "65a5293bef484c5aeb08bff3",
        "65b11682883a704428572984",
        "667097811070124d0ef007df",
        "668d9437b367e82a14233781",
        "66e302793ddc39135dc1eb73",
        "66e86abd636165dbf2cd90ea",
        "66e9e346cca31dac40fe26cd",
        "66f06816fa17f4f6db6a6740",
        "67afa3869c89fea78ffe6672",
        "684b3fdab9f4785c3cd3a89c"
      ]
    },
    "torzhestvennik-triodnyy-postnyy": {
      "id": "67bdad4c6d0a6a67d91e0154",
      "members": [
        "67bdad7853981476ba869614",
        "67fc027d0ac0d1580d7e7360",
        "67fd70076ebb81e824a0528e",
        "67fe4ba5902a4d9a35848364",
        "67ffa6ed902a4d9a35848366",
        "68f3f3b30298f4bccdf51592",
        "2d68e746dd0abf477c20683b",
        "6a830695bf9411b8a617d36b",
        "6a830695bf9411b8a617d36c",
        "6a830695bf9411b8a617d36d",
        "6a830695bf9411b8a617d36e",
        "6a830695bf9411b8a617d36f",
        "6a830695bf9411b8a617d370",
        "6a830695bf9411b8a617d371",
        "6a830695bf9411b8a617d372",
        "6a830695bf9411b8a617d373",
        "6a830695bf9411b8a617d374",
        "6a830695bf9411b8a617d375",
        "6a830695bf9411b8a617d376",
        "6a830695bf9411b8a617d377",
        "6a830695bf9411b8a617d378",
        "6a830695bf9411b8a617d379",
        "6a830695bf9411b8a617d37a",
        "6a830695bf9411b8a617d37b",
        "6a830695bf9411b8a617d37c",
        "6a830695bf9411b8a617d37d",
        "6a830695bf9411b8a617d37e"
      ]
    }
  },
  "days": {
    "nedelja-o-mytarie-i-farisee": {
      "id": "661edec78f74dae6ceca1b7c",
      "fields": {
        "kathisma2": null
      }
    },
    "nedela-o-bludnom-syne": {
      "id": "661edde78f74dae6ceca1b79",
      "fields": {
        "kathisma2": null
      }
    },
    "nedelja-o-strasnom-sude": {
      "id": "661edee68f74dae6ceca1b7e",
      "fields": {
        "ipakoi": null
      }
    },
    "syrnaja-sreda": {
      "id": "661edf458f74dae6ceca1b80",
      "fields": {
        "kathisma2": null
      }
    },
    "post-3-nedelja": {
      "id": "661ee0938f74dae6ceca1ba0",
      "fields": {
        "vigil": null
      }
    },
    "post-5-sb": {
      "id": "661ee17b8f74dae6ceca1baf",
      "fields": {
        "kathisma1": null,
        "kathisma2": null
      }
    },
    "post-6-nedelja": {
      "id": "661ee2178f74dae6ceca1bba",
      "fields": {
        "vigil": null
      }
    },
    "strastnaja-vt": {
      "id": "661ee2868f74dae6ceca1bbe",
      "fields": {
        "h6": {
          "items": [
            {
              "cite": "",
              "textId": null,
              "pericopeId": "6a82f68c0488042fa04b8356",
              "paschal": false,
              "description": "Иез. 1:21–28"
            }
          ]
        },
        "h9": null
      }
    },
    "strastnaja-sr": {
      "id": "661ee2878f74dae6ceca1bbf",
      "fields": {
        "h6": {
          "items": [
            {
              "cite": "",
              "textId": null,
              "pericopeId": "6a82f68c0488042fa04b8359",
              "paschal": false,
              "description": "Иез. 2:3 – 3:3"
            }
          ]
        },
        "h9": null
      }
    },
    "strastnaja-ct": {
      "id": "661ee2878f74dae6ceca1bc0",
      "fields": {
        "song3": {
          "items": [
            {
              "cite": "",
              "textId": "67ffa6ed902a4d9a35848366",
              "paschal": true
            }
          ]
        }
      }
    },
    "strastnaja-sb": {
      "id": "661ee2888f74dae6ceca1bc2",
      "fields": {
        "song3": {
          "items": [
            {
              "cite": "",
              "textId": "67b23d2159e97267fa52fe70",
              "paschal": true
            }
          ]
        }
      }
    },
    "september-08": {
      "id": "66e89422636165dbf2cd90fe",
      "fields": {
        "kathisma1": null,
        "kathisma2": null,
        "polyeleos": null
      }
    },
    "september-14": {
      "id": "66f06965fa17f4f6db6a6742",
      "fields": {
        "vigil": null,
        "kathisma1": null,
        "kathisma2": null,
        "polyeleos": null
      }
    },
    "december-25": {
      "id": "6596821c79b286ae9588432a",
      "fields": {
        "song3": null
      }
    },
    "december-26": {
      "id": "6596893b79b286ae9588432c",
      "fields": {
        "kathisma1": null,
        "kathisma2": null
      }
    },
    "january-06": {
      "id": "65a2d0f784ef077a81b66c4d",
      "fields": {
        "vigil": null
      }
    },
    "february-02": {
      "id": "65cbb8fee9dc0d89992516e3",
      "fields": {
        "vigil": null,
        "polyeleos": null
      }
    }
  }
};
const slots=[
 ['nedelja-o-mytarie-i-farisee','kathisma2',2,'Торжественное слово по седальнах, после толкования Лк. 18'],
 ['nedela-o-bludnom-syne','kathisma2',3,'Торжественное слово по седальнах, после толкования Лк. 15'],
 ['nedelja-o-strasnom-sude','ipakoi',8,'После полиелея и ипакои'],
 ['syrnaja-sreda','kathisma2',11,'Слово Василия Великого по втором седальне'],
 ['post-3-nedelja','vigil',22,'После благословения хлебов. Выбрано слово Феодора Студита'],
 ['post-5-sb','kathisma1',27,'После первой группы икосов и кондаков',1],
 ['post-5-sb','kathisma2',27,'После второй группы икосов и кондаков',2],
 ['post-6-nedelja','vigil',35,'После благословения хлебов. Торжественное слово праздника'],
 ['strastnaja-vt','h6',41,'После Тетроевангелия',1],
 ['strastnaja-vt','h9',41,'После Тетроевангелия. Третья статия читается на трапезе',2],
 ['strastnaja-sr','h6',43,'После Тетроевангелия',1],
 ['strastnaja-sr','h9',43,'После Тетроевангелия. Третья статия читается на трапезе',2],
 ['strastnaja-ct','song3',46,'После седальна. Вторая статия читается на трапезе',1],
 ['strastnaja-sb','song3',51,'По третьей песни. Слово Епифания Кипрского'],
 ['september-08','kathisma1',92,'Чтение праздника'],
 ['september-08','kathisma2',91,'Слово Иоанна Дамаскина «Приидите вси языцы»'],
 ['september-08','polyeleos',93,'Слово Григория иеромонаха'],
 ['september-14','vigil',98,'После благословения хлебов. Слово о Честном Древе'],
 ['september-14','kathisma1',96,'Чтение праздника'],
 ['september-14','kathisma2',97,'Чтение праздника'],
 ['september-14','polyeleos',100,'Чтение праздника'],
 ['december-25','song3',113,'Чтение праздника по третьей песни'],
 ['december-26','kathisma1',121,'Похвала Богородице после седальна',1],
 ['december-26','kathisma2',121,'Продолжение похвалы',2],
 ['december-26','kathisma2',121,'Окончание похвалы до начала канонов',3],
 ['january-06','vigil',123,'Чтение праздника перед шестопсалмием'],
 ['february-02','vigil',132,'Чтение праздника перед шестопсалмием'],
 ['february-02','polyeleos',134,'После седальна по полиелее']
];
function prepare(){
 const project=require('node:module').createRequire(process.cwd()+'/package.json');
 project('tsx/cjs');
 const {buildSearchFields}=project(process.cwd()+'/src/lib/search.ts');
 const {readingParts}=project(process.cwd()+'/src/lib/readingParts.ts');
 const source=fs.readFileSync('data/library/egorov-192.json');
 assert.equal(hash(source),'edd1276fe459ff333c6e9c8e7ef5a5398944ce600d6fd740c22bf821786ed2bc','Review edition changes before applying');
 const docs=JSON.parse(source).map(d=>{
  const n=d.number,{sha256,...p}=d.text;
  assert.equal(sha256,hash(p.content));
  const index=2000+n;
  const _id=new ObjectId(mapping.cards[n]?.id||hash('typikon:'+p.alias).slice(0,24));
  const bookId=new ObjectId(mapping.books[d.book].id);
  if(n===16)return {_id,bookId,bookIndex:index,...p};
  p.name='Егоров № '+n+'. '+p.name;
  if(cuts[n]){
   cuts[n].forEach((start,i)=>{
    assert.equal(p.content.split(start).length,2,start);
    p.content=p.content.replace(start,'[Статия '+(i+2)+']'+start);
   });
   const parts=readingParts(p.content);
   assert.equal(parts.length,cuts[n].length+1);
   assert.equal(hash(parts.join('')),sha256);
   p.description+=' Деление на статии редакторское.';
  }
  return {...p,_id,bookId,bookIndex:index,aliases:[p.alias],type:'Teaching',csSource:true,
   public:true,readiness:'correcting',textingPriority:null,author:'',translator:'',ruLink:[],
   importedFrom:{source:'РГБ, ф. 98, № 192',inventoryNumber:n,folios:d.folios,contentSha256:hash(p.content),sourceSha256:sha256,sources:d.sources},
   ...buildSearchFields(p)};
 });
 assert.equal(new Set(docs.map(x=>String(x._id))).size,100);
 assert.equal(slots.length,28);
 const keys=Object.entries(mapping.days).flatMap(([day,x])=>Object.keys(x.fields).map(k=>day+'/'+k));
 assert.equal(keys.length,27);
 assert.deepEqual(new Set(slots.map(([day,key])=>day+'/'+key)),new Set(keys));
 for(const [day,key,n,,part] of slots){
  const doc=docs.find(d=>d.bookIndex===2000+n);
  assert(readingParts(doc.content)[(part||1)-1].trim(),day+'/'+key);
  assert.equal(!!part,!!cuts[n]);
  assert(BSON.serialize(doc).length<16*1024*1024);
 }
 for(const [n,markers] of Object.entries(cuts)){
  const meal=['41','43','46'].includes(n);
  const parts=slots.filter(row=>String(row[2])===n).map(row=>row[4]);
  assert.deepEqual(parts,Array.from({length:markers.length+(meal?0:1)},(_,i)=>i+1));
 }
 return docs;
}
async function publish(mode,docs,env='.env.production'){
 assert(['check','apply','verify'].includes(mode));
 const uri=fs.readFileSync(env,'utf8').match(/^MONGODB_URI\s*=\s*(.*)$/m)[1].trim().replace(/^["']|["']$/g,'');
 const client=new MongoClient(uri,{serverSelectionTimeoutMS:8000});
 const db=client.db('typikon'),texts=db.collection('texts'),books=db.collection('books'),days=db.collection('days');
 const eq=(x,y)=>JSON.stringify(x)===JSON.stringify(y);
 const now=new Date();
 async function inspect(){
  const todo=[];
  function change(c,q,v){
   todo.push(async()=>assert.equal((await c.updateOne(q,{$set:{...v,updatedAt:now}})).matchedCount,1));
  }
  const names=docs.map(d=>d.alias);
  const old=await texts.find({$or:[{_id:{$in:docs.map(d=>d._id)}},{alias:{$in:names}},{aliases:{$in:names}},
   {bookId:{$in:docs.map(d=>d.bookId)},bookIndex:{$gte:2001,$lte:2135}}]}).toArray();
  for(const x of old)assert(docs.some(d=>d._id.equals(x._id)),x.alias);
  for(const d of docs){
   const {_id,...fields}=d,n=d.bookIndex-2000;
   const x=old.find(x=>_id.equals(x._id)),card=mapping.cards[n];
   assert(!old.some(y=>!_id.equals(y._id)&&(y.alias===d.alias||y.aliases?.includes(d.alias))));
   if(n===16){
    for(const k of ['bookId','alias','name','content','footnotes'])assert(eq(x[k],d[k]),k);
    assert(x.public && [12,2016].includes(x.bookIndex));
    if(x.bookIndex===12)change(texts,{_id,bookIndex:12,content:x.content},{bookIndex:2016});
   }else if(card && x?.content===''){
    assert(x.name===card.name && x.readiness==='presence' && !x.alias && !x.aliases?.length && x.bookId.equals(d.bookId));
    fields.importedFrom={...d.importedFrom,plannedCard:Object.fromEntries(['name','author','description','adminInfo','link','readiness'].map(k=>[k,x[k]]))};
    change(texts,{_id,bookId:x.bookId,name:x.name,content:'',updatedAt:x.updatedAt??null,readiness:'presence',alias:null},
     {...fields,adminInfo:'РГБ, ф. 98, № 192. Первоначальная заявка сохранена в importedFrom.plannedCard.'});
   }else if(!x){
    assert(!card);todo.push(()=>texts.insertOne({...d,createdAt:now,updatedAt:now}));
   }else{
    for(const k of Object.keys(fields))if(k!=='importedFrom')assert(eq(x[k],d[k]),d.alias+' '+k);
    assert.equal(x.importedFrom.contentSha256,hash(d.content));
    if(card)assert.equal(x.importedFrom.plannedCard.name,card.name);
   }
  }
  for(const [alias,{id,members}] of Object.entries(mapping.books)){
   const _id=new ObjectId(id),x=await books.findOne({_id,alias});
   const list=docs.filter(d=>_id.equals(d.bookId)).map(d=>d._id);
   const target=members.filter(k=>!list.some(i=>i.equals(k))).map(k=>new ObjectId(k)).concat(list);
   assert.equal(new Set(target.map(String)).size,target.length);
   if(!eq(x.texts,target)){
    assert(eq(x.texts,members),alias);
    change(books,{_id,texts:x.texts},{texts:target});
   }
  }
  for(const [alias,{id,fields}] of Object.entries(mapping.days)){
   const _id=new ObjectId(id),x=await days.findOne({_id,alias});
   const query={_id,alias},update={};
   for(const [key,before] of Object.entries(fields)){
    const items=slots.filter(([day,k])=>day===alias&&k===key).map(([,,n,cite,statia])=>({
     textId:docs.find(d=>d.bookIndex===2000+n)._id,cite,paschal:n<89,...(statia?{statia}:{})}));
    const target={items:[...(key==='h6'?before.items.map(i=>({...i,pericopeId:new ObjectId(i.pericopeId)})):[]),...items]};
    if(eq(x[key],target))continue;
    assert(eq(x[key],before),alias+' '+key);
    query[key]=x[key];update[key]=target;
    if(before&&key==='song3'){
     assert(!x.egorovPrevious?.song3);
     query['egorovPrevious.song3']={$exists:false};
     update['egorovPrevious.song3']=x[key];
    }
   }
   if(Object.keys(update).length)change(days,query,update);
  }
  return todo;
 }
 try{
  const todo=await inspect();
  console.log(mode,{pending:todo.length,books:2,texts:docs.length,days:Object.keys(mapping.days).length,items:slots.length});
  if(mode==='verify')assert.equal(todo.length,0);
  if(mode==='apply'){
   for(const write of todo)await write();
   assert.equal((await inspect()).length,0);
   console.log('verified');
  }
 }finally{await client.close()}
}
if(require.main===module){
 const docs=prepare(),mode=process.argv[2]||'offline';
 if(mode==='bundle'){
  const action=process.argv[3];assert(['check','apply','verify'].includes(action));
  const data=require('node:zlib').gzipSync(BSON.EJSON.stringify(docs)).toString('base64');
  console.log(fs.readFileSync(__filename,'utf8').split('if(require.main===module)')[0]+
   'publish("'+action+'",BSON.EJSON.parse(require("node:zlib").gunzipSync(Buffer.from("'+data+'","base64")).toString())).catch(e=>{console.error(e.name,e.message.slice(0,160));process.exitCode=1})');
 }else if(mode==='offline')console.log(docs.length,slots.length);
 else publish(mode,docs,process.argv[3]).catch(e=>{console.error(e.name,e.message.slice(0,160));process.exitCode=1});
}
