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

// BEGIN CHATGPT-MANAGED SEASONAL DECORATION — New Year 2027
// Edition: December 31, 2026 – January 5, 2027 inclusive (America/Los_Angeles).
// ChatGPT removes this entire static block after January 5; no site date checker.
(function decorateNewYear2027() {
  "use strict";
  const id = "iliam-seasonal-decoration";
  if (!document.body || document.getElementById(id) || window.top !== window.self) return;
  const page = window.location.pathname.split("/").pop() || "index.html";
  const eligible = new Set(["index.html","photos.html","videos.html","downloads.html","store.html",
    "community.html","games.html","other.html","liam-coins.html"]);
  if (!eligible.has(page)) return;

  // Artwork: original midnight-blue, silver and champagne-gold hanging ornaments.
  const leftArt = `<svg class="ornament" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 88" aria-hidden="true" focusable="false">
    <defs><linearGradient id="ny-gold" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fff5b8"/><stop offset=".55" stop-color="#f0c567"/><stop offset="1" stop-color="#b37b31"/></linearGradient>
    <linearGradient id="ny-blue" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#dffbff"/><stop offset=".5" stop-color="#77c9ed"/><stop offset="1" stop-color="#3274aa"/></linearGradient></defs>
    <path d="M0 4Q46 24 90 7T160 3" stroke="#d4b36b" stroke-width="1.5" fill="none"/>
    <g stroke="#eacf88" fill="none" stroke-width="1.3"><path d="M23 13V30M75 12V22M129 4V22"/>
      <path d="M5 8q6 10 0 15t4 10M150 7q-8 13-2 20t-5 13" stroke="#9bdbff" stroke-width="2"/>
    </g>
    <g fill="#fce7ad"><circle cx="9" cy="8" r="2.7"/><circle cx="38" cy="14" r="2.7"/><circle cx="58" cy="15" r="2.7"/><circle cx="102" cy="6" r="2.7"/><circle cx="148" cy="2" r="2.7"/></g>
    <circle cx="75" cy="50" r="25" fill="#14263d" stroke="url(#ny-gold)" stroke-width="2.6"/>
    <circle cx="75" cy="50" r="20.5" fill="none" stroke="#7095b6" stroke-width=".7"/>
    <g stroke="#f9df94" stroke-width="1.4" stroke-linecap="round">
      <path d="M75 32v5m0 26v5M57 50h5m26 0h5M62 37l3 3m20 20 3 3M62 63l3-3m20-20 3-3"/>
      <path d="M75 51V34M75 51l2-14" stroke-width="2.5"/>
    </g><circle cx="75" cy="51" r="2.4" fill="#fff1bb"/>
    <path d="m23 31 5 13 14 1-11 9 4 14-12-8-12 8 4-14L4 45l14-1Z" fill="url(#ny-blue)" stroke="#e3faff" stroke-width="1.2"/>
    <g transform="translate(129 42)" stroke="url(#ny-gold)" stroke-linecap="round" stroke-width="2.2">
      <path d="M0-18v12m0 12v12M-18 0h12m12 0h12M-13-13l8 8m10 10 8 8m0-26-8 8M-5 5l-8 8"/>
      <circle r="3.2" fill="#ffdf8f" stroke="none"/>
    </g>
    <g fill="#bcecff"><path d="m47 74 2 5 5 2-5 2-2 5-2-5-5-2 5-2Z"/><path d="m112 66 1.5 4.5 4.5 1.5-4.5 1.5-1.5 4.5-1.5-4.5-4.5-1.5 4.5-1.5Z"/></g>
  </svg>`;
  const rightArt = `<svg class="ornament" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 88" aria-hidden="true" focusable="false">
    <defs><linearGradient id="ny-silver" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#f6fdff"/><stop offset=".5" stop-color="#b1e6fa"/><stop offset="1" stop-color="#5d93c1"/></linearGradient>
    <linearGradient id="ny-amber" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fff3c0"/><stop offset=".5" stop-color="#eabf61"/><stop offset="1" stop-color="#a66a2d"/></linearGradient></defs>
    <path d="M0 3Q35-3 70 7T160 4" stroke="#d4b36b" stroke-width="1.5" fill="none"/>
    <g stroke="#dec27e" stroke-width="1.3" fill="none"><path d="M31 4V22M85 12V26M137 13V30"/>
      <path d="M10 6q8 13 0 20t5 13M155 10q-6 9 1 15t-4 10" stroke="#a7deff" stroke-width="2"/>
    </g>
    <g fill="#f9e4a7"><circle cx="12" cy="4" r="2.5"/><circle cx="58" cy="8" r="2.7"/><circle cx="102" cy="15" r="2.7"/><circle cx="122" cy="14" r="2.7"/><circle cx="151" cy="8" r="2.7"/></g>
    <g transform="translate(31 42)" stroke="url(#ny-silver)" stroke-linecap="round" stroke-width="2.2"><path d="M0-18v12m0 12v12M-18 0h12m12 0h12M-13-13l8 8m10 10 8 8m0-26-8 8M-5 5l-8 8"/><circle r="3.2" fill="#e9faff" stroke="none"/></g>
    <g transform="translate(85 52)"><path d="M-13-21h26v38q-13 14-26 0Z" fill="#1b3652" stroke="url(#ny-amber)" stroke-width="2"/>
      <path d="M-13-16H13M-13 12H13M0-18V20" stroke="#9bc5de" stroke-width="1" opacity=".7"/>
      <path d="m0-9 3 7 8 1-6 5 2 8-7-4-7 4 2-8-6-5 8-1Z" fill="url(#ny-amber)"/>
      <path d="M-13-20Q-27-31-18-32T0-20Q20-34 21-26T13-20" stroke="#d5eaff" stroke-width="2" fill="none"/>
    </g>
    <path d="m137 31 5 13 14 1-11 9 4 14-12-8-12 8 4-14-11-9 14-1Z" fill="url(#ny-amber)" stroke="#fff1bd" stroke-width="1.2"/>
    <g fill="#f5df9d"><path d="m113 74 2 5 5 2-5 2-2 5-2-5-5-2 5-2Z"/><path d="m48 66 1.5 4.5 4.5 1.5-4.5 1.5-1.5 4.5-1.5-4.5-4.5-1.5 4.5-1.5Z"/></g>
  </svg>`;
  const labelText = "Happy New Year 2027";
  const host = document.createElement("div");
  host.id = id;
  host.dataset.seasonalEvent = "new-year-2027";
  const root = host.attachShadow({mode:"open"});
  root.innerHTML = `<style>
    :host{all:initial;display:block;position:fixed;inset:var(--iliam-seasonal-top,0px) 0 auto;height:0;z-index:100;pointer-events:none}
    .trim{display:grid;grid-template-columns:min(29%,clamp(96px,20vw,160px)) minmax(0,1fr) min(29%,clamp(96px,20vw,160px));height:0;align-items:start;overflow:visible;text-align:center;pointer-events:none}
    .ornament{display:block;width:100%;height:auto;overflow:visible;filter:drop-shadow(0 2px 3px #0009)}
    .label{box-sizing:border-box;justify-self:center;max-width:100%;width:max-content;margin:0;padding:5px 10px;color:#ffe8a6;background:#102840;border:1px solid #cfaf60;border-top:0;border-radius:0 0 10px 10px;box-shadow:0 2px 7px #0007;font:700 clamp(13px,2.6vw,17px)/1.25 Georgia,"Times New Roman",serif;letter-spacing:.025em;overflow-wrap:anywhere}
    .fireworks{position:fixed;inset:0;width:100vw;height:100vh;display:block;pointer-events:none;opacity:.9}
    @media (prefers-reduced-motion:reduce){.fireworks{display:none}}
    @media (forced-colors:active){.label{background:Canvas;color:CanvasText;border-color:CanvasText}.ornament{forced-color-adjust:none}}
    @media print{:host{display:none}}
  </style><div class="trim">${leftArt}<p class="label">${labelText}</p>${rightArt}</div>`;
  document.body.append(host);

  // Avoid the site's top controls; keep the original layout and interaction targets intact.
  const controls = page === "games.html" ? document.querySelector("header")
    : page === "other.html" ? document.querySelector(".hidden-menu") : null;
  if (controls) {
    const positionTrim = () => host.style.setProperty("--iliam-seasonal-top",
      Math.ceil(Math.max(0,controls.getBoundingClientRect().bottom))+"px");
    positionTrim();
    window.addEventListener("resize",positionTrim,{passive:true});
    if (typeof ResizeObserver === "function") new ResizeObserver(positionTrim).observe(controls);
    if(page === "other.html"){
      let pending=false;
      window.addEventListener("scroll",()=>{if(!pending){pending=true;window.requestAnimationFrame(()=>{pending=false;positionTrim();});}},{passive:true});
    }
  }

  // FIREWORKS_RENDERER_BEGIN — deterministic, shared by the video preview.
  const showDuration=6.2;
  const palette=["#ffe5a0","#efbd60","#8bd9ff","#d7f6ff","#ce9aff","#f7acc7"];
  const cues=[
    [0,.17,.30,0,1.00],[.60,.81,.27,2,.92],[1.12,.39,.21,4,.84],
    [1.67,.66,.39,1,1.04],[2.20,.24,.46,3,.85],[2.64,.79,.46,5,.91],
    [3.22,.47,.27,0,1.12],[3.44,.15,.35,2,.82],[3.66,.85,.31,4,.88]
  ];
  function seedRandom(seed){let s=seed>>>0;return ()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296;};}
  const bursts=cues.map(([start,x,y,color,size],i)=>{
    const rand=seedRandom(202701+i*7919);
    const sparks=Array.from({length:52},(_,j)=>({
      a:(j/52)*Math.PI*2+(rand()-.5)*.16,
      v:(.67+rand()*.48)*size, delay:rand()*.08, length:.06+rand()*.14,
      color:palette[(color+(j%11===0?1:0))%palette.length],radius:.7+rand()*1.1
    }));
    return {start,x,y,color:palette[color],sparks};
  });
  function drawFireworks(ctx,t,w,h){
    ctx.clearRect(0,0,w,h);
    const scale=Math.min(w,h)*.245, launch=.64;
    const path=(x1,y1,x2,y2,color,alpha,width)=>{
      ctx.globalAlpha=Math.max(0,Math.min(1,alpha));ctx.strokeStyle=color;ctx.lineWidth=width;ctx.lineCap="round";
      ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();
    };
    const dot=(x,y,r,color,alpha)=>{
      ctx.globalAlpha=Math.max(0,Math.min(1,alpha));ctx.fillStyle=color;
      ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();
    };
    for(const b of bursts){
      const age=t-b.start, cx=b.x*w,cy=b.y*h;
      if(age<0||age>2.5)continue;
      if(age<launch){
        const u=age/launch, px=cx+(cx-w*.5)*.13*(1-u),py=h*.98-(h*.98-cy)*u;
        const back=Math.max(0,u-.17), bx=cx+(cx-w*.5)*.13*(1-back),by=h*.98-(h*.98-cy)*back;
        path(bx,by,px,py,b.color,.48*u,2.1);
        dot(px,py,1.6,b.color,.85*u);
        continue;
      }
      const at=age-launch;
      for(const s of b.sparks){
        const dt=at-s.delay;if(dt<0||dt>1.7)continue;
        const alpha=Math.pow(Math.max(0,1-dt/1.7),1.6)*Math.min(1,dt/.10);
        const pos=d=>{const dist=scale*s.v*(1-Math.exp(-2.4*d));return [cx+Math.cos(s.a)*dist,cy+Math.sin(s.a)*dist+scale*.32*d*d];};
        const [x,y]=pos(dt),[tx,ty]=pos(Math.max(0,dt-s.length));
        path(tx,ty,x,y,s.color,alpha*.56,Math.max(.6,s.radius*.85));
        dot(x,y,s.radius,s.color,alpha*.86);
      }
    }
    ctx.globalAlpha=1;
  }
  // FIREWORKS_RENDERER_END

  // FIREWORKS_CLOCK_BEGIN
  // One live countdown, synchronized to Firestore's authoritative readTime.
  // The existing public navBadges collection permits anonymous read-only queries.
  // This nonexistent document is never created; no auth, writes or rules changes.
  const midnight=Date.parse("2027-01-01T08:00:00.000Z"); // Midnight PST, Jan 1.
  const clockEndpoint="https://firestore.googleapis.com/v1/projects/iliam-4d0c9/databases/(default)/documents:batchGet";
  const clockDocument="projects/iliam-4d0c9/databases/(default)/documents/navBadges/iliam-seasonal-clock-read-only-2027";
  const motion=typeof window.matchMedia==="function"?window.matchMedia("(prefers-reduced-motion: reduce)"):null;
  const sessionKey="iliam:new-year-2027:midnight-finished";
  if(motion?.matches)return;
  let seen=false;
  try{seen=window.sessionStorage.getItem(sessionKey)==="1";}catch(_){}
  if(seen)return;
  const remember=()=>{try{window.sessionStorage.setItem(sessionKey,"1");}catch(_){}};
  let timer=0,controller=null,stopped=false,armed=false,sample=null,failures=0,generation=0;
  const checkpoints=[600000,60000,10000,2000];
  // Use the server response at receipt as a conservative lower bound, never Date.now().
  // This avoids deliberately starting ahead of midnight because of clock skew or latency.
  const estimatedTime=()=>sample.server+Math.max(0,performance.now()-sample.received);
  const clearPending=()=>{
    window.clearTimeout(timer);timer=0;generation++;
    controller?.abort();controller=null;
  };
  const stopClock=()=>{
    if(stopped)return;stopped=true;clearPending();
    document.removeEventListener("visibilitychange",visibility);
    motion?.removeEventListener?.("change",motionChange);
  };
  function beginShow(startPerf){
    if(stopped||document.hidden||motion?.matches)return;
    remember();stopClock();
    const canvas=document.createElement("canvas");
    canvas.className="fireworks";canvas.setAttribute("aria-hidden","true");
    const ctx=canvas.getContext("2d");if(!ctx)return;
    root.prepend(canvas);
    let w=1,h=1,frame=0,finished=false;
    const resize=()=>{
      w=Math.max(1,window.innerWidth);h=Math.max(1,window.innerHeight);
      const density=Math.min(window.devicePixelRatio||1,1.5,Math.sqrt(1500000/(w*h)));
      canvas.width=Math.max(1,Math.round(w*density));canvas.height=Math.max(1,Math.round(h*density));
      ctx.setTransform(canvas.width/w,0,0,canvas.height/h,0,0);
    };
    const finish=()=>{
      if(finished)return;finished=true;window.cancelAnimationFrame(frame);canvas.remove();
      window.removeEventListener("resize",resize);
      document.removeEventListener("visibilitychange",hidden);
      motion?.removeEventListener?.("change",reduce);
    };
    const hidden=()=>{if(document.hidden)finish();},reduce=()=>{if(motion.matches)finish();};
    const animate=now=>{
      if(finished)return;
      const elapsed=Math.max(0,(now-startPerf)/1000);
      if(elapsed>=showDuration){finish();return;}
      drawFireworks(ctx,elapsed,w,h);frame=window.requestAnimationFrame(animate);
    };
    resize();
    window.addEventListener("resize",resize,{passive:true});
    document.addEventListener("visibilitychange",hidden);
    motion?.addEventListener?.("change",reduce);
    frame=window.requestAnimationFrame(animate);
  }
  function schedule(){
    if(stopped||document.hidden||!sample)return;
    const remaining=midnight-estimatedTime();
    if(remaining<=0){
      // No catch-up fireworks on late opens, hidden tabs, wakeups or delayed callbacks.
      if(armed&&remaining>=-750)beginShow(sample.received+midnight-sample.server);
      else{remember();stopClock();}
      return;
    }
    const next=checkpoints.find(ms=>remaining>ms+350);
    // Fresh authoritative samples before midnight, but no continuous polling.
    const delay=next===undefined?remaining:remaining-next;
    timer=window.setTimeout(next===undefined?schedule:sync,Math.max(1,Math.ceil(delay)));
  }
  async function sync(){
    if(stopped||document.hidden)return;
    clearPending();
    const gen=generation;
    const abort=new AbortController();controller=abort;
    const timeout=window.setTimeout(()=>abort.abort(),5000);
    // Do not let a slow final Firebase refresh hold up the live launch.
    // Keep the last authoritative midnight deadline armed while refreshing.
    if(sample&&armed)timer=window.setTimeout(schedule,Math.max(1,Math.ceil(midnight-estimatedTime())));
    try{
      const response=await fetch(clockEndpoint,{
        method:"POST",cache:"no-store",credentials:"omit",
        headers:{"Content-Type":"application/json"},
        body:JSON.stringify({documents:[clockDocument]}),signal:abort.signal
      });
      if(!response.ok)throw new Error("Firebase clock unavailable");
      const data=await response.json();
      const server=Date.parse(data?.[0]?.readTime);
      if(!Number.isFinite(server))throw new Error("Missing Firebase readTime");
      if(stopped||gen!==generation||document.hidden)return;
      const received=performance.now();
      window.clearTimeout(timer);timer=0;
      sample={server,received};failures=0;
      // Only tabs that synchronized BEFORE midnight are armed.
      if(server<midnight)armed=true;
      schedule();
    }catch(_){
      if(stopped||gen!==generation||document.hidden)return;
      window.clearTimeout(timer);timer=0;
      // Retain the last Firebase time estimate for a brief final-network outage,
      // but never construct a clock from the visitor's wall time.
      if(sample&&estimatedTime()<midnight&&midnight-estimatedTime()<=15000){
        timer=window.setTimeout(schedule,Math.max(1,Math.ceil(midnight-estimatedTime())));
      }else if(++failures<=3){timer=window.setTimeout(sync,5000*failures);}
      else stopClock();
    }finally{
      window.clearTimeout(timeout);if(controller===abort)controller=null;
    }
  }
  function visibility(){
    if(stopped)return;
    if(document.hidden){clearPending();armed=false;sample=null;}
    else sync();
  }
  function motionChange(){if(motion.matches)stopClock();}
  document.addEventListener("visibilitychange",visibility);
  motion?.addEventListener?.("change",motionChange);
  if(!document.hidden)sync();
  // FIREWORKS_CLOCK_END
})();
// END CHATGPT-MANAGED SEASONAL DECORATION — New Year 2027
