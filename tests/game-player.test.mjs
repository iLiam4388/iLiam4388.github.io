import test from 'node:test';
import assert from 'node:assert/strict';
import {bindGamePlayer} from '../game-player.mjs';
function fixture(){
 const el=()=>({listeners:{},textContent:'',addEventListener(n,f){this.listeners[n]=f},setAttribute(n,v){this[n]=v},focus(){this.focused=true}});
 const dialog={...el(),open:false,showModal(){this.open=true},close(){this.open=false}};
 const frame={...el(),src:''},title=el(),close=el(),fullscreen=el(),reload=el(),oldFocus={...el(),isConnected:true};
 const doc={...el(),fullscreenElement:null,activeElement:oldFocus,body:{style:{overflow:'auto'}},async exitFullscreen(){this.fullscreenElement=null;this.listeners.fullscreenchange()}};
 const shell={...el(),contains:e=>e===frame,async requestFullscreen(){doc.fullscreenElement=this;doc.listeners.fullscreenchange()}};
 const game=bindGamePlayer({dialog,shell,frame,title,close,fullscreen,reload,doc,raf:f=>f()});
 return {dialog,shell,frame,title,close,fullscreen,reload,doc,game,oldFocus};
}
test('opening locks interaction, native fullscreen toggles and close restores the catalog',async()=>{
 const f=fixture();f.game.open({name:'Test',url:'test.html'});assert.equal(f.dialog.open,true);assert.equal(f.doc.body.style.overflow,'hidden');
 await f.game.toggle();assert.equal(f.doc.fullscreenElement,f.shell);assert.match(f.fullscreen.textContent,/Exit/);
 await f.game.close();assert.equal(f.doc.fullscreenElement,null);assert.equal(f.dialog.open,false);assert.equal(f.frame.src,'about:blank');assert.equal(f.doc.body.style.overflow,'auto');assert.equal(f.oldFocus.focused,true);
});
test('closing during a pending fullscreen request waits for it then exits',async()=>{
 const f=fixture();f.game.open({name:'Test',url:'test.html'});
 let resolve;f.shell.requestFullscreen=()=>new Promise(r=>{resolve=()=>{f.doc.fullscreenElement=f.shell;r()}});
 const enter=f.game.toggle(),close=f.game.close();assert.equal(f.dialog.open,true);resolve();await Promise.all([enter,close]);assert.equal(f.doc.fullscreenElement,null);assert.equal(f.dialog.open,false);
});
test('no native fullscreen API leaves full-window modal usable; Escape cancel closes it',async()=>{
 const f=fixture();f.shell.requestFullscreen=undefined;f.game.open({name:'Test',url:'test.html'});await f.game.toggle();assert.equal(f.dialog.open,true);
 let prevented=false;f.dialog.listeners.cancel({preventDefault(){prevented=true}});await f.game.close();assert.equal(prevented,true);assert.equal(f.dialog.open,false);assert.equal(f.doc.body.style.overflow,'auto');
});
