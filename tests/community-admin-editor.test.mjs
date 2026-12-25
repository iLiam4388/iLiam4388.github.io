import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as codec from '../community-post-storage.mjs';
class Bytes {constructor(bytes){this.bytes=Uint8Array.from(bytes);}toUint8Array(){return this.bytes;}toBase64(){return Buffer.from(this.bytes).toString('base64');}static fromBase64String(s){return new Bytes(Buffer.from(s,'base64'));}}
class Timestamp{};class GeoPoint{};class DocumentReference{};
const postId='ABCDEFGHIJKLMNOPQRST',imageId='aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',path='posts/'+postId,imagePath=path+'/images/'+imageId;
const message='This is a compressible message in iLiam. '.repeat(28).trim();
const source=readFileSync(new URL('../community-admin.js',import.meta.url),'utf8').replace(/^import .*?;\s*$/gm,'').replace('export function installAdmin','function installAdmin');
function makeElement(){return {hidden:false,disabled:false,value:'',textContent:'',children:[],classList:{add(){},remove(){}},append(...items){this.children.push(...items);},replaceChildren(){this.children=[];},querySelector(){return {after(){}};},scrollIntoView(){},focus(){},removeAttribute(k){delete this[k];},closest(){return {};},async click(){if(!this.disabled)return this.onclick?.();}};}
async function fixture({admin=true}={}){
 const records=new Map([[path,{uid:'owner',text:message}],['profiles/owner',{nickname:'Owner'}],[imagePath,{mime:'image/png',bytes:new Bytes([1,2,3])}]]);if(admin)records.set('admins/owner',{});
 const nodes=new Map(),calls=[],get=id=>{if(!nodes.has(id))nodes.set(id,makeElement());return nodes.get(id);};
 const document={getElementById:get,createElement(){return makeElement();},querySelectorAll(){return [];}};
 const ref=(...parts)=>({path:parts.join('/'),id:parts.at(-1).split('/').at(-1)}),snap=r=>({id:r.id,ref:r,exists:()=>records.has(r.path),data:()=>({...records.get(r.path)})});
 const doc=(_db,...parts)=>ref(...parts),collection=(_db,...parts)=>ref(...parts),getDoc=async r=>snap(r),setDoc=async(r,d,options)=>{calls.push(['write',r.path]);records.set(r.path,options?.merge?{...records.get(r.path),...d}:d);},deleteDoc=async r=>{calls.push(['delete',r.path]);records.delete(r.path);};
 const getDocs=async r=>{calls.push(['list',r.path]);const docs=[...records.keys()].filter(k=>k.startsWith(r.path+'/')&&k.split('/').length===r.path.split('/').length+1).map(k=>snap(ref(k)));return {docs,size:docs.length};};
 const runTransaction=async(_db,fn)=>{const staged=[];await fn({get:getDoc,update:(r,data)=>staged.push(()=>setDoc(r,data,{merge:true})),delete:r=>staged.push(()=>deleteDoc(r))});for(const apply of staged)await apply();};
 const query=r=>r,noop=()=>{},confirmations=[];let shouldConfirm=true;
 const inject={document,doc,collection,getDoc,getDocs,setDoc,deleteDoc,query,limit:noop,orderBy:noop,documentId:noop,startAfter:noop,onSnapshot:()=>noop,runTransaction,serverTimestamp:noop,Timestamp,GeoPoint,Bytes,DocumentReference,confirm:msg=>{confirmations.push(msg);return shouldConfirm;},...codec};
 const install=new Function(...Object.keys(inject),source+'\nreturn installAdmin;')(...Object.values(inject));
 const controller=install({db:{},getUser:()=>({uid:'owner'}),onRole:noop});get('adminCollection').value='posts';
 return {get,records,calls,controller,confirmations,decline(){shouldConfirm=false;}};
}
test('collection picker browses posts and nested images without typing a path; raw view toggles and saves in both forms',async()=>{
 const f=await fixture(),{get,records}=f;await f.controller.openDocument(path);assert.equal(JSON.parse(get('adminJSON').value).text,message);assert.equal(get('adminStorage').value,'auto');get('adminStorage').value='auto';await get('adminRawToggle').click();assert.ok(codec.isCompressedPostText(JSON.parse(get('adminJSON').value).text));await get('adminRawToggle').click();assert.equal(JSON.parse(get('adminJSON').value).text,message);
 await get('adminMerge').click();assert.ok(codec.isCompressedPostText(records.get(path).text));assert.equal(await codec.decodePostText(records.get(path).text),message);
 get('adminStorage').value='plain';await get('adminMerge').click();assert.equal(records.get(path).text,message);assert.equal(records.get(path).compressionDisabled,true);
 const images=get('adminChildren').children.find(b=>b.textContent==='Browse images');assert.ok(images);await images.click();assert.equal(get('adminCollection').value,path+'/images');const row=get('adminDocuments').children[0];await row.children.find(b=>b.textContent==='View image').click();assert.equal(get('adminPath').value,imagePath);assert.equal(get('adminImagePreview').hidden,false);assert.match(get('adminImageInfo').textContent,/image\/png · 3 bytes/);
});
test('image deletion is confirmed, transactional, and other content plus compression survive',async()=>{const f=await fixture();const {get,records}=f;const media='⟦iLiam-media:v1:Image:'+encodeURIComponent('shared:'+postId+':'+imageId)+'⟧';records.get(path).text=await codec.encodePostText(message+'\n'+media);await f.controller.openDocument(imagePath);await get('adminDeleteImage').click();assert.equal(records.has(imagePath),false);assert.equal(await codec.decodePostText(records.get(path).text),message);assert.ok(codec.isCompressedPostText(records.get(path).text));assert.equal(get('adminImagePreview').hidden,true);assert.match(f.confirmations[0],/Delete this image permanently/);});
test('declined image delete leaves data intact and non-admins cannot open or browse',async()=>{const f=await fixture();await f.controller.openDocument(imagePath);f.decline();await f.get('adminDeleteImage').click();assert.equal(f.records.has(imagePath),true);const other=await fixture({admin:false});await assert.rejects(other.controller.openDocument(path),/administrator access required/i);await other.get('adminBrowse').click();assert.match(other.get('adminNotice').textContent,/administrator access required/i);assert.ok(!other.calls.some(c=>c[0]==='list'));});
