function autoModReason(input) {
  const s = String(input).normalize('NFKC').toLowerCase().replace(/[\u200b-\u200f\u2060\ufeff]/g, '').replace(/\s+/g, ' ')
  if (/\b(?:kill yourself|kys|i(?:'ll| will) (?:kill|dox|swat) you)\b/.test(s)) return 'Remove threats or harassment.'
  if (/\b(?:send|give|share|dm|tell) (?:me |us )?(?:your |the )?(?:password|login code|verification code|2fa code)\b/.test(s)) return 'Do not request passwords or verification codes.'
  if (/(?:https?:\/\/|www\.)\S*(?:\s+\S+){0,12}/.test(s) && /\b(?:free robux|free nitro|claim your prize|double your crypto)\b/.test(s)) return 'Remove the suspicious promotion.'
  if ((s.match(/https?:\/\/|www\./g)||[]).length>4 || /(\S)\1{19,}|\b([a-z0-9]{2,})(?: \2){7,}\b/.test(s)) return 'Remove repeated text or excess links.'
  return ''
}
import {readMessages} from "./community-chat-storage.mjs?v=1";
import {notifyRetention} from './community-retention-client.js?v=1';
import {initializeApp} from "https://www.gstatic.com/firebasejs/12.2.1/firebase-app.js";
import {getAuth,onAuthStateChanged} from "https://www.gstatic.com/firebasejs/12.2.1/firebase-auth.js";
import {getFirestore,collection,doc,getDoc,addDoc,deleteDoc,onSnapshot,query,orderBy,limit,serverTimestamp} from "https://www.gstatic.com/firebasejs/12.2.1/firebase-firestore.js";
import {firebaseConfig} from "./firebase-config.js";
import {openMediaPicker,openSketch,encodeMeta,decodeMeta,isDeviceMedia,isLibraryMedia,isMessageImage,packMessageImages,bindMessageImage,installMediaViewer} from "./community-media.js?v=32";

const launcher=document.getElementById("iliam-public-chat-button");
if(launcher){
 const app=initializeApp(firebaseConfig),auth=getAuth(app),db=getFirestore(app);
 const root=document.createElement("section");
 root.id="iliam-public-chat";
 root.hidden=true;
 root.innerHTML=`
 <div class="pc-shell" role="dialog" aria-modal="true" aria-label="iLiam Public Chat">
  <header class="pc-header"><h2>iLiam Public Chat</h2><button type="button" id="pc-close" class="pc-btn">✕ Close</button></header>
  <button type="button" id="pc-unread-show" class="pc-btn pc-unread-show" hidden>Show unread messages</button>
  <div class="pc-history" id="pc-history" role="log" aria-live="polite"><p class="pc-info">Sign in to join Public Chat.</p></div>
  <div id="pc-reply-preview" class="pc-reply-preview" hidden><div><strong id="pc-reply-title"></strong><span id="pc-reply-quote"></span></div><button type="button" class="pc-btn" id="pc-cancel-reply">✕</button></div>
  <form id="pc-form" class="pc-composer">
   <button type="button" class="pc-btn pc-tool" id="pc-link" aria-label="Insert link" title="Insert link">🔗 <span class="media-label">Link</span></button>
   <button type="button" class="pc-btn pc-tool" id="pc-image" aria-label="Add image" title="Add image"><svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8" cy="8" r="2"/><path d="m21 16-6-6L5 21"/></svg><span class="media-label">Image</span></button><button type="button" class="pc-btn pc-tool" id="pc-video" aria-label="Add video" title="Add video"><svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="m10 8 6 4-6 4z"/></svg><span class="media-label">Video</span></button>
   <button type="button" class="pc-btn pc-tool" id="pc-sketch" aria-label="Draw sketch" title="Draw sketch"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m15 5 4 4M4 20l4-1 12-12a2.8 2.8 0 0 0-4-4L4 15z"/><path d="M12 20h8"/></svg> <span class="media-label">Sketch</span></button>
   <input id="pc-text" maxlength="2000" aria-label="Public message" placeholder="Type a public message..." disabled>
   <button type="submit" class="pc-btn pc-primary" id="pc-send" disabled>Send</button>
  </form>
  <div id="pc-media-entry" class="pc-media-entry" hidden><input id="pc-media-url" type="url" placeholder="Paste media address"><button type="button" id="pc-media-add" class="pc-btn">Add</button><button type="button" id="pc-media-cancel" class="pc-btn">Cancel</button></div>
  <p class="pc-status" id="pc-status" role="status"></p>
 </div>
 <div id="pc-link-overlay" class="pc-link-overlay" hidden>
  <form id="pc-link-form" class="pc-link-panel">
   <h3>Add a link</h3><label>Link text<input id="pc-link-label" maxlength="120" required placeholder="My website"></label>
   <label>URL<input id="pc-link-url" type="url" required placeholder="https://example.com"></label>
   <div class="pc-link-actions"><button type="button" class="pc-btn" id="pc-link-close">Cancel</button><button type="submit" class="pc-btn pc-primary">Insert link</button></div>
   <p class="pc-status" id="pc-link-error"></p>
  </form>
 </div>`;
 document.body.append(root);
 const $=id=>root.querySelector("#"+id);
 let user=null,profile=null,stop=null,reply=null,knownProfiles=new Map(),lastSent=0,session=0,seenMessages=new Map();
 const badge=document.createElement("span");badge.className="pc-unread-badge";badge.hidden=true;launcher.append(" ",badge);
 let unread=new Set(),readIds=new Set(),initialized=false,unreadOnly=false;
 const readKey=()=> "iliam-public-read:"+user?.uid;
 function updateUnread(){badge.hidden=!unread.size;badge.textContent=String(unread.size);badge.setAttribute("aria-label",unread.size+" unread messages");$("pc-unread-show").hidden=!unread.size&&!unreadOnly;$("pc-unread-show").textContent=unreadOnly?"Show all messages":"Show unread messages ("+unread.size+")";}
 function markRead(){for(const id of seenMessages.keys())readIds.add(id);try{localStorage.setItem(readKey(),JSON.stringify([...readIds].slice(-500)));}catch{}unread.clear();updateUnread();}
 $("pc-unread-show").onclick=()=>{if(unreadOnly){unreadOnly=false;markRead();draw();return;}unreadOnly=true;draw();updateUnread();$("pc-history").scrollTop=0;};
 const status=t=>{$("pc-status").textContent=t||"";};
 const name=p=>p?.nickname||p?.username||"iLiam user";
 const safeUrl=s=>{try{const u=new URL(s);return ["https:","http:"].includes(u.protocol)?u.href:null;}catch{return null;}};
 function makeLinks(node,text){
  const regex=/\[([^\]\r\n]{1,120})\]\((https?:\/\/[^\s)]+)\)/gi;
  let pos=0,m;
  while((m=regex.exec(text))){
   const href=safeUrl(m[2]);if(!href)continue;
   node.append(document.createTextNode(text.slice(pos,m.index)));
   const a=document.createElement("a");a.textContent=m[1];a.href=href;a.target="_blank";a.rel="noopener noreferrer";node.append(a);pos=regex.lastIndex;
  }
  node.append(document.createTextNode(text.slice(pos)));
 }

const safeMediaUrl=s=>{try{const u=new URL(s);return ['https:','http:'].includes(u.protocol)?u.href:null;}catch{return null;}};
function mediaEncode(kind,url){return "⟦iLiam-media:v1:"+kind+":"+encodeURIComponent(url)+"⟧";}
function mediaParse(raw){
 const items=[],meta=[];
 const withoutLegacy=String(raw||"").replace(/\[iLiam (?:Image|Video)\]\(https?:\/\/[^\s)]+\)/g,"");
 const text=withoutLegacy.replace(/⟦iLiam-media-meta:v1:(\d+):([A-Za-z0-9_-]+)⟧/g,(_,i,data)=>{if(Number(i)<8)meta[Number(i)]=decodeMeta(data);return "";})
  .replace(/⟦iLiam-media:v1:(Image|Video|Sketch):([^⟧]+)⟧/g,(whole,kind,encoded)=>{
   let url;try{url=decodeURIComponent(encoded);if(kind==='Sketch'?url!=='blank':!isDeviceMedia(url)&&!isLibraryMedia(url,kind)&&!isMessageImage(url,kind)&&!safeMediaUrl(url))return whole;}catch{return whole;}
   items.push({kind,url});return "";
  });
 items.forEach((m,i)=>Object.assign(m,meta[i]||{}));return {text:text.trim(),items};
}
function mediaPack(text,items){return [text.trim(),...items.flatMap((m,i)=>{const data=encodeMeta(m);return [mediaEncode(m.kind,m.url),data?"⟦iLiam-media-meta:v1:"+i+":"+data+"⟧":""];})].filter(Boolean).join("\n");}
function mediaChips(el,items){
 el.replaceChildren();items.forEach((m,i)=>{
  const chip=document.createElement("span");chip.className="iliam-attachment-chip";
  chip.append(document.createTextNode(m.kind+" "+(i+1)+(isDeviceMedia(m.url)?(m.kind==="Image"?" · Syncs on send":" · Device only"):"")+" "));
  if(m.kind==="Sketch"){const edit=document.createElement("button");edit.type="button";edit.className="cm-sketch-btn";edit.textContent="Edit sketch";edit.onclick=()=>openSketch(updated=>{const index=items.indexOf(m);if(index>=0){items[index]=updated;mediaChips(el,items);}},m);chip.append(edit);}
  const remove=document.createElement("button");remove.type="button";remove.textContent="×";remove.setAttribute("aria-label","Remove "+m.kind);
  remove.onclick=()=>{items.splice(i,1);mediaChips(el,items);};chip.append(remove);el.append(chip);
 });el.hidden=!items.length;
}
function mediaRender(node,raw,linkFn,images){
 const parsed=mediaParse(raw);if(parsed.text)linkFn(node,parsed.text);
 const group=document.createElement('div');group.className='cm-media-group '+(parsed.items.length>1?'cm-multiple':parsed.text.trim().length<=35?'cm-solo':'cm-with-text');if(parsed.items.length)node.append(group);
 for(const m of parsed.items){
  if(m.kind==='Video'&&safeMediaUrl(m.url)){
   const url=new URL(m.url);let id='';
   if(/(^|\.)youtu\.be$/i.test(url.hostname))id=url.pathname.split('/')[1]||'';
   if(/(^|\.)youtube\.com$/i.test(url.hostname))id=url.searchParams.get('v')||(url.pathname.match(/^\/(?:shorts|embed)\/([^/]+)/)||[])[1]||'';
   if(/^[A-Za-z0-9_-]{11}$/.test(id)){const iframe=document.createElement('iframe');iframe.src='https://www.youtube-nocookie.com/embed/'+id;iframe.title='Shared video';iframe.allowFullscreen=true;iframe.loading='lazy';iframe.className='iliam-media-video';group.append(iframe);continue;}
  }
  const slot=document.createElement('div');slot.className='cm-attachment';slot.dataset.cmMedia=JSON.stringify(m);bindMessageImage(slot,m,images,auth.currentUser?.uid);group.append(slot);
 }
}

const publicAttachments=[],publicChips=document.createElement("div");publicChips.className="iliam-attachment-chips";publicChips.hidden=true;$("pc-form").insertAdjacentElement("afterend",publicChips);
 function addPublicMedia(m){if(publicAttachments.length>=8)return status('Maximum eight attachments.');publicAttachments.push(m);mediaChips(publicChips,publicAttachments);status('');}
 $("pc-image").onclick=()=>openMediaPicker('Image',addPublicMedia);
 $("pc-video").onclick=()=>openMediaPicker('Video',addPublicMedia);
 $("pc-sketch").onclick=()=>openSketch(addPublicMedia);
 installMediaViewer();
 new ResizeObserver(entries=>{$("pc-form").classList.toggle('is-compact',entries[0].contentRect.width<690);}).observe($("pc-form"));
 function clearReply(){reply=null;$("pc-reply-preview").hidden=true;}
 function startReply(m){
  reply={id:m.id,uid:m.uid,text:mediaParse(m.text).text.slice(0,180)};
  $("pc-reply-title").textContent="Replying to "+(m.uid===user.uid?"yourself":name(knownProfiles.get(m.uid)));
  $("pc-reply-quote").textContent=reply.text;
  $("pc-reply-preview").hidden=false;$("pc-text").focus();
 }
 $("pc-cancel-reply").onclick=clearReply;
 const profileName=uid=>uid===user?.uid?"You":name(knownProfiles.get(uid));
 async function loadProfile(uid,active){
  if(knownProfiles.has(uid))return;
  knownProfiles.set(uid,{nickname:"User"});
  try{
   const snapshot=await getDoc(doc(db,"profiles",uid));
   if(session===active&&snapshot.exists()){knownProfiles.set(uid,snapshot.data());draw();}
  }catch(e){console.warn("Public profile load:",e);}
 }
 function avatar(uid){
  const p=knownProfiles.get(uid)||{};
  const frame=document.createElement("span");frame.className="pc-avatar";
  const url=typeof p.photoURL==="string"&&(/^(https?:\/\/|data:image\/)/i).test(p.photoURL)?p.photoURL:null;
  if(url){const img=document.createElement("img");img.src=url;img.alt="";img.referrerPolicy="no-referrer";img.onerror=()=>{frame.textContent=name(p).slice(0,1).toUpperCase();};frame.append(img);}
  else frame.textContent=name(p).slice(0,1).toUpperCase();
  return frame;
 }
 function draw(){
  const area=$("pc-history"),atBottom=area.scrollHeight-area.scrollTop-area.clientHeight<110;
  area.replaceChildren();
  const entries=[...seenMessages.values()].filter(m=>!unreadOnly||unread.has(m.id));
  if(!entries.length){const empty=document.createElement("p");empty.className="pc-info";empty.textContent="No messages yet. Start the conversation!";area.append(empty);}
  for(const m of entries){
   const line=document.createElement("article");line.className="pc-message";line.dataset.messageId=m.id;if(unread.has(m.id))line.classList.add("pc-unread-message");
   line.append(avatar(m.uid));
   const body=document.createElement("div");body.className="pc-message-body";
   const head=document.createElement("div");head.className="pc-message-head";
   const sender=document.createElement("strong");sender.textContent=profileName(m.uid);
   const t=document.createElement("time");t.textContent=m.createdAt?.toDate?.().toLocaleTimeString([],{hour:"numeric",minute:"2-digit"})||"";
   head.append(sender,t);body.append(head);
   if(m.replyTo&&typeof m.replyTo==="object"){
    const replyId=typeof m.replyTo.id==="string"?m.replyTo.id:"";
    const original=seenMessages.get(replyId);
    const quoted=document.createElement("button");quoted.type="button";quoted.className="pc-quote";
    // Never render a stored copy of a deleted message as if it were still live.
    quoted.textContent="↳ "+(original?profileName(original.uid)+": "+mediaParse(original.text).text.slice(0,110):"Original message unavailable or deleted");
    quoted.disabled=!original;
    quoted.onclick=()=>{if(!replyId)return;const target=area.querySelector('[data-message-id="'+CSS.escape(replyId)+'"]');if(target){target.scrollIntoView({behavior:"smooth",block:"center"});target.classList.add("pc-highlight");setTimeout(()=>target.classList.remove("pc-highlight"),1000);}};
    body.append(quoted);
   }
   const message=document.createElement("div");message.className="pc-message-text";mediaRender(message,m.text||"",makeLinks,m.images);body.append(message);
   const actions=document.createElement("div");actions.className="pc-message-actions";
   const response=document.createElement("button");response.type="button";response.textContent="Reply";response.onclick=()=>startReply(m);actions.append(response);
   if(user&&(m.uid===user.uid||$("pc-history").dataset.admin==="yes")){
    const remove=document.createElement("button");remove.type="button";remove.textContent="Delete";
    remove.onclick=async()=>{
     if(!confirm("Permanently delete this public message or reply for everyone?"))return;
     remove.disabled=true;
     try{
      await deleteDoc(doc(db,"publicChatMessages",m.id));
      if(reply?.id===m.id)clearReply();
      // The Firestore listener will update every connected participant.
     }catch(e){status("Could not delete: "+e.message);remove.disabled=false;}
    };actions.append(remove);
   }
   body.append(actions);line.append(body);area.append(line);
  }
  if(atBottom)area.scrollTop=area.scrollHeight;
 }
 async function open(){
  if(!user||!profile)return alert("Sign in to iLiam Community first.");
  root.hidden=false;document.body.classList.add("pc-open");unreadOnly=false;for(const uid of new Set([...seenMessages.values()].map(m=>m.uid)))loadProfile(uid,session);draw();updateUnread();
  try{$("pc-history").dataset.admin=(await getDoc(doc(db,"admins",user.uid))).exists()?"yes":"no";}catch{$("pc-history").dataset.admin="no";}
 }
 function subscribe(){
  if(stop)stop();const active=++session;let revision=0;
  stop=onSnapshot(query(collection(db,"publicChatMessages"),orderBy("createdAt","desc"),limit(100)),async snap=>{
   if(active!==session)return;
   const ticket=++revision;
   const rows=await readMessages(snap,()=>active===session&&ticket===revision);
   if(!rows||active!==session||ticket!==revision)return;
   seenMessages=new Map(rows.map(m=>[m.id,m]));
   if(!initialized&&!snap.metadata.fromCache){initialized=true;if(!readIds.size){for(const id of seenMessages.keys())readIds.add(id);try{localStorage.setItem(readKey(),JSON.stringify([...readIds]));}catch{}}}
   unread=new Set([...seenMessages.values()].filter(m=>m.uid!==user?.uid&&!readIds.has(m.id)).map(m=>m.id));
   updateUnread();if(!root.hidden){for(const uid of new Set([...seenMessages.values()].map(m=>m.uid)))loadProfile(uid,active);draw();status("");}
  },e=>status("Could not load Public Chat: "+e.message));
 }
 function close(){
  if(!root.hidden)markRead();root.hidden=true;document.body.classList.remove("pc-open");clearReply();unreadOnly=false;updateUnread();
 }
 launcher.onclick=open;
 $("pc-close").onclick=close;
 document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!root.hidden){if(!$("pc-link-overlay").hidden)$("pc-link-overlay").hidden=true;else close();}});
 $("pc-form").onsubmit=async e=>{
  e.preventDefault();if(!user||!profile)return;
  const raw=$("pc-text").value,attachments=[...publicAttachments];const text=mediaPack(raw,attachments);if(!text)return;
 const blocked=autoModReason(raw);if(blocked)return status("AutoMod: "+blocked);
 if(text.length>24000)return status("Message exceeds the media and sketch size limit.");
  if(publicAttachments.some(m=>m.kind!=="Image"&&isDeviceMedia(m.url))&&!confirm("Device-only media will not be visible to other people. Send anyway?"))return;
  if(Date.now()-lastSent<2000)return status("Please wait two seconds between messages.");
  const uid=user.uid,btn=$("pc-send");btn.disabled=true;
  try{
   const replyData=reply?{replyTo:reply}:{};const packed=await packMessageImages(attachments);if(auth.currentUser?.uid!==uid)return;const syncedText=mediaPack(raw,packed.items);if(syncedText.length>24000)throw Error("Message is too long.");const message=await addDoc(collection(db,"publicChatMessages"),{uid,text:syncedText,createdAt:serverTimestamp(),...replyData,...(packed.images.length?{images:packed.images}:{})});
   if(auth.currentUser?.uid===uid)void notifyRetention(auth.currentUser,"public",message.id);
   if(auth.currentUser?.uid!==uid)return;
   lastSent=Date.now();$("pc-text").value="";publicAttachments.length=0;mediaChips(publicChips,publicAttachments);clearReply();status("");
  }catch(error){status("Message not sent: "+error.message);}
  finally{btn.disabled=false;}
 };
 $("pc-link").onclick=()=>{$("pc-link-label").value="";$("pc-link-url").value="";$("pc-link-error").textContent="";$("pc-link-overlay").hidden=false;$("pc-link-label").focus();};
 $("pc-link-close").onclick=()=>{$("pc-link-overlay").hidden=true;};
 $("pc-link-form").onsubmit=e=>{
  e.preventDefault();
  const label=$("pc-link-label").value.trim(),raw=$("pc-link-url").value.trim(),url=safeUrl(raw);
  if(!label||/[\[\]\r\n]/.test(label)||!url||/[\s()]/.test(raw))return $("pc-link-error").textContent="Enter valid link text and an HTTP(S) URL.";
  const field=$("pc-text"),mark="["+label+"]("+url+")";
  if(field.value.length+mark.length+1>2000)return $("pc-link-error").textContent="Message is too long.";
  field.value+=(field.value&&!field.value.endsWith(" ")?" ":"")+mark;
  $("pc-link-overlay").hidden=true;field.focus();
 };
 onAuthStateChanged(auth,async current=>{
  close();if(stop){stop();stop=null;}session++;seenMessages.clear();unread.clear();readIds.clear();initialized=false;user=current;profile=null;knownProfiles.clear();launcher.disabled=true;updateUnread();
  if(!current)return;
  try{const snap=await getDoc(doc(db,"profiles",current.uid));if(auth.currentUser?.uid!==current.uid||!snap.exists())return;
   profile=snap.data();knownProfiles.set(current.uid,profile);launcher.disabled=false;try{readIds=new Set(JSON.parse(localStorage.getItem(readKey())||"[]"));}catch{}subscribe();
   $("pc-text").disabled=false;$("pc-send").disabled=false;
  }catch(e){console.warn("Public Chat sign-in:",e);}
 });
}
