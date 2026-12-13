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
