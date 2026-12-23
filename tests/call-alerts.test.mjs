import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const source = readFileSync(new URL("../iliam-call-sw.js", import.meta.url), "utf8");
const scope = "https://iliam4388.github.io/";
const data = {kind:"group",id:"12345678901234567890",type:"video",expires:Date.now()+45000};
function simulate() {
  const events = {}, alerts = [], opened = [];
  const self = {
    addEventListener(type, listener) { events[type] = listener; },
    registration: { scope, showNotification(title, body) { alerts.push({title, ...body}); } },
    clients: { matchAll: async () => [], openWindow: url => opened.push(new URL(url)) }
  };
  runInNewContext(source, {self, URL});
  async function fire(event, props) {
    let done;
    events[event]({...props,waitUntil(p){done=p;}});
    await done;
  }
  return {alerts, opened, push: json=>fire("push",{data:{json:()=>json}}),
    click: action=>fire("notificationclick",{action, notification:{data,close(){}}})};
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
