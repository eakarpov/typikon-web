import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,copyFileSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import Database from 'better-sqlite3';
import {createPublication} from './database';
import {csSearch,csArticle,csSource,csCapabilities} from './http';
import {legacyArticle} from './profile';
import type {Article} from './types';
import Ajv from 'ajv';
import {csPaths,csSchemas} from './openapi';

const A='a'.repeat(64),B='b'.repeat(64),sid='f'.repeat(64),wid=(n:number)=>n.toString(16).padStart(24,'0');
function fixture(path:string,version:string){
 const db=new Database(path);createPublication(db);
 for(const [k,v] of Object.entries({format:'cs-publication-v1',state:'complete',scopeChecked:'1',version}))db.prepare('INSERT INTO metadata VALUES (?,?)').run(k,v);
 const source={id:sid,entryId:'native',sourceCode:'test',title:'Source',bibliographyStatus:'identified',version:'source-revision',paragraphs:[],text:'text',anchors:[],examples:[]};
 db.prepare('INSERT INTO sources VALUES (?,?)').run(sid,JSON.stringify(source));
 for(let i=1;i<=4;i++){
  const article={id:wid(i),name:version[0]+i,originalName:'original',pos:'noun',properties:[],scheme:'',morphologyStatus:'unassigned',izvod:'',paradigms:[],extra:[{value:'а',origin:'stored',grammar:'',segments:null}],sources:[{id:sid,title:'Source',preview:'text',mappingStatus:'verified'}],relations:[],etymologies:[],usage:[],composition:[]};
  db.prepare('INSERT INTO articles VALUES (?,?,?,?)').run(wid(i),article.name,'noun',JSON.stringify(article));
  db.prepare('INSERT INTO forms VALUES (?,?,?,?,?,?)').run('аа'+i,wid(i),'а'+i,'','lemma',0);
 }db.close();
}
test('schema=2 pins all reads across activation/rollback; legacy stays available and deprecated',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'dictionary-profile-')),before=process.env.CS_DICTIONARY_DB,archive=process.env.CS_DICTIONARY_ARCHIVE_DIR;
 const url=(path:string,params:Record<string,string>={})=>new Request('https://example.test/api/v2/cs/'+path+'?'+new URLSearchParams(params));
 const read=async(params:Record<string,string>)=>csSearch(url('search',{q:'аа',limit:'2',schema:'2',...params}));
 try{
  const a=join(dir,`dictionary-${A}.sqlite`),b=join(dir,`dictionary-${B}.sqlite`);fixture(a,A);fixture(b,B);
  process.env.CS_DICTIONARY_DB=a;process.env.CS_DICTIONARY_ARCHIVE_DIR=dir;
  const first=await read({});assert.equal(first.status,200);const page=await first.json();assert.equal(page.dictionaryVersion,A);assert.equal(page.schemaVersion,2);assert.ok(page.nextCursor);
  process.env.CS_DICTIONARY_DB=b;
  const next=await read({version:A,cursor:page.nextCursor});assert.equal(next.status,200);const second=await next.json();assert.equal(second.dictionaryVersion,A);assert.deepEqual([...page.items,...second.items].map((x:{id:string})=>x.id),[1,2,3,4].map(wid));
  const article=await csArticle(url('lexemes/'+wid(1),{schema:'2',version:A}),wid(1));assert.equal(article.status,200);const body=await article.json();assert.equal(body.name,'a1');assert.equal(body.extra[0].formOrigin,'dictionary');assert.equal(body.extra[0].reviewStatus,'unknown');assert.equal(body.sources[0].sourceVersion,'source-revision');
  const source=await csSource(url('source-entries/'+sid,{schema:'2',version:A}),sid);const src=await source.json();assert.equal(src.dictionaryVersion,A);assert.equal(src.sourceVersion,'source-revision');assert.equal(src.version,'source-revision');
  const ajv=new Ajv({allErrors:true});
  for(const [name,value] of [['CsSearchV2',page],['CsArticleV2',body],['CsSourceV2',src]] as const){
   const validate=ajv.compile({$ref:`#/components/schemas/${name}`,components:{schemas:csSchemas}});assert.ok(validate(value),JSON.stringify(validate.errors));
  }
  assert.ok(csPaths['/api/v2/cs/search'].get.parameters.some(p=>p.name==='schema'));
  if(process.env.M104_WIRE_OUT)writeFileSync(process.env.M104_WIRE_OUT,JSON.stringify({search:page,continuation:second,article:body,source:src},null,2)+'\n');
  const relations=await csArticle(url('lexemes/'+wid(1),{schema:'2',version:A,view:'relations'}),wid(1));assert.equal((await relations.json()).dictionaryVersion,A);
  const invalidRequests:Record<string,string>[]=[{cursor:page.nextCursor},{version:B,cursor:page.nextCursor},{version:A,cursor:'2'},{version:A,cursor:page.nextCursor,limit:'1'},{version:A,cursor:page.nextCursor,q:'б'},{version:A,cursor:page.nextCursor,direction:'ru-cu'}];
  for(const bad of invalidRequests)assert.equal((await read(bad)).status,400);
  for(const method of [()=>read({version:'0'.repeat(64)}),()=>csArticle(url('x',{schema:'2',version:'../../bad'}),wid(1)),()=>csSource(url('x',{schema:'2',version:'0'.repeat(64)}),sid)])assert.equal((await method()).status,409);
  // A file with the requested name but another publication must not satisfy the pin.
  copyFileSync(b,join(dir,`dictionary-${'c'.repeat(64)}.sqlite`));assert.equal((await read({version:'c'.repeat(64)})).status,409);
  const legacy=await csSearch(url('search',{q:'аа',limit:'2'}));const old=await legacy.json();assert.equal(old.version,B);assert.equal(old.nextCursor,'2');assert.equal(old.schemaVersion,undefined);assert.equal(legacy.headers.get('X-Dictionary-Schema-Deprecated'),'true');assert.match(legacy.headers.get('Access-Control-Expose-Headers')!,/Link/);assert.equal(legacy.headers.get('Sunset'),null);
  const oldArticle=await csArticle(url('x',{version:A}),wid(1));const oldBody=await oldArticle.json();assert.equal(oldBody.name,'b1');assert.equal(oldBody.extra[0].formOrigin,undefined);assert.equal(oldBody.extra[0].origin,'stored');
  assert.equal((await read({schema:'99'})).status,400);
  process.env.CS_DICTIONARY_DB=a;assert.equal((await (await read({})).json()).dictionaryVersion,A);
  assert.equal((await csArticle(url('x',{schema:'2',version:A}),wid(99))).status,404);
 }finally{if(before===undefined)delete process.env.CS_DICTIONARY_DB;else process.env.CS_DICTIONARY_DB=before;if(archive===undefined)delete process.env.CS_DICTIONARY_ARCHIVE_DIR;else process.env.CS_DICTIONARY_ARCHIVE_DIR=archive;rmSync(dir,{recursive:true,force:true});}
});
test('legacy projection never fabricates stored/generated or verified for new origins/statuses',()=>{
 const a={extra:[{value:'known',origin:'stored'},{value:'text',formOrigin:'attested'},{value:'?',formOrigin:'unknown'}],paradigms:[],sources:[{id:'v',mappingStatus:'verified'},{id:'u',mappingStatus:'unknown'}]} as unknown as Article;
 const result=legacyArticle(a);assert.deepEqual(result.extra.map(f=>f.value),['known']);assert.deepEqual(result.sources.map(s=>s.id),['v']);
});

test('the opt-in sense card keeps the archived dictionary and resolves history explicitly', async () => {
 const dir=mkdtempSync(join(tmpdir(),'dictionary-senses-'));
 const before=process.env.CS_DICTIONARY_DB,archive=process.env.CS_DICTIONARY_ARCHIVE_DIR;
 const active='185ab66d-9d67-4477-bfa5-beea2dd88851';
 const retired='984610b2-1e48-41e1-9eda-1214bda27ef6';
 const lexeme=wid(1);
 try{
  const a=join(dir,`dictionary-${A}.sqlite`),b=join(dir,`dictionary-${B}.sqlite`);
  fixture(a,A);fixture(b,B);
  const db=new Database(b);
  db.exec('CREATE TABLE sensesByLexeme (lexemeId TEXT PRIMARY KEY,payload TEXT)');
  db.prepare('INSERT INTO metadata VALUES (?,?)').run('semanticsFormat','senses-v1');
  db.prepare('INSERT INTO sensesByLexeme VALUES (?,?)').run(lexeme,JSON.stringify({
   state:'partial',revision:'f'.repeat(64),
   senses:[{id:active,lexemeId:lexeme,revision:1,order:0,definition:'Тестовое значение',labels:[],status:'published'}],
   readings:[],correspondences:[],examples:[],history:[{predecessorIds:[retired],successorIds:[active]}],
  }));
  db.close();
  process.env.CS_DICTIONARY_DB=b;process.env.CS_DICTIONARY_ARCHIVE_DIR=dir;
  const read=(params:Record<string,string>)=>csArticle(new Request('https://example.test/cs/lexemes/'+lexeme+'?'+new URLSearchParams(params)),lexeme);
  const options={schema:'2',profile:'senses-v1'};
  const current=await read({...options,sense:retired});
  assert.equal(current.status,200);
  const response=await current.json();
  assert.equal(response.profile,'senses-v1');
  assert.equal(response.dictionaryVersion,B);
  assert.deepEqual(response.senseLookup,{state:'replaced',senseId:retired,candidateIds:[active]});
  assert.equal((await (await read({...options,sense:active})).json()).senseLookup.state,'active');
  const old=await (await read({...options,version:A,sense:active})).json();
  assert.equal(old.dictionaryVersion,A);
  assert.equal(old.semantics.state,'unannotated');
  assert.equal(old.senseLookup.state,'unknown');
  assert.equal((await (await read({schema:'2'})).json()).semantics,undefined);
  assert.equal((await read({...options,sense:'latest'})).status,400);
  assert.equal((await read({schema:'2',profile:'other'})).status,400);
  assert.equal((await read({...options,version:'0'.repeat(64)})).status,409);
 }finally{
  if(before===undefined)delete process.env.CS_DICTIONARY_DB;else process.env.CS_DICTIONARY_DB=before;
  if(archive===undefined)delete process.env.CS_DICTIONARY_ARCHIVE_DIR;else process.env.CS_DICTIONARY_ARCHIVE_DIR=archive;
  rmSync(dir,{recursive:true,force:true});
 }
});

test('sense filters scope both directions before paging and bind the cursor', async () => {
 const dir=mkdtempSync(join(tmpdir(),'dictionary-sense-search-'));
 const before=process.env.CS_DICTIONARY_DB,archive=process.env.CS_DICTIONARY_ARCHIVE_DIR;
 try{
  const file=join(dir,`dictionary-${A}.sqlite`);fixture(file,A);
  const db=new Database(file);
  const lastSource='e'.repeat(64);
  const other={id:lastSource,entryId:'other',sourceCode:'other',title:'Other',bibliographyStatus:'identified',version:'source-revision',text:'земля источник',anchors:[],paragraphs:[]};
  db.prepare('INSERT INTO sources VALUES (?,?)').run(lastSource,JSON.stringify(other));
  for(const id of [wid(1),wid(3)]){
   const {payload}=db.prepare('SELECT payload FROM articles WHERE id=?').get(id) as {payload:string};
   const article=JSON.parse(payload);
   article.sources=[{...article.sources[0],id:lastSource,title:'Other'}];
   db.prepare('UPDATE articles SET payload=? WHERE id=?').run(JSON.stringify(article),id);
  }
  db.prepare('INSERT INTO anchors VALUES (?,?,?,?,?,?)').run('legacy-anchor',wid(2),sid,'земля','земля',null);
  db.prepare('INSERT INTO translations VALUES (?,?,?,?)').run('земля',wid(2),'legacy-anchor','земля');
  db.prepare('INSERT INTO explanations VALUES (?,?)').run(wid(1),'земля источник');
  db.prepare('INSERT INTO explanations VALUES (?,?)').run(wid(2),'земля чужой');
  db.close();
  process.env.CS_DICTIONARY_DB=file;process.env.CS_DICTIONARY_ARCHIVE_DIR=dir;
  const request=(params:Record<string,string>)=>new Request('https://example.test/cs/search?'+new URLSearchParams(params));
  const read=(params:Record<string,string>)=>csSearch(request({schema:'2',profile:'senses-v1',q:'аа',limit:'1',...params}));
  const first=await read({sourceCode:'test',pos:'noun'});
  assert.equal(first.status,200);
  const page=await first.json();
  assert.equal(page.items[0].id,wid(2));
  assert.ok(page.nextCursor);
  const next=await (await read({sourceCode:'test',pos:'noun',version:A,cursor:page.nextCursor})).json();
  assert.equal(next.items[0].id,wid(4));
  assert.equal(next.nextCursor,null);
  assert.equal((await read({sourceCode:'other',pos:'noun',version:A,cursor:page.nextCursor})).status,400);
  assert.equal((await read({sourceCode:'unknown'})).status,400);
  const reverse=await (await read({q:'земля',direction:'ru-cu',sourceCode:'other'})).json();
  assert.equal(reverse.items[0].id,wid(1));
  assert.equal(reverse.items[0].match,'explanation');
  assert.equal(reverse.nextCursor,null);
  const translation=await (await read({q:'земля',direction:'ru-cu',sourceCode:'test'})).json();
  assert.equal(translation.items[0].id,wid(2));
  assert.equal(translation.items[0].match,'translation');
  assert.equal(translation.items[0].matchAnchorId,undefined);
  const caps=await (await csCapabilities(request({schema:'2',profile:'senses-v1',version:A}))).json();
  assert.equal(caps.dictionaryVersion,A);
  assert.deepEqual(caps.filters.sources.map((entry:{id:string})=>entry.id),['other','test']);
 }finally{
  if(before===undefined)delete process.env.CS_DICTIONARY_DB;else process.env.CS_DICTIONARY_DB=before;
  if(archive===undefined)delete process.env.CS_DICTIONARY_ARCHIVE_DIR;else process.env.CS_DICTIONARY_ARCHIVE_DIR=archive;
  rmSync(dir,{recursive:true,force:true});
 }
});
