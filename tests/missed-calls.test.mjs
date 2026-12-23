import test from "node:test";
import assert from "node:assert/strict";
import {missedInvite,missedFor,setMember,setRooms,setCallBlocks,resetMissed,checkMissed,hideMissed} from "../missed-calls.mjs";
const now=Date.now(), stamp=t=>({toMillis:()=>t});
const room={participants:["host","inviter","guest"],hostId:"host",status:"open",type:"video",createdAt:stamp(now-400000)};
const invite={uid:"guest",invitedBy:"inviter",status:"ringing",updatedAt:stamp(now-1000)};
test("only the intended recipient sees an unanswered invitation after ringing ends",()=>{
 assert.equal(missedInvite(room,invite,"guest",now),undefined);
 assert.equal(missedInvite(room,invite,"host",now+150000),undefined);
 assert.deepEqual(missedInvite(room,invite,"guest",now+150000),{caller:"inviter",type:"video",created:now-1000});
 const ended={...room,status:"ended"};
 assert.equal(missedInvite(ended,invite,"guest",now).caller,"inviter");
 for(const status of ["accepted","declined","left"])
  assert.equal(missedInvite(ended,{...invite,status},"guest",now),undefined);
 assert.equal(missedInvite(ended,invite,"guest",now+31*86400000),undefined);
 assert.equal(missedInvite(ended,{...invite,invitedBy:undefined},"guest",now).caller,"host");
});
test("blocked calls stay hidden and an old session cannot restore a card",async()=>{
 let finish;
 const data=[{id:"one",data:()=>({...room,status:"ended"})}];
 setRooms("guest",data,()=>new Promise(resolve=>{finish=resolve}));
 checkMissed();
 resetMissed();
 finish(invite);
 await new Promise(resolve=>setTimeout(resolve,1));
 assert.deepEqual(missedFor("guest"),[]);
 setRooms("guest",data,async()=>invite);
 setMember("guest","one",invite);
 assert.equal(missedFor("guest").length,1);
 setCallBlocks(new Set(["inviter"]));
 assert.deepEqual(missedFor("guest"),[]);
 hideMissed();resetMissed();
});