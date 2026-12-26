import {doc,getDoc,Bytes} from 'https://www.gstatic.com/firebasejs/12.2.1/firebase-firestore.js';
import {openLeonLibrary,isLibraryMedia,downloadLeonMedia} from './leon-library.js?v=6';
export {isLibraryMedia,configureLeonLibrary} from './leon-library.js?v=6';
// Explicitly downloaded media, local uploads, and timed vector sketches.
const MAX=20*1024*1024, IMAGE_MAX=100*1024*1024, IMAGE_TARGET=8*1024*1024, colors=['#ff4545','#ffdb43','#54e28a','#49baff','#ffffff','#111111'];
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
const btn=(text,fn)=>{const b=el('button',text);b.type='button';b.onclick=fn;return b;};
export const isDeviceMedia=u=>/^local:[a-f0-9-]{36}$/.test(u);
const SHARED_IMAGE_TARGET=256*1024, SHARED_IMAGE_MAX=768*1024, SHARED_IMAGE_TYPES=['image/jpeg','image/png','image/webp','image/gif','image/avif'];
let sharedContext;
export function configureSharedMedia(options){sharedContext=options;}
export const isSharedImage=(u,kind='Image')=>kind==='Image'&&typeof u==='string'&&/^shared:[A-Za-z0-9]{20}:[a-f0-9-]{36}$/.test(u);
async function prepareSharedImage(blob){
 return prepareImage(blob,SHARED_IMAGE_TARGET);
}
// Stage image bytes in the same atomic Firestore batch as the new post.
// IndexedDB remains the device cache, not the only copy.
export async function stagePostImages(batch,postRef,items){
 const result=[];
 for(const item of items){
  if(item.kind!=='Image'||!isDeviceMedia(item.url)){result.push(item);continue;}
  const entry=await get(item.url);
  const blob=await prepareSharedImage(entry?.blob);
  const id=crypto.randomUUID(),url='shared:'+postRef.id+':'+id;
  batch.set(doc(postRef,'images',id),{mime:blob.type,bytes:Bytes.fromUint8Array(new Uint8Array(await blob.arrayBuffer()))});
  void put(url,{blob,duration:0}).catch(()=>{});
  result.push({...item,url});
 }
 return result;
}
// Message images arrive with their authorized message snapshot, without another network request.
export const isMessageImage=(url,kind='Image')=>kind==='Image'&&typeof url==='string'&&/^msgimg:[a-f0-9-]{36}$/.test(url);
const messageImageEntries=new WeakMap();
export async function packMessageImages(items){
 const images=[],synced=[];let total=0;
 for(const m of items){
  if(m.kind!=='Image'||!isDeviceMedia(m.url)){synced.push(m);continue;}
  const entry=await get(m.url),blob=await prepareSharedImage(entry?.blob);
  total+=blob.size;if(total>786432)throw Error('Attachments are too large together. Send fewer images per message.');
  const id=crypto.randomUUID();
  images.push({id,mime:blob.type,bytes:Bytes.fromUint8Array(new Uint8Array(await blob.arrayBuffer()))});
  synced.push({...m,url:'msgimg:'+id});
 }
 return {items:synced,images};
}
export function bindMessageImage(slot,m,images,uid){
 if(!isMessageImage(m.url,m.kind)||!uid||!Array.isArray(images))return;
 const image=images.find(x=>x?.id===m.url.slice(7)),bytes=image?.bytes?.toUint8Array?.();
 if(!bytes?.length||bytes.length>SHARED_IMAGE_MAX||!SHARED_IMAGE_TYPES.includes(image.mime))return;
 const entry={blob:new Blob([bytes],{type:image.mime}),duration:0};
 messageImageEntries.set(slot,entry);
 // Cache only under this account; never expose cached private bytes through pasted URLs.
 const key='message:'+uid+':'+m.url;
 void get(key).then(cached=>cached?.blob?undefined:put(key,entry)).catch(()=>{});
}
const sharedReads=new Map();
async function getSharedImage(m){
 const uid=sharedContext?.getUser()?.uid;if(!uid)throw Error('Sign in to load this shared image.');
 const key=uid+':'+m.url;
 if(sharedReads.has(key))return sharedReads.get(key);
 const task=readSharedImage(m).finally(()=>sharedReads.delete(key));sharedReads.set(key,task);return task;
}
async function readSharedImage(m){
 if(!sharedContext?.db||!sharedContext.getUser())throw Error('Sign in to load this shared image.');
 const uid=sharedContext.getUser().uid;
 const cached=await get(m.url).catch(()=>null);
 if(sharedContext.getUser()?.uid!==uid)throw Error('Account changed.');
 if(cached?.blob)return cached;
 const [,postId,id]=m.url.split(':');
 let timer;const snap=await Promise.race([getDoc(doc(sharedContext.db,'posts',postId,'images',id)),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Image sync timed out. Tap Preview to retry.')),12000);})]).finally(()=>clearTimeout(timer)),data=snap.data();
 const bytes=data?.bytes?.toUint8Array?.();
 if(!snap.exists()||!bytes?.length||bytes.length>SHARED_IMAGE_MAX||!SHARED_IMAGE_TYPES.includes(data.mime))throw Error('This shared image is unavailable.');
 const blob=new Blob([bytes],{type:data.mime});
 if(sharedContext.getUser()?.uid!==uid)throw Error('Account changed.');
 const entry={blob,duration:0};
 await put(m.url,entry).catch(()=>{});
 return entry;
}
function http(u){try{const a=new URL(u);return ['https:','http:'].includes(a.protocol)?a.href:'';}catch{return '';}}
// Images are publishable even when Safari or a private browser cannot open
// IndexedDB. Keep a bounded, in-page draft cache; persistent caching is optional.
const pendingImages=new Map(),MAX_PENDING_IMAGES=64;
function rememberImage(k,v){if(pendingImages.size>=MAX_PENDING_IMAGES)pendingImages.delete(pendingImages.keys().next().value);pendingImages.set(k,v);}
function deadline(task,ms,message){let timer;return Promise.race([task,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error(message)),ms);})]).finally(()=>clearTimeout(timer));}
let opening;
function db(){
 if(opening)return opening;
 opening=new Promise((resolve,reject)=>{
  let finished=false;
  const r=indexedDB.open('iliam-media-v1',1);
  const fail=error=>{if(finished)return;finished=true;clearTimeout(timer);reject(error||Error('Browser storage unavailable.'));};
  const timer=setTimeout(()=>fail(Error('Browser storage timed out.')),5000);
  r.onupgradeneeded=()=>{if(!r.result.objectStoreNames.contains('media'))r.result.createObjectStore('media');};
  r.onblocked=()=>fail(Error('Browser storage is busy. Close other iLiam tabs and try again.'));
  r.onerror=()=>fail(r.error);
  r.onsuccess=()=>{const d=r.result;if(finished){d.close();return;}finished=true;clearTimeout(timer);d.onversionchange=()=>{d.close();opening=null;};resolve(d);};
 }).catch(error=>{opening=null;throw error;});
 return opening;
}
async function disk(mode,work){const d=await db();return deadline(new Promise((resolve,reject)=>{const t=d.transaction('media',mode),q=work(t.objectStore('media'));let value;q.onsuccess=()=>value=q.result;t.oncomplete=()=>resolve(value);t.onerror=()=>reject(t.error);t.onabort=()=>reject(t.error||Error('Browser storage unavailable'));}),5000,'Browser storage timed out.');}
const get=k=>pendingImages.has(k)?Promise.resolve(pendingImages.get(k)):disk('readonly',s=>s.get(k)),put=(k,v)=>disk('readwrite',s=>s.put(v,k));
function node(kind){const n=el(kind==='Image'?'img':'video');if(kind==='Image')n.alt='Media';else{n.controls=true;n.playsInline=true;n.preload='metadata';}return n;}
function load(n,url,kind){return new Promise((ok,fail)=>{const timer=setTimeout(()=>fail(Error('Media load timed out')),15000);n.addEventListener(kind==='Image'?'load':'loadedmetadata',()=>{clearTimeout(timer);ok();},{once:true});n.addEventListener('error',()=>{clearTimeout(timer);fail(Error('Unsupported or unavailable media'));},{once:true});n.src=url;});}
async function inspect(blob,kind){if(!blob?.size||blob.size>(kind==='Image'?IMAGE_MAX:MAX)||!(kind==='Image'?/^image\/(jpeg|png|webp|gif|avif|bmp|heic|heif)$/i.test(blob.type):blob.type.startsWith('video/')))throw Error('Choose a supported '+kind.toLowerCase()+(kind==='Image'?' under 100 MB.':' under 20 MB.'));const u=URL.createObjectURL(blob),n=node(kind);try{await load(n,u,kind);if(kind==='Video'&&(!Number.isFinite(n.duration)||n.duration<=0||n.duration>60))throw Error('Videos must be 60 seconds or shorter.');return kind==='Video'?n.duration:0;}finally{n.removeAttribute('src');if(kind==='Video')n.load();URL.revokeObjectURL(u);}}
async function prepareImage(blob,target=SHARED_IMAGE_TARGET){
 if(!blob?.size||blob.size>IMAGE_MAX)throw Error('Choose an image under 100 MB.');
 if(blob.type==='image/png'&&blob.size<=target){await inspect(blob,'Image');return blob;}
 let source=blob;
 const ext=(blob.name||'').split('.').pop().toLowerCase();
 const types={jpg:'jpeg',jpeg:'jpeg',png:'png',webp:'webp',gif:'gif',bmp:'bmp',heic:'heic',heif:'heif',avif:'avif'};
 if(types[ext]&&!/^image\//i.test(blob.type))source=new Blob([blob],{type:'image/'+types[ext]});
 let u=URL.createObjectURL(source),n=node('Image');
 try{
  try{await load(n,u,'Image');}catch(error){
   if(!/heic|heif/i.test(blob.type+' '+(blob.name||'')))throw error;
   const mod=await import('https://cdn.jsdelivr.net/npm/heic2any@0.0.4/+esm');
   const converted=await mod.default({blob,toType:'image/png'});
   source=Array.isArray(converted)?converted[0]:converted;
   URL.revokeObjectURL(u);u=URL.createObjectURL(source);n=node('Image');await load(n,u,'Image');
  }
  const c=document.createElement('canvas');let scale=Math.min(1,4096/Math.max(n.naturalWidth,n.naturalHeight));
  for(let i=0;i<20;i++){
   c.width=Math.max(1,Math.round(n.naturalWidth*scale));c.height=Math.max(1,Math.round(n.naturalHeight*scale));
   c.getContext('2d').drawImage(n,0,0,c.width,c.height);
   const out=await new Promise(resolve=>c.toBlob(resolve,'image/png'));
   if(out?.size&&out.type==='image/png'&&out.size<=target)return out;
   scale*=.75;
  }
  throw Error('This image could not be compressed enough.');
 }finally{URL.revokeObjectURL(u);}
}
async function download(m){if(isSharedImage(m.url,m.kind))return getSharedImage(m);if(isLibraryMedia(m.url,m.kind)){const cached=await get(m.url);if(cached?.blob)return cached;const entry=await downloadLeonMedia(m.url,m.kind);await inspect(entry.blob,m.kind);await put(m.url,entry);return entry;}const cached=await get(m.url);if(cached?.blob)return cached;if(isDeviceMedia(m.url))throw Error('Only available on the browser where it was added.');if(!http(m.url))throw Error('Invalid URL');const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),45000);try{const r=await fetch(m.url,{credentials:'omit',signal:ctrl.signal,referrerPolicy:'no-referrer'});if(!r.ok||Number(r.headers.get('content-length'))>(m.kind==='Image'?IMAGE_MAX:MAX))throw Error('Download failed or exceeds the media size limit.');let blob;if(r.body){const reader=r.body.getReader(),parts=[];let bytes=0;while(true){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>(m.kind==='Image'?IMAGE_MAX:MAX)){await reader.cancel();throw Error('Media exceeds the size limit.');}parts.push(value);}blob=new Blob(parts,{type:(r.headers.get('content-type')||'').split(';')[0]});}else blob=await r.blob();if(m.kind==='Image'&&isOriginalStockURL(m.url)&&blob.type==='image/svg+xml')blob=await rasterOriginal(blob);if(m.kind==='Image')blob=await prepareImage(blob);const duration=await inspect(blob,m.kind),entry={blob,duration};await put(m.url,entry);return entry;}finally{clearTimeout(timer);}}
function plain(v){return new DOMParser().parseFromString(String(v||''),'text/html').body.textContent.trim();}
// Stock safety: exact curated files and known upload revisions only. Never send user
// searches to Commons or fall back to its unrestricted search. Unknown files fail closed.
const SAFE_STOCK={
 Image:[
  ['The Blue Marble.jpg','2023-10-28T09:52','earth planet space globe nasa'],
  ['Blue Marble 2022.jpg','2023-12-25T11:56','earth planet space globe nasa'],
  ['Moraine Lake.jpg','2010-06-06T21:48','lake mountain landscape nature water forest canada'],
  ['Morainelake.JPG','2015-08-26T21:45','lake mountain landscape nature water forest canada'],
  ['Sunflower and a bee.jpg','2020-09-21T19:14','flower sunflower bee insect garden plant nature'],
  ['Sunflower 01.jpg','2021-02-22T13:40','flower sunflower garden plant nature'],
  ['Cat and Sunflower.jpg','2021-03-12T22:51','cat pet animal flower sunflower nature']
 ],
 Video:[
  ['DSCOVR EPIC Earth Rotation.webm','2024-12-31T06:42','earth space planet globe rotation nasa animation'],
  ['Animation of Rotating Earth at Night.webm','2016-02-03T20:28','earth space planet globe rotation nasa night animation'],
  ['Small waterfall.webm','2013-02-02T12:34','waterfall water nature landscape'],
  ['Star trails.webm','2022-02-11T03:56','star stars sky space night timelapse nature'],
  ['StreamOfFlowingWater.webm','2025-05-03T21:24','stream river water nature landscape'],
  ['Waterfall-1013185, Dingle Peninsula, Co. Kerry, Ireland.webm','2025-12-06T14:03','waterfall water nature landscape ireland']
 ]
};
function stockURL(value,host){try{const u=new URL(value);return u.protocol==='https:'&&u.hostname===host&&!u.username&&!u.password?u.href:'';}catch{return '';}}
const ORIGINAL_STOCK=[["loading","My brain is loading","meme funny reaction loading confused school homework technology computer Please wait…"],["unexpected","Well, that was unexpected","meme funny reaction surprise shocked wow confused Me checking the results"],["cat-keyboard","I fixed the bug!","meme funny cat animal pet coding programming technology computer The cat: I helped."],["one-more-game","Just one more game","meme funny gaming game gamer controller relatable Three hours later…"],["math","When you finally solve it","meme funny math school homework science reaction happy And the answer is 1"],["wifi","Wi-Fi: connected","meme funny wifi internet technology computer reaction Internet: no."],["sleep","Me on Monday morning","meme funny tired sleepy sleep school reaction Five more minutes"],["celebrate","IT WORKS!","meme funny coding programming computer technology happy celebration reaction No idea why, but it works."],["snack","Did someone say snacks?","meme funny food snack animal cat reaction cute I heard everything."],["dog","The goodest helper","meme funny dog puppy animal pet cute reaction Employee of the month"],["piano","Practiced for five minutes","meme funny music piano instrument school reaction Concert-ready in my head"],["sports","The comeback is real","meme funny sports basketball game reaction happy Never give up!"],["space","Houston, we have a snack","meme funny space science nasa astronaut planet reaction Mission accomplished"],["buffer","When the video buffers","meme funny video loading internet reaction technology At the best part"],["cat-portrait","Curious cat","cat animal pet cute kitten cartoon illustration "],["dog-portrait","Happy puppy","dog animal pet cute puppy cartoon illustration "],["mountains","Mountain sunrise","mountain nature landscape sunrise outdoors travel sky "],["ocean","Ocean waves","ocean sea beach water nature landscape summer travel "],["planet","Planet explorer","space planet astronomy science earth universe "],["computer","Friendly robot","robot technology science engineering electronics coding computer "],["controller","Game time","gaming videogame game controller technology "],["music","Music time","music piano notes instrument art "],["basketball","Basketball","sports basketball ball exercise game "],["flowers","Spring flowers","flower garden plant nature spring colorful art "],["cake","Birthday cake","birthday cake party celebration food dessert "],["city","City skyline","city buildings architecture travel urban skyline "],["book","Reading time","book reading library school education study "],["rainbow","Rainbow sky","rainbow clouds weather sky colorful nature "]];
SAFE_STOCK.Video.push(...[["Calico kitten playing.webm","2023-01-04T18:41","cat kitten pet animal funny cute meme reaction play"],["Cat playing with a laser pointer.webm","2013-01-13T12:20","cat kitten pet animal funny cute meme reaction play"],["Water.webm","2020-06-15T23:00","water nature river stream"],["Cat playing with its claws.webm","2018-09-03T23:03","cat kitten pet animal funny cute meme reaction play"]]);
function normalizedStock(q){return String(q||'').normalize('NFKD').replace(/[\u0300-\u036f\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/g,'').toLowerCase();}
function stockBlocked(q){
 const n=normalizedStock(q),words=n.replace(/[^a-z0-9]+/g,' ').trim();
 if(/(?:^|[^a-z0-9])(?:six|6)[^a-z0-9]*(?:nine|9)(?=$|[^a-z0-9])|(?:^|[^a-z0-9])(?:sixty[^a-z0-9]*nine|sixty9|69)(?=$|[^a-z0-9])/.test(n))return true;
 return /\b(?:porn(?:ography|ographic|hub)?|nsfw|xxx|nudes?|nudity|naked|sex(?:ual|ually)?|hentai|erotic(?:a)?|fetish(?:es)?|explicit sexual|sexual assault|rape|rapist|gore|gory|dismember(?:ed|ment)?|decapitat(?:ion|ed)|beheading|graphic violence|snuff|bestiality|incest|child abuse|self harm|suicide methods|onlyfans)\b/.test(words);
}
function stockWords(q){return normalizedStock(q).split(/[^a-z0-9]+/).filter(x=>x&&!['a','an','the','of','for','with','and','some','show','me','stock','image','images','video','videos','photo','photos','picture','pictures','clip','clips'].includes(x)).map(x=>({memes:'meme',gifs:'meme',gif:'meme',cats:'cat',dogs:'dog',animals:'animal',games:'game',reactions:'reaction',flowers:'flower',robots:'robot',sports:'sports',pictures:'picture'}[x]||x));}
function stockMatches(q,tags){
 const words=stockWords(q),hay=stockWords(tags);
 if(!words.length)return true;
 return words.some(w=>hay.some(t=>t===w||t===w+'s'||t+'s'===w||(w.length>=4&&(t.startsWith(w)||w.startsWith(t)&&t.length>=4))));
}
function originalStockURL(id){return new URL('./stock-safe/'+id+'.svg',import.meta.url).href;}
function isOriginalStockURL(url){try{const u=new URL(url);return !u.search&&!u.hash&&(u.origin===new URL(import.meta.url).origin||u.origin==='https://iliam4388.github.io')&&ORIGINAL_STOCK.some(([id])=>u.pathname==='/stock-safe/'+id+'.svg');}catch{return false;}}
async function rasterOriginal(blob){const u=URL.createObjectURL(blob),n=node('Image');try{await load(n,u,'Image');const c=document.createElement('canvas');c.width=640;c.height=360;c.getContext('2d').drawImage(n,0,0,640,360);return await new Promise((resolve,reject)=>c.toBlob(b=>b?resolve(b):reject(Error('Image conversion failed')),'image/png'));}finally{URL.revokeObjectURL(u);}}
const SITE_VIDEO_STOCK=[];
function safeStockHttps(v){try{const u=new URL(v);return u.protocol==='https:'&&!u.username&&!u.password?u.href:'';}catch{return '';}}
async function openverseStock(q,page=1){
 if(!q.trim()||stockBlocked(q))return {items:[],nextPage:null,query:q};
 const p=new URLSearchParams({q:q.trim(),page_size:'20',page:String(page),unstable__include_sensitive_results:'false',license:'by,by-sa,cc0,pdm',filter_dead:'true'});
 const r=await fetch('https://api.openverse.org/v1/images/?'+p,{credentials:'omit',signal:AbortSignal.timeout(18000)});
 if(!r.ok){
  if(r.status===400){
   const details=await r.json().catch(()=>null);
   const fields=Array.isArray(details?.fields)?details.fields.filter(x=>typeof x==='string'&&/^[a-z_]+$/.test(x)).slice(0,6):[];
   throw Error('Online image search rejected the request (400)'+(fields.length?' — '+fields.join(', '):'')+'. This search was not blocked.');
  }
  throw Error(r.status===429?'Online image search is busy. Try again later.':'Online image search is unavailable ('+r.status+'). This search was not blocked.');
 }
 const data=await r.json();
 if(!Array.isArray(data.results))throw Error('Online image search returned an invalid response.');
 const licenses={by:'CC BY','by-sa':'CC BY-SA',cc0:'CC0',pdm:'Public Domain'};
 const items=data.results.flatMap(i=>{
  if(i.mature!==false||(Array.isArray(i.unstable__sensitivity)&&i.unstable__sensitivity.length>0)||!licenses[i.license]||stockBlocked([i.title,i.creator,...(Array.isArray(i.tags)?i.tags.map(t=>t?.name||''):[])].join(' ')))return [];
  const url=safeStockHttps(i.url),thumb=safeStockHttps(i.thumbnail),source=safeStockHttps(i.foreign_landing_url);
  if(!url||!source||Number(i.filesize)>MAX)return [];
  if(i.filetype&&!/^(jpg|jpeg|png|webp|gif|avif|bmp|heic|heif)$/i.test(i.filetype))return [];
  return [{kind:'Image',url,thumb,title:String(i.title||'Stock image').slice(0,160),credit:[String(i.creator||'Unknown creator').slice(0,100),licenses[i.license]+(i.license_version?' '+i.license_version:''),source]}];
 });
 const total=Number(data.page_count),nextPage=Number.isInteger(total)&&page<Math.min(total,20)?page+1:null;
 return {items,nextPage,query:q};
}
async function searchOnlineVariants(q){
 const first=await openverseStock(q);
 if(first.items.length||first.nextPage)return first;
 const normalized=normalizedStock(q).replace(/[^a-z0-9]+/g,' ').trim();
 const alt=/^(?:(?:six|6) ?(?:seven|7)|sixty seven)(?: meme)?$/.test(normalized)?'67 meme':null;
 if(!alt||alt===normalized||stockBlocked(alt))return first;
 return openverseStock(alt);
}
async function searchStock(kind,q){
 if(stockBlocked(q))throw Error('This search is blocked by SafeSearch.');
 // Original artwork files are retained only for previously shared posts, not stock search.
 const local=kind==='Image'?[]:SITE_VIDEO_STOCK.filter(([path,title,tags])=>stockMatches(q,title+' '+tags)).map(([path,title])=>({kind,url:new URL('./'+path,import.meta.url).href,title,credit:['iLiam','Site gallery',new URL('./videos.html',import.meta.url).href]}));
 const online=kind==='Image'&&q.trim()?searchOnlineVariants(q).catch(error=>({items:[],nextPage:null,query:q,error})):Promise.resolve({items:[],nextPage:null,query:q});
 const combine=async(remote=[])=>{const {items:ext,error,nextPage,query}=await online;const seen=new Set();const items=[...ext,...local,...remote].filter(m=>!seen.has(m.url)&&seen.add(m.url));if(!items.length&&error)throw error;return {items,nextPage,query};};
 const entries=(SAFE_STOCK[kind]||[]).filter(([name,,tags])=>stockMatches(q,name+' '+tags));
 if(!entries.length)return combine();
 const approved=new Map(entries.map(e=>['File:'+e[0],e]));
 const prop=kind==='Image'?'imageinfo':'videoinfo',prefix=kind==='Image'?'ii':'vi';
 const p=new URLSearchParams({action:'query',format:'json',origin:'*',titles:[...approved.keys()].join('|'),prop});
 p.set(prefix+'prop','url|mime|size|timestamp|extmetadata');
 p.set(prefix+'urlwidth','320');if(kind==='Video')p.set('viprop','url|mime|size|timestamp|extmetadata|derivatives');
 p.set(prefix+'extmetadatafilter','Artist|LicenseShortName');
 try{
 const r=await fetch('https://commons.wikimedia.org/w/api.php?'+p,{credentials:'omit',signal:AbortSignal.timeout(7000)});
 if(!r.ok)throw Error('Safe stock library unavailable.');
 const a=await r.json();if(a.error)throw Error('Safe stock library unavailable.');
 const remote=Object.values(a.query?.pages||{}).flatMap(page=>{
  const approvedFile=approved.get(page.title),i=page[prop]?.[0];
  if(!approvedFile||!i||typeof i.timestamp!=='string'||i.timestamp.slice(0,16)!==approvedFile[1])return [];
  const url=stockURL(i.url,'upload.wikimedia.org'),thumb=stockURL(i.thumburl,'upload.wikimedia.org'),source=stockURL(i.descriptionurl,'commons.wikimedia.org');
  const lic=plain(i.extmetadata?.LicenseShortName?.value),artist=plain(i.extmetadata?.Artist?.value);
  if(!url||!source||!(/^(CC BY(?:-SA)?(?: [0-9.]+)?|CC0(?: [0-9.]+)?|Public domain)$/i.test(lic))||!Number.isFinite(i.size)||i.size<=0||i.size>MAX||!i.mime?.startsWith(kind==='Image'?'image/':'video/'))return [];
  if(kind==='Video'&&Number.isFinite(Number(i.duration))&&(Number(i.duration)<=0||Number(i.duration)>60))return [];
  return [{kind,url,thumb,credit:[artist.slice(0,100),lic,source],title:approvedFile[0]}];
 });
 return combine(remote);
 }catch(e){return combine();}
}
function valid(s){
 return Array.isArray(s)?s.slice(0,48).filter(a=>Array.isArray(a)&&(a.length===5||a.length===6)&&colors.includes(a[0])&&Number.isFinite(a[1])&&a[1]>=1&&a[1]<=12&&Number.isFinite(a[2])&&Number.isFinite(a[3])&&a[2]>=0&&a[3]>=a[2]&&a[3]<=600&&Array.isArray(a[4])&&a[4].length>=2&&a[4].length<=160&&a[4].length%2===0&&a[4].every(x=>Number.isInteger(x)&&x>=0&&x<=999)&&(a.length===5||Array.isArray(a[5])&&a[5].length===a[4].length/2&&a[5].every((x,i)=>Number.isInteger(x)&&x>=0&&x<=a[3]-a[2]&&(i===0?x===0:x>=a[5][i-1])))):[];
}
function visiblePoints(stroke,t,active=false){
 const [,,start,end,p,times]=stroke;
 if(active)return p;
 if(t<start||t>end)return [];
 if(!times)return p;
 const elapsed=t-start;let i=1;
 while(i<times.length&&times[i]<=elapsed)i++;
 const result=p.slice(0,i*2);
 if(i<times.length&&elapsed>times[i-1]){
  const f=(elapsed-times[i-1])/(times[i]-times[i-1]);
  result.push(p[(i-1)*2]+(p[i*2]-p[(i-1)*2])*f,p[(i-1)*2+1]+(p[i*2+1]-p[(i-1)*2+1])*f);
 }
 return result;
}
function paint(c,strokes,t=0,active=null){
 const x=c.getContext('2d'),w=c.width,h=c.height;x.clearRect(0,0,w,h);
 for(const stroke of valid(strokes)){
  const [color,width]=stroke,p=visiblePoints(stroke,t,stroke===active);if(!p.length)continue;
  x.strokeStyle=x.fillStyle=color;x.lineWidth=width*Math.min(w,h)/400;x.lineCap=x.lineJoin='round';x.beginPath();
  if(p.length===2){x.arc(p[0]*w/999,p[1]*h/999,x.lineWidth/2,0,Math.PI*2);x.fill();continue;}
  for(let i=0;i<p.length;i+=2){const a=p[i]*w/999,b=p[i+1]*h/999;i?x.lineTo(a,b):x.moveTo(a,b);}x.stroke();
 }
}
function stage(n,kind,strokes){
 const wrap=el('div',undefined,'cm-stage'),c=el('canvas');wrap.append(n,c);
 let frame=0;
 const draw=(active=null)=>paint(c,strokes,kind==='Video'?n.currentTime*10:0,active);
 const fit=()=>{const w=kind==='Image'?n.naturalWidth:n.videoWidth,h=kind==='Image'?n.naturalHeight:n.videoHeight;if(!w||!h)return;wrap.style.aspectRatio=w+'/'+h;c.width=1000;c.height=Math.max(1,Math.min(3000,Math.round(1000*h/w)));draw();};
 const tick=()=>{frame=0;if(!wrap.isConnected||n.paused||n.ended)return;draw();frame=requestAnimationFrame(tick);};
 const play=()=>{if(!frame)frame=requestAnimationFrame(tick);};
 const stop=()=>{if(frame)cancelAnimationFrame(frame);frame=0;draw();};
 n.addEventListener('timeupdate',()=>draw());n.addEventListener('seeked',()=>draw());
 if(kind==='Video'){n.addEventListener('play',play);n.addEventListener('pause',stop);n.addEventListener('ended',stop);}
 return {wrap,c,fit,draw};
}
function dialog(title){const d=el('dialog',undefined,'cm-dialog'),body=el('div');d.append(el('h2',title),body,btn('Close',()=>d.close()));document.body.append(d);d.addEventListener('close',()=>d.remove(),{once:true});d.showModal();return {d,body,close:()=>d.close()};}
async function checkVideo(m){const n=node('Video');try{await load(n,m.url,'Video');if(!Number.isFinite(n.duration)||n.duration<=0||n.duration>60)throw Error('Videos must be 60 seconds or shorter.');}finally{n.removeAttribute('src');n.load();}}
function openStockPanel(kind,d,panel,add){
 panel.replaceChildren();
 const field=el('input'),results=el('div',undefined,'cm-results'),status=el('p'),tail=el('div',undefined,'cm-stock-tail'),more=btn('Load more',()=>loadNext(true));
 field.placeholder='Search memes, animals, gaming, nature…';field.maxLength=100;
 more.hidden=true;tail.append(more);
 let rev=0,nextPage=null,query='',busy=false,emptyPages=0,disposed=false;
 const seen=new Set(),thumbs=new Map();
 const active=()=>!disposed&&d.open&&results.isConnected;
 const message=e=>e.name==='TimeoutError'||e.name==='AbortError'||e instanceof TypeError?'Online stock search could not connect. Your search was not blocked.':e.message;
 function showThumb(slot,visible){
  const url=thumbs.get(slot);if(!url)return;
  const old=slot.querySelector('img');
  if(!visible){if(old){old.removeAttribute('src');old.remove();}return;}
  if(old)return;
  const img=el('img');img.alt='';img.decoding='async';img.loading='lazy';img.referrerPolicy='no-referrer';img.src=url;slot.append(img);
 }
 const thumbObserver=typeof IntersectionObserver==='function'?new IntersectionObserver(es=>{if(active())for(const e of es)showThumb(e.target,e.isIntersecting);},{root:d instanceof Element?d:null,rootMargin:'180px 0px',threshold:0}):null;
 const pageObserver=typeof IntersectionObserver==='function'?new IntersectionObserver(es=>{if(es.some(e=>e.isIntersecting))loadNext(false);},{root:d instanceof Element?d:null,rootMargin:'120px 0px',threshold:0}):null;
 function updateMore(){
  more.hidden=nextPage===null;more.disabled=busy;
  if(nextPage!==null&&!busy){more.textContent=emptyPages>=2?'Load more':'Load more';}
 }
 function videoPreview(slot,url){const v=el('video');v.muted=true;v.playsInline=true;v.preload='metadata';v.src=url;v.style.width='100%';v.style.height='100%';v.style.objectFit='cover';slot.append(v);v.onloadeddata=()=>{try{v.currentTime=Math.min(1,v.duration/2);}catch{}};}
 async function addItems(items,id=rev){
  let added=0;const checks=[];
  for(const m of items){
   if(seen.has(m.url))continue;seen.add(m.url);if(kind!=='Image')added++;
   const b=btn('',async()=>{b.disabled=true;try{if(kind==='Video')await checkVideo(m);add({kind,url:m.url,credit:m.credit});}catch(e){status.textContent=e.message;}finally{b.disabled=false;}});
   if(m.thumb||m.url){const slot=el('div',undefined,'cm-stock-thumb');b.append(slot);if(kind==='Image'||m.thumb){const img=el('img');img.alt='';img.loading='eager';img.decoding='async';img.referrerPolicy='no-referrer';const candidates=[...new Set([m.thumb,m.url].filter(Boolean))];if(kind==='Image'){try{const u=new URL(m.url);if(u.hostname==='upload.wikimedia.org'&&u.pathname.includes('/commons/')&&!u.pathname.includes('/thumb/')){const name=u.pathname.split('/').pop();if(/\.(png|jpe?g|gif|webp)$/i.test(name)){const thumb=new URL(u.href);thumb.pathname=u.pathname.replace('/commons/','/commons/thumb/')+'/250px-'+name;candidates.unshift(thumb.href);}}}catch{}}let attempt=0;if(kind==='Image'){b.hidden=true;checks.push(new Promise(resolve=>{let done=false;const finish=ok=>{if(done)return;done=true;clearTimeout(timer);img.onload=null;img.onerror=null;if(ok&&id===rev&&active()){b.hidden=false;added++;}else b.remove();resolve();};const timer=setTimeout(()=>finish(false),12000);img.onload=()=>finish(img.naturalWidth>0);img.onerror=()=>{if(++attempt<candidates.length){img.src=candidates[attempt];return;}finish(false);};}));}else img.onerror=()=>{if(kind==='Video'){img.remove();videoPreview(slot,m.url);return;}if(++attempt<candidates.length){img.src=candidates[attempt];return;}img.remove();slot.append(el('span','Preview unavailable — select to open'));};slot.append(img);img.src=candidates[0];}else videoPreview(slot,m.url);}
   b.append(el('span',m.title),el('small',m.credit[1]));results.append(b);
  }
  await Promise.all(checks);return added;
 }
 function clearResults(){
  thumbObserver?.disconnect();pageObserver?.disconnect();thumbs.clear();seen.clear();results.replaceChildren();nextPage=null;query='';busy=false;emptyPages=0;updateMore();
 }
 function watchMore(){
  pageObserver?.disconnect();updateMore();
  if(nextPage!==null&&!busy&&emptyPages<2&&active()){if(kind==='Image'&&results.children.length<8)void loadNext(false);else pageObserver?.observe(tail);}
 }
 async function loadNext(manual){
  if(!active()||busy||nextPage===null||(!manual&&emptyPages>=2))return;
  const id=rev,p=nextPage,q=query;busy=true;pageObserver?.disconnect();updateMore();more.textContent='Loading…';
  try{
   const data=await openverseStock(q,p);
   if(id!==rev||!active())return;
   const added=await addItems(data.items,id);if(id!==rev||!active())return;nextPage=data.nextPage;emptyPages=added?0:emptyPages+1;
   if(!results.children.length&&nextPage===null)status.textContent='No matching media found. Your search was not blocked.';
   else status.textContent=results.children.length+' results'+(nextPage===null?' · End of available results':'');
   busy=false;watchMore();
  }catch(e){
   if(id!==rev||!active())return;
   busy=false;emptyPages=2;updateMore();more.textContent='Retry loading more';status.textContent=message(e);
  }
 }
 async function search(){
  const q=field.value.trim(),id=++rev;clearResults();
  if(stockBlocked(q)){status.textContent='This search is blocked by SafeSearch.';return;}
  status.textContent='Searching…';busy=true;
  try{
   const data=await searchStock(kind,q);
   if(id!==rev||!active())return;
   await addItems(data.items,id);if(id!==rev||!active())return;nextPage=data.nextPage;query=data.query;emptyPages=0;busy=false;
   status.textContent=results.children.length?results.children.length+' results':nextPage!==null?'Looking for more matching results…':'No matching media found. Your search was not blocked. Try another search.';
   watchMore();
  }catch(e){if(id===rev&&active()){busy=false;status.textContent=message(e);updateMore();}}
 }
 field.oninput=()=>{++rev;clearResults();status.textContent=stockBlocked(field.value)?'This search is blocked by SafeSearch.':'Press Search to find safe media.';};
 field.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();search();}};
 function dispose(){if(disposed)return;disposed=true;++rev;clearResults();removal.disconnect();d.removeEventListener('close',dispose);}
 const removal=new MutationObserver(()=>{if(!results.isConnected)dispose();});
 panel.append(field,btn('Search',search),el('p','SafeSearch is on. Search online images, memes and stock media; video results currently use the approved collection.'),status,results,tail);
 removal.observe(panel,{childList:true});d.addEventListener('close',dispose,{once:true});field.focus();search();
}
export function openMediaPicker(kind,onAdd,initialSource=''){const {d,body,close}=dialog('Add '+kind),choices=el('div',undefined,'cm-media-options'),panel=el('div');body.append(el('p','Choose where to get your '+kind.toLowerCase()+'. Each option works a little differently.','cm-picker-intro'),choices,panel);const option=(label,description,fn)=>{const b=btn('',fn);b.className='cm-media-option';b.append(el('strong',label),el('span',description));return b;};const add=m=>{if(d.open){onAdd(m);close();}};function file(camera){
 panel.replaceChildren();
 const input=el('input'),status=el('p','Choose a file below.');input.type='file';input.accept=kind==='Image'?'image/*,.png,.jpg,.jpeg,.webp,.heic,.heif,.bmp,.gif,.avif':'video/*';
 input.setAttribute('aria-label',camera?'Capture '+kind.toLowerCase():'Choose '+kind.toLowerCase()+' file');
 if(camera)input.setAttribute('capture','environment');
 status.setAttribute('role','status');panel.append(input,status);
 input.onchange=async()=>{
  const f=input.files?.[0];if(!f)return;
  input.disabled=true;status.textContent='Processing '+kind.toLowerCase()+'…';
  try{
   const blob=kind==='Image'?await deadline(prepareImage(f),45000,'Image processing timed out. Try a smaller image.'):f;
   const duration=kind==='Image'?0:await inspect(blob,kind),url='local:'+crypto.randomUUID(),entry={blob,duration};
   if(!d.open||!input.isConnected)return;
   if(kind==='Image'){rememberImage(url,entry);void put(url,entry).catch(()=>{});}
   else await put(url,entry);
   if(d.open&&input.isConnected)add({kind,url});
  }catch(e){status.textContent='Could not add '+kind.toLowerCase()+': '+(e?.message||'Unknown error')+' Choose another file to retry.';}
  finally{input.disabled=false;input.value='';}
 };
 // Keep the native file control visible so choosing a file works even if the
 // browser ignores the programmatic click, including mobile Safari.
 try{input.click();}catch{}
}
choices.append(option('Upload from device',kind==='Image'?'Choose a file. It will sync when you publish your post.':'Choose a file from your device. Only this browser can view it.',()=>file(false)),option(kind==='Image'?'Take photo':'Record video',kind==='Image'?'Take a new picture. It will sync when you publish your post.':'Record a new clip with your camera. Saved on this browser only.',()=>file(true)),option('Upload from URL (OG method)','Paste a direct media link to share it with other users.',()=>{panel.replaceChildren();const field=el('input'),status=el('p');field.type='url';field.placeholder='https://…';panel.append(field,btn('Add link',async()=>{const url=http(field.value.trim());if(!url){status.textContent='Enter a valid HTTP(S) URL.';return;}try{if(kind==='Video'){status.textContent='Checking duration…';await checkVideo({url});}add({kind,url});}catch(e){status.textContent=e.message+' Use a direct video file URL.';}}),status);field.focus();}),option('Browse stock '+(kind==='Image'?'images':'videos'),kind==='Image'?'Search online images and memes with SafeSearch enabled.':'Find clips from the approved stock video collection.',()=>openStockPanel(kind,d,panel,add)));choices.append(option('Liam Library','Browse community '+(kind==='Image'?'images':'videos')+' or submit your own for moderator approval.',()=>openLeonLibrary(d,panel,add,stockBlocked,kind)));if(initialSource==='stock')choices.children[3]?.click();if(initialSource==='library')choices.lastElementChild?.click();body.append(el('p','Uploaded photos sync when posted. URL images display automatically. Device images: up to 100 MB before compression; images are converted to PNG and compressed to 256 KiB; animated GIFs become static. Device videos remain local (up to 60 seconds).'));}
// Standalone static drawings. No source media or rendered sketch upload.
export function openSketch(onSave,existing){
 const {d,body,close}=dialog('Create sketch'),canvas=el('canvas',undefined,'cm-blank-canvas'),tools=el('div',undefined,'cm-tools'),notice=el('p','', 'cm-sketch-notice');
 canvas.width=900;canvas.height=600;canvas.setAttribute('aria-label','Blank drawing canvas');
 const strokes=structuredClone(valid(existing?.sketch).filter(s=>s.length===5).map(s=>[s[0],s[1],0,600,s[4]])),redo=[];
 let current=null,pointer=null,color='#111111',width=4;
 const redraw=()=>paint(canvas,strokes);
 const stop=()=>{current=null;pointer=null;};
 const undo=()=>{stop();if(strokes.length)redo.push(strokes.pop());redraw();notice.textContent='';};
 const redoStroke=()=>{stop();if(redo.length)strokes.push(redo.pop());redraw();};
 for(const v of colors){const b=btn('',()=>{color=v;tools.querySelectorAll('[data-color]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));});b.dataset.color=v;b.style.background=v;b.setAttribute('aria-label','Brush '+v);b.setAttribute('aria-pressed',String(v===color));tools.append(b);}
 const size=el('input');size.type='range';size.min='1';size.max='12';size.value='4';size.setAttribute('aria-label','Brush size');size.oninput=()=>width=Number(size.value);
 const label=el('label','Brush size ');label.append(size);
 tools.append(label,btn('Undo',undo),btn('Redo',redoStroke),btn('Clear',()=>{stop();if(strokes.length&&!confirm('Clear this drawing?'))return;strokes.length=0;redo.length=0;redraw();notice.textContent='';}));
 const point=e=>{const r=canvas.getBoundingClientRect();return [Math.round(Math.max(0,Math.min(1,(e.clientX-r.left)/r.width))*999),Math.round(Math.max(0,Math.min(1,(e.clientY-r.top)/r.height))*999)];};
 canvas.onpointerdown=e=>{
  if(pointer!==null||e.button!==0)return;
  if(strokes.length>=48){notice.textContent='Maximum 48 strokes. Undo or clear some strokes to continue.';return;}
  e.preventDefault();pointer=e.pointerId;canvas.setPointerCapture(pointer);current=[color,width,0,600,point(e)];strokes.push(current);redo.length=0;notice.textContent='';redraw();
 };
 canvas.onpointermove=e=>{
  if(!current||e.pointerId!==pointer)return;
  const p=point(e),a=current[4];if(Math.hypot(p[0]-a[a.length-2],p[1]-a[a.length-1])<5)return;
  if(a.length>=160){
   if(strokes.length>=48){notice.textContent='Drawing limit reached. Undo a stroke to continue.';stop();return;}
   current=[color,width,0,600,a.slice(-2)];strokes.push(current);
  }
  current[4].push(...p);redraw();
 };
 canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=e=>{if(e.pointerId===pointer)stop();};
 const save=btn(existing?'Save sketch':'Add sketch to post',()=>{stop();if(!strokes.length){notice.textContent='Draw something first.';return;}const item={kind:'Sketch',url:'blank',sketch:structuredClone(valid(strokes))};if(encodeMeta(item).length>20000){notice.textContent='This drawing is too detailed to share. Undo some strokes and try again.';return;}close();onSave(item);});
 body.append(el('p','Draw on a blank canvas with your mouse, finger, or stylus. No image or video is needed.'),tools,canvas,notice,save);redraw();
}
function renderStandaloneSketch(r,m){
 const strokes=valid(m.sketch).filter(s=>s.length===5).map(s=>[s[0],s[1],0,600,s[4]]);
 if(!strokes.length)return;
 const canvas=el('canvas',undefined,'cm-blank-canvas cm-post-sketch');canvas.width=900;canvas.height=600;canvas.setAttribute('aria-label','Shared sketch');
 paint(canvas,strokes);r.append(el('p','Sketch','cm-sketch-label'),canvas);
 r.append(btn('Save sketch',()=>{const out=el('canvas');out.width=canvas.width;out.height=canvas.height;const ctx=out.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,out.width,out.height);ctx.drawImage(canvas,0,0);out.toBlob(blob=>{if(!blob)return;const u=URL.createObjectURL(blob),a=el('a');a.href=u;a.download='iliam-sketch.png';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);},'image/png');}));
}
export function encodeMeta(m){const a={};if(m.credit)a.credit=m.credit;if(m.sketch?.length&&!isDeviceMedia(m.url))a.sketch=valid(m.sketch);if(!Object.keys(a).length)return '';return btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(a)))).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');}
export function decodeMeta(s){try{if(s.length>24000)return {};const a=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(s.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0))));return {sketch:valid(a.sketch),credit:Array.isArray(a.credit)&&a.credit.length===3&&a.credit.every(v=>typeof v==='string')&&http(a.credit[2])?a.credit.map(v=>v.slice(0,500)):undefined};}catch{return {};}}
const tracked=new Map();
function release(r){const u=tracked.get(r);if(u){URL.revokeObjectURL(u);tracked.delete(r);}}
async function hydrate(r){let m;try{m=JSON.parse(r.dataset.cmMedia);}catch{return;}if(m?.kind==='Sketch'&&m.url==='blank'){renderStandaloneSketch(r,m);return;}if(!m||!['Image','Video'].includes(m.kind)||!(http(m.url)||isDeviceMedia(m.url)||isLibraryMedia(m.url,m.kind)||isSharedImage(m.url,m.kind)||isMessageImage(m.url,m.kind)))return;if(m.kind==='Image'&&http(m.url)&&!isLibraryMedia(m.url,m.kind)){const n=node('Image'),status=el('p','Loading image…');n.referrerPolicy='no-referrer';r.append(status);try{await load(n,http(m.url),'Image');if(!r.isConnected)return;const s=valid(m.sketch),{wrap,c,fit}=stage(n,'Image',s);r.insertBefore(wrap,status);fit();if(!s.length)c.hidden=true;status.remove();}catch(e){status.textContent='Image unavailable. ';const a=el('a','Open original');a.href=http(m.url);a.target='_blank';a.rel='noopener noreferrer';status.append(a);}if(m.credit){const a=el('a',m.credit[0]+' · '+m.credit[1]);a.href=http(m.credit[2]);a.target='_blank';a.rel='noopener noreferrer';r.append(a);}return;}const text=el('p',isDeviceMedia(m.url)?'Device-only '+m.kind.toLowerCase():m.kind+' attachment'),b=btn('Preview',()=>open(true)),status=el('p');const preview=el('div',undefined,'cm-download-preview'),fog=el('div',undefined,'cm-download-fog');preview.append(fog,text,b);r.append(preview,status);if(m.credit){const a=el('a',m.credit[0]+' · '+m.credit[1]);a.href=http(m.credit[2]);a.target='_blank';a.rel='noopener noreferrer';r.append(a);}async function open(allow){b.disabled=true;if(allow){preview.classList.add('cm-downloading');preview.setAttribute('aria-busy','true');b.textContent='Loading preview…';}try{const entry=isMessageImage(m.url,m.kind)?messageImageEntries.get(r):allow?await download(m):isLibraryMedia(m.url)?null:await get(m.url);if(!entry?.blob){if(isMessageImage(m.url,m.kind)){b.hidden=true;status.textContent='Image is missing from this message.';}if(isDeviceMedia(m.url)){b.hidden=true;status.textContent='Only available on the original browser.';}return;}if(!r.isConnected)return;const u=URL.createObjectURL(entry.blob);tracked.set(r,u);const n=node(m.kind),s=valid(m.sketch||entry.sketch);await load(n,u,m.kind);if(!r.isConnected){release(r);return;}const {wrap,c,fit}=stage(n,m.kind,s);if(allow)wrap.classList.add('cm-reveal');r.insertBefore(wrap,preview);fit();preview.replaceWith(text);if(!s.length)c.hidden=true;b.hidden=true;text.textContent=(isMessageImage(m.url,m.kind)||isSharedImage(m.url,m.kind))?'Synced image':isLibraryMedia(m.url)?'Liam Library '+m.kind.toLowerCase():'Saved on this device';status.textContent='';r.append(btn('Save file',()=>{const a=el('a');a.href=u;a.download='iliam-'+m.kind.toLowerCase();a.click();}));}catch(e){release(r);status.textContent=e.message;if(http(m.url)){const a=el('a','Open original');a.href=http(m.url);a.target='_blank';a.rel='noopener noreferrer';status.append(' ',a);}}finally{b.disabled=false;preview.classList.remove('cm-downloading');preview.removeAttribute('aria-busy');b.textContent='Preview';}}await open(isSharedImage(m.url,m.kind)||isMessageImage(m.url,m.kind));}
export function installMediaViewer(){if(window.__iliamMediaViewerInstalled)return;window.__iliamMediaViewerInstalled=true;const scan=()=>{for(const r of tracked.keys())if(!r.isConnected)release(r);document.querySelectorAll('[data-cm-media]:not([data-cm-ready])').forEach(r=>{r.dataset.cmReady='1';hydrate(r);});};new MutationObserver(scan).observe(document.body,{childList:true,subtree:true});scan();const b=btn('Clear downloaded media',async()=>{if(confirm('Delete all downloaded media and device-only sketches on this browser?')){try{await disk('readwrite',s=>s.clear());location.reload();}catch(e){alert(e.message);}}});b.className='cm-clear';document.getElementById('postMediaChips')?.after(b);}

export function mountGalleryBrowser(kind,panel,source,onAdd){const lifecycle=new EventTarget();Object.defineProperty(lifecycle,'open',{get:()=>panel.isConnected});if(source==='stock')openStockPanel(kind,lifecycle,panel,onAdd);else openLeonLibrary(lifecycle,panel,onAdd,stockBlocked,kind);return ()=>lifecycle.dispatchEvent(new Event('close'));}
