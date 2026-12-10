import {W,H,CELL,games,arrows,fresh,steer,tick,flip,settleMemory,mark,rival} from './arcade-core.mjs?v=1';
const $=id=>document.getElementById(id);
const canvas=$('screen'), ctx=canvas.getContext('2d'), board=$('board');
const dirs=[...document.querySelectorAll('[data-dir]')], keys=new Set();
const keyMap={ArrowUp:'up',ArrowDown:'down',ArrowLeft:'left',ArrowRight:'right',w:'up',s:'down',a:'left',d:'right'};
const symbols=['✦','●','▲','◆','⬢','♥'], names=['star','circle','triangle','diamond','hexagon','heart'];
let id='snake', s, tiles=[], wait=null, target=null, swipe=null, frame=null, last=0, bank={};
try{const saved=JSON.parse(localStorage.getItem('iliam-arcade-v1')||'{}');if(saved&&typeof saved==='object'&&!Array.isArray(saved))for(const i in games)if(Number.isFinite(saved[i])&&saved[i]>=0)bank[i]=saved[i];}catch{}
const remember=()=>{try{localStorage.setItem('iliam-arcade-v1',JSON.stringify(bank));}catch{}};
const buttons=Object.entries(games).map(([i,g],n)=>{
 const b=document.createElement('button');b.type='button';b.className='pick';b.dataset.game=i;
 b.style.setProperty('--accent',g.tone);const symbol=document.createElement('span');symbol.setAttribute('aria-hidden','true');symbol.textContent=g.icon;
 b.append(symbol,document.createTextNode(g.name));b.addEventListener('click',()=>select(i));$('catalog').append(b);return b;
});
function reset(){
 clearTimeout(wait);keys.clear();target=null;swipe=null;cancelAnimationFrame(frame);frame=null;last=0;s=fresh(id);
 board.replaceChildren();tiles=[];
 const size=id==='memory'?12:id==='tic'?9:0;
 for(let i=0;i<size;i++){const b=document.createElement('button');b.type='button';b.className='tile';b.addEventListener('click',()=>playTile(i));board.append(b);tiles.push(b);}
 ui();if(!size)paint();
}
function select(game){
 id=game;const g=games[id],index=Object.keys(games).indexOf(id);
 document.documentElement.style.setProperty('--tone',g.tone);
 buttons.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.game===id)));
 $('slot').textContent='GAME '+String(index+1).padStart(2,'0')+' / 05';$('game-title').textContent=g.name;
 $('hint').textContent=g.hint; $('help').textContent=id==='snake'?'Arrow keys, WASD, swipe, or tap a direction.':g.type==='motion'?'Arrow keys, A/D, drag on the board, or hold a direction.':'Tap a tile, or use Tab and Enter.';
 canvas.hidden=g.type!=='motion';$('controls').hidden=canvas.hidden;board.hidden=!canvas.hidden;board.className='grid '+id;
 dirs.forEach(b=>b.hidden=id!=='snake'&&['up','down'].includes(b.dataset.dir));
 reset();
}
function status(){
 if(s.phase==='ready')return 'Ready to play.';
 if(s.phase==='paused')return 'Paused.';
 if(s.phase==='won')return id==='memory'?'All pairs matched!':id==='tic'?'You win!':id==='bricks'?'All bricks cleared!':'Board cleared!';
 if(s.phase==='draw')return 'Draw. Try another round.';
 if(s.phase==='over')return id==='tic'?'The arcade wins. Try again!':'Game over. Ready for another round?';
 if(id==='tic')return s.turn==='X'?'Your turn (X).':'Arcade is thinking…';
 if(id==='memory')return s.open.length===2?'Not a match.':s.open.length?'Pick another tile.':'Find a pair.';
 return 'Playing';
}
function records(){
 if(id==='tic'){if(s.phase==='won'&&!s.recorded){bank[id]=(bank[id]||0)+1;s.recorded=true;remember();}}
 else if(id==='memory'){if(s.phase==='won'&&(!bank[id]||s.moves<bank[id])){bank[id]=s.moves;remember();}}
 else if(s.score>(bank[id]||0)){bank[id]=s.score;remember();}
}
const fmt=v=>id==='dodge'?(v/10).toFixed(1)+'s':String(v);
function ui(){
 records();
 $('score-label').textContent=id==='memory'?'Moves':id==='dodge'?'Time':id==='tic'?'This round':'Score';
 $('best-label').textContent=id==='tic'?'Wins here':'Best here';
 const score=id==='memory'?s.moves:id==='tic'?(s.phase==='won'?'Win':s.phase==='draw'?'Draw':s.phase==='over'?'Loss':'—'):fmt(s.score);
 if($('score').textContent!==String(score))$('score').textContent=score;
 $('best').textContent=bank[id]!=null?fmt(bank[id]):id==='tic'?'0':'—';
 $('start').textContent=s.phase==='ready'?'Start':s.phase==='playing'||s.phase==='paused'?'Restart':'Play again';
 $('pause').hidden=games[id].type!=='motion';$('pause').disabled=!['playing','paused'].includes(s.phase);$('pause').textContent=s.phase==='paused'?'Resume':'Pause';
 const msg=status();if($('status').textContent!==msg)$('status').textContent=msg;
 tiles.forEach((b,i)=>{
  if(id==='memory'){
   const matched=s.matched.includes(i), visible=matched||s.open.includes(i);
   b.textContent=visible?symbols[s.deck[i]]:'?';b.dataset.state=matched?'matched':visible?'open':'hidden';
   b.setAttribute('aria-label','Tile '+(i+1)+(visible?': '+names[s.deck[i]]+(matched?', matched':''):', face down'));
   b.setAttribute('aria-disabled',String(matched||s.open.includes(i)||s.open.length===2||s.phase!=='playing'));
  }else{
   b.textContent=s.cells[i]||'·';b.dataset.state=s.cells[i]?'open':'hidden';
   b.setAttribute('aria-label','Square '+(i+1)+': '+(s.cells[i]||'empty'));b.setAttribute('aria-disabled',String(!!s.cells[i]||s.phase!=='playing'||s.turn!=='X'));
  }
 });
}
function playTile(i){
 const current=s;
 if(id==='memory'&&flip(s,i)&&s.open.length===2){wait=setTimeout(()=>{if(s===current){settleMemory(s);ui();}},650);}
 if(id==='tic'&&mark(s,i,'X')&&s.phase==='playing'){wait=setTimeout(()=>{if(s===current){rival(s);ui();}},320);}
 ui();
}
function rect(x,y,w,h,color){ctx.fillStyle=color;ctx.fillRect(x,y,w,h);}
function dot(x,y,r,color){ctx.fillStyle=color;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();}
function paint(){
 rect(0,0,W,H,'#0c1427');ctx.strokeStyle='#1c2944';ctx.lineWidth=1;ctx.beginPath();
 for(let x=0;x<=W;x+=20){ctx.moveTo(x,0);ctx.lineTo(x,H);}
 for(let y=0;y<=H;y+=20){ctx.moveTo(0,y);ctx.lineTo(W,y);}
 ctx.stroke();
 if(id==='snake'){
  if(s.food)dot(s.food.x*CELL+10,s.food.y*CELL+10,6,'#ff85bd');
  s.body.forEach((p,i)=>rect(p.x*CELL+2,p.y*CELL+2,16,16,i?'#41c995':'#a4ffd1'));
 }else if(id==='bricks'){
  const color=['#ff88b8','#ffb978','#ffe58e','#8cffbf'];
  s.bricks.forEach(k=>{if(k.alive)rect(k.x,k.y,39,14,color[k.row]);});
  rect(s.paddle-36,239,72,8,'#b6eaff');dot(s.ball.x,s.ball.y,5,'#fff9e3');
 }else{
  for(const r of s.rocks){dot(r.x,r.y,r.r,'#bf94f8');dot(r.x-r.r*.3,r.y-r.r*.15,r.r*.26,'#7c55af');}
  ctx.fillStyle='#81f9e8';ctx.beginPath();ctx.moveTo(s.ship,222);ctx.lineTo(s.ship-12,246);ctx.lineTo(s.ship,241);ctx.lineTo(s.ship+12,246);ctx.closePath();ctx.fill();
 }
 if(s.phase!=='playing'){
  rect(0,H/2-24,W,48,'#06091cdd');ctx.fillStyle='#f1ecff';ctx.font='800 18px system-ui';ctx.textAlign='center';
  ctx.fillText(({ready:'PRESS START',paused:'PAUSED',won:'YOU WIN!',over:'GAME OVER'})[s.phase]||'',W/2,H/2+6);
 }
}
function loop(t){
 frame=null;if(s.phase!=='playing')return;
 tick(s,last?(t-last)/1000:0,{axis:Number(keys.has('right'))-Number(keys.has('left')),target});last=t;paint();ui();
 if(s.phase==='playing')frame=requestAnimationFrame(loop);
}
function begin(){
 reset();if(games[id].type!=='motion')return;
 s.phase='playing';last=0;frame=requestAnimationFrame(loop);ui();
}
function pause(){
 if(s.phase==='playing'){s.phase='paused';keys.clear();target=null;cancelAnimationFrame(frame);frame=null;}
 else if(s.phase==='paused'){s.phase='playing';last=0;frame=requestAnimationFrame(loop);}
 else return;
 paint();ui();
}
$('start').addEventListener('click',begin);$('pause').addEventListener('click',pause);
function press(dir){if(id==='snake')steer(s,dir);else keys.add(dir);}
document.addEventListener('keydown',e=>{
 const dir=keyMap[e.key]||keyMap[e.key.toLowerCase()];if(!dir||games[id].type!=='motion'||s.phase!=='playing')return;
 e.preventDefault();press(dir);
});
document.addEventListener('keyup',e=>keys.delete(keyMap[e.key]||keyMap[e.key.toLowerCase()]));
window.addEventListener('blur',()=>{keys.clear();target=null;});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&s.phase==='playing'&&games[id].type==='motion')pause();});
for(const b of dirs){
 b.addEventListener('pointerdown',e=>{if(s.phase!=='playing')return;e.preventDefault();b.setPointerCapture(e.pointerId);press(b.dataset.dir);});
 for(const ev of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(ev,()=>keys.delete(b.dataset.dir));
 b.addEventListener('click',e=>{if(e.detail!==0||s.phase!=='playing')return;if(id==='snake')press(b.dataset.dir);else{press(b.dataset.dir);setTimeout(()=>keys.delete(b.dataset.dir),155);}});
}
function point(e){const r=canvas.getBoundingClientRect();return (e.clientX-r.left)*W/r.width;}
canvas.addEventListener('pointerdown',e=>{if(s.phase!=='playing')return;canvas.setPointerCapture(e.pointerId);if(id==='snake')swipe=[e.clientX,e.clientY];else target=point(e);});
canvas.addEventListener('pointermove',e=>{
 if(s.phase!=='playing'||!canvas.hasPointerCapture(e.pointerId))return;
 if(id==='snake'&&swipe){const dx=e.clientX-swipe[0],dy=e.clientY-swipe[1];if(Math.hypot(dx,dy)>19){press(Math.abs(dx)>Math.abs(dy)?dx>0?'right':'left':dy>0?'down':'up');swipe=[e.clientX,e.clientY];}}
 else if(id!=='snake')target=point(e);
});
for(const ev of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(ev,()=>{target=null;swipe=null;});
select('snake');
