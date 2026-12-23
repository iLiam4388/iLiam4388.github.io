// Only send short-lived Firebase ID tokens to the iLiam call service.
const service="https://iliam-call-alerts.liam-lithium-app.workers.dev";
const origin="https://iliam4388.github.io";
const endpointKey="iliam-push-owner-v1";
async function request(action,user,body={}){
 if(location.origin!==origin)throw Error("Open iLiam on its official site.");
 const headers={"Content-Type":"application/json"};
 if(user)headers.Authorization="Bearer "+await user.getIdToken();
 const response=await fetch(service+"/"+action,{method:"POST",headers,body:JSON.stringify(body),credentials:"omit",redirect:"error",signal:AbortSignal.timeout(10000)});
 if(!response.ok)throw Error("Call notification service unavailable.");
 return response.json()
}
export function ringDevice(user,kind,id,recipient){
 if(!user)return;
 void request("ring",user,{kind,id,recipient}).catch(()=>console.warn("Background call alert unavailable"));
}
const supported=()=>location.origin===origin && "PushManager" in window && "Notification" in window && "serviceWorker" in navigator;
async function unlink(user){
 localStorage.removeItem(endpointKey);localStorage.removeItem(messagesKey);
 const reg=await navigator.serviceWorker.getRegistration("./");
 const sub=await reg?.pushManager?.getSubscription();
 if(!sub)return;
 await Promise.allSettled([sub.unsubscribe(),request("remove",user,{endpoint:sub.endpoint})]);
}
const watching=new WeakSet();
export function watchLogout(auth){
 if(!supported()||watching.has(auth))return;
 watching.add(auth);
 auth.beforeAuthStateChanged(async next=>{
 const old=auth.currentUser;
 if(old&&old.uid!==next?.uid&&localStorage.getItem(endpointKey)===old.uid)
   await unlink(old).catch(()=>{});
 });
}
const messagesKey="iliam-push-messages-v1";
let prefs, chain=Promise.resolve(), activeUser;
export function pushMessage(user,chatId,id){
 if(user)void request("message",user,{chatId,id}).catch(()=>console.warn("Background message alert unavailable"));
}
export function hasMessages(user){
 return !!user&&supported()&&Notification.permission==="granted"&&localStorage.getItem(messagesKey)===user.uid;
}
function sync(user){
 if(!prefs||prefs.uid!==user.uid)return Promise.resolve(false);
 const {muted,blocked}=prefs;
 chain=chain.catch(()=>{}).then(async()=>{
  if(activeUser?.uid!==user.uid)return false;
  await request("preferences",user,{muted,blocked});
  return true;
 });
 return chain;
}
export function setMessagePrefs(user,muted,blocked){
 prefs={uid:user.uid,muted,blocked:[...blocked]};
 if(!supported()||activeUser?.uid!==user.uid)return;
 sync(user).then(ok=>{if(ok&&hasMessages(user))renderState("");}).catch(()=>{
   if(hasMessages(user))renderState("Could not sync notification settings. Check your connection and retry.",true);
 });
}
const controls=[];
let renderState=()=>{};
export function linkMessageAlerts(button,description){
 controls.push({button,description});
 renderState();
}
export function bindNotifications(auth,button,description){
 controls.push({button,description,calls:true});
 const offer=document.createElement("aside");
 offer.id="iliam-offer";offer.hidden=true;
 offer.innerHTML='<strong>Stay in touch when iLiam is closed</strong><p role="status"></p><button id="iliam-enable">Enable notifications</button> <button id="iliam-later">Not now</button>';
 document.querySelector(".top-buttons")?.after(offer);
 const enable=offer.querySelector("#iliam-enable");
 controls.push({button:enable,description:offer.querySelector("p")});
 const dismiss=()=>{offer.hidden=true;sessionStorage.setItem("iliam-later","1");};
 offer.querySelector("#iliam-later").onclick=dismiss;
 const apple=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);
 const install=apple&&!navigator.standalone&&!matchMedia("(display-mode: standalone)").matches;
 if(install||!supported()){
  renderState=()=>{
   for(const c of controls){
    c.button.hidden=true;c.button.style.display="none";
    c.description.textContent=install?"In Safari, tap Share → Add to Home Screen. Turn on Open as Web App if shown and tap Add. Open iLiam from its icon and tap Enable notifications.":"Keep Community open to see incoming calls and messages in this browser.";
   }
   offer.hidden=!install||!!sessionStorage.getItem("iliam-later");
  };
  renderState();return;
 }
 watchLogout(auth);
 let generation=0;
 auth.onAuthStateChanged(async user=>{
  activeUser=user;
  const ticket=++generation;
  offer.hidden=true;
  for(const c of controls){c.button.disabled=true;c.button.onclick=null;}
  if(!user){prefs=undefined;renderState=()=>{};return;}
  const active=()=>ticket===generation&&auth.currentUser?.uid===user.uid;
  let reg,key,busy=true,problem="",retry=false;
  function render(text,again){
   if(!active())return;
   if(text!==undefined){problem=text;retry=again===true;}
   const calls=localStorage.getItem(endpointKey)===user.uid&&Notification.permission==="granted";
   const all=calls&&hasMessages(user);
   offer.hidden=!!sessionStorage.getItem("iliam-later")||(!problem&&all&&!busy);
   for(const c of controls){
    const off=all||calls&&c.calls;
    c.description.textContent=problem||(busy?"Connecting notifications…":all?"Call and message alerts are on. Message text stays private.":calls?"Calls are on. Enable message alerts to get private notifications too.":"Get call and message alerts. Message text stays private.");
    c.button.disabled=busy;
    c.button.textContent=busy?"Connecting…":retry?"Retry notifications":off?"Turn off notifications":calls?"Enable message alerts":"Enable notifications";
    c.button.onclick=retry?prepare:off?disconnect:()=>connect(true);
   }
  }
  renderState=render;
  async function disconnect(){
   busy=true;render("");
   try{await unlink(user);dismiss();}
   catch{render("Check your device notification settings.");}
   finally{busy=false;render();}
  }
  async function connect(messages){
   if(!active())return;
   busy=true;render("");
   try{
    if(Notification.permission!=="granted"&&await Notification.requestPermission()!=="granted")throw Error("Permission required");
    if(!active())return;
    const sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key});
    if(!active())return;
    await request("subscribe",user,{...sub.toJSON(),messages});
    if(!active()){await sub.unsubscribe();return;}
    localStorage.setItem(endpointKey,user.uid);
    if(messages){
     localStorage.setItem(messagesKey,user.uid);
     if(!await sync(user))render("Waiting for your message privacy settings…",true);
    }
   }catch{
    if(active())render(Notification.permission==="denied"?"Allow notifications for iLiam in device settings, then retry.":"Could not enable notifications. Please retry.",!!hasMessages(user));
   }finally{busy=false;render();}
  }
  async function prepare(){
   busy=true;render("");
   try{
    const [registration,publicKey]=await Promise.all([navigator.serviceWorker.register("./iliam-call-sw.js").then(()=>navigator.serviceWorker.ready),request("key")]);
    if(!active())return;
    reg=registration;
    key=Uint8Array.from(atob(publicKey.key.replaceAll("-","+").replaceAll("_","/")+"="),c=>c.charCodeAt(0));
    const owner=localStorage.getItem(endpointKey);
    if(owner&&owner!==user.uid){
     const old=await reg.pushManager.getSubscription();
     await old?.unsubscribe();localStorage.removeItem(endpointKey);localStorage.removeItem(messagesKey);
    }
    if(!active())return;
    if(owner===user.uid&&Notification.permission==="granted")await connect(hasMessages(user));
    else if(prefs?.uid===user.uid)void sync(user).catch(()=>{});
   }catch{render("Could not connect to the notification service.",true);}
   finally{busy=false;render();}
  }
  await prepare();
 });
}
