import test from 'node:test';import assert from 'node:assert/strict';import {PRO_APP,PRO_MODEL,PRO_FREE_MODEL,proEntitled,selectProModel,subscriptionSnapshot,validProPrice,proPurchaseAccess,liamGptAccess,AI_POLICY_VERSION,aiDefaults,aiLimitsFrom} from './ai-pro-core.mjs';
const now=1700000000000;const price={id:'price_test',livemode:true,currency:'usd',unit_amount:200,recurring:{interval:'month',interval_count:1,usage_type:'licensed'}};
const sub={livemode:true,metadata:{app:PRO_APP,uid:'uid'},status:'active',items:{data:[{quantity:1,price,current_period_end:now/1000+1000}]},latest_invoice:{status:'paid',currency:'usd',amount_paid:200}};
test('Pro is server-verified and expires',()=>{assert.equal(proEntitled({active:true,livemode:true,subscriptionId:'sub_x',periodEnd:now+1},now),true);assert.equal(proEntitled({active:true,livemode:false,subscriptionId:'sub_x',periodEnd:now+1},now),false);assert.equal(proEntitled({active:true,livemode:true,subscriptionId:'sub_x',periodEnd:now},now),false);});
test('default Pro and explicit free selection',()=>{assert.equal(selectProModel(undefined,true),PRO_MODEL);assert.equal(selectProModel('free',true),PRO_FREE_MODEL);assert.equal(selectProModel('pro',false),PRO_FREE_MODEL);});
test('only correct paid active subscription qualifies',()=>{assert.equal(subscriptionSnapshot(sub,'price_test',now).active,true);assert.equal(subscriptionSnapshot({...sub,status:'past_due'},'price_test',now).active,false);assert.equal(subscriptionSnapshot({...sub,latest_invoice:{status:'open'}},'price_test',now).active,false);assert.equal(subscriptionSnapshot(sub,'price_wrong',now).active,false);});

test('public Pro requires adult confirmation and does not grant access when disabled',()=>{
 assert.deepEqual(proPurchaseAccess({enabled:true,publicEnabled:true}),{checkoutEnabled:true,needsAdultConfirmation:true,allowed:false});
 assert.equal(proPurchaseAccess({enabled:true,publicEnabled:true,adultPurchaser:true}).allowed,true);
 assert.equal(proPurchaseAccess({enabled:true,publicEnabled:true,adultPurchaser:'true'}).allowed,false);
 assert.equal(proPurchaseAccess({enabled:true,publicEnabled:true,isPilot:true}).allowed,false);
 assert.equal(proPurchaseAccess({enabled:false,publicEnabled:true,isPilot:true,adultPurchaser:true}).allowed,false);
});
test('pilot restriction remains the default and can be restored without touching Coins',()=>{
 assert.equal(proPurchaseAccess({enabled:true,isPilot:true}).allowed,true);
 assert.equal(proPurchaseAccess({enabled:true,isPilot:false,adultPurchaser:true}).checkoutEnabled,false);
});

test('Full Admin gets complimentary Pro without a subscription, and may still select Standard',()=>{
 const access=liamGptAccess(true,undefined,{userText:10,userImage:3,proText:25,proImage:7},now);
 assert.deepEqual(access,{adminPro:true,pro:true,limits:{text:100,image:7}});
 assert.equal(selectProModel('pro',access.pro),PRO_MODEL);
 assert.equal(selectProModel('free',access.pro),PRO_FREE_MODEL);
});
test('Mini Admin and client-like flags do not grant Pro; existing paid Pro remains unchanged',()=>{
 const cfg=aiLimitsFrom();
 for(const flag of [false,undefined,{miniAdmin:true},{adminPro:true},'true']) {
  const noAccess=liamGptAccess(flag,undefined,cfg,now);
  assert.deepEqual(noAccess,{adminPro:false,pro:false,limits:{text:10,image:3}});
  assert.equal(selectProModel('pro',noAccess.pro),PRO_FREE_MODEL);
 }
 const paid={active:true,livemode:true,subscriptionId:'sub_x',periodEnd:now+1};
 assert.deepEqual(liamGptAccess(false,paid,cfg,now),{adminPro:false,pro:true,limits:{text:25,image:7}});
 assert.equal(liamGptAccess(false,paid,cfg,now+1).pro,false);
});

test('all deployed personal limits are exact, including stale and unversioned configurations',()=>{
 assert.equal(AI_POLICY_VERSION,3);
 for(const data of [undefined,{}, {policyVersion:1,userText:10,userImage:7}, {policyVersion:2,userText:100,userImage:10}, {policyVersion:3,userText:1000,userImage:99,proText:0,adminImage:50}, {userText:0,userImage:3}]){
  const cfg=aiLimitsFrom(data);
  assert.deepEqual(cfg,{...aiDefaults});
  const free=liamGptAccess(false,null,cfg,now);
  assert.deepEqual(free,{adminPro:false,pro:false,limits:{text:10,image:3}});
  const paid={active:true,livemode:true,subscriptionId:'sub_x',periodEnd:now+1};
  assert.deepEqual(liamGptAccess(false,paid,cfg,now),{adminPro:false,pro:true,limits:{text:25,image:7}});
  assert.deepEqual(liamGptAccess(true,paid,cfg,now),{adminPro:true,pro:true,limits:{text:100,image:7}});
  assert.deepEqual(liamGptAccess(false,paid,cfg,now+1),free);
 }
});
test('shared caps remain separately configurable and capped',()=>{
 assert.deepEqual(aiLimitsFrom({globalText:400,globalImage:20}),{...aiDefaults,globalText:400,globalImage:20});
 assert.deepEqual(aiLimitsFrom({globalText:9999,globalImage:9999}),{...aiDefaults});
 assert.deepEqual(aiLimitsFrom({globalText:500,globalImage:50}),{...aiDefaults});
 assert.deepEqual(aiLimitsFrom({globalText:-1,globalImage:'10'}),{...aiDefaults});
});

test('new checkout requires the $2 live monthly price; legacy $5 is only valid for its own paid subscription',()=>{
 const oldPrice={...price,id:'price_legacy',unit_amount:500};
 const oldSub={...sub,items:{data:[{...sub.items.data[0],price:oldPrice}]},latest_invoice:{...sub.latest_invoice,amount_paid:500}};
 assert.equal(validProPrice(price,'price_test'),true);
 assert.equal(validProPrice(oldPrice,'price_legacy'),false);
 assert.equal(validProPrice({...price,livemode:false},'price_test'),false);
 assert.equal(validProPrice({...price,unit_amount:100},'price_test'),false);
 assert.equal(subscriptionSnapshot(oldSub,'price_test',now,'price_legacy').active,true);
 assert.equal(subscriptionSnapshot(oldSub,'price_test',now).active,false);
 assert.equal(subscriptionSnapshot({...oldSub,latest_invoice:{...oldSub.latest_invoice,amount_paid:200}},'price_test',now,'price_legacy').active,false);
 assert.equal(subscriptionSnapshot({...sub,latest_invoice:{...sub.latest_invoice,amount_paid:199}},'price_test',now,'price_legacy').active,false);
 assert.equal(subscriptionSnapshot(sub,'price_test',now,'price_legacy').active,true);
});
