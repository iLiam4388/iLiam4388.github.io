import test from 'node:test';import assert from 'node:assert/strict';import {PRO_APP,PRO_MODEL,PRO_FREE_MODEL,proEntitled,selectProModel,subscriptionSnapshot,proPurchaseAccess} from './ai-pro-core.mjs';
const now=1700000000000;const price={id:'price_test',livemode:true,currency:'usd',unit_amount:500,recurring:{interval:'month',interval_count:1,usage_type:'licensed'}};
const sub={livemode:true,metadata:{app:PRO_APP,uid:'uid'},status:'active',items:{data:[{quantity:1,price,current_period_end:now/1000+1000}]},latest_invoice:{status:'paid',currency:'usd',amount_paid:500}};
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
