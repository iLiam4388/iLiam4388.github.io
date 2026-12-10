export const W=360,H=260,CELL=20;
export const games={
 snake:{name:'Snake',icon:'◆',tone:'#79f8aa',type:'motion',hint:'Eat the glowing dots. Stay off the walls and don’t bite your tail.'},
 bricks:{name:'Brick Breaker',icon:'▰',tone:'#ffb978',type:'motion',hint:'Bounce the ball with your paddle and clear all 32 bricks.'},
 dodge:{name:'Star Dodger',icon:'✦',tone:'#cba3ff',type:'motion',hint:'Steer your ship past the falling meteors. Survive as long as you can.'},
 memory:{name:'Memory Match',icon:'◈',tone:'#66e9ff',type:'board',hint:'Flip two tiles at a time. Find all six pairs in as few moves as possible.'},
 tic:{name:'Tic-Tac-Toe',icon:'✕',tone:'#ff8db6',type:'board',hint:'You play X, the arcade plays O. Get three in a row.'}
};
export const arrows={up:[0,-1],down:[0,1],left:[-1,0],right:[1,0]};
export const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const same=(a,b)=>a.x===b.x&&a.y===b.y;
function food(s,rng){
 const open=[];for(let y=0;y<H/CELL;y++)for(let x=0;x<W/CELL;x++)if(!s.body.some(p=>p.x===x&&p.y===y))open.push({x,y});
 return open[Math.floor(rng()*open.length)];
}
export function fresh(id,rng=Math.random){
 if(id==='snake'){const s={id,phase:'ready',score:0,body:[{x:7,y:6},{x:6,y:6},{x:5,y:6}],dir:'right',next:'right',time:0};s.food=food(s,rng);return s;}
 if(id==='bricks')return {id,phase:'ready',score:0,paddle:180,ball:{x:180,y:224,vx:132,vy:-168},bricks:Array.from({length:32},(_,i)=>({x:13+(i%8)*42,y:18+Math.floor(i/8)*19,alive:true,row:Math.floor(i/8)}))};
 if(id==='dodge')return {id,phase:'ready',score:0,ship:180,rocks:[],time:0,spawn:.38};
 if(id==='memory'){const deck=[0,0,1,1,2,2,3,3,4,4,5,5];for(let i=deck.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[deck[i],deck[j]]=[deck[j],deck[i]];}return {id,phase:'playing',deck,open:[],matched:[],moves:0,score:0};}
 if(id==='tic')return {id,phase:'playing',cells:Array(9).fill(''),turn:'X',score:0};
 throw Error('Unknown game');
}
export function steer(s,dir){
 if(s.id!=='snake'||!arrows[dir]||s.phase!=='playing')return;
 const a=arrows[s.dir],b=arrows[dir];if(a[0]+b[0]||a[1]+b[1])s.next=dir;
}
function snake(s,dt,rng){
 s.time+=dt;
 const speed=Math.max(.075,.158-s.score*.0045);
 if(s.time<speed)return;
 s.time-=speed;s.dir=s.next;
 const [dx,dy]=arrows[s.dir],head={x:s.body[0].x+dx,y:s.body[0].y+dy},eat=same(head,s.food);
 if(head.x<0||head.x>=W/CELL||head.y<0||head.y>=H/CELL||s.body.slice(0,eat?s.body.length:-1).some(p=>same(head,p))){s.phase='over';return;}
 s.body.unshift(head);
 if(eat){s.score++;s.food=food(s,rng);if(!s.food)s.phase='won';}
 else s.body.pop();
}
function move(x,dt,axis,target,speed,margin){
 return clamp(target==null?x+axis*speed*dt:x+clamp(target-x,-speed*2*dt,speed*2*dt),margin,W-margin);
}
function bricks(s,dt,axis,target){
 s.paddle=move(s.paddle,dt,axis,target,290,36);
 const b=s.ball,r=5,px=b.x,py=b.y;b.x+=dt*b.vx;b.y+=dt*b.vy;
 if(b.x<r){b.x=r;b.vx=Math.abs(b.vx);}if(b.x>W-r){b.x=W-r;b.vx=-Math.abs(b.vx);}
 if(b.y<r){b.y=r;b.vy=Math.abs(b.vy);}
 if(b.vy>0&&py+r<=239&&b.y+r>=239&&Math.abs(b.x-s.paddle)<=36+r){b.y=239-r;b.vy=-Math.min(295,Math.abs(b.vy)+6);b.vx=clamp((b.x-s.paddle)*5,-230,230);}
 for(const k of s.bricks)if(k.alive&&b.x+r>k.x&&b.x-r<k.x+39&&b.y+r>k.y&&b.y-r<k.y+14){
  k.alive=false;s.score+=10;
  if(px+r<=k.x||px-r>=k.x+39){b.x=px;b.vx=-b.vx;}else{b.y=py;b.vy=-b.vy;}
  if(!s.bricks.some(k=>k.alive))s.phase='won';break;
 }
 if(b.y>H+r)s.phase='over';
}
function dodge(s,dt,axis,target,rng){
 s.ship=move(s.ship,dt,axis,target,260,13);s.time+=dt;s.score=Math.floor(s.time*10);
 s.spawn-=dt;if(s.spawn<=0){const r=8+rng()*10;s.rocks.push({x:r+rng()*(W-2*r),y:-r,r,v:95+Math.min(130,s.time*5)+rng()*60});s.spawn=Math.max(.23,.65-s.time*.018);}
 for(const rock of s.rocks){rock.y+=rock.v*dt;if(Math.hypot(rock.x-s.ship,rock.y-235)<rock.r+9)s.phase='over';}
 s.rocks=s.rocks.filter(r=>r.y-r.r<H);
}
export function tick(s,dt,{axis=0,target=null}={},rng=Math.random){
 if(s.phase!=='playing')return;
 dt=clamp(dt,0,.04);
 if(s.id==='snake')snake(s,dt,rng);
 if(s.id==='bricks')bricks(s,dt,axis,target);
 if(s.id==='dodge')dodge(s,dt,axis,target,rng);
}
export function flip(s,i){
 if(s.id!=='memory'||s.phase!=='playing'||!Number.isInteger(i)||i<0||i>=s.deck.length||s.open.length===2||s.open.includes(i)||s.matched.includes(i))return false;
 s.open.push(i);if(s.open.length!==2)return true;
 s.moves++;const [a,b]=s.open;
 if(s.deck[a]===s.deck[b]){s.matched.push(a,b);s.open=[];s.score=s.matched.length/2;if(s.score===6)s.phase='won';}
 return true;
}
export const settleMemory=s=>{if(s.id==='memory')s.open=[];};
const lines=[[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
export function winner(cells){return lines.find(l=>cells[l[0]]&&l.every(i=>cells[i]===cells[l[0]]))?.map(i=>cells[i])[0]||null;}
export function mark(s,i,player){
 if(s.id!=='tic'||s.phase!=='playing'||s.turn!==player||!Number.isInteger(i)||i<0||i>8||s.cells[i])return false;
 s.cells[i]=player;const who=winner(s.cells);
 if(who){s.phase=who==='X'?'won':'over';s.score=who==='X'?1:0;}else if(s.cells.every(Boolean))s.phase='draw';else s.turn=player==='X'?'O':'X';return true;
}
export function rival(s,rng=Math.random){
 const free=s.cells.map((v,i)=>v?-1:i).filter(i=>i>=0);
 if(s.turn!=='O'||!free.length)return;
 const wins=p=>free.find(i=>{const c=[...s.cells];c[i]=p;return winner(c)===p;});
 const i=wins('O')??wins('X')??(free.includes(4)&&rng()<.6?4:free[Math.floor(rng()*free.length)]);
 mark(s,i,'O');
}
