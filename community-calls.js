import {ringDevice} from "./iliam-push.mjs?v=2";
import {captureCallMedia} from "./iliam-call-media.js?v=1";
import {initializeApp} from "https://www.gstatic.com/firebasejs/12.2.1/firebase-app.js";
import {getAuth,onAuthStateChanged} from "https://www.gstatic.com/firebasejs/12.2.1/firebase-auth.js";
import {getFirestore,collection,doc,getDoc,getDocs,setDoc,addDoc,deleteDoc,updateDoc,query,where,limit,onSnapshot,serverTimestamp} from "https://www.gstatic.com/firebasejs/12.2.1/firebase-firestore.js";
import {firebaseConfig} from "./firebase-config.js";
import {showIncomingCall,dismissIncomingCall,watchAction,callStatus} from "./iliam-call-alerts.js?v=3";

// iLiam Community voice/video calling. Firestore carries signaling only, not media.
const launch=document.getElementById("iliam-call-button");
if(launch){
 const app=initializeApp(firebaseConfig),auth=getAuth(app),db=getFirestore(app);
 const ui=document.createElement("div");ui.id="iliam-call-ui";
 ui.innerHTML=[
  '<section class="call-backdrop" id="call-picker" hidden><div class="call-panel" role="dialog" aria-modal="true" aria-label="Call someone">',
  '<div class="call-row"><h2 class="call-title">Call someone</h2><button class="call-btn" id="call-close">✕ Close</button></div>',
  '<p class="call-subtitle">Choose an iLiam user. They must have Community open to receive your call.</p>',
  '<input id="call-search" class="call-input" type="search" placeholder="Search usernames or nicknames" aria-label="Search accounts">',
  '<div class="call-user-list" id="call-users"></div><div class="call-actions">',
  '<button class="call-btn primary" id="call-video" disabled>📹 Video call</button><button class="call-btn primary" id="call-audio" disabled>📞 Audio call</button></div>',
  '<p class="call-status" id="call-picker-status" role="status"></p></div></section>',
  '<section class="call-backdrop" id="call-settings" hidden><div class="call-panel" role="dialog" aria-modal="true" aria-label="Call settings">',
  '<div class="call-row"><h2 class="call-title">Call privacy</h2><button class="call-btn" id="call-settings-close">✕ Close</button></div>',
  '<p class="call-subtitle">Your settings are saved to Firebase and follow your iLiam account on other devices.</p>',
  '<div class="call-row"><h3 class="call-settings-heading">Blocked users</h3><button class="call-btn" id="call-edit-blocks" type="button">✎ Edit</button></div>',
  '<p class="call-subtitle" id="call-block-summary">No blocked users.</p>',
  '<div id="call-block-editor" hidden>',
  '<input id="call-block-search" class="call-input" type="search" placeholder="Search users to block or unblock" aria-label="Find accounts to block">',
  '<div class="call-user-list" id="call-block-users"></div></div>',
  '<div class="call-settings-bottom"><label class="call-dnd-row"><span><strong class="dnd-inline-heading"><svg class="dnd-moon-svg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" aria-hidden="true" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.5 14A8.5 8.5 0 0 1 10 3.5 8.5 8.5 0 1 0 20.5 14z"/></svg><span class="dnd-label-text">Do Not Disturb</span></strong><small>Stop new voice and video calls from ringing.</small></span><input id="call-dnd" type="checkbox" aria-label="Do Not Disturb"></label></div>',
  '<p class="call-status" id="call-settings-status" role="status"></p></div></section>',
  '<section class="call-incoming" id="call-incoming" hidden><h2 class="call-title" id="call-incoming-heading">Incoming call</h2>',
  '<p id="call-incoming-name"></p><div class="call-actions"><button class="call-btn primary" id="call-accept">Accept</button>',
  '<button class="call-btn danger" id="call-decline">Decline</button></div><p class="call-status" id="call-incoming-error"></p></section>',
  '<section class="call-backdrop" id="call-active" hidden><div class="call-screen" role="dialog" aria-modal="true" aria-label="iLiam Call">',
  '<div class="call-row"><h2 class="call-title" id="call-peer">iLiam Call</h2><span id="call-type"></span></div>',
  '<p class="call-status" id="call-status" role="status">Connecting…</p>',
  '<div class="call-videos" id="call-videos"><video id="call-remote" autoplay playsinline></video>',
  '<video class="local" id="call-local" autoplay playsinline muted></video></div>',
  '<div class="call-voice" id="call-voice" hidden><span>📞</span><span style="font-size:17px">Voice call</span></div>',
  '<div class="call-actions call-center"><button class="call-btn" id="call-mute">🎙 Mute</button>',
  '<button class="call-btn" id="call-camera">📷 Camera on</button>',
  '<button class="call-btn" id="call-share">🖥 Share screen</button>',
  '<button class="call-btn" id="call-play">🔊 Play sound</button>',
  '<button class="call-btn" id="call-pip">▣ Picture in Picture</button>',
  '<button class="call-btn danger" id="call-end">☎ End call</button></div></div></section>'
 ].join("");
 document.body.append(ui);
 const $=id=>ui.querySelector("#"+id);
 let me=null,profile=null,people=[],chosen=null,incoming=null,session=null;
 let stopInbox=null,stopCall=null,stopCandidates=null,working=false;
 let legacyLastNotified=null;
 function notifyLegacyCall(invite){
  if(!invite||legacyLastNotified===invite.id)return;
  legacyLastNotified=invite.id;
  showIncomingCall({kind:"legacy",id:invite.id,name:invite.callerName,type:invite.type,
   accept:()=>{$("call-accept").click();},
   decline:()=>{$("call-decline").click();}
  });
 }
 let blocksReady=false,stopSettings=null,stopBlocks=null,doNotDisturb=false,blockedIds=new Set(),settingsPeople=[],privacyReady=false;
 const settingsButton=document.getElementById("iliam-call-settings-button");
 if(settingsButton)settingsButton.disabled=true;
 launch.disabled=true;
 const visible=(id,on)=>{$(id).hidden=!on};
 const status=s=>$("call-status").textContent=s;
 const pickerStatus=s=>$("call-picker-status").textContent=s;
 const name=p=>p?.nickname||p?.username||"iLiam user";
 const when=t=>t?.toMillis?.()||0;
 function captureError(err,type){
  const kind=type==="video"?"camera and microphone":"microphone";
  const errorName=String(err?.name||"");
  const message=String(err?.message||"");
  if(err?.code==="permission-denied"||/missing or insufficient permissions/i.test(message))
   return "Call not allowed. The other person might have Do Not Disturb enabled or have blocked calls, or the latest Firebase rules may not be published yet.";
  if(["NotAllowedError","PermissionDeniedError","SecurityError"].includes(errorName)||/permission denied|permission blocked|not allowed/i.test(message))
   return "Access to your "+kind+" was blocked. Check your browser's site camera/microphone permissions and your device privacy settings. On iPhone/Android, allow camera access in the browser's site settings. On Windows, enable camera access for desktop apps.";
  if(errorName==="NotFoundError"||errorName==="DevicesNotFoundError")
   return "No usable "+kind+" was found. Connect a device and check Windows sound/camera settings.";
  if(errorName==="NotReadableError"||errorName==="TrackStartError")
   return "Your "+kind+" is unavailable or in use. Close other apps using it and try again.";
  return err?.message||"Unable to access microphone/camera.";
 }
 function safeAvatar(p){
  try{const u=new URL(p.photoURL);if(["http:","https:"].includes(u.protocol))return u.href;}catch{}
  const letter=name(p).slice(0,1).toUpperCase().replace(/[<&>"]/g,"")||"U";
  return "data:image/svg+xml,"+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"><rect width="80" height="80" rx="40" fill="#265075"/><text x="40" y="54" fill="white" text-anchor="middle" font-family="Arial" font-size="35">'+letter+'</text></svg>');
 }
 function privacyStatus(text){$("call-settings-status").textContent=text||"";}
 function updateDndUi(){
  const checkbox=$("call-dnd");
  if(document.activeElement!==checkbox)checkbox.checked=doNotDisturb;
  checkbox.disabled=!privacyReady||!me;
  if(settingsButton)settingsButton.textContent=doNotDisturb?"🌙 DND ON":"⚙ CALL SETTINGS";
 }
 function renderBlockUsers(){
  const text=$("call-block-search").value.trim().toLowerCase();
  const list=$("call-block-users");list.replaceChildren();
  const accounts=settingsPeople.filter(p=>(name(p)+" "+(p.username||"")).toLowerCase().includes(text));
  accounts.sort((a,b)=>Number(blockedIds.has(b.uid))-Number(blockedIds.has(a.uid))||name(a).localeCompare(name(b)));
  for(const p of accounts.slice(0,100)){
   const row=document.createElement("div");row.className="call-block-row";
   const img=document.createElement("img");img.className="call-avatar";img.alt="";img.referrerPolicy="no-referrer";img.src=safeAvatar(p);
   const textElement=document.createElement("div");textElement.className="call-block-name";textElement.textContent=name(p)+"  @"+p.username;
   const button=document.createElement("button");button.type="button";button.className="call-btn"+(blockedIds.has(p.uid)?"":" danger");
   button.textContent=blockedIds.has(p.uid)?"Unblock":"Block";
   button.onclick=async()=>{
    if(!me||!privacyReady)return;
    button.disabled=true;privacyStatus("Saving block list…");
    try{
     const ref=doc(db,"callBlocks",me.uid,"users",p.uid);
     const wasBlocked=blockedIds.has(p.uid);
     if(wasBlocked)await deleteDoc(ref);
     else {
      await setDoc(ref,{uid:p.uid,blockedAt:serverTimestamp()});
      if(session?.peerUid===p.uid)await endCall();
      if(incoming?.callerId===p.uid)await declinePending(incoming.id);
     }
     privacyStatus(wasBlocked?"User unblocked.":"User blocked.");
    }catch(e){privacyStatus("Could not update block list: "+e.message);button.disabled=false;}
   };
   row.append(img,textElement,button);list.append(row);
  }
  if(!list.children.length)list.textContent="No matching accounts.";
 }
 async function openPrivacy(){
  if(!me||!profile)return alert("Sign in to Community first.");
  visible("call-settings",true);
  $("call-block-editor").hidden=true;
  $("call-edit-blocks").textContent="✎ Edit";
  $("call-block-search").value="";
  $("call-block-users").textContent="Loading users…";
  privacyStatus("");
  updateDndUi();
  try{
   const snap=await getDocs(query(collection(db,"profiles"),limit(200)));
   if(!me)return;
   settingsPeople=snap.docs.filter(d=>d.id!==me.uid).map(d=>({uid:d.id,...d.data()}));
   renderBlockUsers();
  }catch(e){privacyStatus("Could not load accounts: "+e.message);}
 }
 if(settingsButton)settingsButton.onclick=openPrivacy;
 $("call-edit-blocks").onclick=()=>{
  const editor=$("call-block-editor"),open=editor.hidden;
  editor.hidden=!open;
  $("call-edit-blocks").textContent=open?"✓ Done":"✎ Edit";
  if(open)$("call-block-search").focus();
 };
 $("call-settings-close").onclick=()=>visible("call-settings",false);
 $("call-block-search").oninput=renderBlockUsers;
 $("call-dnd").onchange=async event=>{
  if(!me||!privacyReady)return;
  const desired=event.target.checked;
  event.target.disabled=true;privacyStatus("Saving Do Not Disturb…");
  try{
   await setDoc(doc(db,"callSettings",me.uid),{doNotDisturb:desired,updatedAt:serverTimestamp()});
   privacyStatus(desired?"Do Not Disturb is on. Calls will not ring.":"Do Not Disturb is off. Calls are allowed.");
  }catch(e){event.target.checked=doNotDisturb;privacyStatus("Could not change Do Not Disturb: "+e.message);}
  finally{event.target.disabled=false;}
 };
 function stopPrivacyListeners(){
  if(stopSettings){stopSettings();stopSettings=null;}
  if(stopBlocks){stopBlocks();stopBlocks=null;}
  blocksReady=false;privacyReady=false;blockedIds=new Set();doNotDisturb=false;settingsPeople=[];
  visible("call-settings",false);updateDndUi();
 }
 function subscribePrivacy(uid){
  stopPrivacyListeners();
  if(settingsButton)settingsButton.disabled=false;
  stopSettings=onSnapshot(doc(db,"callSettings",uid),snap=>{
   doNotDisturb=snap.exists()&&snap.data().doNotDisturb===true;
   privacyReady=true;updateDndUi();flushAction();
   if(doNotDisturb&&incoming&&!session)declinePending(incoming.id);
  },e=>{privacyStatus("Could not read call settings: "+e.message);privacyReady=false;updateDndUi();});
  stopBlocks=onSnapshot(collection(db,"callBlocks",uid,"users"),snap=>{
   blocksReady=true;blockedIds=new Set(snap.docs.map(d=>d.id));flushAction();
   $("call-block-summary").textContent=blockedIds.size?blockedIds.size+" blocked account"+(blockedIds.size===1?"":"s")+". Select Edit to manage.":"No blocked accounts. Select Edit to add someone.";
   renderBlockUsers();drawPeople();
   if(incoming&&blockedIds.has(incoming.callerId)&&!session)declinePending(incoming.id);
  },e=>privacyStatus("Could not read blocked users: "+e.message));
 }
 async function declinePending(id){
  if(!id)return;
  if(incoming?.id===id)incoming=null;
  visible("call-incoming",false);
  try{await updateDoc(doc(db,"calls",id),{status:"declined"});}catch(e){console.warn("Could not decline call:",e);}
 }
 function drawPeople(){
  const q=$("call-search").value.toLowerCase().trim(),area=$("call-users");
  area.replaceChildren();
  for(const p of people.filter(x=>!blockedIds.has(x.uid)&&(name(x)+" "+x.username).toLowerCase().includes(q)).slice(0,100)){
   const row=document.createElement("button");row.type="button";row.className="call-user";
   row.setAttribute("aria-selected",String(chosen?.uid===p.uid));
   const img=document.createElement("img");img.className="call-avatar";img.alt="";img.referrerPolicy="no-referrer";
   img.src=safeAvatar(p);img.onerror=()=>{img.onerror=null;img.src=safeAvatar({nickname:p.nickname});};
   const label=document.createElement("div");label.className="call-name";label.textContent=name(p)+"  @"+p.username;
   row.append(img,label);row.onclick=()=>{chosen=p;$("call-video").disabled=false;$("call-audio").disabled=false;drawPeople();};
   area.append(row);
  }
  if(!area.children.length)area.textContent="No matching accounts found.";
 }
 async function openPicker(){
  if(!me||!profile)return alert("Sign in with your iLiam Community account first.");
  if(session)return;
  chosen=null;$("call-search").value="";$("call-video").disabled=true;$("call-audio").disabled=true;
  visible("call-picker",true);pickerStatus("Loading iLiam accounts…");
  try{
   const snap=await getDocs(query(collection(db,"profiles"),limit(200)));
   if(!me)return;
   people=snap.docs.filter(d=>d.id!==me.uid).map(d=>({uid:d.id,...d.data()}))
    .sort((a,b)=>name(a).localeCompare(name(b)));
   drawPeople();pickerStatus("Choose a user, then select Audio or Video.");
  }catch(e){pickerStatus("Could not load accounts: "+e.message);}
 }
 launch.onclick=openPicker;$("call-close").onclick=()=>visible("call-picker",false);
 $("call-search").oninput=drawPeople;
 function cleanup(){
  if(stopCall){stopCall();stopCall=null;}
  if(stopCandidates){stopCandidates();stopCandidates=null;}
  const old=session;session=null;
  if(old){
   old.screenStream?.getTracks().forEach(t=>t.stop());
   old.stream?.getTracks().forEach(t=>t.stop());
   old.pc?.close();
  }
  $("call-share").textContent="🖥 Share screen";
  if(document.pictureInPictureElement)document.exitPictureInPicture().catch(()=>{});
  $("call-local").srcObject=null;$("call-remote").srcObject=null;
  visible("call-active",false);
  working=false;
 }
 async function endCall(value="ended"){
  const old=session;cleanup();
  if(old?.ref)try{await updateDoc(old.ref,{status:value});}catch(e){console.warn("Call status:",e);}
 }
 $("call-pip").onclick=async()=>{
  const s=session;if(!s||s.type!=="video")return;
  if(!document.pictureInPictureEnabled){status("Picture-in-Picture is unavailable in this browser.");return;}
  try{
   if(document.pictureInPictureElement){await document.exitPictureInPicture();return;}
   const remote=$("call-remote"),local=$("call-local");
   const chosen=remote.readyState>=2?remote:(local.readyState>=2?local:null);
   if(!chosen){status("Wait for video to load before opening Picture-in-Picture.");return;}
   await chosen.requestPictureInPicture();
   status("Picture-in-Picture is on. You can switch tabs while the call continues.");
  }catch(e){status("Could not open Picture-in-Picture: "+e.message);}
 };
 $("call-end").onclick=()=>endCall();
 $("call-mute").onclick=()=>{
  const t=session?.stream?.getAudioTracks()[0];if(!t)return;
  t.enabled=!t.enabled;$("call-mute").textContent=t.enabled?"🎙 Mute":"🔇 Unmute";
 };
 function cameraState(track){
  const button=$("call-camera"),on=!!track?.enabled;
  button.textContent=on?"📷 Camera on":"📷 Camera off";
  button.title=on?"Turn camera off":"Turn camera on";
  button.setAttribute("aria-pressed",String(on));
 }
 $("call-camera").onclick=()=>{
  const t=session?.stream?.getVideoTracks()[0];if(!t)return;
  t.enabled=!t.enabled;cameraState(t);
 };
 $("call-play").onclick=()=>$("call-remote").play().catch(e=>status("Audio playback failed: "+e.message));
 async function restoreCamera(s){
  if(session!==s||!s.screenStream||s.screenUpdating)return;
  s.screenUpdating=true;const old=s.screenStream;
  try{
   const sender=s.pc.getSenders().find(x=>x.track?.kind==="video");
   if(!sender)throw Error("No video sender is available.");
   await sender.replaceTrack(s.cameraTrack);
   if(session!==s)return;
   s.screenStream=null;s.screenTrack=null;
   $("call-local").srcObject=s.stream;
   $("call-local").play().catch(()=>{});
   $("call-share").textContent="🖥 Share screen";
   status("Screen sharing stopped. Camera restored.");
   old.getTracks().forEach(t=>t.stop());
  }catch(e){status("Unable to restore camera: "+e.message);}
  finally{s.screenUpdating=false;}
 }
 $("call-share").onclick=async()=>{
  const s=session;
  if(!s||s.type!=="video"||s.screenUpdating)return;
  if(s.screenStream){await restoreCamera(s);return;}
  if(!navigator.mediaDevices?.getDisplayMedia){
   status("Screen sharing is unavailable in this browser. Try a desktop browser.");
   return;
  }
  let displayStream;
  try{displayStream=await navigator.mediaDevices.getDisplayMedia({video:{frameRate:15},audio:false});}
  catch(e){
   if(e.name!=="NotAllowedError"&&e.name!=="AbortError")status("Could not share screen: "+e.message);
   return;
  }
  if(session!==s){displayStream.getTracks().forEach(t=>t.stop());return;}
  const video=displayStream.getVideoTracks()[0];
  if(!video){displayStream.getTracks().forEach(t=>t.stop());status("No screen track available.");return;}
  video.contentHint="detail";
  s.screenUpdating=true;
  try{
   const sender=s.pc.getSenders().find(x=>x.track?.kind==="video");
   if(!sender)throw Error("No video sender available.");
   await sender.replaceTrack(video);
   if(session!==s){displayStream.getTracks().forEach(t=>t.stop());return;}
   s.screenTrack=video;s.screenStream=displayStream;
   $("call-local").srcObject=new MediaStream([video]);
   $("call-local").play().catch(()=>{});
   $("call-share").textContent="⏹ Stop sharing";
   status("Screen sharing is on. Select Stop sharing to restore your camera.");
   video.addEventListener("ended",()=>{if(session===s&&s.screenStream===displayStream)restoreCamera(s);},{once:true});
  }catch(e){
   displayStream.getTracks().forEach(t=>t.stop());
   status("Could not share screen: "+e.message);
  }finally{s.screenUpdating=false;}
 };
 function showCall(s,peer){
  $("call-peer").textContent=peer;$("call-type").textContent=s.type==="video"?"📹 Video":"📞 Audio";
  visible("call-videos",s.type==="video");visible("call-voice",s.type==="audio");
  visible("call-camera",s.type==="video");visible("call-share",s.type==="video");visible("call-pip",s.type==="video");
  $("call-share").textContent="🖥 Share screen";
  visible("call-picker",false);visible("call-incoming",false);
  visible("call-active",true);
  $("call-mute").textContent="🎙 Mute";cameraState(s.stream.getVideoTracks()[0]);
  status("Connecting…");
 }
 async function capture(type){
  if(!navigator.mediaDevices?.getUserMedia||typeof RTCPeerConnection==="undefined")
   throw Error("This browser cannot make WebRTC calls.");
  const stream=await captureCallMedia(type);
  if(type==="video"&&!stream.getVideoTracks().length){stream.getTracks().forEach(t=>t.stop());throw Error("No camera video track was received. Check camera permission and try again.");}
  let pc;
  try{
   pc=new RTCPeerConnection({iceServers:[{urls:"stun:stun.l.google.com:19302"},{urls:"stun:stun1.l.google.com:19302"}]});
   for(const track of stream.getTracks())pc.addTrack(track,stream);
  }catch(e){stream.getTracks().forEach(t=>t.stop());throw e;}
  const remote=new MediaStream();
  pc.ontrack=e=>{
   const tracks=e.streams[0]?.getTracks()||[e.track];
   for(const t of tracks)if(!remote.getTracks().some(k=>k.id===t.id))remote.addTrack(t);
   $("call-remote").srcObject=remote;
   $("call-remote").play().catch(()=>status("Connected. Tap Play sound to hear the other person."));
  };
  pc.onconnectionstatechange=()=>{
   if(session?.pc!==pc)return;
   if(pc.connectionState==="connected")status("Connected");
   else if(pc.connectionState==="failed")status("Connection failed; this network may require a TURN server.");
   else if(pc.connectionState==="disconnected")status("Connection interrupted…");
  };
  const localVideo=$("call-local");
  localVideo.srcObject=stream;
  localVideo.muted=true;
  localVideo.playsInline=true;
  localVideo.play().catch(e=>console.warn("Local video preview:",e.name));
  $("call-remote").srcObject=remote;
  return {pc,stream,type,cameraTrack:stream.getVideoTracks()[0]||null,
   screenStream:null,screenTrack:null,screenUpdating:false};
 }
 function setupCandidates(s,remoteSide){
  const queue=[];
  async function flush(){
   if(!s.pc.remoteDescription)return;
   while(queue.length){
    try{await s.pc.addIceCandidate(queue.shift());}
    catch(e){console.warn("ICE candidate error:",e);}
   }
  }
  stopCandidates=onSnapshot(collection(s.ref,remoteSide+"Candidates"),snap=>{
   for(const event of snap.docChanges())if(event.type==="added"){
    const d=event.doc.data();
    queue.push({candidate:d.candidate,sdpMid:d.sdpMid,sdpMLineIndex:d.sdpMLineIndex});
   }
   flush();
  },e=>status("ICE signaling unavailable: "+e.message));
  return flush;
 }
 function watchCall(s,caller,flush){
  stopCall=onSnapshot(s.ref,async snap=>{
   if(session!==s)return;
   if(!snap.exists()){cleanup();return;}
   const data=snap.data();
   if(data.status==="ended"||data.status==="declined"){
    cleanup();alert(data.status==="declined"?"Call declined.":"Call ended.");return;
   }
   if(caller&&data.answer&&!s.answerApplied){
    s.answerApplied=true;
    try{await s.pc.setRemoteDescription(data.answer);await flush();status("Connecting…");}
    catch(e){status("Answer error: "+e.message);}
   }
  },e=>status("Call status unavailable: "+e.message));
 }
 async function call(type){
  if(working||session||!chosen||!me||!profile)return;
  if(blockedIds.has(chosen.uid)){pickerStatus("Unblock this person before calling.");return;}
  working=true;const friend=chosen;
  pickerStatus("Requesting "+(type==="video"?"camera and microphone":"microphone")+"…");
  let media;
  try{
   media=await capture(type);
   const ref=doc(collection(db,"calls"));
   const s={...media,ref,peerUid:friend.uid,answerApplied:false};session=s;showCall(s,"Calling "+name(friend)+"…");
   const queue=[];let published=false;
   media.pc.onicecandidate=e=>{
    if(!e.candidate||session!==s)return;
    const data=e.candidate.toJSON();
    if(!published)queue.push(data);
    else addDoc(collection(ref,"callerCandidates"),{...data,uid:me.uid}).catch(console.warn);
   };
   const offer=await media.pc.createOffer();await media.pc.setLocalDescription(offer);
   await setDoc(ref,{callerId:me.uid,calleeId:friend.uid,callerName:name(profile),
    type,status:"ringing",offer:{type:offer.type,sdp:offer.sdp},createdAt:serverTimestamp()});
   published=true;
   ringDevice(me,"legacy",ref.id,friend.uid);
   for(const ice of queue)await addDoc(collection(ref,"callerCandidates"),{...ice,uid:me.uid});
   const flush=setupCandidates(s,"callee");watchCall(s,true,flush);
   status("Ringing "+name(friend)+"…");
  }catch(e){if(media&&!session){media.stream.getTracks().forEach(t=>t.stop());media.pc.close();}
   cleanup();visible("call-picker",true);pickerStatus("Could not start: "+captureError(e,type));
  }finally{working=false;}
 }
 $("call-video").onclick=()=>call("video");$("call-audio").onclick=()=>call("audio");
 const flushAction=watchAction("legacy",id=>privacyReady&&blocksReady&&incoming?.id===id&&!working&&!session&&!doNotDisturb&&!blockedIds.has(incoming.callerId),action=>{
  if(action==="decline")$("call-decline").click();
  else if(action==="accept")$("call-accept").click();
  else $("call-accept").focus();
 });
 function displayIncoming(){
  if(incoming&&!session&&(doNotDisturb||blockedIds.has(incoming.callerId))){
   declinePending(incoming.id);return;
  }
  if(!incoming||session){visible("call-incoming",false);return;}
  $("call-incoming-heading").textContent=incoming.type==="video"?"📹 Incoming video call":"📞 Incoming audio call";
  $("call-incoming-name").textContent=(incoming.callerName||"Someone")+" is calling you.";
  if(legacyLastNotified!==incoming.id)$("call-incoming-error").textContent="";
  visible("call-incoming",true);
  notifyLegacyCall(incoming);
 }
 $("call-decline").onclick=async()=>{
  if(!incoming)return;
  const ref=doc(db,"calls",incoming.id);
  incoming=null;visible("call-incoming",false);dismissIncomingCall("legacy",ref.id);
  try{await updateDoc(ref,{status:"declined"});}catch{callStatus("Could not decline. Check your connection and try again.");}
 };
 $("call-accept").onclick=async()=>{
  if(!incoming||working||session)return;
  working=true;$("call-accept").disabled=true;
  const invite=incoming;dismissIncomingCall("legacy",invite.id);let media;
  $("call-incoming-error").textContent="Requesting "+(invite.type==="video"?"camera and microphone":"microphone")+"…";
  try{
   const ref=doc(db,"calls",invite.id),snap=await getDoc(ref);
   if(!snap.exists()||snap.data().status!=="ringing"||snap.data().calleeId!==me.uid||Date.now()-when(snap.data().createdAt)>=120000||doNotDisturb||blockedIds.has(invite.callerId))throw Error("Call is no longer available.");
   media=await capture(invite.type);
   const s={...media,ref,peerUid:invite.callerId};session=s;incoming=null;dismissIncomingCall("legacy",invite.id);showCall(s,invite.callerName||"iLiam Call");
   const queue=[];let published=false;
   media.pc.onicecandidate=e=>{
    if(!e.candidate||session!==s)return;
    const data=e.candidate.toJSON();
    if(!published)queue.push(data);
    else addDoc(collection(ref,"calleeCandidates"),{...data,uid:me.uid}).catch(console.warn);
   };
   await media.pc.setRemoteDescription(invite.offer);
   const flush=setupCandidates(s,"caller");
   const answer=await media.pc.createAnswer();await media.pc.setLocalDescription(answer);
   await updateDoc(ref,{status:"accepted",answer:{type:answer.type,sdp:answer.sdp}});
   published=true;
   for(const ice of queue)await addDoc(collection(ref,"calleeCandidates"),{...ice,uid:me.uid});
   await flush();watchCall(s,false,flush);status("Connecting…");
  }catch(e){
   if(media&&!session){media.stream.getTracks().forEach(t=>t.stop());media.pc.close();}
   cleanup();visible("call-incoming",true);$("call-incoming-error").textContent="Could not answer: "+captureError(e,invite.type);
  }finally{$("call-accept").disabled=false;working=false;}
 };
 function subscribeInbox(uid){
  if(stopInbox)stopInbox();
  stopInbox=onSnapshot(query(collection(db,"calls"),where("calleeId","==",uid),where("status","==","ringing")),snap=>{
   const now=Date.now();
   const list=snap.docs.map(d=>({id:d.id,...d.data()}))
    .filter(d=>d.status==="ringing"&&now-when(d.createdAt)<120000)
    .sort((a,b)=>when(b.createdAt)-when(a.createdAt));
   const previous=incoming?.id;
   incoming=list[0]||null;
   if(previous&&previous!==incoming?.id){dismissIncomingCall("legacy",previous);legacyLastNotified=null;}
   displayIncoming();
  flushAction();
  },e=>console.warn("Incoming calls unavailable:",e));
 }
 onAuthStateChanged(auth,async user=>{
  if(stopInbox){stopInbox();stopInbox=null;}
  me=user;profile=null;launch.disabled=true;legacyLastNotified=null;
  stopPrivacyListeners();
  if(settingsButton)settingsButton.disabled=true;
  if(!user){incoming=null;visible("call-incoming",false);if(session)cleanup();return;}
  try{
   const snap=await getDoc(doc(db,"profiles",user.uid));
   if(auth.currentUser?.uid!==user.uid)return;
   if(snap.exists()){profile=snap.data();launch.disabled=false;subscribePrivacy(user.uid);subscribeInbox(user.uid);}
  }catch(e){console.warn("Call sign-in:",e);}
 });
 window.addEventListener("pagehide",()=>{
  session?.stream?.getTracks().forEach(t=>t.stop());session?.pc?.close();
 });
}
