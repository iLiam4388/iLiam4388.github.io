import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const source=readFileSync(new URL('../liamgpt.js',import.meta.url),'utf8');
const accountLogic=source.slice(source.indexOf('function dbOpen()'),source.indexOf('function history('));
const cloudLogic=source.slice(source.indexOf('function hydrate('),source.indexOf('async function migrate('));
const PIXELS=new Blob(['fixture bytes'],{type:'image/jpeg'});
const meta={id:'test-conversation'};
const turn={prompt:'Draw a cat',answer:'Generated image',kind:'image',seq:0};
const chat={...meta,messages:[
 {role:'user',text:turn.prompt},
 {role:'assistant',text:turn.answer,kind:'image',seq:0,image:PIXELS},
]};

function setup(){
 const accounts=new Map();
 let failOpen=false,failWrite=false;
 const db={transaction(name,mode){
  assert.equal(name,'accounts');
  const t={objectStore:()=>({
   put(snapshot,key){
    assert.equal(mode,'readwrite');
    queueMicrotask(()=>{
     if(failWrite){failWrite=false;t.error=Error('Quota exceeded');t.onabort();return;}
     accounts.set(key,structuredClone(snapshot));
     t.oncomplete();
    });
   },
   get(key){const r={};queueMicrotask(()=>{r.result=accounts.get(key);r.onsuccess();});return r;},
  })};
  return t;
 }};
 const indexedDB={open(name){
  assert.equal(name,'liamgpt-local');
  const r={};
  queueMicrotask(()=>{
   if(failOpen){failOpen=false;r.error=Error('Temporarily unavailable');r.onerror();}
   else{r.result=db;r.onsuccess();}
  });
  return r;
 }};
 const app=vm.runInNewContext(`
  let dbPromise=null,saveQueue=Promise.resolve(),user={uid:'owner'},localCache=[],active='test-conversation',chats=[];
  ${accountLogic}${cloudLogic}
  ({cacheChat,load,hydrate,replaceCache(chats){localCache=chats;}})
 `,{Blob,indexedDB,structuredClone});
 return {app,failNextOpen:()=>{failOpen=true;},failNextWrite:()=>{failWrite=true;}};
}

test('saved generated image restores for its account and turn after clearing memory',async()=>{
 const {app}=setup();
 assert.equal(await app.cacheChat(chat),true);
 app.replaceCache([]);
 assert.equal(await app.load('different-user'),undefined);
 const snapshot=await app.load('owner');
 app.replaceCache(snapshot.chats);
 assert.equal(await app.hydrate(meta,[turn]).messages[1].image.text(),'fixture bytes');
 assert.equal(app.hydrate(meta,[{...turn,seq:1}]).messages[1].image,undefined);
 assert.equal(app.hydrate(meta,[{...turn,kind:'text'}]).messages[1].image,undefined);
});

test('an unavailable database is retried on the next write',async()=>{
 const {app,failNextOpen}=setup();
 failNextOpen();
 assert.equal(await app.cacheChat(chat),false);
 assert.equal(await app.cacheChat(chat),true);
});

test('an aborted write never reports a local save or blocks later saves',async()=>{
 const {app,failNextWrite}=setup();
 failNextWrite();
 assert.equal(await app.cacheChat(chat),false);
 assert.equal(await app.load('owner'),undefined);
 assert.equal(await app.cacheChat(chat),true);
});

test('usage distinguishes sign-out, startup, real failure, and a real zero balance',()=>{
 const logic=source.slice(source.indexOf('function usagePlaceholder('),source.indexOf('function renderUsage('));
 const usage=vm.runInNewContext(logic+'; ({usagePlaceholder,validUsage})');
 assert.match(usage.usagePlaceholder(false,false),/sign in/i);
 assert.match(usage.usagePlaceholder(true,false),/checking/i);
 assert.match(usage.usagePlaceholder(true,true),/unavailable/i);
 assert.equal(usage.validUsage({remaining:{text:0,image:0},limits:{text:10,image:3}}),true);
 assert.equal(usage.validUsage({remaining:{text:0},limits:{text:10,image:3}}),false);
 assert.equal(usage.validUsage(null),false);
});

test('home starts a credential-free warm-up that survives navigation',()=>{
 const index=readFileSync(new URL('../index.html',import.meta.url),'utf8');
 const warm=index.match(/<script>\s*\/\/ Start waking LiamGPT[\s\S]*?<\/script>/)?.[0];
 assert.ok(warm);
 const requests=[];
 const document={visibilityState:'hidden'};
 const globals={document,fetch:(url,options)=>{requests.push({url,options});return Promise.reject(Error('offline'));}};
 vm.runInNewContext(warm.slice(8,-9),globals);
 assert.equal(requests.length,0);
 document.visibilityState='visible';
 vm.runInNewContext(warm.slice(8,-9),globals);
 assert.equal(requests.length,1);
 assert.equal(new URL(requests[0].url).pathname,'/ai-test/ready');
 assert.equal(requests[0].options.credentials,'omit');
 assert.equal(requests[0].options.keepalive,true);
});
