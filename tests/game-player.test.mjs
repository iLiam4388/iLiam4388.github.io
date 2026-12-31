import test from 'node:test';
import assert from 'node:assert/strict';
import {bindGamePlayer,publishGameCatalog,clearGameTiles,syncGameTiles} from '../game-player.mjs';
import {readFileSync} from 'node:fs';
function fixture(onGameChange){
 const el=()=>({listeners:{},textContent:'',addEventListener(n,f){this.listeners[n]=f},setAttribute(n,v){this[n]=v},focus(){this.focused=true}});
 const frame={...el(),src:''},title=el(),close=el(),fullscreen=el(),reload=el(),notice=el(),oldFocus={...el(),isConnected:true};
 const slot={...el(),hidden:true,contains:e=>[frame,title,close,fullscreen,reload].includes(e),scrollIntoView(){this.scrolled=true}};
 const doc={...el(),fullscreenElement:null,activeElement:oldFocus,body:{style:{overflow:'auto'}},async exitFullscreen(){this.fullscreenElement=null;this.listeners.fullscreenchange()}};
 const shell={...el(),contains:e=>e===frame,async requestFullscreen(){doc.fullscreenElement=this;doc.listeners.fullscreenchange()}};
 const game=bindGamePlayer({slot,shell,frame,title,close,fullscreen,reload,notice,onGameChange,doc,raf:f=>f()});
 return {slot,shell,frame,title,close,fullscreen,reload,notice,doc,game,oldFocus};
}
test('inline player does not lock the catalog and can switch games',async()=>{
 const f=fixture();f.game.open({name:'Test',url:'test.html'});
 assert.equal(f.slot.hidden,false);assert.equal(f.doc.body.style.overflow,'auto');
 const next={isConnected:true,focus(){this.focused=true}};f.doc.activeElement=next;
 f.game.open({name:'Second',url:'second.html'});
 assert.equal(f.title.textContent,'Second');assert.equal(f.frame.src,'second.html');assert.equal(f.slot.hidden,false);
 await f.game.close();assert.equal(f.slot.hidden,true);assert.equal(f.frame.src,'about:blank');assert.equal(next.focused,true);assert.equal(f.doc.body.style.overflow,'auto');
});
test('native fullscreen hides chrome and exit leaves the inline game open',async()=>{
 const f=fixture();f.game.open({name:'Test',url:'test.html'});
 await f.game.toggle();assert.equal(f.doc.fullscreenElement,f.shell);assert.equal(f.shell['data-fullscreen'],'true');assert.equal(f.frame.focused,true);
 await f.doc.exitFullscreen();assert.equal(f.shell['data-fullscreen'],'false');assert.equal(f.slot.hidden,false);assert.equal(f.frame.src,'test.html');
 await f.game.close();assert.equal(f.slot.hidden,true);assert.equal(f.oldFocus.focused,true);
});
test('closing during a pending fullscreen request waits for it then exits',async()=>{
 const f=fixture();f.game.open({name:'Test',url:'test.html'});
 let resolve;f.shell.requestFullscreen=()=>new Promise(r=>{resolve=()=>{f.doc.fullscreenElement=f.shell;r()}});
 const enter=f.game.toggle(),close=f.game.close();assert.equal(f.slot.hidden,false);resolve();await Promise.all([enter,close]);assert.equal(f.doc.fullscreenElement,null);assert.equal(f.slot.hidden,true);
});
test('unsupported fullscreen keeps the inline game usable',async()=>{
 const f=fixture();f.shell.requestFullscreen=undefined;f.game.open({name:'Test',url:'test.html'});
 await f.game.toggle();assert.equal(f.slot.hidden,false);assert.match(f.notice.textContent,/unavailable/);
 await f.game.close();assert.equal(f.slot.hidden,true);
});
test('catalog renders when local storage is blocked and updates preserve the mounted player',()=>{
 const status={textContent:''};let rendered=0;
 publishGameCatalog([{name:'A'}],status,()=>rendered++,()=>{throw Error('storage blocked')});
 assert.equal(rendered,1);assert.equal(status.textContent,'1 game loaded');
 const player={remove(){throw Error('player must stay mounted')}};const tile={remove(){this.removed=true}};
 clearGameTiles({children:[player,tile]},player);assert.equal(tile.removed,true);
});
test('featured tiles span two columns and rows, inline player begins in top-left, and fullscreen has no chrome',()=>{
 const html=readFileSync(new URL('../games.html',import.meta.url),'utf8');
 assert.match(html,/\.game-card\.featured\s*\{[^}]*grid-column:span 2;grid-row:span 2/);
 assert.match(html,/featured-badge/);
 assert.match(html,/\.player-slot\{grid-column:1 \/ span 4;grid-row:1 \/ span 3/);
 assert.match(html,/<main class="games-grid" id="gamesGrid" tabindex="-1">\s*<section class="player-slot"/);
 assert.doesNotMatch(html,/<dialog[^>]*id="playerOverlay"/);
 assert.match(html,/#playerShell\[data-fullscreen="true"\] :is\(\.player-bar,\.player-notice\)[^}]*display:none!important/);
 assert.match(html,/clearGameTiles\(grid,playerOverlay\)/);
});

test('only the playing game is hidden, switching restores the previous tile, closing restores all',async()=>{
 const slot={hidden:false},first={dataset:{gameId:'first'},hidden:false,isConnected:true,focus(){this.focused=true}},second={dataset:{gameId:'second'},hidden:false,isConnected:true,focus(){this.focused=true}},third={dataset:{gameId:'third'},hidden:false};
 const grid={children:[slot,first,second,third]};let selected=null;
 const f=fixture(game=>{selected=game?.id??null;syncGameTiles(grid,selected)});
 f.doc.activeElement=first;f.game.open({id:'first',name:'First',url:'first.html'});
 assert.equal(first.hidden,true);assert.equal(second.hidden,false);assert.equal(slot.hidden,false);assert.equal(f.close.focused,true);
 f.doc.activeElement=second;f.game.open({id:'second',name:'Second',url:'second.html'});
 assert.equal(first.hidden,false);assert.equal(second.hidden,true);assert.equal(third.hidden,false);
 // A fresh catalog render also uses the current game ID.
 const rebuilt={dataset:{gameId:'second'},hidden:false};syncGameTiles({children:[rebuilt]},selected);assert.equal(rebuilt.hidden,true);
 await f.game.toggle();await f.doc.exitFullscreen();assert.equal(second.hidden,true);
 await f.game.close();assert.equal(second.hidden,false);assert.equal(first.hidden,false);assert.equal(second.focused,true);assert.equal(selected,null);
});
