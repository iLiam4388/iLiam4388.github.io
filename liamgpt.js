import {initializeApp} from 'https://www.gstatic.com/firebasejs/12.2.1/firebase-app.js';
import {getAuth,onAuthStateChanged} from 'https://www.gstatic.com/firebasejs/12.2.1/firebase-auth.js';
import {getFirestore,doc,onSnapshot} from 'https://www.gstatic.com/firebasejs/12.2.1/firebase-firestore.js';
import {firebaseConfig} from './firebase-config.js';
const app=initializeApp(firebaseConfig),auth=getAuth(app),roleDb=getFirestore(app),backend='https://iliam-payments.onrender.com';
const $=id=>document.getElementById(id);
const SVG='http://www.w3.org/2000/svg';
function icon(name){const s=document.createElementNS(SVG,'svg'),u=document.createElementNS(SVG,'use');s.setAttribute('class','lg-icon');s.setAttribute('viewBox','0 0 24 24');s.setAttribute('fill','none');s.setAttribute('stroke','currentColor');s.setAttribute('stroke-width','1.75');s.setAttribute('stroke-linecap','round');s.setAttribute('stroke-linejoin','round');s.setAttribute('aria-hidden','true');u.setAttribute('href','#lg-'+name);s.append(u);return s;}
function label(el,name,text){el.replaceChildren(icon(name),document.createTextNode(text));}

let user=null,chats=[],active=null,mode='auto',ready=false,busy=false,remaining=null,epoch=0,dbPromise=null,saveQueue=Promise.resolve(),urls=[],limits={text:0,image:0},loaded=false,localCache=[];
let quotaRequest=null,quotaEpoch=0,stopRoleWatch=null,usageFailed=false;
let pro=false,adminPro=false,accessKnown=false,modelChoice='free',billing=null,billingBusy=false,retry=null;
const liveBackend='https://iliam-payments-live.onrender.com';
const clock=()=>Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC';
function dbOpen(){
 if(!dbPromise){
  dbPromise=new Promise((resolve,reject)=>{
   const r=indexedDB.open('liamgpt-local',1);
   let blocked=false;
   r.onupgradeneeded=()=>r.result.createObjectStore('accounts');
   r.onsuccess=()=>{
    const db=r.result;
    if(blocked){db.close();return;}
    db.onversionchange=()=>{db.close();dbPromise=null;};
    resolve(db);
   };
   r.onerror=()=>reject(r.error);
   r.onblocked=()=>{blocked=true;reject(Error('Local image cache is busy.'));};
  }).catch(e=>{dbPromise=null;throw e;});
 }
 return dbPromise;
}
async function load(uid){const db=await dbOpen();return new Promise((resolve,reject)=>{const r=db.transaction('accounts').objectStore('accounts').get(uid);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}
function persistLocal(){
 if(!user)return Promise.resolve(false);
 const uid=user.uid,snapshot=structuredClone({chats:localCache,active});
 saveQueue=saveQueue.then(async()=>{
  const db=await dbOpen();
  await new Promise((resolve,reject)=>{
   const t=db.transaction('accounts','readwrite');
   t.oncomplete=resolve;
   t.onabort=()=>reject(t.error);
   t.objectStore('accounts').put(snapshot,uid);
  });
  return true;
 }).catch(()=>false);
 return saveQueue;
}
function selected(){return chats.find(c=>c.id===active);}
// Only a successful authoritative list may evict a cached conversation and its images.
function reconcileLocal(list){const ids=new Set(list.map(c=>c.id));localCache=localCache.filter(c=>ids.has(c.id));if(active&&!ids.has(active))active=null;return persistLocal();}
function cacheChat(c){const old=localCache.findIndex(x=>x.id===c.id);const clone=structuredClone(c);if(old<0)localCache.push(clone);else localCache[old]=clone;return persistLocal();}
function history(c){const out=[];if(!Array.isArray(c?.messages))return out;let bytes=0;for(let i=c.messages.length-2;i>=0&&out.length<32;i-=2){const pair=c.messages.slice(i,i+2).map(m=>({role:m.role,content:m.text}));const size=pair.reduce((n,m)=>n+new TextEncoder().encode(m.content).length,0);if(pair.some(m=>m.content.length>16000)||bytes+size>24000)break;out.unshift(...pair);bytes+=size;}return out;}
function setSidebar(show){document.querySelector('.layout').classList.toggle('collapsed',!show);$('toggle-history').setAttribute('aria-expanded',String(show));}
$('toggle-history').onclick=()=>setSidebar($('toggle-history').getAttribute('aria-expanded')!=='true');setSidebar(!matchMedia('(max-width:650px)').matches);
function usagePlaceholder(signedIn,failed){return !signedIn?'Sign in to see your usage.':failed?'Usage temporarily unavailable.':'Checking usage…';}
function validUsage(s){return ['text','image'].every(k=>Number.isFinite(s?.remaining?.[k])&&Number.isFinite(s?.limits?.[k]));}
function renderUsage(){$('quota').replaceChildren();$('quota-note').hidden=!remaining;if(!remaining){$('quota').textContent=usagePlaceholder(!!user,usageFailed);return;}for(const [k,max,label] of [['text',limits.text,'Messages'],['image',limits.image,'Images']]){const row=document.createElement('div');row.className='usage-row';row.textContent=label+': '+remaining[k]+' / '+max+' available';const meter=document.createElement('div'),fill=document.createElement('span');meter.className='meter';fill.style.width=Math.max(0,Math.min(100,remaining[k]/Math.max(1,max)*100))+'%';meter.append(fill);row.append(meter);$('quota').append(row);}}
function update(){const c=selected(),readOnly=c?.readOnly===true;$('read-only-note').hidden=!readOnly;$('retry').hidden=readOnly||!retry||retry.chatId!==active||retry.mode!==mode||retry.prompt!==$('prompt').value.trim();$('retry').disabled=readOnly||busy||!ready||!loaded||(mode==='auto'?(remaining?.text===0&&remaining?.image===0):remaining?.[mode]===0);$('model-select').disabled=!user||!loaded||busy||billingBusy;$('upgrade-pro').disabled=billingBusy||!!user&&!accessKnown;syncModelUI();$('send').disabled=readOnly||!ready||!loaded||!c||busy||(mode==='auto'?(remaining?.text===0&&remaining?.image===0):remaining?.[mode]===0);$('new-chat').disabled=!user||!loaded||busy;$('delete-chat').disabled=!c||busy||!loaded;$('rename-chat').disabled=!c||busy||!loaded;$('memory-chat').disabled=!c||busy||!loaded;$('auto-mode').disabled=busy;$('char-count').textContent=$('prompt').value.length+' / 1000';$('text-mode').disabled=busy;$('image-mode').disabled=busy;$('prompt').disabled=readOnly||!user||busy||!loaded;renderUsage();}
function textContent(el,value){const pieces=value.split(/(```[\s\S]*?```)/g);for(const piece of pieces){if(piece.startsWith('```')&&piece.endsWith('```')){const p=document.createElement('pre');p.textContent=piece.slice(3,-3).replace(/^[a-zA-Z0-9_+-]+\n/,'');el.append(p);}else{const lines=piece.split(/(\*\*[^*]+\*\*)/g);for(const part of lines){if(part.startsWith('**')&&part.endsWith('**')){const b=document.createElement('strong');b.textContent=part.slice(2,-2);el.append(b);}else el.append(document.createTextNode(part));}}}}
function labelAction(el,name,text){label(el,name,text);}
async function verifiedImage(blob){
 if(!(blob instanceof Blob)||!/^image\/(jpeg|png|webp|gif|avif)$/i.test(blob.type)||blob.size<100||blob.size>=8*1024*1024)throw Error('The image response was missing or invalid.');
 const url=URL.createObjectURL(blob),img=new Image();
 try{img.src=url;await img.decode();if(!img.naturalWidth||!img.naturalHeight)throw Error('Empty image');return blob;}
 catch{throw Error('The returned image could not be displayed.');}
 finally{URL.revokeObjectURL(url);}
}
function imageFromResponse(raw){
 if(typeof raw!=='string'||raw.length<100||raw.length>=8*1024*1024)throw Error('The image response was missing or invalid.');
 const match=raw.match(/^data:(image\/(?:jpeg|png|webp|gif|avif));base64,(.*)$/is);
 const bytes=Uint8Array.from(atob(match?match[2]:raw),x=>x.charCodeAt(0));
 const type=match?match[1]:bytes[0]===137&&bytes[1]===80?'image/png':bytes[0]===82&&bytes[8]===87?'image/webp':'image/jpeg';
 return verifiedImage(new Blob([bytes],{type}));
}
function bubble(m){const el=document.createElement('article'),label=document.createElement('div'),content=document.createElement('div');el.className='bubble'+(m.role==='user'?' mine':'');label.className='sender';label.append(icon(m.role==='user'?'user':'spark'),document.createTextNode(m.role==='user'?'You':'LiamGPT'));content.className='content';const isImage=m.kind==='image'||m.image instanceof Blob;textContent(content,isImage?(m.image instanceof Blob?'Loading image…':'Image unavailable on this device.'):m.text);el.append(label,content);if(m.image instanceof Blob){const url=URL.createObjectURL(m.image);urls.push(url);const img=document.createElement('img');img.alt='Generated image';el.append(img);const actions=document.createElement('div'),link=document.createElement('a');actions.className='actions';link.href=url;link.download='liamgpt-image.'+(m.image.type.split('/')[1]==='jpeg'?'jpg':m.image.type.split('/')[1]);labelAction(link,'download','Download image');actions.append(link);el.append(actions);link.hidden=true;img.onload=()=>{content.textContent='Generated image';link.hidden=false;};img.onerror=()=>{content.textContent='Image could not be displayed. Reload the conversation to try again.';img.hidden=true;link.hidden=true;};img.src=url;}else if(isImage){const actions=document.createElement('div'),again=document.createElement('button');actions.className='actions';again.type='button';labelAction(again,'image','Retry loading image');again.disabled=busy;again.onclick=()=>void selectCloud(active);actions.append(again);el.append(actions);}else if(m.role==='assistant'){const actions=document.createElement('div'),copy=document.createElement('button');actions.className='actions';labelAction(copy,'copy','Copy');copy.onclick=async()=>{try{await navigator.clipboard.writeText(m.text);labelAction(copy,'check','Copied');}catch{labelAction(copy,'copy','Copy unavailable');}};actions.append(copy);el.append(actions);}return el;}
function render(pending,pendingMode=mode){for(const url of urls)URL.revokeObjectURL(url);urls=[];const c=selected();$('chat-title').textContent=c?.title||'New conversation';$('chats').replaceChildren();for(const item of chats){const b=document.createElement('button');b.className='chat-entry';label(b,'chat',item.title);b.setAttribute('aria-current',String(item.id===active));b.disabled=busy;b.onclick=()=>{if(!busy)void selectCloud(item.id);};$('chats').append(b);}
 const root=$('messages');root.replaceChildren();if(!c?.messages?.length&&!pending){const empty=document.createElement('div');empty.className='empty';const h=document.createElement('h2');h.textContent='What’s on your mind?';const p=document.createElement('p');p.textContent='Ask LiamGPT anything. Auto mode chooses chat or image generation from your request.';const emblem=document.createElement('div');emblem.className='empty-logo';emblem.append(icon('spark'));empty.append(emblem,h,p);const examples=document.createElement('div');examples.className='examples';for(const [ic,title,kind,prompt] of [['chat','Explore an idea','auto','Explain something interesting about space.'],['edit','Help me write','auto','Help me write a short story.']]){const b=document.createElement('button');b.type='button';label(b,ic,title);b.disabled=!user||busy||!loaded;b.onclick=()=>{setMode(kind);$('prompt').value=prompt;update();$('prompt').focus();};examples.append(b);}empty.append(examples);root.append(empty);}else for(const m of c?.messages||[])root.append(bubble(m));
 if(pending){const wait=bubble({role:'assistant',text:pendingMode==='image'?'Creating your image…':pendingMode==='auto'?'Auto is processing your request…':'Thinking…'});wait.classList.add('pending');wait.setAttribute('aria-busy','true');wait.querySelector('.actions')?.remove();const dots=document.createElement('span');dots.className='typing';dots.setAttribute('aria-hidden','true');for(let i=0;i<3;i++)dots.append(document.createElement('i'));wait.append(dots);root.append(bubble({role:'user',text:pending}),wait);}
 const total=c?.messages?.length||0,used=c?history(c).length:0;$('context-note').textContent=total>used?'Using '+used+' recent messages · older messages saved in Firebase':(c?.memory?'Conversation memory bank active':'Conversation-only memory');root.scrollTop=root.scrollHeight;update();}
async function api(account,path,body){
 const token=await account.getIdToken(),url=(path.startsWith('/pro/')?liveBackend:backend)+path;
 const read=!body;
 for(let attempt=0;attempt<(read?3:1);attempt++){
  try{
   const res=await fetch(url,{method:read?'GET':'POST',headers:{Authorization:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(read?90000:180000)});
   const data=await res.json().catch(()=>null);
   if(!res.ok||!data){const e=Error(data?.error||'Server HTTP '+res.status);e.remaining=data?.remaining;e.readOnly=data?.readOnly===true;e.transient=[408,429,502,503,504].includes(res.status)||(!data&&res.ok);throw e;}
   return data;
  }catch(e){
   if(!read||attempt===2||!(e.transient||e.name==='TimeoutError'||e.name==='TypeError'||e.name==='AbortError'))throw e;
   if(user===account&&!loaded)$('status').textContent='Server is starting… reconnecting automatically.';
   await new Promise(resolve=>setTimeout(resolve,1500*(attempt+1)));
  }
 }
}
async function action(account,kind,id,extra={}){return api(account,'/ai-test/chat-action',{action:kind,id,...extra});}
function hydrate(meta,turns){
 const old=localCache.find(c=>c.id===meta.id),messages=[];
 for(const t of turns){const pos=messages.length;messages.push({role:'user',text:t.prompt});const m={role:'assistant',text:t.answer,kind:t.kind,seq:t.seq};
  const prev=old?.messages?.[pos+1];if(t.kind==='image'&&prev?.image instanceof Blob&&old.messages[pos]?.text===t.prompt&&(prev.seq===undefined||prev.seq===t.seq)&&(prev.text===t.answer||prev.seq===t.seq))m.image=prev.image;
  messages.push(m);}
 return {...meta,messages};
}
async function migrate(account,known,guard){
 const key='liamgpt-cloud-migrated-v1:'+account.uid;
 try{if(localStorage.getItem(key)==='1')return false;}catch{}
 let changed=false;
 const existing=new Set(known.map(x=>x.id));
 for(const c of localCache){
  if(!guard())return;
  if(!c||typeof c.id!=='string'||!Array.isArray(c.messages)||!c.messages.length)continue;
  if(existing.has(c.id)&&!known.find(x=>x.id===c.id)?.localImport)continue;
  let ok=true;
  for(let i=0;i+1<c.messages.length;i+=2){
   const u=c.messages[i],a=c.messages[i+1];if(u?.role!=='user'||a?.role!=='assistant'||typeof u.text!=='string'||typeof a.text!=='string')break;
   const kind=a.image instanceof Blob||u.text.startsWith('[Image request]')?'image':'text';
   const result=await action(account,'import',c.id,{title:c.title,offset:i/2,turn:{prompt:u.text,answer:a.text,kind}});
   if(!result.imported){ok=false;break;}changed=true;if(!guard())return;
  }
  if(!ok)continue;
 }
 if(guard())try{localStorage.setItem(key,'1');}catch{}
 return changed;
}
async function reloadList(account){const data=await api(account,'/ai-test/chats');return Array.isArray(data.chats)?data.chats:[];}
async function fetchMissingChatImages(account,c,guard=()=>true){
 const pending=c.messages.filter(m=>m.kind==='image'&&!(m.image instanceof Blob)&&Number.isSafeInteger(m.seq));
 if(!pending.length||!guard())return;
 let token;try{token=await account.getIdToken();}catch{return;}
 let next=0;
 await Promise.all(Array.from({length:Math.min(3,pending.length)},async()=>{
  while(guard()&&next<pending.length){const m=pending[next++];try{const res=await fetch(backend+'/ai-test/image/'+encodeURIComponent(c.id)+'/'+m.seq,{headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(45000)});if(res.ok&&/^image\/(jpeg|png|webp|gif|avif)(?:;|$)/i.test(res.headers.get('content-type')||'')){const image=await verifiedImage(await res.blob());if(guard())m.image=image;}}catch{}}
 }));
}
async function loadCloud(account,id,withImages=true){
 const data=await action(account,'get',id),c=hydrate(data.chat,data.turns);
 if(withImages)await fetchMissingChatImages(account,c);
 return c;
}
function install(c){const i=chats.findIndex(x=>x.id===c.id);if(i<0)chats.unshift(c);else chats[i]=c;if(active!==c.id)retry=null;active=c.id;return cacheChat(c);}
async function selectCloud(id){
 if(!user||busy||!loaded)return;const account=user,token=epoch;busy=true;update();$('status').textContent='Loading conversation…';
 try{const [list,c]=await Promise.all([reloadList(account),loadCloud(account,id)]);if(token!==epoch)return;chats=list;reconcileLocal(list);if(!list.some(x=>x.id===c.id))throw Error('This conversation expired under the 20-chat retention limit. Select a newer conversation.');install(c);$('prompt').value='';$('status').textContent='';if(matchMedia('(max-width:650px)').matches)setSidebar(false);}
 catch(e){if(token===epoch)$('status').textContent=e.message;}
 finally{if(token===epoch){busy=false;render();}}
}
async function createCloud(account){const id=crypto.randomUUID(),data=await action(account,'create',id);if(user?.uid===account.uid&&Array.isArray(data.chats)){chats=data.chats;reconcileLocal(chats);}return {...data.chat,messages:[]};}
// The server is authoritative: refresh without resetting already consumed usage.
async function refreshAllowance(){
 if(!user||!loaded||busy||document.hidden)return;
 const account=user,id=epoch;
 if(quotaRequest&&quotaEpoch===id)return quotaRequest;
 quotaEpoch=id;
 const pending=(async()=>{try{
  // Retry an unfinished Stripe checkout verification before reading new quotas.
  await checkProReturn(account,id);
  if(id!==epoch||busy)return;
  const s=await api(account,'/ai-test/status');
  if(id!==epoch||busy)return;
  if(!validUsage(s)){usageFailed=true;update();return;}
  usageFailed=false;
  remaining=s.remaining;limits=s.limits;pro=s.pro===true;adminPro=s.adminPro===true;accessKnown=true;ready=s.configured===true;
  if(!pro)modelChoice='free';
  if(ready&&/unavailable|server|timed out|not configured/i.test($('status').textContent))$('status').textContent='';
  update();
 }catch(e){console.warn('Allowance refresh unavailable',e);}})();
 quotaRequest=pending;
 try{await pending;}finally{if(quotaRequest===pending)quotaRequest=null;}
}
// Role changes are hints to refresh, never authority to grant access.
// Only the authenticated backend decides entitlements and remaining credits.
function watchAdminRole(account,id){
 let previous;
 stopRoleWatch=onSnapshot(doc(roleDb,'admins',account.uid),{includeMetadataChanges:true},snapshot=>{
  if(id!==epoch||snapshot.metadata.fromCache||snapshot.metadata.hasPendingWrites)return;
  const present=snapshot.exists(),changed=previous===undefined?present!==adminPro:present!==previous;
  previous=present;
  if(!changed)return;
  // A role change during a pending read must get a fresh read afterwards.
  void (async()=>{if(quotaRequest&&quotaEpoch===id)await quotaRequest;if(id===epoch)await refreshAllowance();})();
 },error=>console.warn('Role watch unavailable; using periodic allowance refresh',error));
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)void refreshAllowance();});
window.addEventListener('focus',()=>void refreshAllowance());
window.addEventListener('online',()=>void refreshAllowance());
setInterval(()=>void refreshAllowance(),60000);
onAuthStateChanged(auth,async account=>{
 const id=++epoch;if(stopRoleWatch){stopRoleWatch();stopRoleWatch=null;}user=account;mode='auto';retry=null;pro=false;adminPro=false;accessKnown=false;modelChoice='free';billing=null;billingBusy=false;$('pro-dialog').close();chats=[];localCache=[];active=null;busy=false;ready=false;loaded=false;remaining=null;usageFailed=false;limits={text:0,image:0};$('prompt').value='';$('login').hidden=!!account;setMode('auto');render();
 if(!account){$('status').textContent='Sign in to iLiam to start chatting.';return;}
 $('status').textContent='Connecting to LiamGPT… the server may need time to wake up.';
 // Start independent requests together. A checkout return must verify before status.
 const listRequest=reloadList(account).then(value=>({value}),error=>({error}));
 const statusRequest=(async()=>{
  try{
   await checkProReturn(account,id);if(id!==epoch)return {};
   const value=await api(account,'/ai-test/status');
   if(!validUsage(value))throw Error('Could not check daily usage. Retrying automatically.');
   if(id===epoch){remaining=value.remaining;limits=value.limits;usageFailed=false;renderUsage();}
   return {value};
  }catch(error){
   if(id===epoch){usageFailed=true;renderUsage();}
   return {error};
  }
 })();
 let previous=null;try{previous=await load(account.uid);}catch(e){if(id===epoch)$('status').textContent='Could not open the local image cache.';}
 if(id!==epoch)return;
 if(Array.isArray(previous?.chats))localCache=previous.chats;
 if(!localCache.length){try{const old=JSON.parse(sessionStorage.getItem('liamgpt-lab-chat-v2:'+account.uid)||'[]');if(Array.isArray(old)&&old.length&&old.length%2===0&&old.every((m,i)=>m?.role===(i%2?'assistant':'user')&&typeof m.content==='string')){const key='liamgpt-lab-import-id:'+account.uid;let chatId=sessionStorage.getItem(key);if(!chatId){chatId=crypto.randomUUID();sessionStorage.setItem(key,chatId);}localCache.push({id:chatId,title:'AI Lab conversation',messages:old.map(m=>({role:m.role,text:m.content}))});}}catch{}}
 try{
  const initial=await listRequest;if(id!==epoch)return;if(initial.error)throw initial.error;let list=initial.value;
  try{if(await migrate(account,list,()=>id===epoch))list=await reloadList(account);}catch(e){if(id!==epoch)return;console.warn('Local chat import interrupted; using cloud conversations',e);}
  if(id!==epoch)return;chats=list;reconcileLocal(list);
  const preferred=chats.find(c=>c.id===previous?.active)||chats[0];
  const c=preferred?await loadCloud(account,preferred.id,false):await createCloud(account);
  if(id!==epoch)return;install(c);loaded=true;render();
  // Restore image files after the conversation is usable; cached images already render.
  const stillCurrent=()=>id===epoch&&selected()===c;
  void fetchMissingChatImages(account,c,stillCurrent).then(()=>{if(stillCurrent()){cacheChat(c);if(!busy)render();}}).catch(()=>{});
  const status=await statusRequest;if(id!==epoch)return;if(status.error){$('status').textContent='Could not check daily usage. Retrying automatically.';void refreshAllowance();return;}const s=status.value;remaining=s.remaining;limits=s.limits||limits;pro=s.pro===true;adminPro=s.adminPro===true;accessKnown=true;modelChoice=pro?'pro':'free';ready=s.configured;$('status').textContent=ready?'':'AI not configured.';if(new URLSearchParams(location.search).get('upgrade')==='1')showUpgrade();
 }catch(e){if(id===epoch)$('status').textContent=e.message;}
 finally{if(id===epoch){update();if(loaded)watchAdminRole(account,id);}}
});
async function changeChat(fn){
 if(!user||!loaded||busy)return;const account=user,id=epoch;busy=true;update();
 try{await fn(account,()=>id===epoch);if(id===epoch)$('status').textContent='';}
 catch(e){if(id===epoch)$('status').textContent=e.message;}
 finally{if(id===epoch){busy=false;render();void refreshAllowance();}}
}
$('new-chat').onclick=()=>void changeChat(async(account,ok)=>{const c=await createCloud(account);if(!ok())return;install(c);$('prompt').value='';if(matchMedia('(max-width:650px)').matches)setSidebar(false);});
$('rename-chat').onclick=()=>{const c=selected();if(!c||busy)return;const next=prompt('Conversation name',c.title);if(next!==null&&next.trim())void changeChat(async(account,ok)=>{const r=await action(account,'rename',c.id,{title:next.trim().slice(0,80)});if(ok()){Object.assign(c,r.chat);cacheChat(c);}});};
$('delete-chat').onclick=()=>{const c=selected();if(!c||busy||!confirm('Delete this conversation and its memory from your account?'))return;void changeChat(async(account,ok)=>{await action(account,'delete',c.id);if(!ok())return;localCache=localCache.filter(x=>x.id!==c.id);persistLocal();const list=await reloadList(account);if(!ok())return;const next=list[0]?await loadCloud(account,list[0].id):await createCloud(account);if(ok()){if(list.length){chats=list;reconcileLocal(list);}install(next);}});};
$('memory-chat').onclick=()=>{const c=selected();if(!c||busy)return;$('memory-input').value=c.memory||'';$('memory-dialog').showModal();};
$('memory-cancel').onclick=()=>$('memory-dialog').close();
$('memory-form').onsubmit=e=>{e.preventDefault();const c=selected(),memory=$('memory-input').value;if(!c||busy)return;$('memory-dialog').close();void changeChat(async(account,ok)=>{const r=await action(account,'memory',c.id,{memory});if(ok()){Object.assign(c,r.chat);cacheChat(c);}});};
$('prompt').addEventListener('input',()=>{if(retry&&retry.prompt!==$('prompt').value.trim())retry=null;update();});
function setMode(next){if(mode!==next)retry=null;mode=next;for(const k of ['auto','text','image'])$(k+'-mode').setAttribute('aria-pressed',String(mode===k));$('prompt').placeholder=mode==='image'?'Describe anything to generate…':mode==='auto'?'Ask anything or request an image…':'Message LiamGPT…';update();}
for(const k of ['auto','text','image'])$(k+'-mode').onclick=()=>setMode(k);
$('prompt').addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();if(!$('send').disabled)$('form').requestSubmit();}});
$('retry').onclick=()=>{if(retry&&retry.chatId===active&&retry.mode===mode&&!busy){$('prompt').value=retry.prompt;update();$('form').requestSubmit();}};
$('form').onsubmit=async e=>{
 e.preventDefault();const prompt=$('prompt').value.trim(),c=selected();
 if(!prompt||!c||!ready||!loaded||busy||!user||$('send').disabled)return;
 const account=user,id=epoch,kind=mode,expectedCount=c.messages.length/2;
 retry=null;busy=true;$('prompt').value='';$('status').textContent=kind==='image'?'Generating your image…':kind==='auto'?'Auto is choosing the right response…':'Generating response…';render(prompt,kind);
 try{
  const r=await api(account,'/ai-test/generate',{kind,prompt,chatId:c.id,expectedCount,timezone:clock(),model:modelChoice});if(id!==epoch)return;
  if(!r?.turn||!['text','image'].includes(r.kind)||r.turn.kind!==r.kind||typeof r.turn.answer!=='string')throw Error('Unexpected AI response.');
  remaining=r.remaining;limits=r.limits||limits;pro=r.pro===true;adminPro=r.adminPro===true;if(!pro)modelChoice='free';
  const answer={role:'assistant',text:r.turn.answer,kind:r.kind,seq:r.turn.seq};
  if(r.kind==='image')answer.image=await imageFromResponse(r.image);
  if(id!==epoch)return;
  let localSave;
  if(c.messages.length/2===r.turn.seq){if(!c.messages.length&&c.title==='New conversation')c.title=prompt.slice(0,80);c.messages.push({role:'user',text:r.turn.prompt},answer);c.count=r.turn.seq+1;if(r.readOnly===true)c.readOnly=true;localSave=cacheChat(c);}
  else{const fresh=await loadCloud(account,c.id);if(id!==epoch)return;const m=fresh.messages[r.turn.seq*2+1];if(m&&answer.image)m.image=answer.image;localSave=install(fresh);}
  const savedLocally=r.kind==='image'?await localSave:false;
  if(id!==epoch)return;
  $('status').textContent=r.kind==='image'
   ? (!savedLocally&&!r.synced?'Image could not be saved. Download it before leaving.':
      !r.synced?'Image saved in this browser only.':
      !savedLocally?'Image synced, but this browser could not save a local copy.':
      kind==='auto'?'Auto selected Image generation.':'')
   : kind==='auto'?'Auto selected Chat.':'';
 }catch(e){
  if(id!==epoch)return;
  if(e.remaining)remaining=e.remaining;
  if(e.readOnly){c.readOnly=true;retry=null;cacheChat(c);$('status').textContent='';return;}
  // A timeout or malformed response might arrive after a turn has committed.
  // Check cloud history before enabling a retry so it cannot duplicate a saved image.
  let recovered=false,changed=false;
  try{
   const saved=await action(account,'get',c.id);if(id!==epoch)return;
   if(saved.turns?.length>expectedCount){
    const fresh=await loadCloud(account,c.id);if(id!==epoch)return;
    install(fresh);changed=true;
    const u=fresh.messages[expectedCount*2],a=fresh.messages[expectedCount*2+1];
    if(u?.text===prompt&&a){
     recovered=true;
     $('status').textContent=a.kind==='image'&&!(a.image instanceof Blob)?'The image could not be displayed. Use Retry loading image in the conversation.':'Recovered your response from the saved conversation.';
    }else $('status').textContent='Conversation changed on another device. Review it before sending again.';
   }
  }catch{}
  if(id!==epoch)return;
  try{const quota=await api(account,'/ai-test/status');if(id!==epoch)return;remaining=quota.remaining;limits=quota.limits||limits;pro=quota.pro===true;adminPro=quota.adminPro===true;if(!pro)modelChoice='free';}catch{}
  if(id!==epoch)return;
  if(!recovered&&!changed){$('prompt').value=prompt;retry={chatId:c.id,mode:kind,prompt};$('status').textContent=(e?.name==='TimeoutError'?'The request timed out.':e.message||'Generation failed.')+' Retry when ready.';}
 }finally{if(id===epoch){busy=false;render();$('prompt').focus();void refreshAllowance();}}
};
window.addEventListener('pagehide',e=>{if(!e.persisted)for(const url of urls)URL.revokeObjectURL(url);});

function syncModelUI(){
 $('model-select').value=modelChoice;
 $('model-caption').textContent=modelChoice==='pro'&&pro?'Powered by GPT-OSS 120B':'Powered by GPT-OSS 20B';
 $('upgrade-pro').classList.toggle('subscribed',pro);
 label($('upgrade-pro'),pro?'check':'spark',adminPro?'Pro included':pro?'Manage':'Upgrade');
}
function showUpgrade(){if(user&&!accessKnown)return;if(!$('pro-dialog').open)$('pro-dialog').showModal();$('pro-adult').checked=false;$('pro-adult-option').hidden=true;$('pro-purchase').hidden=adminPro;$('pro-sales-copy').hidden=adminPro;$('pro-purchase').disabled=true;$('pro-status').textContent=adminPro?'LiamGPT Pro is included with your Admin access.':user?'Checking subscription availability…':'Sign in to iLiam to upgrade.';void refreshBilling();}
async function refreshBilling(){
 if(!user)return;const account=user,id=epoch;
 try{const r=await api(account,'/pro/status');if(id!==epoch)return;billing=r;
  $('pro-purchase').hidden=adminPro&&!r.canManage;
  $('pro-sales-copy').hidden=adminPro||r.canManage;
  $('pro-purchase').textContent=r.canManage?'Manage subscription':'Subscribe for $2/month';
  $('pro-adult-option').hidden=adminPro||r.canManage||!r.checkoutEnabled||!r.needsAdultConfirmation;
  syncPurchaseButton();
  $('pro-status').textContent=adminPro?'LiamGPT Pro is included with your Admin access.'+(r.canManage?' You can manage your existing billing below.':''):r.canManage?(r.active?'Your subscription is active.':'Manage your billing or payment status.'):r.checkoutEnabled?'':'Checkout is not available for this account yet.';
 }catch(e){if(id===epoch)$('pro-status').textContent=adminPro?'LiamGPT Pro is included with your Admin access. Billing status is unavailable.':e.message;}
}
function syncPurchaseButton(){
 $('pro-purchase').disabled=billingBusy||!billing||(!billing.canManage&&(adminPro||!billing.checkoutEnabled||(billing.needsAdultConfirmation&&!$('pro-adult').checked)));
}
$('pro-adult').onchange=syncPurchaseButton;
$('upgrade-pro').onclick=showUpgrade;$('pro-close').onclick=()=>$('pro-dialog').close();
$('model-select').onchange=()=>{const desired=$('model-select').value;if(desired==='pro'&&!pro){$('model-select').value='free';showUpgrade();return;}modelChoice=desired;syncModelUI();};
$('pro-purchase').onclick=async()=>{if(!user||!billing||$('pro-purchase').disabled||billingBusy)return;const account=user,id=epoch;billingBusy=true;$('pro-purchase').disabled=true;update();try{const r=await api(account,billing.canManage?'/pro/portal':'/pro/checkout',billing.canManage?{}:{adultPurchaser:$('pro-adult').checked});if(id!==epoch)return;const url=new URL(r.url);if(url.protocol!=='https:'||!['checkout.stripe.com','billing.stripe.com'].includes(url.hostname))throw Error('Unexpected billing URL');location.assign(url.href);}catch(e){if(id===epoch)$('pro-status').textContent=e.message;}finally{if(id===epoch){billingBusy=false;update();syncPurchaseButton();}}};
async function checkProReturn(account,id){
 const q=new URLSearchParams(location.search);if(q.get('pro')!=='success'||!q.get('session_id'))return;
 try{const r=await api(account,'/pro/verify',{sessionId:q.get('session_id')});if(id!==epoch)return;if(r.active){historyReplace();$('status').textContent='LiamGPT Pro activated.';}}catch(e){if(id===epoch)$('status').textContent='Subscription verification pending. Refresh to retry.';}
}
function historyReplace(){const u=new URL(location.href);u.searchParams.delete('pro');u.searchParams.delete('session_id');window.history.replaceState(null,'',u);}

if(new URLSearchParams(location.search).get('upgrade')==='1')showUpgrade();
