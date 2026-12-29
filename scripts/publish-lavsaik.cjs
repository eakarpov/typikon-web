#!/usr/bin/env node
// Fill the existing Lavsaik and its Lenten matins slots only.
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
const { MongoClient, ObjectId, BSON } = requireProject('mongodb');
const { buildSearchFields } = requireProject(path.join(root, 'src/lib/search.ts'));
const mode = opt('--mode', 'check');
const payloadPath = path.resolve(opt('--payload', path.join(root, 'data/library/lavsaik.json')));
const envPath = path.resolve(root, opt('--env', '.env.development'));
const hash = value => crypto.createHash('sha256').update(value).digest('hex');
const assert = (test, message) => { if (!test) throw new Error(message); };
const wire = value => BSON.EJSON.stringify(value, { relaxed: false });
async function main() {
    assert(['check', 'apply', 'verify'].includes(mode), 'Unknown mode');
    const uriLine = fs.readFileSync(envPath, 'utf8').split(/\r?\n/).find(line => /^MONGODB_URI\s*=/.test(line));
    assert(uriLine, 'MONGODB_URI missing');
    let uri = uriLine.slice(uriLine.indexOf('=') + 1).trim();
    if (uri.startsWith('\"')) uri = JSON.parse(uri);
    else if (uri.startsWith("'") && uri.endsWith("'")) uri = uri.slice(1, -1);
    assert(!uri.includes('${'), 'Interpolated MongoDB URI is not supported');
    const { rows, slots } = JSON.parse(fs.readFileSync(payloadPath, 'utf8'));
    const bookId = new ObjectId('6960025ad095cc428a7432c4');
    const order = ['lavsaik-1', ...rows.map(r => r.alias)];
    assert(order.length === 70 && new Set(order).size === order.length, 'Part count');
    assert(slots.length === 58 && wire(slots.flatMap(s => s.texts)) === wire(order), 'Reading sequence');
    assert(new Set(slots.map(s => s.day)).size === 29 && slots.every((s,i) =>
        s.field === (i%2 ? 'song3' : 'kathisma3') && s.day === slots[i-i%2].day
        && /^post-[1-6]-(pn|vt|sr|ct|pt)(-[12])?$/.test(s.alias) && s.alias !== 'post-5-ct'), 'Lent');
    const client = new MongoClient(uri, { serverSelectionTimeoutMS: 8000 });
    try {
        const db = client.db('typikon'), books = db.collection('books'), texts = db.collection('texts'), days = db.collection('days');
        const book = await books.findOne({ _id: bookId, alias: 'lavsaik' });
        const original = await texts.find({bookId}).sort({bookIndex:1,_id:1}).toArray();
        const first = original[0], done = original.length === order.length;
        assert(book && wire(original.map(x=>x._id)) === wire(book.texts) && (done || original.length===41), 'Book membership');
        assert(first.alias === order[0] && first.content && first.readiness==='ready', 'First chapter');
        const ids = new Map([[first.alias,first._id]]), planned = [];
        for (const r of rows) {
            assert(r.n>=2 && r.n<=41 && r.alias==='lavsaik-'+r.n+(r.part>1?'-'+r.part:'') && hash(r.content)===r.sha256, r.alias);
            const base = original.find(t=>t.bookIndex===r.n);
            assert(base && base.type==='Synaxarion','Missing base '+r.n);
            const id = r.part===1 ? base._id : new ObjectId('6b000000'+hash('typikon:lavsaik:'+r.n).slice(0,12)+r.part.toString(16).padStart(4,'0'));
            ids.set(r.alias,id);
            if (!done) assert(base.content==='' && !base.alias && !base.footnotes?.length && base.readiness==='presence', 'Edited '+r.n);
            const fields = {name:r.name, content:r.content, footnotes:r.footnotes, alias:r.alias,
                aliases:[...new Set([...(r.part===1 ? base.aliases||[] : []),r.alias])],
                bookIndex:r.n, bookId, type:'Synaxarion', csSource:true, public:true, readiness:'ready', textingPriority:null,
                importedFrom:{source:'РГБ, ф. 310, № 220',chapter:r.n,part:r.part,contentSha256:r.sha256},
                ...buildSearchFields({name:r.name,content:r.content,description:base.description})};
            planned.push({id,fields,base,insert:r.part>1});
        }
        const allIds = [...ids.values()];
        assert(!await texts.findOne({bookId:{$ne:bookId},$or:[{_id:{$in:allIds}},{alias:{$in:order}},{aliases:{$in:order}}]}),'Collision');
        const dates = await days.find({_id:{$in:slots.map(s=>new ObjectId(s.day))}}).toArray();
        const par = await books.findOne({alias:'parenesis'});
        const changes=dates.map(day=>{
            const set={};
            assert(day.kathisma1?.items.some(x=>par.texts.some(id=>id.equals(x.textId))), 'Missing Parenesis '+day.alias);
            for (const s of slots.filter(s=>s.day===String(day._id))) {
                assert(day.alias===s.alias && day.name===s.name,'Day mismatch');
                const value={items:s.texts.map(alias=>({cite:'',textId:ids.get(alias),paschal:true}))};
                if (done || s.texts[0]===order[0]) assert(wire(day[s.field])===wire(value),'Slot changed '+day.alias+s.field);
                else { assert(day[s.field]==null,'Occupied '+day.alias+s.field); set[s.field]=value; }
            }
            return {day,set};
        });
        assert(changes.length===29,'Days missing');
        const verify=async()=>{
            const b=await books.findOne({_id:bookId}), tt=await texts.find({bookId}).sort({bookIndex:1,_id:1}).toArray();
            assert(wire(b.texts)===wire(allIds) && wire(tt.map(t=>t._id))===wire(allIds) && wire(tt[0])===wire(first),'Order or chapter 1');
            for(const [i,p] of planned.entries()) for(const [key,v] of Object.entries(p.fields))
                assert(wire(tt[i+1][key])===wire(v),p.fields.alias+' '+key);
            assert(!tt.some(t=>t.textingPriority!=null && ['presence','absence'].includes(t.readiness)),'Texting');
            for(const {day,set} of changes) {
                const d=await days.findOne({_id:day._id});
                for(const k of ['kathisma1','kathisma2','kathisma3','song3'])
                    assert(wire(d[k])===wire(set[k]??day[k]),'Slot verification '+day.alias);
            }
        };
        if (done) await verify();
        else if (mode==='apply') {
            const dir=opt('--backup-dir'); assert(dir,'Backup path');
            fs.mkdirSync(dir,{recursive:true,mode:0o700});
            fs.writeFileSync(path.join(dir,'before.ejson'),wire({book,original,dates}),{mode:0o600,flag:'wx'});
            const undo=[], now=new Date();
            const update=async(col,before,set,guard)=>{
                const updatedAt=Object.hasOwn(before,'updatedAt')?before.updatedAt:{$exists:false};
                const res=await col.updateOne({_id:before._id,updatedAt,...guard},{$set:{...set,updatedAt:now}});
                assert(res.matchedCount===1,'Concurrent edit '+before._id);
                undo.push(()=>col.replaceOne({_id:before._id,updatedAt:now},before));
            };
            try {
                for (const {id,fields,base,insert} of planned) {
                    if(insert) {
                        const {description,link,ruLink,author,translator,fileId,start}=base;
                        await texts.insertOne({_id:id,description,link,ruLink,author,translator,fileId,start,...fields,createdAt:now,updatedAt:now});
                        undo.push(()=>texts.deleteOne({_id:id,updatedAt:now}));
                    } else await update(texts,base,fields,{bookId,content:'',readiness:'presence'});
                }
                await update(books,book,{texts:allIds},{texts:book.texts});
                for(const {day,set} of changes) await update(days,day,set,{kathisma3:day.kathisma3,song3:day.song3});
                await verify();
            } catch(e) {
                for(const restore of undo.reverse()) {
                    try { const r=await restore(); if(!(r.matchedCount||r.deletedCount)) console.error('Check rollback',dir); }
                    catch { console.error('Check rollback',dir); }
                }
                throw e;
            }
        } else assert(mode==='check','Publication incomplete');
        console.log({mode,existing:original.length,chapters:41,parts:order.length,days:dates.length,slots:slots.length,first:hash(first.content),verified:done||mode==='apply'});
    } finally { await client.close(); }
}
main().catch(e=>{ console.error(e.message); process.exitCode=1; });
