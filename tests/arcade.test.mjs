import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {games,fresh,steer,tick,flip,settleMemory,mark,rival,winner} from '../arcade-core.mjs';
const rng=()=>0;
test('only five playable entries, arcade links in the Other menu',()=>{
 assert.equal(Object.keys(games).length,5);
 const other=readFileSync(new URL('../other.html',import.meta.url),'utf8');
 assert.match(other,/href="arcade.html"/);
 assert.match(other,/href="vr-forge.html"/);
 assert.doesNotMatch(other,/href="hidden-games\.html"/);
 const arcade=readFileSync(new URL('../arcade.html',import.meta.url),'utf8');
 assert.match(arcade,/class="brand" href="other\.html"/);
 assert.doesNotMatch(arcade,/href="hidden-games\.html"/);
});
test('Snake eats, grows and cannot reverse into its body',()=>{
 const s=fresh('snake',rng);s.phase='playing';s.food={x:8,y:6};steer(s,'left');assert.equal(s.next,'right');
 for(let i=0;i<4;i++)tick(s,.04,{},rng);
 assert.equal(s.score,1);assert.equal(s.body.length,4);
 for(let i=0;i<60;i++)tick(s,.04,{},rng);
 assert.equal(s.phase,'over');
});
test('Brick Breaker movement, paddle bounce, last brick and win',()=>{
 const s=fresh('bricks',rng);s.phase='playing';
 tick(s,.04,{axis:1});assert.ok(s.paddle>180);
 Object.assign(s.ball,{x:s.paddle,y:231,vy:160,vx:0});tick(s,.03);assert.ok(s.ball.vy<0);
 for(const k of s.bricks.slice(1))k.alive=false;
 Object.assign(s.ball,{x:25,y:37,vy:-160,vx:0});tick(s,.01);
 assert.equal(s.score,10);assert.equal(s.phase,'won');
});
test('Star Dodger spawns hazards, moves, scores and ends on collision',()=>{
 const s=fresh('dodge',rng);s.phase='playing';
 for(let i=0;i<15;i++)tick(s,.04,{axis:1},rng);
 assert.ok(s.ship>180&&s.rocks.length&&s.score>0);
 s.rocks=[{x:s.ship,y:235,r:12,v:0}];tick(s,.01,{},rng);assert.equal(s.phase,'over');
});
test('Memory mismatch locks briefly, matches score, and the full deck can be cleared',()=>{
 const s=fresh('memory',rng);
 const a=0,b=s.deck.findIndex(v=>v!==s.deck[a]);flip(s,a);flip(s,b);assert.equal(s.moves,1);assert.equal(flip(s,11),false);settleMemory(s);
 for(let value=0;value<6;value++){const is=s.deck.flatMap((v,i)=>v===value?[i]:[]);flip(s,is[0]);flip(s,is[1]);}
 assert.equal(s.score,6);assert.equal(s.moves,7);assert.equal(s.phase,'won');
});
test('Tic-Tac-Toe alternates, AI blocks, and results include wins and draws',()=>{
 const s=fresh('tic',rng);assert.equal(mark(s,0,'X'),true);assert.equal(mark(s,1,'X'),false);rival(s,rng);assert.equal(s.cells[4],'O');
 const b=fresh('tic');b.cells=['X','X','','O','','','','',''];b.turn='O';rival(b,rng);assert.equal(b.cells[2],'O');
 const w=fresh('tic');w.cells=['X','X','','O','O','','','',''];mark(w,2,'X');assert.equal(winner(w.cells),'X');assert.equal(w.phase,'won');
 const d=fresh('tic');d.cells=['X','O','X','X','X','O','O','X',''];d.turn='O';mark(d,8,'O');assert.equal(d.phase,'draw');
});

test('Arcade SVG board and icons are present without a canvas dependency',()=>{
 const html=readFileSync(new URL('../arcade.html',import.meta.url),'utf8');
 const js=readFileSync(new URL('../arcade.js',import.meta.url),'utf8');
 assert.doesNotMatch(html,/<canvas\b/);
 assert.match(html,/<svg id="screen"[^>]*viewBox="0 0 360 260"/);
 assert.match(html,/<g id="pieces"/);
 for(const name of [...Object.keys(games),'left','right','up','down','play','pause','restart','star','circle','triangle','diamond','hexagon','heart','question','x','o','empty']){
  assert.ok(html.includes('id="arc-'+name+'"'),name);
 }
 assert.doesNotMatch(js,/getContext\(/);
});
