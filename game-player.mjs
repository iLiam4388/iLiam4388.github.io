// Publish before attempting optional local caching. Storage failures must not
// prevent a successfully retrieved catalogue from appearing.
export function publishGameCatalog(games,status,render,persist=value=>localStorage.setItem('iliamGamesCache',value)){
  status.textContent=`${games.length} game${games.length===1?'':'s'} loaded`;
  render();
  try{persist(JSON.stringify(games));}catch{}
}

// Own the game's modal and fullscreen lifecycle, including late requests.
export function bindGamePlayer({dialog,shell,frame,title,close,fullscreen,reload,notice,doc=document,raf=requestAnimationFrame}) {
  let url='',pending=null,closing=null,previousFocus=null,previousOverflow='',wasFullscreen=false,lastFullscreenExit=0;
  const nativeElement=()=>doc.fullscreenElement||doc.webkitFullscreenElement;
  const ownsFullscreen=()=>{const e=nativeElement();return !!e&&(e===shell||shell.contains(e));};
  const showNotice=message=>{if(notice)notice.textContent=message;};
  const sync=()=>{
    const active=ownsFullscreen();
    shell.setAttribute('data-fullscreen',String(active));
    fullscreen.setAttribute('aria-pressed',String(active));
    if(active&&!wasFullscreen){showNotice('');frame.focus();}
    if(!active&&wasFullscreen){lastFullscreenExit=Date.now();if(dialog.open&&!closing)fullscreen.focus();}
    wasFullscreen=active;
  };
  async function exitOwnFullscreen(){
    if(!ownsFullscreen())return;
    const exit=doc.exitFullscreen||doc.webkitExitFullscreen;
    if(exit)await exit.call(doc);
  }
  function open(game){
    if(closing||dialog.open)return;
    url=game.url; title.textContent=game.name;frame.src=url;showNotice('');lastFullscreenExit=0;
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
        previousFocus=null;sync();showNotice('');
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
          if(shell.requestFullscreen)await shell.requestFullscreen({navigationUI:'hide'});
          else if(shell.webkitRequestFullscreen)await shell.webkitRequestFullscreen();
          else showNotice('True fullscreen is unavailable in this browser.');
        }
      }catch(err){showNotice('True fullscreen is unavailable in this browser.');console.warn('Fullscreen unavailable',err);}
      finally{sync();}
    })();
    try{await pending;}finally{pending=null;}
  }
  close.addEventListener('click',closePlayer);
  dialog.addEventListener('cancel',e=>{
    e.preventDefault();
    // Escape exits native fullscreen, not the game. A later Escape can
    // close the centered game window.
    if(ownsFullscreen()){void exitOwnFullscreen().catch(()=>{});return;}
    if(Date.now()-lastFullscreenExit<300)return;
    void closePlayer();
  });
  fullscreen.addEventListener('click',toggle);
  reload.addEventListener('click',()=>{if(url&&!closing){const requested=url;frame.src='about:blank';raf(()=>{if(url===requested&&dialog.open&&!closing)frame.src=requested;});}});
  for(const name of ['fullscreenchange','webkitfullscreenchange'])doc.addEventListener(name,sync);
  return {open,close:closePlayer,toggle};
}
