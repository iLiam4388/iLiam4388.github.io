// Publish before attempting optional local caching. Storage failures must not
// prevent a successfully retrieved catalogue from appearing.
export function publishGameCatalog(games,status,render,persist=value=>localStorage.setItem('iliamGamesCache',value)){
  status.textContent=`${games.length} game${games.length===1?'':'s'} loaded`;
  render();
  try{persist(JSON.stringify(games));}catch{}
}
// The player stays mounted when live updates or search rebuild the tiles.
export function clearGameTiles(grid,slot){
  for(const child of [...grid.children])if(child!==slot)child.remove();
}

// Keep tiles mounted and in catalogue order. Only the active game is hidden.
export function syncGameTiles(grid,activeId){
  for(const child of grid.children){
    if(child.dataset?.gameId!==undefined)child.hidden=activeId!==null&&child.dataset.gameId===activeId;
  }
}

// Own the inline game's fullscreen lifecycle, including late requests.
export function bindGamePlayer({slot,shell,frame,title,close,fullscreen,reload,notice,fallbackFocus,onGameChange=()=>{},doc=document,raf=requestAnimationFrame}) {
  let url='',pending=null,closing=null,previousFocus=null,wasFullscreen=false,lastFullscreenExit=0;
  const nativeElement=()=>doc.fullscreenElement||doc.webkitFullscreenElement;
  const ownsFullscreen=()=>{const e=nativeElement();return !!e&&(e===shell||shell.contains(e));};
  const showNotice=message=>{if(notice)notice.textContent=message;};
  const sync=()=>{
    const active=ownsFullscreen();
    shell.setAttribute('data-fullscreen',String(active));
    fullscreen.setAttribute('aria-pressed',String(active));
    if(active&&!wasFullscreen){showNotice('');frame.focus();}
    if(!active&&wasFullscreen){lastFullscreenExit=Date.now();if(!slot.hidden&&!closing)fullscreen.focus();}
    wasFullscreen=active;
  };
  async function exitOwnFullscreen(){
    if(!ownsFullscreen())return;
    const exit=doc.exitFullscreen||doc.webkitExitFullscreen;
    if(exit)await exit.call(doc);
  }
  function open(game){
    if(closing||pending||ownsFullscreen())return;
    const currentFocus=doc.activeElement;
    if(currentFocus&&!slot.contains(currentFocus))previousFocus=currentFocus;
    url=game.url;title.textContent=game.name;frame.src=url;showNotice('');lastFullscreenExit=0;
    slot.hidden=false;onGameChange(game);sync();
    if(currentFocus?.hidden)close.focus();
    // No modal or scroll lock: users can select another game immediately.
    slot.scrollIntoView?.({block:'nearest',inline:'nearest'});
  }
  async function closePlayer(){
    if(closing)return closing;
    if(slot.hidden)return;
    closing=(async()=>{
      if(pending)await pending;
      try{await exitOwnFullscreen();}catch(err){console.warn('Could not exit fullscreen',err);}
      finally{
        frame.src='about:blank';url='';
        // Removing a fullscreen element clears the browser top layer even if
        // a browser-specific exitFullscreen implementation rejected.
        if(ownsFullscreen()){shell.remove();slot.append(shell);}
        slot.hidden=true;onGameChange(null);
        if(previousFocus?.isConnected)previousFocus.focus();
        else fallbackFocus?.focus();
        previousFocus=null;sync();showNotice('');
      }
    })();
    try{await closing;}finally{closing=null;}
  }
  async function toggle(){
    if(slot.hidden||closing||pending)return;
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
  doc.addEventListener('keydown',e=>{
    if(e.key!=='Escape'||slot.hidden)return;
    if(ownsFullscreen()){e.preventDefault();void exitOwnFullscreen().catch(()=>{});return;}
    // Do not close the inline player when the user searches or presses Esc
    // immediately after the browser restores its normal view.
    if(Date.now()-lastFullscreenExit<300||!slot.contains(doc.activeElement))return;
    e.preventDefault();void closePlayer();
  });
  fullscreen.addEventListener('click',toggle);
  reload.addEventListener('click',()=>{if(url&&!closing){const requested=url;frame.src='about:blank';raf(()=>{if(url===requested&&!slot.hidden&&!closing)frame.src=requested;});}});
  for(const name of ['fullscreenchange','webkitfullscreenchange'])doc.addEventListener(name,sync);
  return {open,close:closePlayer,toggle};
}
