/* iLiam copyright year: use the hosting server's HTTP Date header,
   never the visitor's computer clock. This is intentionally same-origin
   and works on static GitHub Pages without Firebase or a paid API. */
(async function updateCopyrightYear(){
  const nodes=document.querySelectorAll("[data-copyright-year]");
  if(!nodes.length)return;
  try{
    const response=await fetch("./index.html?copyright-year="+Math.random().toString(36).slice(2),{
      method:"HEAD",
      cache:"no-store"
    });
    if(!response.ok)throw new Error("Server did not respond");
    const serverDate=response.headers.get("Date");
    if(!serverDate)throw new Error("No server Date header");
    const year=new Date(serverDate).getUTCFullYear();
    if(!Number.isInteger(year)||year<2026||year>9999)throw new Error("Invalid server year");
    for(const node of nodes)node.textContent=String(year);
  }catch(error){
    // Keep the last known year from the HTML rather than trust device time.
    console.warn("Could not get server year; using footer's default year.",error);
  }
})();

/* BEGIN CHATGPT-MANAGED SEASONAL DECORATION — Hanukkah 2026 */
(function addSeasonalTrim(){
  if(window.self!==window.top)return;
  if(!/^\/(?:index\.html|photos\.html|videos\.html|downloads\.html|store\.html|community\.html|games\.html|other\.html|liam-coins\.html|tutorials\.html)?$/i.test(location.pathname))return;
  function mount(){
    if(!document.body||document.getElementById("iliam-seasonal-trim"))return;
    const trim=document.createElement("div");
    trim.id="iliam-seasonal-trim";
    trim.setAttribute("aria-hidden","true");
    trim.style.cssText="position:fixed;inset:0 0 auto;height:0;z-index:100;pointer-events:none;";
    const star='<path d="M0 -8 7 4 -7 4Z M0 8 7 -4 -7 -4Z" fill="none" stroke="#e4c477" stroke-width="1.4"/>';
    const wireY=x=>5+50*(x/140)*(1-x/140);
    let lights="";
    for(let i=0;i<7;i++){
      const x=10+i*20,y=wireY(x);
      lights+='<g transform="translate('+x+' '+y+')"><path d="M0 0v4" stroke="#557ca8" stroke-width="1.5"/><rect x="-3" y="4" width="6" height="8" rx="3" fill="'+(i%2?"#e4c477":"#82b8ff")+'" stroke="#31598d" stroke-width=".6"/></g>';
    }
    let stars="";
    for(const x of [40,100]){
      stars+='<path d="M'+x+' '+wireY(x)+' V30" stroke="#557ca8" stroke-width="1.2"/><g transform="translate('+x+' 38)">'+star+'</g>';
    }
    const ornament='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 140 48" preserveAspectRatio="xMidYMin meet" style="width:clamp(72px,20vw,175px);height:auto;display:block;overflow:visible;vertical-align:top;max-width:none" focusable="false"><path d="M0 5 Q70 30 140 5" fill="none" stroke="#557ca8" stroke-width="1.6"/>'+lights+stars+'</svg>';
    for(const side of ["left","right"]){
      const corner=document.createElement("div");
      corner.style.cssText="position:absolute;top:0;"+side+":0;line-height:0;filter:drop-shadow(0 1px 2px rgba(22,48,83,.35));";
      corner.innerHTML=ornament;
      if(side==="right")corner.style.transform="scaleX(-1)";
      trim.appendChild(corner);
    }
    const label=document.createElement("span");
    label.textContent="Hanukkah";
    label.style.cssText="position:absolute;top:0;left:50%;transform:translateX(-50%);font:600 clamp(12px,2.8vw,16px)/1.4 system-ui,sans-serif;letter-spacing:.06em;color:#f5d78c;background:#17365d;padding:3px 12px;border-radius:0 0 10px 10px;white-space:nowrap;box-shadow:0 2px 6px #0003;";
    trim.appendChild(label);
    document.body.appendChild(trim);
  }
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",mount,{once:true});
  else mount();
})();
/* END CHATGPT-MANAGED SEASONAL DECORATION */
