import {test} from 'node:test';
import assert from 'node:assert/strict';
import {shouldLockChat} from './ai-chat-lock.mjs';
const limits={text:10,image:3};
test('the last personal text or successfully generated image locks the active free conversation',()=>{
 assert.equal(shouldLockChat({pro:false,limits,usage:{text:10,image:3},kind:'text'}),true);
 assert.equal(shouldLockChat({pro:false,limits,usage:{text:10,image:2},kind:'image'}),true);
});
test('one exhausted allowance, shared scarcity, or a pending image alone cannot lock a chat',()=>{
 for(const usage of [{text:10,image:2},{text:9,image:3},{text:0,image:0}]){
  assert.equal(shouldLockChat({pro:false,limits,usage,kind:'text',remaining:{text:0,image:0}}),false);
 }
});
test('paid Pro and full Admin are exempt',()=>{
 assert.equal(shouldLockChat({pro:true,limits,usage:{text:10,image:3},kind:'text'}),false);
});

test('the last image persists with the lock and a later request cannot add a turn',async()=>{
 const {readFileSync}=await import('node:fs'),{runInNewContext}=await import('node:vm');
 const source=readFileSync(new URL('./server.mjs',import.meta.url),'utf8');
 const chat={count:1,title:'Drawing'},usage={text:10,image:2};
 const saved=[],user={},global={},reservation={uid:'user',day:'day',id:'r'};
 const ref={collection:()=>({doc:seq=>seq}),get:async()=>({exists:true,data:()=>({...chat})})};
 const tx={
  get:async key=>key===ref?ref.get():{data:()=>key===user?usage:{imageReservations:[reservation]}},
  set(){},create(_ref,value){saved.push(value);},update(_ref,value){Object.assign(chat,value);}
 };
 const {aiSaveTurn,aiContext}=runInNewContext(source.slice(source.indexOf('async function aiSaveTurn('),source.indexOf("app.get('/ai-test/chats'"))+';({aiSaveTurn,aiContext})',{
  db:{runTransaction:callback=>callback(tx)},aiRefs:()=>[global,user],activeImageReservations:x=>x,
  aiTurnId:i=>String(i),shouldLockChat,FieldValue:{serverTimestamp:()=>0,increment:n=>n}
 });
 const got=await aiSaveTurn(ref,{kind:'image',answer:'Generated image'},1,reservation,{uid:'user',day:'day',budget:{pro:false,limits}});
 assert.equal(got.readOnly,true);
 assert.equal(saved[0].answer,'Generated image');
 assert.equal((await aiContext(ref)).readOnly,true);
 await assert.rejects(aiSaveTurn(ref,{kind:'text'},2,null,{uid:'user',day:'tomorrow',budget:{pro:false,limits}}),/permanently read-only/);
 assert.equal(saved.length,1);
});
