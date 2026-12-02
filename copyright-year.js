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

/* iLiam seasonal decoration: calendar-only, no API, no Firebase. */
(function seasonalThemes(){
  "use strict";
  const page=location.pathname.split("/").pop().toLowerCase();
  if(!["","index.html","videos.html","photos.html","downloads.html","community.html","store.html","games.html","other.html","liam-coins.html"].includes(page))return;
  function seasonalEvent(date){
  const m=date.getMonth()+1,d=date.getDate();
  if((m===12&&d===31)||(m===1&&d===1)) return "new-year";
  if(m===12&&d>=18&&d<=25) return "christmas";
  if(m===10&&d>=27) return "halloween";
  if(m===10) return "breast-cancer-awareness";
  if(m===2&&d>=12&&d<=14) return "valentine";
  if(m===3&&d===17) return "st-patrick";
  if(m===4&&d===22) return "earth-day";
  if(m===5&&d===4) return "star-wars-day";
  if(m===7&&d>=3&&d<=4) return "independence-day";
  if(m===11){
    const first=new Date(date.getFullYear(),10,1).getDay();
    const fourthThursday=22+(4-first+7)%7;
    if(d>=fourthThursday-2&&d<=fourthThursday)return "thanksgiving";
  }
  return null;
}
  const themes={
    "new-year":{label:"New Year",color:"#e9c979",icon:'<path d="M8 1v12M2 7h12M4 3l8 8m0-8-8 8" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/>'},
    "halloween":{label:"Halloween",color:"#f4a252",icon:'<path d="M8 4c-7-4-9 8-3 9h6c6-1 4-13-3-9Z" fill="currentColor"/><path d="M8 4V1" stroke="currentColor" stroke-width="1.4"/><path d="m4 8 2-2 1 2m2 0 1-2 2 2M5 10h6" fill="#291704" stroke="#291704" stroke-width=".7"/>'},
    "breast-cancer-awareness":{label:"Breast Cancer Awareness Month",color:"#f3a0c1",icon:'<path d="M4 13 10 3C12 0 5 0 6 4l6 9M6 4l4 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>'},
    "valentine":{label:"Valentine’s Day",color:"#f79bb1",icon:'<path d="M8 13 2 7C-2 2 5 0 8 5c3-5 10-3 6 2Z" fill="currentColor"/>'},
    "st-patrick":{label:"St. Patrick’s Day",color:"#84d99e",icon:'<path d="M8 8C-1 9 1 1 6 4c-1-6 7-5 5 0 6-3 8 5-3 4Zm0 0 2 5" fill="currentColor" stroke="currentColor" stroke-width="1"/>'},
    "earth-day":{label:"Earth Day",color:"#82d7b1",icon:'<circle cx="8" cy="7" r="5.5" fill="none" stroke="currentColor"/><path d="m3 5 4-2 2 3-3 2 2 4m4-8-2 4 3 1" fill="none" stroke="currentColor" stroke-width="1.2"/>'},
    "star-wars-day":{label:"Star Wars Day",color:"#d4dfff",icon:'<path d="m4 11 8-8" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/><path d="m3 12 3-3" stroke="#77808b" stroke-width="3" stroke-linecap="round"/>'},
    "independence-day":{label:"Independence Day",color:"#e8d9d9",icon:'<path d="M3 2h10v8H3z" fill="#fff"/><path d="M3 3h10M3 6h10M3 9h10" stroke="#d76a77" stroke-width="1.4"/><path d="M3 2h5v5H3z" fill="#769bdc"/>'},
    "thanksgiving":{label:"Thanksgiving",color:"#dcb185",icon:'<path d="M8 12C1 11 2 4 13 2c0 6-1 10-5 10Z" fill="currentColor"/><path d="m4 14 6-8" stroke="#6b472d" stroke-width="1.2"/>'},
    "christmas":{label:"Christmas and Christmas Eve",color:"#a7c9bb"}
  };
  const ns="http://www.w3.org/2000/svg";
  let active=null, decoration=null, lastDay="";
  function makeDecoration(event){
    const theme=themes[event];
    const strip=document.createElement("div");
    strip.id="iliam-seasonal-decoration";
    strip.dataset.seasonalEvent=event;
    strip.setAttribute("role","img");
    strip.setAttribute("aria-label",theme.label);
    strip.style.cssText="display:block;position:relative;width:100%;height:15px;min-height:15px;flex:0 0 15px;overflow:hidden;pointer-events:none;box-sizing:border-box;line-height:0;opacity:.8;user-select:none;color:"+theme.color;
    const svg=document.createElementNS(ns,"svg");
    svg.setAttribute("width","100%");
    svg.setAttribute("height","15");
    svg.setAttribute("aria-hidden","true");
    if(event==="christmas"){
      svg.innerHTML='<defs><pattern id="iliam-seasonal-lights" width="100" height="15" patternUnits="userSpaceOnUse"><path d="M0 2Q12 10 25 2T50 2T75 2T100 2" fill="none" stroke="#91aa9d" stroke-width=".8" opacity=".75"/>'+["#e68e8e","#e7cf86","#87cda2","#a4cafa"].map((c,i)=>{const x=12.5+25*i;const y=i%2===0?6:2;return '<path d="M'+x+' '+y+'v3" stroke="#a3a9a5" stroke-width="1"/><ellipse cx="'+x+'" cy="'+(y+4)+'" rx="2" ry="3" fill="'+c+'"/>';}).join("")+'</pattern></defs><rect width="100%" height="15" fill="url(#iliam-seasonal-lights)"/>';
    }else{
      svg.innerHTML='<path d="M0 7.5H100%" stroke="currentColor" opacity=".3"/><svg x="50%" y="0" width="16" height="15" viewBox="0 0 16 15" overflow="visible" style="transform:translateX(-8px)">'+theme.icon+'</svg>';
      // A line with percent-based end coordinates works across viewport sizes.
      const path=svg.querySelector("path");
      const line=document.createElementNS(ns,"line");
      line.setAttribute("x1","0");line.setAttribute("x2","100%");
      line.setAttribute("y1","14");line.setAttribute("y2","14");
      line.setAttribute("stroke","currentColor");line.setAttribute("opacity",".3");
      path.replaceWith(line);
    }
    strip.append(svg);
    return strip;
  }
  function refresh(){
    const now=new Date(), day=now.getFullYear()+"-"+(now.getMonth()+1)+"-"+now.getDate();
    if(day===lastDay)return;
    lastDay=day;
    const next=seasonalEvent(now);
    if(next===active)return;
    if(decoration)decoration.remove();
    decoration=null;active=next;
    if(next){decoration=makeDecoration(next);document.body.prepend(decoration);}
  }
  function start(){
    refresh();
    // Check at most once per minute while open; re-evaluate on focus/resume.
    setInterval(refresh,60000);
    window.addEventListener("pageshow",refresh);
    document.addEventListener("visibilitychange",()=>{if(!document.hidden)refresh();});
  }
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",start,{once:true});else start();
})();
