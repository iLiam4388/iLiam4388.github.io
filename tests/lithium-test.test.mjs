import test from 'node:test';
import assert from 'node:assert/strict';
import {bindLithiumTest} from '../lithium-test.mjs';
import {readFileSync} from 'node:fs';

function session(data, {read, save}={}) {
  const controls = Object.fromEntries(['later','open','dismiss','status'].map(name=>[name,{
    addEventListener(type, fn) { this[type]=fn; }
  }]));
  let uid='owner';
  const dialog = {
    open: false, querySelector(selector){return controls[selector.slice(14,-1)];},
    showModal(){this.open=true;}, close(){this.open=false;}, addEventListener(type, fn){this[type]=fn;}
  };
  const controller=bindLithiumTest(dialog,{
    read: read ?? (async id=>data.has(id)), save: save ?? (async id=>data.add(id)), currentUid:()=>uid
  });
  return {dialog, controls, ...controller, setUser(next){uid=next;controller.reset();}};
}
test('Later and launch are temporary and never write a preference',async()=>{
  const data=new Set();
  for(const action of ['later','open']){
    const s=session(data);
    await s.showFor('owner');assert.equal(s.dialog.open,true);
    s.controls[action].click();assert.equal(s.dialog.open,false);
    await s.showFor('owner');assert.equal(s.dialog.open,false);
  }
  const fresh=session(data);
  await fresh.showFor('owner');assert.equal(fresh.dialog.open,true);
  assert.equal(data.size,0);
});
test('Permanent dismissal is respected in a fresh browser for only the same account',async()=>{
  const data=new Set(), s=session(data);
  await s.showFor('owner');
  await s.controls.dismiss.click();assert.equal(s.dialog.open,false);
  const fresh=session(data);
  await fresh.showFor('owner');assert.equal(fresh.dialog.open,false);
  fresh.setUser('different');await fresh.showFor('different');assert.equal(fresh.dialog.open,true);
});
test('Failed Firebase save does not claim success; signed-out session does not show',async()=>{
  const s=session(new Set(),{save:async()=>{throw Error('offline')}});
  await s.showFor('owner');await s.controls.dismiss.click();
  assert.equal(s.dialog.open,true);assert.match(s.controls.status.textContent,/Could not save/);
  s.setUser(null);await s.showFor('owner');assert.equal(s.dialog.open,false);
});
test('An async read for the previous account cannot reopen the popup',async()=>{
  let complete;
  const s=session(new Set(),{read:()=>new Promise(resolve=>{complete=resolve})});
  const pending=s.showFor('owner');s.setUser('other');complete(false);
  await pending;assert.equal(s.dialog.open,false);
});
test('Lithium waits for Media to close even if its preference is already loaded',async()=>{
  const s=session(new Set());
  let close;
  const after=new Promise(resolve=>{close=resolve;});
  const pending=s.showFor('owner',{after});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(s.dialog.open,false);
  close(true);
  await pending;
  assert.equal(s.dialog.open,true);
});
test('A cancelled sequence or an account switch stops the second popup',async()=>{
  const s=session(new Set());
  await s.showFor('owner',{after:false});
  assert.equal(s.dialog.open,false);
  let close;
  const after=new Promise(resolve=>{close=resolve;});
  const pending=s.showFor('owner',{after});
  s.setUser('different');
  close(true);
  await pending;
  assert.equal(s.dialog.open,false);
});
test('Explicit replay shows both previews without changing the automatic dismissal',async()=>{
  const data=new Set(['owner']),s=session(data);
  await s.showFor('owner',{after:true});
  assert.equal(s.dialog.open,false);
  await s.showFor('owner',{replay:true});
  assert.equal(s.dialog.open,true);
  s.controls.later.click();
  assert.ok(data.has('owner'));
});
test('Homepage wiring and private owner-only marker schema',()=>{
  const rules=readFileSync(new URL('../firestore.rules',import.meta.url),'utf8');
  assert.match(rules,/match \/lithiumTestDismissals\/\{uid\} \{\s*allow get: if isSelf\(uid\);\s*allow create, update: if isSelf\(uid\)/);
  const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
  assert.match(html,/data-lithium-open href="https:\/\/liamlithium\.github\.io\/"/);
  assert.doesNotMatch(html, /stock-safe\/mountains\.svg/);
  assert.match(html, /lithium-preview\.mjs/);
  assert.match(html, /images\/liam-lithium-poster\.webp/);
  const preview=readFileSync(new URL('../images/liam-lithium-preview.webp',import.meta.url));
  assert.equal(preview.toString('ascii',8,12),'WEBP');
  assert.match(html,/id="lithium-test-title">Liam <span>Lithium</);
  assert.match(html,/class="lithium-domain">liamlithium\.github\.io</);
  assert.ok(preview.includes('ANIM') && preview.includes('ANMF'));
  let frames=0, duration=0;
  for(let i=12;i+8<=preview.length;){
    const size=preview.readUInt32LE(i+4);
    if(preview.toString('ascii',i,i+4)==='ANMF'){
      assert.equal(preview[i+23],2,'the player expects opaque, non-disposing patches');
      if(frames===0){
        assert.equal(preview.readUIntLE(i+14,3)+1,832);
        assert.equal(preview.readUIntLE(i+17,3)+1,468);
      }
      duration+=preview.readUIntLE(i+20,3);
      frames++;
    }
    i+=8+size+size%2;
  }
  assert.ok(frames>1);
  assert.equal(duration,19500);
  for(const name of ['images/liam-lithium-logo.svg','images/liam-lithium-poster.webp']) assert.ok(readFileSync(new URL('../'+name,import.meta.url)).length);
});
