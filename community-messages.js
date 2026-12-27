import {autoModReason} from "./automod.mjs?v=2";
import {readMessages} from "./community-chat-storage.mjs?v=1";
import {pushMessage,setMessagePrefs,linkMessageAlerts} from "./iliam-push.mjs?v=2";
import {observeMissed,checkMissed,hideMissed,missedFor} from "./missed-calls.mjs";
import {notifyRetention} from './community-retention-client.js?v=1';
import {initializeApp} from "https://www.gstatic.com/firebasejs/12.2.1/firebase-app.js";
import {getAuth,onAuthStateChanged} from "https://www.gstatic.com/firebasejs/12.2.1/firebase-auth.js";
import {getFirestore,collection,doc,getDoc,getDocs,setDoc,addDoc,deleteDoc,updateDoc,onSnapshot,query,where,orderBy,limit,serverTimestamp,writeBatch,getDocsFromServer,increment} from "https://www.gstatic.com/firebasejs/12.2.1/firebase-firestore.js";
import {firebaseConfig} from "./firebase-config.js";
import {openMediaPicker,openSketch,encodeMeta,decodeMeta,isDeviceMedia,isLibraryMedia,isMessageImage,packMessageImages,bindMessageImage,installMediaViewer} from "./community-media.js?v=32";

// Messages is separate from Community posts and from the Calls screen.
// Conversation membership is checked by Firestore Rules on every read/write.
const launcher=document.getElementById("iliam-messages-button");
if(launcher){
 const app=initializeApp(firebaseConfig),auth=getAuth(app),db=getFirestore(app);
 const ui=document.createElement("div");ui.id="iliam-messages-ui";
 ui.innerHTML=[
 '<section class="im-backdrop" id="im-backdrop" hidden><div class="im-shell" role="dialog" aria-modal="true" aria-label="iLiam Messages">',
 '<header class="im-top"><h2>✉ iLiam Messages</h2><div class="im-actions"><button type="button" class="im-btn primary" id="im-add">＋ Add user</button><button type="button" class="im-btn" id="im-settings-open">⚙ Settings</button><button type="button" class="im-btn" id="im-close">✕ Close</button></div></header>',
 '<div class="im-main"><aside class="im-sidebar"><div id="im-conversations" class="im-list"><p class="im-empty">Loading…</p></div></aside>',
 '<section class="im-chat"><header class="im-chat-head"><h3 id="im-title">Choose a conversation</h3>',
 '<div class="im-actions"><button type="button" class="im-btn" id="im-edit-group" hidden>✎ Edit group</button><button type="button" class="im-btn danger" id="im-delete" hidden><svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-.2em"><path d="M3 6h18M8 6V4h8v2M5 6l1 15h12l1-15M10 10v7M14 10v7"/></svg> Delete chat</button><button type="button" class="im-btn" id="im-call" hidden>📞 Call</button></div></header>',
 '<div id="im-call-menu" class="im-call-menu" hidden><button type="button" class="im-btn" id="im-voice">📞 Audio call</button>',
 '<button type="button" class="im-btn" id="im-video">📹 Video call</button></div>',
 '<div id="im-messages" class="im-bubbles"><p class="im-empty">Choose a chat or add someone.</p></div>',
 '<div class="im-reply-composer" id="im-reply-composer" hidden><div><strong id="im-reply-name"></strong><span id="im-reply-text"></span></div><button type="button" class="im-btn" id="im-reply-cancel" aria-label="Cancel reply">✕</button></div>',
  '<form id="im-form" class="im-send"><input class="im-input" id="im-input" maxlength="2000" placeholder="Type a private message…" aria-label="Message" disabled>',
 '<button class="im-btn" id="im-link" type="button" disabled title="Insert clickable link" aria-label="Insert link">🔗 <span class="media-label">Link</span></button>',
 '<button class="im-btn" id="im-image" type="button" disabled aria-label="Add image" title="Add image"><svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8" cy="8" r="2"/><path d="m21 16-6-6L5 21"/></svg><span class="media-label">Image</span></button>',
 '<button class="im-btn" id="im-attach-video" type="button" disabled aria-label="Add video" title="Add video"><svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="m10 8 6 4-6 4z"/></svg><span class="media-label">Video</span></button>',
 '<button class="im-btn" id="im-sketch" type="button" disabled aria-label="Draw sketch" title="Draw sketch"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m15 5 4 4M4 20l4-1 12-12a2.8 2.8 0 0 0-4-4L4 15z"/><path d="M12 20h8"/></svg> <span class="media-label">Sketch</span></button>',
 '<button class="im-btn primary" id="im-send" type="submit" disabled>Send</button></form></section></div>',
 '</div></section>',
 '<section class="im-modal" id="im-media-modal" hidden><div class="im-panel" role="dialog" aria-modal="true" aria-label="Add media"><div class="im-actions"><h3 id="im-media-title">Add media</h3><button type="button" class="im-btn" id="im-media-close">Close</button></div><input id="im-media-url" type="url" class="im-search" placeholder="Paste media address"><div class="im-actions"><button type="button" class="im-btn primary" id="im-media-insert">Insert</button></div><p id="im-media-error" class="im-status"></p></div></section>',
 '<section class="im-modal" id="im-new" hidden><div class="im-panel" role="dialog" aria-modal="true" aria-label="New conversation">',
 '<div class="im-actions" style="justify-content:space-between;align-items:center"><h3>New message</h3><button class="im-btn" id="im-new-close">✕ Close</button></div>',
 '<p class="im-hint">Choose one person for a private chat, or two or three people for a group chat (4 people maximum including you).</p>',
 '<input id="im-search" class="im-search" type="search" placeholder="Search iLiam users" aria-label="Search users">',
 '<div id="im-people" class="im-people"></div><p id="im-selected" class="im-hint">0 of 3 selected</p>',
 '<input id="im-group-name" class="im-search" maxlength="60" placeholder="Group name (for group chats)" hidden>',
 '<div class="im-actions"><button class="im-btn primary" id="im-create" disabled>Create chat</button>',
 '<button class="im-btn" id="im-cancel">Cancel</button></div>',
 '<p class="im-status" id="im-new-status" role="status"></p></div></section>',
 '<section class="im-modal" id="im-link-modal" hidden><div class="im-panel" role="dialog" aria-modal="true" aria-label="Add a message link">',
 '<div class="im-actions" style="justify-content:space-between"><h3>🔗 Add a link</h3><button class="im-btn" id="im-link-close" type="button">✕ Close</button></div>',
 '<label for="im-link-text">Link text</label><input id="im-link-text" class="im-search" maxlength="120" placeholder="Example: My video">',
 '<label for="im-link-url">Website URL</label><input id="im-link-url" class="im-search" type="url" placeholder="https://example.com">',
 '<p class="im-hint">In your message, the link looks like [My video](https://example.com). After sending, it becomes clickable.</p>',
 '<div class="im-actions"><button class="im-btn primary" id="im-insert-link">Insert link</button><button class="im-btn" id="im-link-cancel">Cancel</button></div>',
 '<p id="im-link-error" class="im-status" role="status"></p></div></section>',
 '<section class="im-modal" id="im-group-edit" hidden><div class="im-panel" role="dialog" aria-modal="true" aria-label="Edit group">',
 '<div class="im-actions" style="justify-content:space-between"><h3>Edit group</h3><button class="im-btn" id="im-group-close">✕ Close</button></div>',
 '<label for="im-edit-title">Group name</label><input id="im-edit-title" maxlength="60" class="im-search" placeholder="Group name">',
 '<label for="im-edit-image">Group picture</label><input id="im-edit-image" type="file" accept="image/*" class="im-search">',
 '<img id="im-group-preview" class="im-group-preview" alt="Group picture preview" hidden>',
 '<p class="im-hint">Choose an image from your device. It will be resized and stored in the group chat; your personal profile picture is unchanged.</p>',
 '<h4>Group members</h4>',
 '<p class="im-hint" id="im-members-hint">Only the group creator can add or remove members (2–4 members total). New members can see previous group messages.</p>',
 '<input id="im-member-search" class="im-search" type="search" placeholder="Search people to add" aria-label="Search group members">',
 '<div id="im-member-list" class="im-people"></div>',
 '<p id="im-member-count" class="im-hint">Loading members…</p>',
 '<div class="im-actions"><button class="im-btn primary" id="im-save-group">Save changes</button><button class="im-btn" id="im-remove-group-photo">Remove picture</button></div>',
 '<p class="im-status" id="im-group-status" role="status"></p></div></section>',
 '<section class="im-modal" id="im-settings" hidden><div class="im-panel" role="dialog" aria-modal="true" aria-label="Message settings">',
 '<div class="im-actions" style="justify-content:space-between"><h3>Message settings</h3><button class="im-btn" id="im-settings-close">✕ Close</button></div>',
 '<button class="im-btn primary" id="im-enable-alerts">🔔 Enable notifications</button><p id="im-push-state" role="status"></p>',
 '<p class="im-hint">Message and call notifications work while Community is open. The browser may require your permission.</p>',
 '<h4>Blocked messages</h4><input id="im-block-search" class="im-search" type="search" placeholder="Search accounts to block">',
 '<div id="im-block-users" class="im-people"></div>',
 '<label class="im-dnd-row"><span>🌙 Do Not Disturb for messages</span><input id="im-dnd" type="checkbox"></label>',
 '<p class="im-status" id="im-settings-status" role="status"></p></div></section>'
 ].join("");
 document.body.append(ui);
 const $=id=>ui.querySelector("#"+id),display=(id,yes)=>{$(id).hidden=!yes;if(id==="im-backdrop"){if(yes)checkMissed();else hideMissed();}};
 let user=null,profile=null,people=[],profiles=new Map(),picked=new Map(),chats=[],current=null,stopInbox=null,stopMessages=null;
 let messageBlocks=new Set(),messageDnd=false;
 let stopBlocked=null,stopMessageDnd=null,stopProfile=null;
 let inboxWatchers=new Map(),seenMessageIds=new Map(),deletionJobs=new Set(),knownChatIds=new Set(),inboxInitialized=false;
 let pendingGroupImage=undefined,pendingGroupMembers=new Set(),groupMemberCandidates=[];
 let replyTarget=null,latestMessageSnapshot=null,activeMessageChatId=null,conversationEpoch=0;
 const liveStatus=document.createElement('span');liveStatus.id='im-live-status';liveStatus.setAttribute('role','status');liveStatus.style.cssText='font-size:11px;color:#a4d9ee;padding:3px 7px;white-space:nowrap';
 $('im-title').insertAdjacentElement('afterend',liveStatus);
 const setLiveStatus=text=>{liveStatus.textContent=text;};
 const syncButton=document.createElement("button");
 syncButton.type="button";syncButton.className="im-btn";
 syncButton.style.cssText="padding:4px 8px;font-size:12px;white-space:nowrap";
 syncButton.title="Check messages directly against Firebase";
 syncButton.innerHTML='<svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 11a8 8 0 0 0-14-5L4 8"/><path d="M4 4v4h4"/><path d="M4 13a8 8 0 0 0 14 5l2-2"/><path d="M20 20v-4h-4"/></svg> Check server';
 liveStatus.insertAdjacentElement("afterend",syncButton);
 const accountState=document.createElement("div");accountState.id="im-account-state";accountState.setAttribute("role","status");accountState.style.cssText="font-size:12px;padding:5px 12px;color:#a4d9ee";
 $("im-conversations").insertAdjacentElement("beforebegin",accountState);
 launcher.disabled=true;
 const label=p=>p?.nickname||p?.username||"iLiam user";
 const time=t=>t?.toDate?.().toLocaleTimeString([],{hour:"numeric",minute:"2-digit"})||"";
 const newStatus=t=>{$("im-new-status").textContent=t||"";};
 function profileOf(uid){return profiles.get(uid)||{nickname:"User"};}
 function chatName(c){
  if(c.kind==="group")return c.title||"Group chat";
  const other=c.members.find(uid=>uid!==user?.uid);
  return label(profileOf(other));
 }
 async function ensureProfiles(ids){
  await Promise.all(ids.filter(uid=>!profiles.has(uid)).map(async uid=>{
   try{
    const snap=await getDoc(doc(db,"profiles",uid));
    if(snap.exists())profiles.set(uid,snap.data());
   }catch(e){console.warn("Chat profile lookup:",e);}
  }));
 }
 function toast(title,body,onClick){
  const item=document.createElement("button");item.type="button";item.className="im-toast";
  const head=document.createElement("strong");head.textContent=title;
  const content=document.createElement("span");content.textContent=body;item.append(head,content);
  item.onclick=()=>{item.remove();onClick?.();};
  document.body.append(item);
  setTimeout(()=>item.remove(),6500);
 }
 function notify(title,body,activate){
  toast(title,body,activate);
 }
 let alertChat=new URLSearchParams(location.search).get("messageChat");
 function openAlertChat(){
  if(!alertChat||!user)return;
  const chat=chats.find(c=>c.id===alertChat&&!c.deleting&&c.members.includes(user.uid));
  if(!chat)return;
  alertChat=null;
  const url=new URL(location.href);url.searchParams.delete("messageChat");
  history.replaceState(history.state,"",url);
  openFromNotification(chat);
 }
 navigator.serviceWorker?.addEventListener("message",e=>{
  if(e.data?.type!=="iliam-message-action")return;
  e.ports[0]?.postMessage("received");
  alertChat=e.data.chatId;openAlertChat();
 });
 function openFromNotification(c){
  display("im-backdrop",true);showConversation(c);
 }
 function stopNotifications(){
  for(const fn of inboxWatchers.values())fn();
  inboxWatchers.clear();seenMessageIds.clear();
 }
 function watchMessageNotices(){
  if(!user)return;
  const eligible=chats.filter(c=>!c.deleting);
  const ids=new Set(eligible.map(c=>c.id));
  for(const [id,fn] of inboxWatchers)if(!ids.has(id)){fn();inboxWatchers.delete(id);seenMessageIds.delete(id);}
  for(const c of eligible){
   if(inboxWatchers.has(c.id))continue;
   let initialized=false;
   const stop=onSnapshot(query(collection(db,"chats",c.id,"messages"),orderBy("createdAt","desc"),limit(1)),snapshot=>{
    const top=snapshot.docs[0];
    if(!top){initialized=true;return;}
    const msg=top.data();
    if(!initialized){initialized=true;seenMessageIds.set(c.id,top.id);return;}
    if(top.id===seenMessageIds.get(c.id))return;
    seenMessageIds.set(c.id,top.id);
    if(msg.uid===user.uid||messageDnd||messageBlocks.has(msg.uid))return;
    if(current?.id===c.id && !$("im-backdrop").hidden && !document.hidden)return;
    notify("New message · "+chatName(c),msg.z?"New message":msg.text.slice(0,140),()=>openFromNotification(c));
   },e=>console.warn("Message notifications:",e));
   inboxWatchers.set(c.id,stop);
  }
 }
 function updateConversationControls(){
  void renderMissed();
  const has=Boolean(current);
  display("im-delete",has);
  display("im-edit-group",has&&current.kind==="group");
  display("im-call",has);
  if(has){
   $("im-title").replaceChildren();
   if(current.kind==="group"&&current.imageUrl){
    const image=document.createElement("img");image.className="im-avatar";image.alt="";
    image.src=current.imageUrl;$("im-title").append(image);
   }
   const title=document.createElement("span");title.textContent=chatName(current);$("im-title").append(title);
  }
 }
 function renderSettingsPeople(){
  const area=$("im-block-users"),search=$("im-block-search").value.toLowerCase().trim();
  area.replaceChildren();
  const sorted=people.filter(p=>(label(p)+" "+p.username).toLowerCase().includes(search))
    .sort((a,b)=>Number(messageBlocks.has(b.uid))-Number(messageBlocks.has(a.uid))||label(a).localeCompare(label(b)));
  for(const p of sorted.slice(0,100)){
   const row=document.createElement("div");row.className="im-entry";
   const name=document.createElement("span");name.className="im-account-label";name.textContent=label(p)+" @"+p.username;
   const button=document.createElement("button");button.className="im-btn"+(messageBlocks.has(p.uid)?"":" danger");
   button.textContent=messageBlocks.has(p.uid)?"Unblock":"Block";
   button.onclick=async()=>{
    if(!user)return;
    button.disabled=true;$("im-settings-status").textContent="Updating block list…";
    try{
     const ref=doc(db,"messageBlocks",user.uid,"users",p.uid);
     if(messageBlocks.has(p.uid))await deleteDoc(ref);
     else await setDoc(ref,{uid:p.uid,blockedAt:serverTimestamp()});
     $("im-settings-status").textContent="Saved.";
    }catch(e){$("im-settings-status").textContent="Could not update block: "+e.message;}
    finally{button.disabled=false;}
   };
   row.append(name,button);area.append(row);
  }
  if(!area.children.length)area.textContent="No matching users.";
 }
 async function openSettings(){
  display("im-settings",true);
  $("im-settings-status").textContent="";
  $("im-dnd").checked=messageDnd;
  $("im-block-users").textContent="Loading accounts…";
  try{
   const snap=await getDocs(query(collection(db,"profiles"),limit(200)));
   if(!user)return;
   people=snap.docs.filter(d=>d.id!==user.uid).map(d=>({uid:d.id,...d.data()}));
   renderSettingsPeople();
  }catch(e){$("im-settings-status").textContent="Could not load accounts: "+e.message;}
 }
 function compressedGroupPhoto(file){
  return new Promise((resolve,reject)=>{
   if(!file||!file.type.startsWith("image/"))return reject(Error("Choose an image file."));
   if(file.size>12*1024*1024)return reject(Error("Image must be under 12 MB."));
   const url=URL.createObjectURL(file),image=new Image();
   image.onload=()=>{
    URL.revokeObjectURL(url);
    try{
     const canvas=document.createElement("canvas");canvas.width=192;canvas.height=192;
     const ctx=canvas.getContext("2d");
     if(!ctx)throw Error("Image resizing is not available.");
     const side=Math.min(image.width,image.height);
     ctx.drawImage(image,(image.width-side)/2,(image.height-side)/2,side,side,0,0,192,192);
     const data=canvas.toDataURL("image/jpeg",0.74);
     if(data.length>120000)throw Error("Compressed group picture is too large.");
     resolve(data);
    }catch(e){reject(e);}
   };
   image.onerror=()=>{URL.revokeObjectURL(url);reject(Error("Could not read image."));};
   image.src=url;
  });
 }
 function drawGroupMembers(){
  if(!current||current.kind!=="group")return;
  const area=$("im-member-list"),term=$("im-member-search").value.trim().toLowerCase();
  const creator=current.createdBy;
  const allowedToEdit=user?.uid===creator;
  $("im-member-search").disabled=!allowedToEdit;
  $("im-members-hint").textContent=allowedToEdit
   ?"Choose the people in your group (2–4 members total). New members can read earlier group messages. The creator cannot be removed."
   :"Only the person who created this group can change its members.";
  area.replaceChildren();
  const options=groupMemberCandidates
   .filter(p=>pendingGroupMembers.has(p.uid)||(label(p)+" "+p.username).toLowerCase().includes(term))
   .sort((a,b)=>Number(pendingGroupMembers.has(b.uid))-Number(pendingGroupMembers.has(a.uid))||label(a).localeCompare(label(b)));
  for(const p of options.slice(0,120)){
   const chosen=pendingGroupMembers.has(p.uid);
   const row=document.createElement("button");row.type="button";
   row.className="im-entry"+(chosen?" selected":"");
   row.setAttribute("aria-pressed",String(chosen));
   const title=document.createElement("span");title.textContent=(chosen?"☑ ":"☐ ")+label(p)+" @"+p.username;
   const flag=document.createElement("span");flag.className="im-member-flag";
   flag.textContent=p.uid===creator?"Creator":chosen?"Member":"+ Add";
   row.append(title,flag);
   row.disabled=!allowedToEdit||p.uid===creator;
   row.onclick=()=>{
    if(pendingGroupMembers.has(p.uid)){
     if(pendingGroupMembers.size<=2)return $("im-group-status").textContent="A group must have at least two members.";
     pendingGroupMembers.delete(p.uid);
    }else{
     if(pendingGroupMembers.size>=4)return $("im-group-status").textContent="Groups can have no more than four people.";
     pendingGroupMembers.add(p.uid);
    }
    $("im-group-status").textContent="";
    drawGroupMembers();
   };
   area.append(row);
  }
  if(!area.children.length)area.textContent="No matching accounts.";
  $("im-member-count").textContent=pendingGroupMembers.size+" of 4 group members selected.";
 }
 async function loadGroupMembers(){
  if(!current||current.kind!=="group"||!user)return;
  const c=current;
  pendingGroupMembers=new Set(c.members);
  $("im-member-list").textContent="Loading iLiam accounts…";
  $("im-member-search").value="";
  try{
   const snap=await getDocs(query(collection(db,"profiles"),limit(200)));
   if(current?.id!==c.id)return;
   groupMemberCandidates=snap.docs.map(d=>({uid:d.id,...d.data()}));
   await ensureProfiles(c.members);
   const known=new Set(groupMemberCandidates.map(p=>p.uid));
   for(const uid of c.members)if(!known.has(uid))
    groupMemberCandidates.push({uid,...profileOf(uid),username:profileOf(uid).username||"unknown"});
   drawGroupMembers();
  }catch(e){$("im-group-status").textContent="Could not load members: "+e.message;}
 }
 $("im-member-search").oninput=drawGroupMembers;
 async function saveGroup(){
  if(!current||current.kind!=="group"||!user)return;
  const c=current,title=$("im-edit-title").value.trim();
  const blocked=autoModReason(title);if(blocked)return $("im-group-status").textContent="AutoMod: "+blocked;
  if(!title)return $("im-group-status").textContent="Enter a group name.";
  $("im-save-group").disabled=true;$("im-group-status").textContent="Saving group…";
  try{
   const data={title};
   if(pendingGroupImage!==undefined)data.imageUrl=pendingGroupImage;
   const changedMembers=c.members.length!==pendingGroupMembers.size ||
     c.members.some(uid=>!pendingGroupMembers.has(uid));
   if(changedMembers){
    if(user.uid!==c.createdBy)throw Error("Only the group creator can edit members.");
    if(pendingGroupMembers.size<2||pendingGroupMembers.size>4)throw Error("A group needs 2–4 members.");
    if(!pendingGroupMembers.has(c.createdBy))throw Error("You cannot remove the group creator.");
    if(!confirm("Save updated group members? New members will be able to read earlier messages in this group."))return;
    // Keep the creator first and preserve other member order.
    data.members=[c.createdBy,...[...pendingGroupMembers].filter(uid=>uid!==c.createdBy)];
   }
   await updateDoc(doc(db,"chats",c.id),data);
   Object.assign(c,data);
   updateConversationControls();drawInbox();
   display("im-group-edit",false);
  }catch(e){$("im-group-status").textContent="Could not edit group: "+e.message;}
  finally{$("im-save-group").disabled=false;}
 }
 $("im-settings-open").onclick=openSettings;
 $("im-settings-close").onclick=()=>display("im-settings",false);
 $("im-block-search").oninput=renderSettingsPeople;
 $("im-dnd").onchange=async e=>{
  if(!user)return;
  const enabled=e.target.checked;
  e.target.disabled=true;$("im-settings-status").textContent="Saving Do Not Disturb…";
  try{
   await setDoc(doc(db,"messagePreferences",user.uid,"settings","messages"),{doNotDisturb:enabled,updatedAt:serverTimestamp()});
   $("im-settings-status").textContent=enabled?"Message notifications muted.":"Message notifications enabled.";
  }catch(err){$("im-dnd").checked=messageDnd;$("im-settings-status").textContent="Could not save: "+err.message;}
  finally{e.target.disabled=false;}
 };
 linkMessageAlerts($("im-enable-alerts"),$("im-push-state"));
 $("im-edit-group").onclick=()=>{
  if(!current||current.kind!=="group")return;
  pendingGroupImage=undefined;
  $("im-edit-title").value=current.title||"";
  $("im-edit-image").value="";
  const preview=$("im-group-preview");preview.hidden=!current.imageUrl;
  if(current.imageUrl)preview.src=current.imageUrl;
  $("im-group-status").textContent="";
  display("im-group-edit",true);
  loadGroupMembers();
 };
 $("im-group-close").onclick=()=>display("im-group-edit",false);
 $("im-edit-image").onchange=async e=>{
  const file=e.target.files?.[0];if(!file)return;
  $("im-group-status").textContent="Preparing image…";
  try{
   pendingGroupImage=await compressedGroupPhoto(file);
   $("im-group-preview").src=pendingGroupImage;$("im-group-preview").hidden=false;
   $("im-group-status").textContent="Image ready. Click Save changes.";
  }catch(err){$("im-group-status").textContent=err.message;}
 };
 $("im-remove-group-photo").onclick=()=>{
  pendingGroupImage="";$("im-group-preview").hidden=true;
  $("im-edit-image").value="";$("im-group-status").textContent="Picture will be removed when you save.";
 };
 $("im-save-group").onclick=saveGroup;
 $("im-delete").onclick=async()=>{
  if(!current||!user)return;
  const c=current;
  if(!confirm("PERMANENTLY delete this conversation and every message for ALL participants? This cannot be undone."))return;
  $("im-delete").disabled=true;
  try{
   await updateDoc(doc(db,"chats",c.id),{deleting:true,deletionStartedAt:serverTimestamp()});
   resetCurrent();drawInbox();
   await permanentlyDeleteChat(c.id);
  }catch(e){
   alert("Could not finish deleting chat: "+e.message+". Reopen Messages to retry cleanup.");
  }finally{$("im-delete").disabled=false;}
 };
 async function permanentlyDeleteChat(chatId){
  if(deletionJobs.has(chatId))return;
  deletionJobs.add(chatId);
  try{
   while(true){
    const page=await getDocs(query(collection(db,"chats",chatId,"messages"),limit(150)));
    if(page.empty)break;
    const batch=writeBatch(db);
    for(const message of page.docs)batch.delete(message.ref);
    await batch.commit();
   }
   await deleteDoc(doc(db,"chats",chatId));
  }finally{deletionJobs.delete(chatId);}
 }
 function safeMessageUrl(raw){
  try{
   const url=new URL(raw);
   return url.protocol==="https:"||url.protocol==="http:"?url.href:null;
  }catch{return null;}
 }
 function renderMessageLinks(element,message){
  // Append only safe text nodes and safe HTTP(S) anchors. Never inject HTML.
  const pattern=/\[([^\]\r\n]{1,120})\]\((https?:\/\/[^\s)]+)\)/gi;
  let at=0,m;
  while((m=pattern.exec(message))){
   const href=safeMessageUrl(m[2]);if(!href)continue;
   if(m.index>at)element.append(document.createTextNode(message.slice(at,m.index)));
   const link=document.createElement("a");
   link.textContent=m[1];link.href=href;link.target="_blank";link.rel="noopener noreferrer";
   link.title=href;element.append(link);at=pattern.lastIndex;
  }
  if(at<message.length)element.append(document.createTextNode(message.slice(at)));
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

const messageAttachments=[],messageChips=document.createElement("div");messageChips.className="iliam-attachment-chips";messageChips.hidden=true;$("im-form").insertAdjacentElement("afterend",messageChips);
 function addMessageMedia(m){if(messageAttachments.length>=8)return alert('Maximum eight attachments.');messageAttachments.push(m);mediaChips(messageChips,messageAttachments);}
 $("im-image").onclick=()=>{if(current&&user)openMediaPicker('Image',addMessageMedia);};
 $("im-attach-video").onclick=()=>{if(current&&user)openMediaPicker('Video',addMessageMedia);};
 $("im-sketch").onclick=()=>{if(current&&user)openSketch(addMessageMedia);};
 installMediaViewer();
 new ResizeObserver(entries=>{$("im-form").classList.toggle('is-compact',entries[0].contentRect.width<690);}).observe($("im-form"));
 let linkCursor={start:0,end:0};
 function openLinkEditor(){
  if(!current||!user)return;
  const field=$("im-input");
  linkCursor={start:field.selectionStart??field.value.length,end:field.selectionEnd??field.value.length};
  $("im-link-text").value=field.value.slice(linkCursor.start,linkCursor.end).trim().slice(0,120);
  $("im-link-url").value="";$("im-link-error").textContent="";
  display("im-link-modal",true);$("im-link-text").focus();
 }
 function insertLink(){
  const text=$("im-link-text").value.trim();
  const raw=$("im-link-url").value.trim(),url=safeMessageUrl(raw);
  if(!text||/[\[\]\r\n]/.test(text))return $("im-link-error").textContent="Enter link text without square brackets.";
  if(!url||/[\s()]/.test(raw))return $("im-link-error").textContent="Enter a valid http:// or https:// URL without spaces or parentheses.";
  const field=$("im-input"),{start,end}=linkCursor;
  const mark="["+text+"]("+url+")";
  const spacer=start&&field.value[start-1]!==" "?" ":"";
  const result=field.value.slice(0,start)+spacer+mark+field.value.slice(end);
  if(result.length>2000)return $("im-link-error").textContent="Message exceeds the 2,000-character limit.";
  field.value=result;display("im-link-modal",false);field.focus();
  const caret=start+spacer.length+mark.length;field.setSelectionRange(caret,caret);
 }
 $("im-link").onclick=openLinkEditor;
 $("im-link-close").onclick=()=>display("im-link-modal",false);
 $("im-link-cancel").onclick=()=>display("im-link-modal",false);
 $("im-insert-link").onclick=insertLink;
 $("im-link-url").addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();insertLink();}});
 function clearReply(){replyTarget=null;display('im-reply-composer',false);}
 $('im-reply-cancel').onclick=clearReply;
 function chooseReply(message){
  replyTarget={id:message.id,uid:message.uid,text:mediaParse(message.text).text.slice(0,180)};
  $('im-reply-name').textContent=message.uid===user.uid?'Replying to yourself':'Replying to '+label(profileOf(message.uid));
  $('im-reply-text').textContent=replyTarget.text;
  display('im-reply-composer',true);$('im-input').focus();
 }
 function resetCurrent(){
  conversationEpoch++;
  clearReply();
  if(stopMessages){stopMessages();stopMessages=null;}
  latestMessageSnapshot=null;activeMessageChatId=null;
  setLiveStatus("");
  current=null;void renderMissed();
  $("im-title").textContent="Choose a conversation";
  $("im-messages").replaceChildren();
  $("im-messages").textContent="Choose a chat or add someone.";
  $("im-input").disabled=true;$("im-send").disabled=true;$("im-link").disabled=true;$("im-image").disabled=true;$("im-attach-video").disabled=true;$("im-sketch").disabled=true;
  display("im-call",false);display("im-edit-group",false);display("im-delete",false);display("im-call-menu",false);
 }
 async function renderConversationSnapshot(snap,chatId){
  if(current?.id!==chatId)return;
  const c=current;
  const epoch=conversationEpoch,uid=user?.uid;
  const visibleDocs=await readMessages(snap,()=>epoch===conversationEpoch&&current?.id===chatId&&uid===auth.currentUser?.uid&&snap===latestMessageSnapshot);
  if(!visibleDocs||epoch!==conversationEpoch||snap!==latestMessageSnapshot||current?.id!==chatId||uid!==auth.currentUser?.uid)return;
  const board=$("im-messages");board.replaceChildren();
   const visibleMessages=new Map(visibleDocs.map(m=>[m.id,m]));
   for(const m of visibleDocs){
    if(messageBlocks.has(m.uid))continue;
    const bubble=document.createElement("div");bubble.className="im-bubble"+(m.uid===user.uid?" mine":"");
    if(c.kind==="group"){
     const who=document.createElement("span");who.className="im-sender";who.textContent=m.uid===user.uid?"You":label(profileOf(m.uid));bubble.append(who);
    }
    if(m.replyTo && typeof m.replyTo==="object"){
     // A missing or malformed original must not break the live message listener.
     const replyId=typeof m.replyTo.id==="string"?m.replyTo.id:"";
     const reference=replyId?visibleMessages.get(replyId):null;
     const original=reference&&!messageBlocks.has(reference.uid)?reference:null;
     const quote=document.createElement("button");quote.type="button";quote.className="im-reply-quote";
     const originalName=original?label(profileOf(original.uid)):"Original message";
     quote.textContent="↳ "+(original?originalName+": "+mediaParse(original.text).text.slice(0,110):"Original message unavailable or deleted");
     quote.disabled=!original;
     quote.onclick=()=>{if(!replyId)return;const target=board.querySelector(`[data-message-id="${CSS.escape(replyId)}"]`);if(target){target.scrollIntoView({behavior:"smooth",block:"center"});target.classList.add("im-flash");setTimeout(()=>target.classList.remove("im-flash"),900);}};
     bubble.append(quote);
    }
    bubble.dataset.messageId=m.id;
    const content=document.createElement("div");mediaRender(content,m.text||"",renderMessageLinks,m.images); // Safe HTTP(S) media and links.
    const stamp=document.createElement("span");stamp.className="im-time";stamp.textContent=time(m.createdAt);
    const replyButton=document.createElement('button');replyButton.type='button';replyButton.className='im-reply-action';replyButton.textContent='Reply';replyButton.onclick=()=>chooseReply(m);
    bubble.append(content,stamp,replyButton);
    if(m.uid===user.uid){
     const deleteButton=document.createElement("button");
     deleteButton.type="button";deleteButton.className="im-reply-action";deleteButton.textContent="Delete";
     deleteButton.onclick=async()=>{
      if(!confirm("Permanently delete this message or reply for everyone in this conversation?"))return;
      deleteButton.disabled=true;
      try{
       await deleteDoc(doc(db,"chats",c.id,"messages",m.id));
       if(replyTarget?.id===m.id)clearReply();
      }catch(error){alert("Could not delete message: "+error.message);deleteButton.disabled=false;}
     };
     bubble.append(deleteButton);
    }
    board.append(bubble);
   }
   if(!visibleDocs.length)board.textContent="No messages yet. Say hello!";
   board.scrollTop=board.scrollHeight;

 }
 async function showConversation(c,{force=false}={}){
  if(!user||!c||c.deleting)return;
  if(!force&&current?.id===c.id&&stopMessages&&activeMessageChatId===c.id){
   current=c;updateConversationControls();drawInbox();
   if(latestMessageSnapshot)renderConversationSnapshot(latestMessageSnapshot,c.id);
   return;
  }
  const epoch=++conversationEpoch;
  if(stopMessages){stopMessages();stopMessages=null;}
  latestMessageSnapshot=null;activeMessageChatId=null;
  clearReply();messageAttachments.length=0;mediaChips(messageChips,messageAttachments);current=c;
  // Unlock immediately; profile lookups must never block typing.
  $("im-input").disabled=false;
  $("im-send").disabled=false;
  $("im-link").disabled=false;$("im-image").disabled=false;$("im-attach-video").disabled=false;$("im-sketch").disabled=false;
  updateConversationControls();display("im-call-menu",false);drawInbox();
  $("im-messages").textContent="Connecting to messages…";
  setLiveStatus("Connecting…");
  ensureProfiles(c.members).then(()=>{
   if(epoch===conversationEpoch&&current?.id===c.id){
    updateConversationControls();drawInbox();
    if(latestMessageSnapshot)renderConversationSnapshot(latestMessageSnapshot,c.id);
   }
  });
  if(epoch!==conversationEpoch||current?.id!==c.id||auth.currentUser?.uid!==user?.uid)return;
  const chatId=c.id;
  activeMessageChatId=chatId;
  stopMessages=onSnapshot(
   query(collection(db,"chats",chatId,"messages"),orderBy("createdAt","desc"),limit(c.kind==="group"?50:100)),
   {includeMetadataChanges:true},
   async snap=>{
    setLiveStatus(snap.metadata.fromCache?"Cached / reconnecting":"Server synced (listener active)");
    if(epoch!==conversationEpoch||current?.id!==chatId)return;
    latestMessageSnapshot=snap;
    try{await renderConversationSnapshot(snap,chatId);}
    catch(error){
     console.error("Message render failed:",error);
     $("im-messages").textContent="Could not display the latest messages: "+error.message;
    }
   },
   error=>{
    if(epoch!==conversationEpoch)return;
    console.error("Live Messages listener failed:",error);
    if(stopMessages){stopMessages();stopMessages=null;}
    activeMessageChatId=null;
    setLiveStatus("Disconnected");
    $("im-messages").textContent="Live updates stopped: "+error.message+". Close and reopen this conversation to reconnect.";
   }
  );
 }
 syncButton.onclick=async()=>{
  if(!user||!current)return;
  syncButton.disabled=true;
  const chatId=current.id;
  setLiveStatus("Checking server…");
  try{
   const snap=await getDocsFromServer(query(collection(db,"chats",chatId,"messages"),orderBy("createdAt","desc"),limit(current.kind==="group"?50:100)));
   if(current?.id!==chatId)return;
   setLiveStatus("Server verified · "+snap.size+" recent messages");
   latestMessageSnapshot=snap;
   await renderConversationSnapshot(snap,chatId);
  }catch(error){
   setLiveStatus("Server check failed: "+error.message);
   console.error("Messages server check:",error);
  }finally{syncButton.disabled=false;}
 };
 // Keep dismissal local. It does not edit the call or the other person's DM.
 const hiddenCards=new Map();
 function hiddenFor(uid){
  if(!hiddenCards.has(uid)){
   let ids=[];
   try{
     const saved=JSON.parse(localStorage.getItem("iliam-hidden-invites:"+uid)||"[]");
     if(Array.isArray(saved))ids=saved.filter(v=>typeof v==="string").slice(-50);
   }catch{}
   hiddenCards.set(uid,new Set(ids));
  }
  return hiddenCards.get(uid);
 }
 const missedInbox=document.createElement("section"),missedThread=document.createElement("section");
 let missedEpoch=0;
 for(const section of [missedInbox,missedThread]){
  section.className="im-missed";section.setAttribute("aria-label","Missed calls");
 }
 $("im-conversations").before(missedInbox);$("im-call-menu").after(missedThread);
 observeMissed(renderMissed);
 async function renderMissed(){
  const epoch=++missedEpoch,uid=user?.uid;
  if(!uid||$("im-backdrop").hidden)return;
  const items=missedFor(uid).filter(item=>!messageBlocks.has(item.caller)&&!hiddenFor(uid).has(item.id));
  await ensureProfiles([...new Set(items.map(item=>item.caller))]);
  if(epoch!==missedEpoch||auth.currentUser?.uid!==uid)return;
  missedInbox.replaceChildren();missedThread.replaceChildren();
  const peer=current?.kind!=="group"&&current?.members.find(id=>id!==uid);
  for(const item of items){
   const name=label(profileOf(item.caller));
   const card=document.createElement("article"),copy=document.createElement("div");
   const title=document.createElement("strong"),meta=document.createElement("span"),button=document.createElement("button");
   const video=item.type==="video";
   title.textContent=video?"Missed video call":"Missed audio call";
   meta.textContent=name+" · "+new Date(item.created).toLocaleString(undefined,{month:"short",day:"numeric",hour:"numeric",minute:"2-digit"});
   button.type="button";button.className="im-btn";button.textContent="Call back";
   button.title=(video?"Video call ":"Audio call ")+name;
   button.onclick=()=>{
    if(user?.uid!==uid||auth.currentUser?.uid!==uid||messageBlocks.has(item.caller))return;
    const requested=new CustomEvent("iliam:call-from-chat",{cancelable:true,detail:{uids:[item.caller],type:item.type,callback:true,onReady:()=>display("im-backdrop",false)}});
    if(window.dispatchEvent(requested))return alert("Calls are still loading. Try again.");
   };
   const dismiss=document.createElement("button");
   dismiss.type="button";dismiss.className="im-hide-call";dismiss.textContent="×";
   dismiss.title="Dismiss missed call on this device";dismiss.setAttribute("aria-label",dismiss.title);
   dismiss.onclick=()=>{
    if(auth.currentUser?.uid!==uid)return;
    const hidden=hiddenFor(uid);hidden.add(item.id);
    try{localStorage.setItem("iliam-hidden-invites:"+uid,JSON.stringify([...hidden].slice(-50)));}catch{}
    void renderMissed();
   };
   copy.append(title,meta);card.append(copy,button,dismiss);
   (peer===item.caller?missedThread:missedInbox).append(card);
  }
 }
 function drawInbox(){
  const list=$("im-conversations");list.replaceChildren();
  for(const c of chats){
   if(c.deleting)continue;
   const btn=document.createElement("button");btn.type="button";
   btn.className="im-entry"+(c.id===current?.id?" selected":"");
   if(c.kind==="group"&&c.imageUrl){
    const avatar=document.createElement("img");avatar.className="im-avatar";avatar.src=c.imageUrl;avatar.alt="";
    btn.append(avatar);
   }
   const title=document.createElement("span");title.textContent=(c.kind==="group"?"👥 ":"👤 ")+chatName(c);btn.append(title);
   btn.onclick=()=>showConversation(c);list.append(btn);
  }
  if(!list.children.length)list.innerHTML='<p class="im-empty">No conversations visible. Select Add user to start one.</p>';
 }
 function updatePicker(){
  const count=picked.size;
  $("im-selected").textContent=count+" of 3 selected"+(count>1?" · Group chat":count===1?" · Private chat":"");
  $("im-create").disabled=count===0;
  display("im-group-name",count>1);
  $("im-create").textContent=count>1?"Create group chat":"Start private chat";
 }
 function drawUsers(){
  const area=$("im-people"),term=$("im-search").value.trim().toLowerCase();
  area.replaceChildren();
  for(const p of people.filter(p=>(label(p)+" "+p.username).toLowerCase().includes(term)).slice(0,100)){
   const b=document.createElement("button");b.type="button";
   b.className="im-entry"+(picked.has(p.uid)?" selected":"");
   b.setAttribute("aria-pressed",String(picked.has(p.uid)));
   b.textContent=(picked.has(p.uid)?"☑ ":"☐ ")+label(p)+"  @"+p.username;
   b.onclick=()=>{
    if(picked.has(p.uid))picked.delete(p.uid);
    else if(picked.size<3)picked.set(p.uid,p);
    else newStatus("A chat can include at most three other people.");
    updatePicker();drawUsers();
   };
   area.append(b);
  }
  if(!area.children.length)area.textContent="No matching users.";
 }
 async function openNew(){
  if(!user||!profile)return;
  picked.clear();$("im-search").value="";$("im-group-name").value="";
  newStatus("");updatePicker();display("im-new",true);
  $("im-people").textContent="Loading accounts…";
  try{
   const snap=await getDocs(query(collection(db,"profiles"),limit(200)));
   if(!user)return;
   people=snap.docs.filter(d=>d.id!==user.uid).map(d=>({uid:d.id,...d.data()}));
   for(const p of people)profiles.set(p.uid,p);
   drawUsers();
  }catch(e){newStatus("Could not load accounts: "+e.message);}
 }
 async function createChat(){
  if(!user||!profile||picked.size===0)return;
  const guests=[...picked.values()];
  const members=[user.uid,...guests.map(p=>p.uid)];
  const group=members.length>2;
  const title=$("im-group-name").value.trim();
  const blocked=group&&autoModReason(title);if(blocked)return newStatus("AutoMod: "+blocked);
  if(group&&!title)return newStatus("Give this group a name.");
  $("im-create").disabled=true;newStatus("Creating chat…");
  try{
   let ref;
   if(group){
    ref=doc(db,"chats","group_"+doc(collection(db,"chats")).id);
   }else{
    ref=doc(db,"chats","dm_"+[user.uid,guests[0].uid].sort().join("_"));
   }
   // A missing chat cannot be read through the member-only get rule.
   // Create it first; if the same DM already exists, safely read/reuse it.
   const candidate={members,kind:group?"group":"direct",title:group?title:"",
    createdBy:user.uid,createdAt:serverTimestamp()};
   let existing=null;
   if(!group){
    try{
     const snap=await getDoc(ref);
     if(snap.exists())existing=snap.data();
    }catch(err){
     if(err.code!=="permission-denied")throw err;
     // The missing document is unreadable until the caller creates it.
    }
   }
   if(!existing){
    try{
     await setDoc(ref,candidate);
    }catch(err){
     // A simultaneous DM creation can race the write. Re-read only when
     // another member has created the exact same conversation.
     if(group)throw err;
     const retry=await getDoc(ref);
     if(!retry.exists())throw err;
     existing=retry.data();
    }
   }
   if(existing && (!Array.isArray(existing.members) ||
      existing.members.length!==members.length ||
      !members.every(uid=>existing.members.includes(uid))))
    throw Error("The existing chat does not match these participants.");
   if(existing)await updateDoc(ref,{revivedAt:serverTimestamp()});
   const c={id:ref.id,...(existing||{members,kind:group?"group":"direct",title})};
   profiles.set(user.uid,profile);
   for(const p of guests)profiles.set(p.uid,p);
   if(!chats.some(x=>x.id===c.id))chats.unshift(c);
   display("im-new",false);await showConversation(c);drawInbox();watchMessageNotices();
  }catch(e){
   const denied=e?.code==="permission-denied"||/insufficient permissions/i.test(e?.message||"");
   newStatus(denied
     ?"Firebase denied chat creation. Publish the latest Firestore rules from GitHub (the rules must include /chats and /messages)."
     :"Could not create chat: "+e.message);
  }
  finally{updatePicker();}
 }
 launcher.onclick=()=>{
  if(!user)return alert("Sign in to Community first.");
  display("im-backdrop",true);
  if(!current){const first=chats.find(c=>!c.deleting);if(first)showConversation(first);}
  if(!profile)$("im-conversations").textContent="Your account is signed in. Waiting for the iLiam profile to load…";
 };
 $("im-close").onclick=()=>display("im-backdrop",false);
 $("im-add").onclick=openNew;
 $("im-new-close").onclick=()=>display("im-new",false);
 $("im-cancel").onclick=()=>display("im-new",false);
 $("im-search").oninput=drawUsers;
 $("im-create").onclick=createChat;
 $("im-form").onsubmit=async e=>{
  e.preventDefault();if(!user||!current)return;
  const raw=$("im-input").value,attachments=[...messageAttachments];const text=mediaPack(raw,attachments);if(!text)return;
 const blocked=autoModReason(raw);if(blocked)return alert("AutoMod: "+blocked);
  if(text.length>24000)return alert("Message exceeds the media and sketch size limit.");
  if(messageAttachments.some(m=>m.kind!=="Image"&&isDeviceMedia(m.url))&&!confirm("Device-only media will not be visible to other people. Send anyway?"))return;
  const btn=$("im-send");btn.disabled=true;
  try{
   const reply=replyTarget?{replyTo:replyTarget}:{};
   const uid=user.uid,chatId=current.id;
   const message=doc(collection(db,"chats",chatId,"messages"));
   const packed=await packMessageImages(attachments);if(auth.currentUser?.uid!==uid||current?.id!==chatId)throw Error("Conversation changed. Send again in the correct conversation.");const syncedText=mediaPack(raw,packed.items);if(syncedText.length>24000)throw Error("Message is too long.");const data={uid,text:syncedText,createdAt:serverTimestamp(),...reply,...(packed.images.length?{images:packed.images}:{})};
   const batch=writeBatch(db);
   batch.set(message,data);
   batch.set(doc(db,"liamMessageStats",uid),{count:increment(1),chatId,messageId:message.id},{merge:true});
   try{await batch.commit()}catch(err){
    // Until new economy rules are deployed, preserve existing messaging.
    if(err.code!=="permission-denied")throw err;
    await setDoc(message,data);
   }
   if(auth.currentUser?.uid===uid){pushMessage(auth.currentUser,chatId,message.id);void notifyRetention(auth.currentUser,"chat",message.id,chatId);}
   if(auth.currentUser?.uid!==uid||current?.id!==chatId)return;
   clearReply();
   $("im-input").value="";messageAttachments.length=0;mediaChips(messageChips,messageAttachments);
  }catch(err){alert("Message not sent: "+err.message);}
  finally{btn.disabled=false;}
 };
 // Mobile browsers can suspend Firebase listeners while backgrounded.
 // Reattach the current conversation on resume so replies and regular messages
 // both use a fresh real-time snapshot.
 let lastConversationResume=0;
 function resumeConversation(){
  if(document.hidden||!user||!current)return;
  const now=Date.now();
  if(now-lastConversationResume<1500)return;
  lastConversationResume=now;
  showConversation(current,{force:true});
 }
 document.addEventListener("visibilitychange",()=>{if(!document.hidden)resumeConversation();});
 window.addEventListener("pageshow",e=>{if(e.persisted)resumeConversation();});
 window.addEventListener("online",resumeConversation);
 $("im-call").onclick=()=>display("im-call-menu",$("im-call-menu").hidden);
 function callChat(type){
  if(!current||!user)return;
  const ids=current.members.filter(uid=>uid!==user.uid);
  display("im-call-menu",false);
  display("im-backdrop",false);
  window.dispatchEvent(new CustomEvent("iliam:call-from-chat",{detail:{uids:ids,type}}));
 }
 $("im-voice").onclick=()=>callChat("audio");
 $("im-video").onclick=()=>callChat("video");
 onAuthStateChanged(auth,async u=>{
  if(stopInbox){stopInbox();stopInbox=null;}
  if(stopBlocked){stopBlocked();stopBlocked=null;}
  if(stopProfile){stopProfile();stopProfile=null;}
  if(stopMessageDnd){stopMessageDnd();stopMessageDnd=null;}
  stopNotifications();
  messageBlocks=new Set();messageDnd=false;knownChatIds=new Set();inboxInitialized=false;
  resetCurrent();user=u;profile=null;chats=[];profiles.clear();
  missedEpoch++;missedInbox.replaceChildren();missedThread.replaceChildren();
  launcher.disabled=!u;
  if(!u){display("im-backdrop",false);return;}
  $("im-conversations").textContent="Connecting to Firebase…";
  // The Firebase inbox should not wait on a separate profile network request.
  profile={nickname:u.displayName||"iLiam user",username:""};
  profiles.set(u.uid,profile);
  stopProfile=onSnapshot(doc(db,"profiles",u.uid),{includeMetadataChanges:true},snap=>{
   if(auth.currentUser?.uid!==u.uid)return;
   if(!snap.exists()){
    $("im-account-state").textContent="Signed in, but iLiam profile is missing. Existing chats are still accessible.";
    return;
   }
   profile=snap.data();profiles.set(u.uid,profile);
   $("im-account-state").textContent=snap.metadata.fromCache?"Profile cached; waiting for server":"Account ready";
   if(current)updateConversationControls();
  },err=>{
   if(auth.currentUser?.uid===u.uid)$("im-account-state").textContent="Profile error: "+err.message;
  });
  try{
   let haveBlocks=false,haveSettings=false;
   function syncPrefs(){
    if(haveBlocks&&haveSettings&&auth.currentUser?.uid===u.uid)setMessagePrefs(u,messageDnd,messageBlocks);
   }
   stopBlocked=onSnapshot(collection(db,"messageBlocks",u.uid,"users"),snap=>{
    if(auth.currentUser?.uid!==u.uid)return;
    messageBlocks=new Set(snap.docs.map(d=>d.id));haveBlocks=true;syncPrefs();renderSettingsPeople();void renderMissed();
    if(current&&latestMessageSnapshot)renderConversationSnapshot(latestMessageSnapshot,current.id);
   },e=>console.warn("Message block list unavailable:",e));
   stopMessageDnd=onSnapshot(doc(db,"messagePreferences",u.uid,"settings","messages"),snap=>{
    if(auth.currentUser?.uid!==u.uid)return;
    messageDnd=snap.exists()&&snap.data().doNotDisturb===true;haveSettings=true;syncPrefs();
    $("im-dnd").checked=messageDnd;
   },e=>console.warn("Message DND unavailable:",e));
   stopInbox=onSnapshot(query(collection(db,"chats"),where("members","array-contains",u.uid),limit(100)),async snap=>{
    if(auth.currentUser?.uid!==u.uid)return;
    const next=snap.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>(b.createdAt?.toMillis?.()||0)-(a.createdAt?.toMillis?.()||0));
    $("im-account-state").textContent=snap.metadata.fromCache?"Inbox cached; connecting…":"Inbox synced from server";
    const fresh=next.filter(c=>!c.deleting&&!knownChatIds.has(c.id));
    knownChatIds=new Set(next.map(c=>c.id));chats=next;openAlertChat();
    drawInbox();watchMessageNotices();
    if(!current&&!$("im-backdrop").hidden){const first=chats.find(c=>!c.deleting);if(first)showConversation(first);}
    if(inboxInitialized)for(const c of fresh)notify("New iLiam conversation","A chat was added to your inbox.",()=>openFromNotification(c));
    inboxInitialized=true;
    ensureProfiles([...new Set(chats.flatMap(c=>c.members))]).then(()=>{
     if(auth.currentUser?.uid===u.uid)drawInbox();
    });
    for(const c of next)if(c.deleting&&!deletionJobs.has(c.id)){
     const started=c.deletionStartedAt?.toMillis?.()||Date.now();
     if(Date.now()-started>20000)permanentlyDeleteChat(c.id).catch(e=>console.warn("Chat cleanup:",e));
    }
    if(current){
     const updated=chats.find(c=>c.id===current.id);
     if(updated&&!updated.deleting){
      const membershipChanged=updated.members.join("|")!==current.members.join("|");
      current=updated;updateConversationControls();
      if(membershipChanged){
       ensureProfiles(updated.members).then(()=>{if(current?.id===updated.id)updateConversationControls();drawInbox();});
       if(!$("im-group-edit").hidden)loadGroupMembers();
      }
     }else resetCurrent(); // Removed members lose access immediately.
    }
    drawInbox();watchMessageNotices();
   },e=>{
    const denied=e?.code==="permission-denied";
    $("im-conversations").textContent=denied
      ?"Messages unavailable: Firestore rules for /chats need to be published in Firebase."
      :"Messages unavailable: "+e.message;
   });
  }catch(err){
   console.error("Messages account initialization:",err);
   if(auth.currentUser?.uid===u.uid)
    $("im-conversations").textContent="Could not load your Messages account: "+err.message;
  }
 });
}
