import test from 'node:test';
import assert from 'node:assert/strict';
import {AI_CHAT_LIMIT,rankedChats,excessChats,imagePrefix,deletionMarker,deleteR2Prefix} from './ai-retention.mjs';
const doc=(id,t,deleted=false)=>({id,data:()=>({updatedAt:{toMillis:()=>t},deleted})});
test('keep newest twenty per account, excluding tombstones',()=>{
 const docs=Array.from({length:21},(_,i)=>doc('c'+i,i));
 docs.push(doc('tombstone',999,true));
 assert.equal(AI_CHAT_LIMIT,20);
 assert.equal(rankedChats(docs)[0].id,'c20');
 assert.deepEqual(excessChats(docs).map(x=>x.id),['c0']);
 assert.equal(excessChats(docs.slice(1)).length,0);
});
test('deletion marker removes conversation metadata and prevents revival',()=>{
 assert.deepEqual(deletionMarker(42),{deleted:true,count:0,updatedAt:42,cleanupPending:true});
});
test('R2 cleanup deletes only the exact conversation prefix, across pages',async()=>{
 const prefix=imagePrefix('owner','chat-1');
 assert.equal(prefix,'liamgpt/owner/chat-1/');
 let keys=[prefix+'a.jpg',prefix+'b.jpg','liamgpt/owner/chat-10/c.jpg'];
 class List{constructor(input){this.input=input;}}
 class Delete{constructor(input){this.input=input;}}
 const client={async send(cmd){if(cmd instanceof List)return {Contents:keys.filter(k=>k.startsWith(cmd.input.Prefix)).slice(0,1).map(Key=>({Key}))};keys=keys.filter(k=>!cmd.input.Delete.Objects.some(o=>o.Key===k));return {};}};
 await deleteR2Prefix(client,'bucket',prefix,List,Delete);
 assert.deepEqual(keys,['liamgpt/owner/chat-10/c.jpg']);
});
test('R2 partial deletion failure is not reported as success',async()=>{
 class List{} class Delete{}
 await assert.rejects(deleteR2Prefix({send:async c=>c instanceof List?{Contents:[{Key:'p/a'}]}:{Errors:[{Key:'p/a'}]}},'bucket','p/',List,Delete));
});
