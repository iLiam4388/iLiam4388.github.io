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
 localStorage.removeItem(endpointKey);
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
export function bindNotifications(auth,button,description){
 const apple=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);
 if(apple&&!navigator.standalone&&!matchMedia("(display-mode: standalone)").matches){
   button.hidden=true;
   description.textContent="For calls when Safari is closed, tap Share → Add to Home Screen. Open iLiam from the new icon, then choose Community → Call someone → Enable call notifications.";
   return;
 }
 if(!supported()){button.hidden=true;description.textContent="Keep iLiam open for incoming calls in this browser.";return}
 watchLogout(auth);
 let generation=0;
 auth.onAuthStateChanged(async user=>{
 const ticket=++generation;
 button.disabled=true;
 button.onclick=null;
 if(!user)return;
 const active=()=>ticket===generation&&auth.currentUser?.uid===user.uid;
 description.textContent="Preparing call notifications…";
 let reg,key;
 async function connect(){
   if(!active())return;
   button.disabled=true;
   try{
    const sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key});
    if(!active())return;
    await request("subscribe",user,sub.toJSON());
    if(!active()){await sub.unsubscribe();return}
    localStorage.setItem(endpointKey,user.uid);
    button.textContent="Turn off call notifications";
    description.textContent="Incoming calls can reach this device when iLiam is closed.";
    button.onclick=async()=>{
      button.disabled=true;
      try{await unlink(user);if(active())offer()}catch{description.textContent="Check notification permissions in your browser."}
      finally{button.disabled=false}
    };
   }catch{if(active())offer(Notification.permission==="denied"?"Allow notifications in your device settings first.":"Couldn’t connect. Tap to retry.")}
   finally{if(active())button.disabled=false}
 }
 function offer(text="Get voice and video call alerts when iLiam is closed."){
   button.textContent="Enable call notifications";button.disabled=false;button.onclick=connect;description.textContent=text;
 }
 async function prepare(){
   try{
    const [registration,publicKey]=await Promise.all([navigator.serviceWorker.register("./iliam-call-sw.js").then(()=>navigator.serviceWorker.ready),request("key")]);
    if(!active())return;
    reg=registration;
    key=Uint8Array.from(atob(publicKey.key.replaceAll("-","+").replaceAll("_","/")+"="),c=>c.charCodeAt(0));
    const owner=localStorage.getItem(endpointKey);
    if(owner&&owner!==user.uid){
      const old=await reg.pushManager.getSubscription();
      await old?.unsubscribe();localStorage.removeItem(endpointKey);
    }
    if(!active())return;
    if(owner===user.uid&&Notification.permission==="granted")await connect();
    else offer();
   }catch{if(active()){button.disabled=false;button.textContent="Retry call notifications";button.onclick=prepare;description.textContent="Couldn’t connect to the notification service."}}
 }
 await prepare();
 });
}