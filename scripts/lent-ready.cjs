// Run from typikon-web. node scripts/lent-ready.cjs .env.development check|apply|verify
const fs = require('node:fs'), assert = require('node:assert/strict');
const {createHash}=require('node:crypto');
const {MongoClient,ObjectId}=require(process.cwd()+'/node_modules/mongodb');
const [, ,env='.env.development',mode='check']=process.argv;
assert(['check','apply','verify'].includes(mode));
const uri=fs.readFileSync(env,'utf8').match(/^MONGODB_URI\s*=\s*(.*)$/m)[1].trim().replace(/^["']|["']$/g,'');
const client=new MongoClient(uri),db=client.db('typikon'),texts=db.collection('texts'),days=db.collection('days');
const hash=t=>createHash('sha256').update(t).digest('hex');
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
async function run(){
    const refs={};
    for(const alias of ['torzestvennik-lention','zitie-maria-egipetska','zlatoustnik-58','zlatoustnik-65']){
        const t=await texts.findOne({alias,public:{$ne:false}});
        assert(t?.content?.trim(),alias);
        refs[alias]=t;
    }
    const life=refs['zitie-maria-egipetska'];
    assert.equal(hash(life.content),'df454930d1a8b19820a042e6e0ed785bdb1942ba3efeab2ac810058b779e367f');
    assert(!life.footnotes?.length);
    const marker='[Статія́ 2-я въ четверто́къ Вели́каго кано́на 5-я недѣ́ли 40-цы.]';
    const split=life.content.indexOf(marker);
    assert(split>0 && split===life.content.lastIndexOf(marker));
    const chunks=[life.content.slice(0,split),life.content.slice(split)];
    assert.equal(chunks.join(''),life.content);
    const missing=[];
    for(const [i,content] of chunks.entries()){
        const alias=life.alias+'-statia-'+(i+1),_id=new ObjectId(hash('typikon:'+alias).slice(0,24));
        const doc={_id,alias,aliases:[alias],name:'Житие преподобной Марии Египетской · статия '+(i+1),
            description:i?'После 3-й песни Великого канона':'После 8-й кафизмы в четверг Великого канона',
            bookId:life.bookId,content,type:life.type,readiness:life.readiness,link:life.link,ruLink:life.ruLink||[],
            footnotes:[],author:life.author||'',translator:life.translator||'',csSource:!!life.csSource,
            public:true,importedFrom:{sourceTextId:life._id,part:i+1,sourceSha256:hash(life.content)}};
        const existing=await texts.find({$or:[{_id},{alias},{aliases:alias}]}).toArray();
        if(existing.length) {
            assert.equal(existing.length,1);
            for(const k of ['_id','alias','bookId','content','public','importedFrom'])assert(eq(existing[0][k],doc[k]),k);
        } else missing.push(doc);
        refs[alias]=doc;
    }
    const slots=[
        ['subbota-miasopusta','kathisma2','torzestvennik-lention','После непорочных и заупокойного седальна'],
        ['post-5-ct','kathisma1',life.alias+'-statia-1','После 8-й кафизмы'],
        ['post-5-ct','song3',life.alias+'-statia-2','После седальна 3-й песни'],
        ['post-6-sb','song3','zlatoustnik-58',''],
        ['strastnaja-pt','h1','zlatoustnik-65','После Евангелия первого часа']
    ];
    const writes=[];
    for(const [alias,key,text,cite] of slots){
        const d=await days.findOne({alias});assert(d);
        const old=d[key],item={textId:refs[text]._id,cite,paschal:true};
        const prev=key==='h1'?[{cite:'',textId:null,pericopeId:new ObjectId('6a82f68c0488042fa04b8360'),paschal:false,description:'Зах. 11:10–13'}]:[];
        const next={items:[...prev,item]};
        if(eq(old,next)) continue;
        assert(eq(old,prev.length?{items:prev}:null),alias+' '+key+' occupied');
        writes.push({id:d._id,key,old,next});
    }
    console.log(mode,{parts:missing.length,slots:writes.length});
    if(mode==='verify') assert(!missing.length&&!writes.length);
    if(mode!=='apply')return;
    const now=new Date();
    for(const doc of missing)await texts.insertOne({...doc,createdAt:now,updatedAt:now});
    for(const {id,key,old,next} of writes){
        const res=await days.updateOne({_id:id,[key]:old},{$set:{[key]:next,updatedAt:now}});
        assert.equal(res.matchedCount,1);
    }
}
run().catch(e=>{console.error(e.message);process.exitCode=1}).finally(()=>client.close());
