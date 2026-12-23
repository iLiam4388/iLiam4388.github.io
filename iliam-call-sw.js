// iLiam call alerts. Never request media from a notification or a URL.
const valid=d=>["group","legacy"].includes(d?.kind)&&typeof d.id==="string"&&/^[A-Za-z0-9]{20}$/.test(d.id);
self.addEventListener("install",event=>event.waitUntil(self.skipWaiting()));
self.addEventListener("activate",event=>event.waitUntil(self.clients.claim()));
self.addEventListener("push",event=>{
 const d=event.data?.json();
 if(d?.kind==="message"){
  if(validChat(d.chatId)&&Number.isSafeInteger(d.expires)&&d.expires>Date.now())
   event.waitUntil(self.registration.showNotification("New iLiam message",{
    body:"Open Messages to read it.",tag:"iliam-message-"+d.chatId,
    icon:"./images/favicon.png",data:{kind:"message",chatId:d.chatId}
   }));
  return;
 }
 if(!valid(d)||!Number.isSafeInteger(d.expires))return;
 const live=d.expires>Date.now();
 event.waitUntil(self.registration.showNotification(live?(d.type==="video"?"Incoming video call":"Incoming audio call"):"Missed iLiam call",{
   body:live?"Open iLiam to answer or decline.":"Open Community to call back.",
   icon:"./images/favicon.png",tag:"iliam-call-"+d.kind+"-"+d.id,
   data:{kind:d.kind,id:d.id,expires:d.expires},...(live?{actions:[{action:"accept",title:"Accept"},{action:"decline",title:"Decline"}]}:{})
 }));
});
self.addEventListener("notificationclick",event=>{
 event.notification.close();
 const data=event.notification.data;
 if(event.action==="dismiss")return;
 const url=new URL("./community.html",self.registration.scope);
 let message;
 if(data?.kind==="message"&&validChat(data.chatId)){
  url.searchParams.set("messageChat",data.chatId);
  message={type:"iliam-message-action",chatId:data.chatId};
 }else if(valid(data)){
  // URLs alone can only display an invitation.
  url.searchParams.set("incomingKind",data.kind);
  url.searchParams.set("incomingId",data.id);
  url.searchParams.set("incomingAction","view");
  const action=["accept","decline"].includes(event.action)&&!(data.expires<=Date.now())?event.action:"view";
  message={type:"iliam-call-action",kind:data.kind,id:data.id,action};
 }else return;
 event.waitUntil((async()=>{
  const windows=await self.clients.matchAll({type:"window",includeUncontrolled:true});
  let target=windows.find(c=>new URL(c.url).pathname===url.pathname);
  if(target){try{await target.focus();}catch{}}
  else {
   target=await self.clients.openWindow(url.href);
   if(message.chatId||message.action==="view")return;
  }
  await deliver(target,message);
 })());
});
function validChat(id){return typeof id==="string"&&/^(?:group|dm)_[a-zA-Z0-9_-]{1,260}$/.test(id);}
// A newly opened page can still be loading its scripts. Stop on acknowledgement.
async function deliver(client, message) {
  if (!client?.postMessage) return;
  if (typeof MessageChannel === "undefined") return client.postMessage(message);
  for (let attempt = 0; attempt < 12; attempt++) {
    const {port1, port2} = new MessageChannel();
    const received = new Promise(resolve => {
      const timer = setTimeout(() => resolve(false), 450);
      port1.onmessage = () => {clearTimeout(timer);resolve(true);};
    });
    client.postMessage(message,[port2]);
    const ok = await received;
    port1.close();
    if (ok) break;
  }
}
