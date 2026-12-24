#!/usr/bin/env node
// Insert only the two December volumes. Existing records must match exactly.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { createRequire } = require('node:module');
const args = process.argv.slice(2);
const opt = (key, fallback) => args.includes(key) ? args[args.indexOf(key) + 1] : fallback;
const root = path.resolve(opt('--project-root', process.cwd()));
const requireProject = createRequire(path.join(root, 'package.json'));
process.env.TSX_TSCONFIG_PATH = path.join(root, 'tsconfig.json');
requireProject('tsx/cjs');
const { MongoClient, ObjectId } = requireProject('mongodb');
const { buildSearchFields } = requireProject(path.join(root, 'src/lib/search.ts'));
const mode = opt('--mode', 'check');
const payloadPath = path.resolve(opt('--payload', path.join(root, 'data/library/library-2026-12-24.json')));
const envPath = path.resolve(root, opt('--env', '.env.development'));
const hash = value => crypto.createHash('sha256').update(value).digest('hex');
const assert = (test, message) => { if (!test) throw new Error(message); };
async function main() {
    assert(['check', 'apply', 'verify'].includes(mode), 'Unknown mode');
    const uriLine = fs.readFileSync(envPath, 'utf8').split(/\r?\n/).find(line => /^MONGODB_URI\s*=/.test(line));
    assert(uriLine, 'MONGODB_URI missing');
    let uri = uriLine.slice(uriLine.indexOf('=') + 1).trim();
    if (uri.startsWith('\"')) uri = JSON.parse(uri);
    else if (uri.startsWith("'") && uri.endsWith("'")) uri = uri.slice(1, -1);
    assert(!uri.includes('${'), 'Interpolated MongoDB URI is not supported');
    const data = JSON.parse(fs.readFileSync(payloadPath,'utf8'));
    const id = key => new ObjectId(hash('typikon:library:'+key).slice(0,24));
    const client = await new MongoClient(uri).connect();
    try {
        const db=client.db('typikon'), books=db.collection('books'), texts=db.collection('texts');
        const volumes=[], chapters=[];
        assert(data.length===2,'Expected two books');
        for (const [j,b] of data.entries()) {
            const {alias,name,author,description,category,source,sourceSha256}=b;
            assert(alias===['kriny-selnyya','keleynyy-letopisets-tom-4'][j] && b.sections.length===[58,200][j],alias);
            const importedFrom={source,sourceSha256,editionDate:'2026-12-24'};
            const bookId=id(alias);
            const ids=b.sections.map(({name,content,footnotes},index)=>{
                const bookIndex=index+1, key=alias+'-'+String(bookIndex).padStart(3,'0');
                const refs=[...content.matchAll(/\{(\d+)\}/g)];
                assert(name && content && refs.length===footnotes.length && refs.every((m,i)=>+m[1]===i+1),key);
                chapters.push({_id:id(key),name,alias:key,aliases:[key],description:'',start:'',fileId:null,link:[],ruLink:[],
                    bookId,bookIndex,content,poems:'',footnotes,author:'',translator:'',csSource:true,public:true,readiness:'texted',
                    type:b.kind,newUi:false,initialPriestExclamation:null,startPhrase:null,saintId:'',dneslovId:'',dneslovEventId:'',
                    dneslovType:null,images:[],info:'',adminInfo:'',quotes:[],mentionIds:[],mentions:[],mentionSaintIds:[],
                    importedFrom:{...importedFrom,contentSha256:hash(content)},...buildSearchFields({name,content})});
                return id(key);
            });
            volumes.push({_id:bookId,alias,aliases:[alias],name,author,description,category,language:'cu',fileId:null,
                translator:'',texts:ids,public:true,importedFrom});
        }
        assert(chapters.flatMap(x=>x.footnotes).length===565,'Note count');
        async function missing(coll,items,extra) {
            const aliases=items.map(x=>x.alias);
            const matches=await coll.find({$or:[{_id:{$in:items.map(x=>x._id)}},{alias:{$in:aliases}},{aliases:{$in:aliases}},extra]}).toArray();
            const todo=new Map(items.map(x=>[String(x._id),x]));
            for(const doc of matches){
                const exp=todo.get(String(doc._id));
                assert(exp,'Conflict: '+doc.alias);
                for(const k of Object.keys(exp)) assert(JSON.stringify(doc[k])===JSON.stringify(exp[k]),doc.alias+' '+k);
                todo.delete(String(doc._id));
            }
            return [...todo.values()];
        }
        const checkBooks=()=>missing(books,volumes,{name:/Крины сельн|Келейный летописец/i});
        const checkTexts=()=>missing(texts,chapters,{bookId:{$in:volumes.map(x=>x._id)}});
        const addBooks=await checkBooks(), addTexts=await checkTexts();
        console.log(mode,'new books',addBooks.length,'new texts',addTexts.length);
        if(mode==='check') return;
        if(mode==='apply'){
            const stamp=x=>({...x,updatedAt:new Date()});
            if(addTexts.length) await texts.insertMany(addTexts.map(stamp));
            assert(!(await checkTexts()).length,'Incomplete chapters');
            if(addBooks.length) await books.insertMany(addBooks.map(stamp));
        }
        assert(!(await checkBooks()).length && !(await checkTexts()).length,'Incomplete import');
        console.log('Verified all fields of both books and 258 chapters');
    } finally { await client.close(); }
}
main().catch(e=>{ console.error(e.message); process.exitCode=1; });
