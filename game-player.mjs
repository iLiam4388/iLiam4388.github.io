// Own the game's modal and fullscreen lifecycle, including late fullscreen requests.
export function bindGamePlayer({dialog,shell,frame,title,close,fullscreen,reload,doc=document,raf=requestAnimationFrame}) {
  let url='', pending=null, closing=null, previousFocus=null, previousOverflow='';
  const nativeElement=()=>doc.fullscreenElement||doc.webkitFullscreenElement;
  const ownsFullscreen=()=>{const e=nativeElement();return !!e&&(e===shell||shell.contains(e));};
  const sync=()=>{
    fullscreen.textContent=ownsFullscreen()?'⛶ Exit Full Screen':'⛶ Full Screen';
    fullscreen.setAttribute('aria-pressed',String(ownsFullscreen()));
  };
  async function exitOwnFullscreen(){
    if(!ownsFullscreen())return;
    const exit=doc.exitFullscreen||doc.webkitExitFullscreen;
    if(exit)await exit.call(doc);
  }
  function open(game){
    if(closing||dialog.open)return;
    url=game.url; title.textContent=game.name;frame.src=url;
    previousFocus=doc.activeElement;
    previousOverflow=doc.body.style.overflow;
    dialog.showModal();
    doc.body.style.overflow='hidden';
    close.focus();
    sync();
  }
  async function closePlayer(){
    if(closing)return closing;
    if(!dialog.open)return;
    // Keep the game accessible until the fullscreen operation has finished.
    closing=(async()=>{
      if(pending)await pending;
      try{await exitOwnFullscreen();}catch(err){console.warn('Could not exit fullscreen',err);}
      finally{
        frame.src='about:blank';url='';
        // Removing a fullscreen element clears the browser top layer even if
        // a browser-specific exitFullscreen implementation rejected.
        if(ownsFullscreen()){shell.remove();dialog.append(shell);}
        dialog.close();
        doc.body.style.overflow=previousOverflow;
        if(previousFocus?.isConnected)previousFocus.focus();
        previousFocus=null;sync();
      }
    })();
    try{await closing;}finally{closing=null;}
  }
  async function toggle(){
    if(!dialog.open||closing||pending)return;
    pending=(async()=>{
      try{
        if(ownsFullscreen())await exitOwnFullscreen();
        else if(!nativeElement()){
          const request=shell.requestFullscreen||shell.webkitRequestFullscreen;
          // If native fullscreen is unavailable, the modal already occupies the viewport.
          if(request)await request.call(shell);
        }
      }catch(err){console.warn('Native fullscreen unavailable; using full-window player',err);}
      finally{sync();}
    })();
    try{await pending;}finally{pending=null;}
  }
  close.addEventListener('click',closePlayer);
  dialog.addEventListener('cancel',e=>{e.preventDefault();void closePlayer();});
  fullscreen.addEventListener('click',toggle);
  reload.addEventListener('click',()=>{if(url&&!closing){const requested=url;frame.src='about:blank';raf(()=>{if(url===requested&&dialog.open&&!closing)frame.src=requested;});}});
  for(const name of ['fullscreenchange','webkitfullscreenchange'])doc.addEventListener(name,sync);
  return {open,close:closePlayer,toggle};
}
