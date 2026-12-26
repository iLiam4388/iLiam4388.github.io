/* iLiam live copyright year — trusted same-origin HTTP server time, with
   the same read-only Firestore clock as New Year's fireworks near midnight.
   Never use the visitor's wall clock; update an already-open page in place. */
(function liveCopyrightYear(){
  "use strict";
  const selector="[data-copyright-year]";
  if(!document.querySelectorAll(selector).length)return;
  const key=Symbol.for("iliam.liveCopyrightYear");
  if(window[key])return;
  window[key]=true;
  const clockEndpoint="https://firestore.googleapis.com/v1/projects/iliam-4d0c9/databases/(default)/documents:batchGet";
  const clockDocument="projects/iliam-4d0c9/databases/(default)/documents/navBadges/iliam-seasonal-clock-read-only-2027";
  const day=86400000,checkpoints=[300000,60000,10000,2000];
  let sample=null,year=0,timer=0,request=null,generation=0,failures=0;
  const pacificYear=t=>new Date(t-8*3600000).getUTCFullYear();
  // January 1 at 00:00 Pacific is 08:00 UTC (PST).
  const boundary=t=>Date.UTC(pacificYear(t)+1,0,1,8);
  const trustedNow=()=>sample.server+Math.max(0,performance.now()-sample.received);
  const valid=t=>Number.isFinite(t)&&pacificYear(t)>=2026&&pacificYear(t)<=9999;
  function render(t){
    if(!valid(t))return;
    year=Math.max(year,pacificYear(t));
    for(const node of document.querySelectorAll(selector)){
      if(node.textContent!==String(year))node.textContent=String(year);
    }
  }
  function cancel(){
    window.clearTimeout(timer);timer=0;
    generation++;request?.abort();request=null;
  }
  function plan(){
    window.clearTimeout(timer);timer=0;
    if(!sample)return;
    const now=trustedNow();render(now);
    const remaining=boundary(now)-now;
    // Schedule the deadline directly in the final two seconds.
    if(remaining<=2350){
      timer=window.setTimeout(plan,Math.max(1,Math.ceil(remaining)));
      return;
    }
    // Resync only at useful checkpoints and once a day for very long-lived tabs.
    const checkpoint=checkpoints.find(ms=>remaining>ms+350);
    const delay=Math.min(day,checkpoint===undefined?remaining:remaining-checkpoint);
    timer=window.setTimeout(()=>sync(),Math.max(1,Math.ceil(delay)));
  }
  async function serverSample(firebase,signal){
    const response=await fetch(firebase?clockEndpoint:"./index.html?copyright-year="+Math.random().toString(36).slice(2),firebase?{
      method:"POST",cache:"no-store",credentials:"omit",
      headers:{"Content-Type":"application/json"},
      body:JSON.stringify({documents:[clockDocument]}),signal
    }:{method:"HEAD",cache:"no-store",signal});
    if(!response.ok)throw new Error("Copyright clock unavailable");
    const server=Date.parse(firebase?(await response.json())?.[0]?.readTime:response.headers.get("Date"));
    if(!valid(server))throw new Error("Invalid copyright server time");
    return {server,received:performance.now(),firebase};
  }
  async function sync(forceFirebase=false){
    cancel();
    const gen=generation,abort=new AbortController();
    request=abort;
    const timeout=window.setTimeout(()=>abort.abort(),5000);
    // An in-flight refresh must never block an already synchronized deadline.
    if(sample){
      const now=trustedNow(),remaining=boundary(now)-now;
      if(remaining<=day)timer=window.setTimeout(plan,Math.max(1,Math.ceil(remaining)));
    }
    try{
      const near=forceFirebase||!!(sample&&boundary(trustedNow())-trustedNow()<=60000);
      let next;
      if(near){
        try{next=await serverSample(true,abort.signal);}
        catch(error){if(abort.signal.aborted)throw error;next=await serverSample(false,abort.signal);}
      }else next=await serverSample(false,abort.signal);
      if(gen!==generation)return;
      window.clearTimeout(timer);timer=0;
      sample=next;failures=0;
      render(trustedNow());
      const remaining=boundary(trustedNow())-trustedNow();
      // On an initial page opened just before midnight, obtain the precise
      // Firebase sample immediately; keep the HEAD deadline as a fallback.
      if(!near&&remaining<=60000){void sync(true);return;}
      plan();
    }catch(_){
      if(gen!==generation)return;
      window.clearTimeout(timer);timer=0;
      if(sample){
        const remaining=boundary(trustedNow())-trustedNow();
        render(trustedNow());
        if(remaining<=15000)timer=window.setTimeout(plan,Math.max(1,Math.ceil(remaining)));
        else timer=window.setTimeout(()=>sync(),Math.min(remaining,60000));
      }else{
        // Preserve the HTML fallback and retry a few times when offline.
        if(++failures<=3)timer=window.setTimeout(()=>sync(),5000*failures);
      }
    }finally{
      window.clearTimeout(timeout);if(request===abort)request=null;
    }
  }
  // A suspended/background page is corrected when it becomes visible again.
  function resume(){if(!document.hidden){if(sample)render(trustedNow());void sync();}}
  document.addEventListener("visibilitychange",resume);
  window.addEventListener("online",resume);
  window.addEventListener("pageshow",event=>{if(event.persisted)resume();});
  void sync();
})();

