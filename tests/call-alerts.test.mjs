import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const source = readFileSync(new URL("../iliam-call-sw.js", import.meta.url), "utf8");
const scope = "https://iliam4388.github.io/";
const data = {kind:"group",id:"12345678901234567890",type:"video",expires:Date.now()+45000};
function simulate(client, payload=data) {
  const events = {}, alerts = [], opened = [];
  const self = {
    addEventListener(type, listener) { events[type] = listener; },
    registration: { scope, showNotification(title, body) { alerts.push({title, ...body}); } },
    clients: { matchAll: async () => client?.url?[client]:[], openWindow: url => {opened.push(new URL(url));return client;} }
  };
  runInNewContext(source, {self, URL});
  async function fire(event, props) {
    let done;
    events[event]({...props,waitUntil(p){done=p;}});
    await done;
  }
  return {alerts, opened, push: json=>fire("push",{data:{json:()=>json}}),
    click: action=>fire("notificationclick",{action, notification:{data:payload,close(){}}})};
}
test("a closed-site call notification opens Community without accepting", async () => {
  const t = simulate();
  await t.push({...data, message:"private"});
  assert.equal(t.alerts[0].title,"Incoming video call");
  assert.equal(JSON.stringify(t.alerts).includes("private"),false);
  await t.click("view");
  assert.equal(t.opened[0].pathname,"/community.html");
  assert.equal(t.opened[0].searchParams.get("incomingId"),data.id);
  assert.equal(t.opened[0].searchParams.get("incomingAction"),"view");
});
test("dismiss stays closed and expired or invalid calls never ring as live calls", async () => {
  const t = simulate();
  await t.push({...data,id:"../other"});
  assert.equal(t.alerts.length,0);
  await t.push({...data,expires:1});
  assert.equal(t.alerts[0].title,"Missed iLiam call");
  await t.click("dismiss");
  assert.equal(t.opened.length,0);
});

test("explicit actions reach an existing or newly opened client, never through a URL",async()=>{
 for(const existing of [false,true]){
  const actions=[];
  const t=simulate({url:existing?scope+"community.html":null,focus:async()=>{},postMessage:m=>actions.push(m.action)});
  await t.push(data);
  assert.equal(t.alerts[0].actions.map(a=>a.action).join(","),"accept,decline");
  await t.click("accept");await t.click("decline");
  assert.deepEqual(actions,["accept","decline"]);
  assert.equal(t.opened.length,existing?0:2);
  for(const url of t.opened)assert.equal(url.searchParams.get("incomingAction"),"view");
 }
});
test("message alerts hide content and open only an iLiam chat",async()=>{
 const m={...data,kind:"message",chatId:"dm_alex_lee",text:"private"};
 const t=simulate(null,m);
 await t.push(m);await t.push({...m,chatId:"https://example.com"});
 assert.equal(t.alerts.length,1);
 assert.equal(JSON.stringify(t.alerts).includes("private"),false);
 await t.click("");
 assert.equal(t.opened[0].href,scope+"community.html?messageChat=dm_alex_lee");
});
import {roster} from "../call-listeners.mjs";
test("one-on-one departures stop the call while other guests can continue",()=>{
 const people=new Map([["self",{status:"accepted"}],["other",{status:"left"}]]);
 const done=()=>roster(people,"self",130000).done;
 assert.equal(done(),true);
 people.set("other",{status:"declined"});assert.equal(done(),true);
 people.set("third",{status:"accepted"});assert.equal(done(),false);
 people.set("third",{status:"ringing",updatedAt:{toMillis:()=>120000}});assert.equal(done(),false);
 people.set("third",{status:"ringing",updatedAt:{toMillis:()=>1000}});assert.equal(done(),true);
});
