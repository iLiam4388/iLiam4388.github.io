import test from 'node:test';
import assert from 'node:assert/strict';
import {bindGamePlayer,publishGameCatalog} from '../game-player.mjs';
import {readFileSync} from 'node:fs';
function fixture(){
 const el=()=>({listeners:{},textContent:'',addEventListener(n,f){this.listeners[n]=f},setAttribute(n,v){this[n]=v},focus(){this.focused=true}});
 const dialog={...el(),open:false,showModal(){this.open=true},close(){this.open=false}};
 const frame={...el(),src:''},title=el(),close=el(),fullscreen=el(),reload=el(),notice=el(),oldFocus={...el(),isConnected:true};
 const doc={...el(),fullscreenElement:null,activeElement:oldFocus,body:{style:{overflow:'auto'}},async exitFullscreen(){this.fullscreenElement=null;this.listeners.fullscreenchange()}};
 const shell={...el(),contains:e=>e===frame,async requestFullscreen(){doc.fullscreenElement=this;doc.listeners.fullscreenchange()}};
 const game=bindGamePlayer({dialog,shell,frame,title,close,fullscreen,reload,notice,doc,raf:f=>f()});
 return {dialog,shell,frame,title,close,fullscreen,reload,notice,doc,game,oldFocus};
}
test('opening locks interaction, native fullscreen toggles and close restores the catalog',async()=>{
 const f=fixture();f.game.open({name:'Test',url:'test.html'});assert.equal(f.dialog.open,true);assert.equal(f.doc.body.style.overflow,'hidden');
 await f.game.toggle();assert.equal(f.doc.fullscreenElement,f.shell);assert.equal(f.shell['data-fullscreen'],'true');assert.equal(f.frame.focused,true);
 await f.game.close();assert.equal(f.doc.fullscreenElement,null);assert.equal(f.dialog.open,false);assert.equal(f.frame.src,'about:blank');assert.equal(f.doc.body.style.overflow,'auto');assert.equal(f.oldFocus.focused,true);
});
test('closing during a pending fullscreen request waits for it then exits',async()=>{
 const f=fixture();f.game.open({name:'Test',url:'test.html'});
 let resolve;f.shell.requestFullscreen=()=>new Promise(r=>{resolve=()=>{f.doc.fullscreenElement=f.shell;r()}});
 const enter=f.game.toggle(),close=f.game.close();assert.equal(f.dialog.open,true);resolve();await Promise.all([enter,close]);assert.equal(f.doc.fullscreenElement,null);assert.equal(f.dialog.open,false);
});
test('no native fullscreen API leaves the normal player usable; Escape cancel closes it',async()=>{
 const f=fixture();f.shell.requestFullscreen=undefined;f.game.open({name:'Test',url:'test.html'});await f.game.toggle();assert.equal(f.dialog.open,true);assert.match(f.notice.textContent,/unavailable/);
 let prevented=false;f.dialog.listeners.cancel({preventDefault(){prevented=true}});await f.game.close();assert.equal(prevented,true);assert.equal(f.dialog.open,false);assert.equal(f.doc.body.style.overflow,'auto');
});

test('Escape exits fullscreen and preserves open game with its toolbar',async()=>{
 const f=fixture();f.game.open({name:'Test',url:'test.html'});
 await f.game.toggle();assert.equal(f.shell['data-fullscreen'],'true');
 f.dialog.listeners.cancel({preventDefault(){}});await Promise.resolve();
 assert.equal(f.doc.fullscreenElement,null);assert.equal(f.shell['data-fullscreen'],'false');
 assert.equal(f.dialog.open,true);assert.equal(f.frame.src,'test.html');
 await f.game.close();
});
test('catalog renders even when local storage is blocked',()=>{
 const status={textContent:''};let rendered=0;
 publishGameCatalog([{name:'A'}],status,()=>rendered++,()=>{throw Error('storage blocked')});
 assert.equal(rendered,1);assert.equal(status.textContent,'1 game loaded');
});
test('featured tiles occupy the same grid cells and fullscreen hides player chrome',()=>{
 const html=readFileSync(new URL('../games.html',import.meta.url),'utf8');
 assert.doesNotMatch(html,/\.game-card\.featured\s*\{[^}]*grid-(?:column|row)\s*:\s*span/);
 assert.match(html,/featured-badge/);
 assert.match(html,/\.player-overlay\{[^}]*margin:auto;[^}]*width:min\(960px,76vw\)/);
 assert.match(html,/#playerShell\[data-fullscreen="true"\] :is\(\.player-bar,\.player-notice\)[^}]*display:none!important/);
 assert.match(html,/publishGameCatalog\(games,status,render\)/);
});
