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
  if(!document.body||document.getElementById("iliam-seasonal-trim"))return;
  const trim=document.createElement("div");
  trim.id="iliam-seasonal-trim";
  trim.setAttribute("aria-hidden","true");
  trim.style.cssText="position:fixed;top:0;left:0;right:0;height:2px;z-index:100;pointer-events:none;background:repeating-linear-gradient(90deg,#517fc2 0 32px,#b9c9e3 32px 48px,#d9bc77 48px 52px,#517fc2 52px 64px);opacity:.82;";
  document.body.appendChild(trim);
})();
/* END CHATGPT-MANAGED SEASONAL DECORATION */
