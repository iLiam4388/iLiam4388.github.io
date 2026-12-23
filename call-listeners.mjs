// A terminal Firestore listener error requires a new subscription.
// Ordinary transient network outages are handled by the Firebase SDK.
export function watchCalls(subscribe, ref, receive, report=()=>{}){
 let stop, timer, retries=0, closed=false, retrying=false;
 function listen(){
  if(closed)return;
  retrying=false;clearTimeout(timer);stop?.();
  stop=subscribe(ref,s=>{if(!closed){retries=0;receive(s);}},error=>{
    if(closed)return;
    report(error);
    retrying=true;
    timer=setTimeout(listen,Math.min(30000,1000*2**retries++));
  });
 }
 function wake(){if(retrying&&!document.hidden)listen();}
 window.addEventListener("online",wake);
 document.addEventListener("visibilitychange",wake);
 listen();
 return ()=>{closed=true;stop?.();clearTimeout(timer);window.removeEventListener("online",wake);document.removeEventListener("visibilitychange",wake);};
}
export function roster(members,uid,now=Date.now()){
 const accepted=new Set();
 let deadline=0,responded=false;
 for(const [id,m] of members){
   if(id===uid)continue;
   if(m.status==="accepted")accepted.add(id);
   if(m.status==="ringing"){
     const at=m.updatedAt?.toMillis?.();
     deadline=Math.max(deadline,at?at+120000:now+120000);
   }
   if(["left","declined"].includes(m.status))responded=true;
 }
 return {accepted,deadline,done:!accepted.size && deadline<=now && (responded||deadline>0)};
}
