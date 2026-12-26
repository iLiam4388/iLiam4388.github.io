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

// BEGIN CHATGPT-MANAGED SEASONAL DECORATION — Christmas 2026
// Edition: December 18–25, 2026 (America/Los_Angeles).
// ChatGPT removes this entire static block after the celebration; no site date checker.
(function decorateChristmas2026() {
  "use strict";
  const id = "iliam-seasonal-decoration";
  if (!document.body || document.getElementById(id) || window.top !== window.self) return;

  const host = document.createElement("div");
  host.id = id;
  host.dataset.seasonalEvent = "christmas-2026";
  const root = host.attachShadow({ mode: "open" });
  root.innerHTML = `
    <style>
      :host {
        all: initial;
        display: block;
        box-sizing: border-box;
        position: fixed;
        inset: var(--iliam-seasonal-top, 0px) 0 auto;
        height: 0;
        z-index: 100;
        pointer-events: none;
      }
      .seasonal-ribbon {
        display: grid;
        grid-template-columns: min(31%, clamp(96px, 20vw, 160px)) minmax(0, 1fr) min(31%, clamp(96px, 20vw, 160px));
        align-items: start;
        height: 0;
        overflow: visible;
        text-align: center;
        pointer-events: none;
      }
      .ornament {
        display: block;
        width: 100%;
        height: auto;
        overflow: visible;
        filter: drop-shadow(0 2px 3px #0009);
      }
      .label {
        box-sizing: border-box;
        justify-self: center;
        width: max-content;
        max-width: 100%;
        font: 700 clamp(14px, 2.6vw, 17px)/1.3 Georgia, "Times New Roman", serif;
        letter-spacing: .025em;
        margin: 0;
        padding: 4px 8px;
        overflow-wrap: anywhere;
        color: #fff5db;
        background: #173a30;
        border: 1px solid #d9b76b;
        border-top: 0;
        border-radius: 0 0 10px 10px;
        box-shadow: 0 2px 6px #0005;
      }
      @media (forced-colors: active) {
        .label { background: Canvas; color: CanvasText; border-color: CanvasText; }
        .ornament { forced-color-adjust: none; }
      }
      @media print { :host { display: none; } }
    </style>
    <div class="seasonal-ribbon">
      <svg class="ornament" viewBox="0 0 160 82" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">
        <defs>
          <linearGradient id="x26-red" x1="0" y1="0" x2="1" y2="1">
            <stop stop-color="#ff7a78"/><stop offset=".4" stop-color="#c92d3b"/><stop offset="1" stop-color="#6f1427"/>
          </linearGradient>
          <linearGradient id="x26-green" x1="0" y1="0" x2="1" y2="1">
            <stop stop-color="#8be0a9"/><stop offset=".42" stop-color="#2d9774"/><stop offset="1" stop-color="#125945"/>
          </linearGradient>
        </defs>
        <path d="M0 5 Q43 27 84 7 Q117 -6 160 0" fill="none" stroke="#397c65" stroke-width="7" stroke-linecap="round"/>
        <g fill="none" stroke="#9acba2" stroke-width="2.2" stroke-linecap="round">
          <path d="M6 8 3 1 M12 11 4 18 M21 13 15 3 M28 15 17 23 M39 17 33 6 M47 17 39 27 M58 15 54 5 M66 13 62 24 M76 10 71 0 M85 8 82 18 M99 4 94 13 M115 2 112 10"/>
        </g>
        <path d="M0 15 Q35 32 66 19 Q104 3 148 5" fill="none" stroke="#bea15f" stroke-width="1.2"/>
        <g stroke="#f8e4a9" stroke-width=".7">
          <circle cx="10" cy="19" r="3" fill="#ffb65c"/><circle cx="32" cy="24" r="3.2" fill="#ff7776"/>
          <circle cx="55" cy="22" r="3" fill="#fff3bc"/><circle cx="79" cy="15" r="3" fill="#82d6a1"/>
          <circle cx="104" cy="8" r="3" fill="#ffb65c"/><circle cx="131" cy="5" r="2.6" fill="#fff3bc"/>
        </g>
        <g stroke="#f6d58b" stroke-width="1.3" fill="none">
          <path d="M28 18 V34 M75 16 V25 M119 8 V27"/>
          <path d="M24 34 Q28 28 32 34 M71 25 Q75 19 79 25 M115 27 Q119 21 123 27"/>
        </g>
        <g stroke="#f6d58b" stroke-width="1.4">
          <circle cx="28" cy="54" r="17.5" fill="url(#x26-red)"/>
          <path d="M11 52 Q28 63 45 52 M12 48 Q28 59 44 48" fill="none" stroke="#ffe4a2"/>
          <rect x="23" y="33" width="10" height="5" rx="1.5" fill="#dcb466"/>
          <circle cx="75" cy="51" r="22" fill="url(#x26-green)"/>
          <path d="M53 50 Q75 67 97 50 M56 43 Q75 56 94 43" fill="none" stroke="#f5dfae"/>
          <path d="M75 31 V70 M65 34 Q78 51 65 68 M85 34 Q72 51 85 68" fill="none" opacity=".5"/>
          <rect x="69" y="25" width="12" height="6" rx="2" fill="#dcb466"/>
          <path d="M119 29 122 39 132 39 124 45 127 55 119 49 111 55 114 45 106 39 116 39Z" fill="#ffd982"/>
        </g>
        <g stroke="#fff4d6" stroke-linecap="round" opacity=".8">
          <path d="M20 45 Q23 41 26 41 M63 40 Q67 35 72 35" fill="none" stroke-width="2"/>
          <path d="M46 67v8m-4-4h8 M138 28v8m-4-4h8 M102 65v6m-3-3h6" stroke-width="1.5"/>
        </g>
      </svg>
      <p class="label">Christmas 2026</p>
      <svg class="ornament" viewBox="0 0 160 82" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">
        <defs>
          <linearGradient id="x26-gold" x1="0" y1="0" x2="1" y2="1">
            <stop stop-color="#fff1b6"/><stop offset=".5" stop-color="#d9ab53"/><stop offset="1" stop-color="#8a562b"/>
          </linearGradient>
          <linearGradient id="x26-berry" x1="0" y1="0" x2="1" y2="1">
            <stop stop-color="#ff9484"/><stop offset=".5" stop-color="#b32c3e"/><stop offset="1" stop-color="#73172e"/>
          </linearGradient>
        </defs>
        <path d="M0 0 Q41 -6 76 7 Q117 27 160 5" fill="none" stroke="#397c65" stroke-width="7" stroke-linecap="round"/>
        <g fill="none" stroke="#9acba2" stroke-width="2.2" stroke-linecap="round">
          <path d="M45 2 48 10 M61 4 66 13 M75 8 78 18 M84 10 89 0 M94 13 98 24 M102 15 106 5 M113 17 121 27 M121 17 127 6 M132 15 143 23 M139 13 145 3 M148 11 156 18 M154 8 157 1"/>
        </g>
        <path d="M12 5 Q56 3 94 19 Q125 32 160 15" fill="none" stroke="#bea15f" stroke-width="1.2"/>
        <g stroke="#f8e4a9" stroke-width=".7">
          <circle cx="29" cy="5" r="2.6" fill="#fff3bc"/><circle cx="56" cy="8" r="3" fill="#ffb65c"/>
          <circle cx="81" cy="15" r="3" fill="#82d6a1"/><circle cx="105" cy="22" r="3" fill="#fff3bc"/>
          <circle cx="128" cy="24" r="3.2" fill="#ff7776"/><circle cx="150" cy="19" r="3" fill="#ffb65c"/>
        </g>
        <g fill="none" stroke="#f6d58b" stroke-width="1.3">
          <path d="M43 8 V27 M86 16 V29 M132 20 V34"/>
          <path d="M39 27 Q43 21 47 27 M82 29 Q86 23 90 29 M128 34 Q132 28 136 34"/>
        </g>
        <g stroke="#f6d58b" stroke-width="1.4">
          <path d="M43 29 47 40 59 40 49 47 53 59 43 52 33 59 37 47 27 40 39 40Z" fill="url(#x26-gold)"/>
          <path d="M85 30 C73 30 69 43 69 52 Q68 58 63 61 Q85 69 107 61 Q102 56 101 52 C101 43 97 30 85 30Z" fill="url(#x26-gold)"/>
          <path d="M64 61 Q85 55 106 61 Q85 70 64 61Z" fill="#94602b"/>
          <circle cx="85" cy="67" r="4.5" fill="#f4d68b"/>
          <path d="M85 30 C66 15 65 32 85 33 C104 16 106 32 85 33Z" fill="#c93c48"/>
          <path d="m85 32-11 10 6-1 2 4 4-10 5 10 3-4 5 1-12-10" fill="#bb2f40"/>
          <circle cx="132" cy="54" r="17.5" fill="url(#x26-berry)"/>
          <path d="M115 53 Q132 64 149 53 M116 48 Q132 59 148 48" fill="none" stroke="#ffe4a2"/>
          <rect x="127" y="33" width="10" height="5" rx="1.5" fill="#dcb466"/>
        </g>
        <g stroke="#fff4d6" stroke-linecap="round" opacity=".8">
          <path d="M75 45 Q76 38 81 35 M124 45 Q127 41 130 41" fill="none" stroke-width="2"/>
          <path d="M21 28v8m-4-4h8 M112 67v8m-4-4h8 M56 65v6m-3-3h6" stroke-width="1.5"/>
        </g>
      </svg>
    </div>`;
  // Like the Hanukkah trim, this fixed overlay never consumes layout space.
  // Keep it beneath the sticky Games navigation and the Other page's menu
  // when those controls occupy the top of the viewport.
  const page = window.location.pathname.split("/").pop();
  const topControls = page === "games.html" ? document.querySelector("header")
    : page === "other.html" ? document.querySelector(".hidden-menu") : null;
  document.body.append(host);
  if (topControls) {
    const positionTrim = () => {
      const bottom = Math.max(0, topControls.getBoundingClientRect().bottom);
      host.style.setProperty("--iliam-seasonal-top", Math.ceil(bottom) + "px");
    };
    positionTrim();
    window.addEventListener("resize", positionTrim, { passive: true });
    if (typeof ResizeObserver === "function") {
      const observer = new ResizeObserver(positionTrim);
      observer.observe(topControls);
    }
    if (page === "other.html") {
      // Coalesce scroll events; the trim returns to the top when the menu scrolls away.
      let framePending = false;
      window.addEventListener("scroll", () => {
        if (framePending) return;
        framePending = true;
        window.requestAnimationFrame(() => {
          framePending = false;
          positionTrim();
        });
      }, { passive: true });
    }
  }
})();
// END CHATGPT-MANAGED SEASONAL DECORATION — Christmas 2026
