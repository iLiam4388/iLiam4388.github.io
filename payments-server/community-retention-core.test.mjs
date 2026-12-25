import test from "node:test";
import assert from "node:assert/strict";
import {postRetentionState,chatRetentionLimit,purgeOlderMessages,authorizedTarget,createRetentionRunner} from "./community-retention-core.mjs";
test("unchanged retention boundaries",()=>{
 for(const [n,v] of [[0,"active"],[49,"active"],[50,"legacy"],[249,"legacy"],[250,"deleted"]])assert.equal(postRetentionState(n),v);
 assert.equal(chatRetentionLimit("group"),50);assert.equal(chatRetentionLimit("direct"),100);
});
test("no payload reads or writes when within quota",async()=>{
 assert.equal(await purgeOlderMessages({}, {count:()=>({get:async()=>({data:()=>({count:100})})})},100),0);
});
test("bulk cleanup deletes only the oldest overflow",async()=>{
 const docs=Array.from({length:103},(_,i)=>({ref:{id:i},updateTime:i})),deleted=[];
 const coll={count:()=>({get:async()=>({data:()=>({count:docs.length})})}),orderBy:()=>({select:field=>{
 assert.equal(field,"createdAt");
 return {offset:n=>({limit:()=>({get:async()=>({empty:false,docs:[docs[n]]})})}),startAfter:d=>({limit:()=>({get:async()=>{const tail=docs.filter(x=>x.ref.id>d.ref.id);return {empty:!tail.length,docs:tail,size:tail.length};}})})};
 }})};
 assert.equal(await purgeOlderMessages({bulkWriter:()=>({delete:async ref=>{deleted.push(ref.id)},close:async()=>{}})},coll,100),3);
 assert.deepEqual(deleted,[100,101,102]);
});
test("only authenticated author and allowed scope can trigger cleanup",async()=>{
 const db={collection:()=>({doc:()=>({get:async()=>({data:()=>({uid:"u",createdAt:{toMillis:()=>Date.now()}})})})})};
 assert.equal((await authorizedTarget(db,"u",{scope:"public",id:"x"})).keep,500);
 for(const [uid,body] of [["other",{scope:"public",id:"x"}],["u",{scope:"bad",id:"x"}],["u",{scope:"public",id:"../x"}]])assert.equal(await authorizedTarget(db,uid,body),null);
});
test("chat membership and server-owned group cap",async()=>{
 const msg={doc:()=>({get:async()=>({data:()=>({uid:"u",createdAt:{toMillis:()=>Date.now()}})})})};
 const db={collection:()=>({doc:()=>({get:async()=>({data:()=>({kind:"group",members:["u","v"]})}),collection:()=>msg})})};
 assert.equal((await authorizedTarget(db,"u",{scope:"chat",id:"x",chatId:"g"})).keep,50);
 assert.equal(await authorizedTarget(db,"outsider",{scope:"chat",id:"x",chatId:"g"}),null);
});
test("concurrent hints coalesce and make a trailing pass",async()=>{
 let release,calls=0;
 const run=createRetentionRunner(async()=>{calls++;if(calls===1)await new Promise(r=>release=r);});
 const first=run({key:"a"}),second=run({key:"a"});release();assert.equal(await first,true);assert.equal(await second,true);assert.equal(calls,2);
});

// A real retention pass over an in-memory Firestore double. No production writes.
import {retainPosts} from './community-retention-core.mjs';
import {compressExistingPost,encodePostText,decodePostText,isCompressedPostText,textBytes} from '../community-post-storage.mjs';
const LONG='This older iLiam post has plenty of repeated text. '.repeat(30).trim();
function fakePosts(initial,{beforeRead}={}){
 const docs=new Map(initial.map((data,i)=>[String(i),{...data}])),updates=[],deletes=[],DEL=Symbol('delete');
 const ref=id=>({id,collection:name=>({id:id+'/'+name}),update:async patch=>apply(id,patch,false)});
 const apply=(id,patch,replace)=>{updates.push({id,patch,replace});const record=replace?{}:{...docs.get(id)};for(const [k,v] of Object.entries(patch))if(v===DEL)delete record[k];else record[k]=v;docs.set(id,record);};
 const snap=id=>({id,ref:ref(id),exists:docs.has(id),data:()=>({...docs.get(id)})});
 const getPage=(from=0,take=300)=>({limit:n=>getPage(from,n),offset:n=>getPage(n,take),startAfter:prev=>getPage([...docs.keys()].indexOf(prev.id)+1,take),get:async()=>{const page=[...docs.keys()].slice(from,from+take).map(snap);return {empty:page.length===0,docs:page,size:page.length};}});
 const posts={count:()=>({get:async()=>({data:()=>({count:docs.size})})}),orderBy:()=>getPage()};
 const db={collection:()=>posts,recursiveDelete:async r=>{deletes.push(r.id);if(!r.id.includes('/'))docs.delete(r.id);},runTransaction:async fn=>{const staged=[];const result=await fn({get:async r=>{beforeRead?.(r.id,docs);return snap(r.id);},set:(r,p)=>staged.push(()=>apply(r.id,p,true)),update:(r,p)=>staged.push(()=>apply(r.id,p,false))});staged.forEach(f=>f());return result;}};
 return {docs,updates,deletes,db,fieldDelete:()=>DEL};
}
test('scheduled retention compresses retained active and archived posts, preserves opt-outs, and is idempotent',async()=>{
 const active=i=>({uid:'u',username:'user',text:'short '+i,createdAt:100-i,featured:false,upvotes:2});
 const data=Array.from({length:53},(_,i)=>active(i));
 data[0].text=LONG;data[1]={...data[1],text:LONG,compressionDisabled:true};data[2].text=await encodePostText(LONG);data[4].text=LONG;
 data[50]={uid:'u',username:'user',text:LONG,createdAt:50,legacy:true};data[51]={...data[50],compressionDisabled:true};data[52]={...data[52],text:LONG+'\n⟦iLiam-media:v1:Image:https%3A%2F%2Fexample.invalid%2Fa.png⟧'};
 const f=fakePosts(data,{beforeRead:(id,docs)=>{if(id==='4')docs.get(id).text='Edited while sweeping';}}),saves=[];
 const run=()=>retainPosts(f.db,f.fieldDelete,{full:true,compressText:compressExistingPost,onCompression:(a,b)=>saves.push(textBytes(a)-textBytes(b))});
 assert.equal(await run(),3);assert.equal(saves.length,3);assert.ok(saves.every(x=>x>0));
 for(const i of ['0','2','50','52']){assert.ok(isCompressedPostText(f.docs.get(i).text));assert.equal((await decodePostText(f.docs.get(i).text)).trim(),LONG);}
 assert.equal(f.docs.get('0').upvotes,2);assert.equal(f.docs.get('1').text,LONG);assert.equal(f.docs.get('1').compressionDisabled,true);assert.equal(f.docs.get('51').text,LONG);assert.equal(f.docs.get('51').compressionDisabled,true);
 assert.equal(f.docs.get('4').text,'Edited while sweeping');assert.equal(f.docs.get('52').legacy,true);assert.deepEqual(f.deletes,['52/votes','52/comments','52/images']);
 const writes=f.updates.length;assert.equal(await run(),0);assert.equal(f.updates.length,writes);assert.equal(saves.length,3);assert.deepEqual(f.deletes,['52/votes','52/comments','52/images']);
});
test('ordinary post-triggered retention preserves the manual uncompressed choice',async()=>{
 const data=Array.from({length:51},(_,i)=>({uid:'u',username:'user',text:i===50?LONG:'short',createdAt:100-i,upvotes:0,featured:false,...(i===50?{compressionDisabled:true}:{})}));
 const f=fakePosts(data);await retainPosts(f.db,f.fieldDelete);assert.equal(f.docs.get('50').text,LONG);assert.equal(f.docs.get('50').legacy,true);assert.equal(f.docs.get('50').compressionDisabled,true);
});
