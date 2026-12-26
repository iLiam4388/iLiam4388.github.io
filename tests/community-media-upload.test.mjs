import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const source=readFileSync(new URL('../community-media.js',import.meta.url),'utf8')
 .replace(/^import .*?;\s*$/gm,'').replace(/^export \{.*?;\s*$/gm,'').replace(/^export /gm,'').replaceAll('import.meta.url','"https://example.invalid/community-media.js"');
class Element {
 constructor(tag){this.tag=tag;this.children=[];this.style={};this.events={};this.open=false;this.isConnected=true;this.clicks=0;}
 append(...nodes){this.children.push(...nodes);}
 replaceChildren(...nodes){this.children.forEach(n=>n.isConnected=false);this.children=nodes;}
 addEventListener(name,fn){this.events[name]=fn;}
 setAttribute(name,value){this[name]=value;}
 removeAttribute(name){delete this[name];}
 remove(){this.isConnected=false;}
 showModal(){this.open=true;}
 close(){this.open=false;this.events.close?.();}
 click(){this.clicks++;return this.onclick?.();}
 set src(value){if(value)queueMicrotask(()=>this.events[this.tag==='video'?'loadedmetadata':'load']?.());}
 load(){}
}
function fixture({storageBlocked=true}={}){
 const body=new Element('body'),document={body,createElement(tag){const e=new Element(tag);if(tag==='video')e.duration=5;return e;}};
 const stored=new Map();
 const indexedDB={open(){
  const request={};
  queueMicrotask(()=>{
   if(storageBlocked){request.onblocked?.();return;}
   request.result={objectStoreNames:{contains:()=>true},close(){},transaction(){const tx={objectStore(){return {put(value,key){const q={};stored.set(key,value);queueMicrotask(()=>{q.onsuccess?.();tx.oncomplete?.();});return q;},get(key){const q={result:stored.get(key)};queueMicrotask(()=>{q.onsuccess?.();tx.oncomplete?.();});return q;}};}};return tx;}};
   request.onsuccess?.();
  });
  return request;
 }};
 const impl=new Function('document','indexedDB','doc','Bytes',source+'\nreturn {openMediaPicker,stagePostImages,packMessageImages};')(document,indexedDB,(_ref,_name,id)=>({id}),{fromUint8Array:b=>b});
 const selected=[];
 function open(kind){
  impl.openMediaPicker(kind,x=>selected.push(x));
  const dlg=body.children.at(-1),[picker]=dlg.children.filter(x=>x.tag==='div'),choices=picker.children[1],panel=picker.children[2];
  choices.children[0].click();
  return {dlg,panel,input:panel.children[0],status:panel.children[1]};
 }
 return {...impl,selected,open,stored};
}
test('device image attaches and stages its bytes even when IndexedDB is blocked',async()=>{
 const f=fixture(),{dlg,input}=f.open('Image');
 assert.equal(input.type,'file');assert.equal(input.clicks,1);
 const bytes=Uint8Array.from([137,80,78,71,13,10,26,10]);
 input.files=[new Blob([bytes],{type:'image/png'})];
 let timer;await Promise.race([input.onchange(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Attachment stalled after file selection')),1000);})]).finally(()=>clearTimeout(timer));
 assert.equal(dlg.open,false);assert.equal(f.selected.length,1);assert.notEqual(input.style.opacity,'0');
 const staged=[];const [image]=await f.stagePostImages({set:(ref,data)=>staged.push(data)}, {id:'ABCDEFGHIJKLMNOPQRST'},f.selected);
 assert.match(image.url,/^shared:ABCDEFGHIJKLMNOPQRST:/);assert.deepEqual(staged[0].bytes,bytes);
 const message=await f.packMessageImages(f.selected);assert.deepEqual(message.images[0].bytes,bytes);
});
test('device video storage failure is visible and picker can retry',async()=>{
 const f=fixture(),{dlg,input,status}=f.open('Video');
 input.files=[new Blob(['video'],{type:'video/mp4'})];
 await input.onchange();assert.equal(dlg.open,true);assert.equal(f.selected.length,0);
 assert.match(status.textContent,/Could not add video: Browser storage is busy/);
 assert.equal(input.disabled,false);assert.equal(input.value,'');
});
test('device video still uses persistent storage when available',async()=>{
 const f=fixture({storageBlocked:false}),{dlg,input}=f.open('Video');
 input.files=[new Blob(['video'],{type:'video/mp4'})];await input.onchange();
 assert.equal(dlg.open,false);assert.equal(f.selected.length,1);
 assert.equal(f.stored.get(f.selected[0].url).duration,5);
});
