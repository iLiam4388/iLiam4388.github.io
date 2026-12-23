// iLiam call alerts. Never request media from a notification or a URL.
const valid=d=>["group","legacy"].includes(d?.kind)&&typeof d.id==="string"&&/^[A-Za-z0-9]{20}$/.test(d.id);
self.addEventListener("install",event=>event.waitUntil(self.skipWaiting()));
self.addEventListener("activate",event=>event.waitUntil(self.clients.claim()));
self.addEventListener("push",event=>{
 const d=event.data?.json();
 if(!valid(d)||!Number.isSafeInteger(d.expires))return;
 const live=d.expires>Date.now();
 event.waitUntil(self.registration.showNotification(live?(d.type==="video"?"Incoming video call":"Incoming audio call"):"Missed iLiam call",{
   body:live?"Open iLiam to answer or decline.":"Open Community to call back.",
   icon:"./images/favicon.png",tag:"iliam-call-"+d.kind+"-"+d.id,
   data:{kind:d.kind,id:d.id},...(live?{actions:[{action:"view",title:"View call"},{action:"dismiss",title:"Dismiss"}]}:{})
 }));
});
self.addEventListener("notificationclick",event=>{
 event.notification.close();
 const data=event.notification.data;
 if(!valid(data)||event.action==="dismiss")return;
 const url=new URL("./community.html",self.registration.scope);
 url.searchParams.set("incomingKind",data.kind);
 url.searchParams.set("incomingId",data.id);
 const action=event.action==="decline"?"decline":"view";
 url.searchParams.set("incomingAction",action);
 event.waitUntil((async()=>{
  const clientsList=await self.clients.matchAll({type:"window",includeUncontrolled:true});
  const target=clientsList.find(c=>new URL(c.url).pathname===url.pathname);
  if(target){await target.focus();target.postMessage({type:"iliam-call-action",kind:data.kind,id:data.id,action});}
  else await self.clients.openWindow(url.href);
 })());
});