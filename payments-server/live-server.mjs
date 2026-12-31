import express from 'express';
import Stripe from 'stripe';
import {initializeApp,cert} from 'firebase-admin/app';
import {readFileSync} from 'node:fs';
import {getAuth} from 'firebase-admin/auth';
import {getFirestore,FieldValue} from 'firebase-admin/firestore';
import {packFor} from './payment-core.mjs';
import {CHESTS,chestReward,chestEligible} from './chest-core.mjs';
import {APP,liveOrder,liveSession,reconcile} from './live-core.mjs';
import {PRO_APP,validProPrice,subscriptionSnapshot,proEntitled,proPurchaseAccess} from './ai-pro-core.mjs';

const key=process.env.STRIPE_API_KEY, signing=process.env.STRIPE_WEBHOOK_SECRET;
const enabled=process.env.LIVE_CHECKOUT_ENABLED==='true';
const pilot=new Set((process.env.LIVE_PILOT_UIDS||'').split(',').map(x=>x.trim()).filter(Boolean));
if(!/^rk_live_/.test(key||'')||!signing?.startsWith('whsec_')||!pilot.size)throw Error('Live restricted key, live webhook signing secret and pilot UIDs are required');
const projectId=process.env.FIREBASE_PROJECT_ID;
if(projectId!=='iliam-4d0c9')throw Error('Explicit iLiam Firebase project required');
const account=JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim()||readFileSync(process.env.GOOGLE_APPLICATION_CREDENTIALS||'/etc/secrets/firebase-service-account.json','utf8'));
if(account.type!=='service_account'||account.project_id!==projectId||!account.client_email||!account.private_key)throw Error('Invalid Firebase service account');
const firebase=initializeApp({credential:cert(account),projectId});
const db=getFirestore(firebase),auth=getAuth(firebase),stripe=new Stripe(key,{apiVersion:'2026-09-30.endive'}),app=express();
const ORIGIN='https://iliam4388.github.io';
const wallet=uid=>db.collection('liamWallets').doc(uid);
const ledger=pi=>db.collection('liamLivePayments').doc(pi);
async function applyOrder(order,forceDispute=false){
 const record=ledger(order.pi),w=wallet(order.uid);
 await db.runTransaction(async tx=>{
  const [r,ws]=await Promise.all([tx.get(record),tx.get(w)]);
  if(!ws.exists)throw Error('Existing real wallet required');
  const old=r.data()||{},result=reconcile(order,old,ws.data().balance,forceDispute);
  tx.set(record,{uid:order.uid,pack:order.id,coins:order.coins,cents:order.cents,credited:result.credited,refunded:result.refunded,disputed:result.disputed,updatedAt:FieldValue.serverTimestamp()},{merge:true});
  if(ws.data().balance!==result.balance)tx.update(w,{balance:result.balance});
 });
}
async function getOrder(pi){
 return liveOrder(await stripe.paymentIntents.retrieve(pi,{expand:['latest_charge']}));
}
app.post('/webhook',express.raw({type:'application/json',limit:'256kb'}),async(req,res)=>{
 let event;try{event=stripe.webhooks.constructEvent(req.body,req.headers['stripe-signature'],signing)}catch{return res.status(400).send('Invalid signature')}
 if(event.livemode!==true)return res.status(400).send('Live events only');
 try{
  const o=event.data.object;
  if(await proWebhook(event))return res.json({received:true});
  if(['checkout.session.completed','checkout.session.async_payment_succeeded'].includes(event.type)){
   const s=await stripe.checkout.sessions.retrieve(o.id);
   const expected=liveSession(s);
   if(expected){
    const order=await getOrder(expected.pi);
    if(!order||order.uid!==expected.uid||order.id!==expected.id)throw Error('Payment mismatch');
    await applyOrder(order);
   }else if(s.metadata?.app===APP&&s.payment_status==='paid')throw Error('Paid session validation failed');
  }else if(event.type==='charge.refunded'||event.type.startsWith('charge.dispute.')){
   const pi=typeof o.payment_intent==='string'?o.payment_intent:null;
   if(pi){
    const payment=await stripe.paymentIntents.retrieve(pi,{expand:['latest_charge']});
    if(payment.metadata?.app===APP){
     const order=liveOrder(payment);
     if(!order)throw Error('Refund/dispute payment validation failed');
     if(event.type==='charge.refunded'&&Number.isSafeInteger(o.amount_refunded))order.refund=Math.max(order.refund,o.amount_refunded);
     await applyOrder(order,event.type.startsWith('charge.dispute.'));
    }
   }else if(event.type.startsWith('charge.dispute.'))throw Error('Dispute missing payment intent');
  }
  return res.json({received:true});
 }catch{console.error('Live webhook requires retry or investigation',event.id);return res.status(500).send('Retry fulfillment')}
});
app.use((req,res,next)=>{
 const origin=req.headers.origin;
 if(origin&&origin!==ORIGIN)return res.status(403).json({error:'Origin not allowed'});
 res.set('Access-Control-Allow-Origin',ORIGIN);res.set('Vary','Origin');res.set('Access-Control-Allow-Headers','Authorization, Content-Type');res.set('Access-Control-Allow-Methods','GET, POST, OPTIONS');res.set('Cache-Control','no-store');
 if(req.method==='OPTIONS')return res.sendStatus(204);next();
});
app.use(express.json({limit:'8kb'}));
app.get('/health',(_req,res)=>res.json({mode:'live',checkoutEnabled:enabled,liamGptProPublic:proEnabled()&&proPublic}));
async function authorize(req,res,next){
 try{
  const token=(req.headers.authorization||'').match(/^Bearer (.+)$/)?.[1];
  if(!token)return res.status(401).json({error:'Sign in first'});
  const decoded=await auth.verifyIdToken(token,true);
  if(!pilot.has(decoded.uid))return res.status(403).json({error:'Live pilot is restricted'});
  req.uid=decoded.uid;next();
 }catch{return res.status(401).json({error:'Sign-in verification unavailable'})}
}
// Free chests are available to authenticated profiles, independently of paid pilot access.
app.post('/rewards/chest',async(req,res)=>{
 const kind=req.body?.kind;if(typeof kind!=='string'||!Object.hasOwn(CHESTS,kind))return res.status(400).json({error:'Invalid chest'});
 let uid;try{const token=(req.headers.authorization||'').match(/^Bearer (.+)$/)?.[1];if(!token)return res.status(401).json({error:'Sign in first'});uid=(await auth.verifyIdToken(token,true)).uid;}catch{return res.status(401).json({error:'Sign in again'});}
 const now=Date.now(),amount=chestReward(kind),state=db.collection('liamRewardChests').doc(uid),w=wallet(uid),profile=db.collection('profiles').doc(uid);
 try{const result=await db.runTransaction(async tx=>{
 const [ss,ws,ps]=await Promise.all([tx.get(state),tx.get(w),tx.get(profile)]);
 if(!ws.exists||!ps.exists||!Number.isSafeInteger(ws.data().balance))return {status:409,error:'Initialize your iLiam account first'};
 const old=ss.data()||{},legacy=kind==='daily'?(ws.data().lastDaily?.toMillis?.()||0):0;
 const last=Math.max(Number.isSafeInteger(old[kind+'At'])?old[kind+'At']:0,legacy);
 if(!chestEligible(now,last,kind))return {status:409,error:'Chest is not ready',nextAt:last+CHESTS[kind].ms};
 const balance=ws.data().balance+amount;if(!Number.isSafeInteger(balance))throw Error('Invalid balance');
 tx.update(w,{balance});tx.set(state,{[kind+'At']:now,[kind+'Amount']:amount},{merge:true});return {status:200,amount,balance,nextAt:now+CHESTS[kind].ms};
 });const {status,...data}=result;res.status(status).json(data);}catch{return res.status(503).json({error:'Chest temporarily unavailable. Try again.'});}
});
app.get('/wallet',authorize,async(req,res)=>{
 try{const s=await wallet(req.uid).get();if(!s.exists)return res.status(409).json({error:'Open the regular store to initialize your wallet first'});
 res.json({balance:s.data().balance,sandbox:false,checkoutEnabled:enabled})}catch{return res.status(503).json({error:'Wallet unavailable'})}
});
app.post('/checkout',authorize,async(req,res)=>{
 if(!enabled)return res.status(503).json({error:'Live purchases are disabled'});
 const id=req.body?.pack,p=packFor(id),attempt=req.body?.attempt;
 if(!p||typeof attempt!=='string'||!/^[a-zA-Z0-9-]{16,64}$/.test(attempt)||(req.body?.embedded!==true&&req.body?.embedded!==false))return res.status(400).json({error:'Invalid checkout request'});
 try{
  const [w,profile]=await Promise.all([wallet(req.uid).get(),db.collection('profiles').doc(req.uid).get()]);
  if(!w.exists||!profile.exists||!Number.isSafeInteger(w.data().balance))return res.status(409).json({error:'Initialize your regular wallet and profile first'});
  const metadata={app:APP,uid:req.uid,pack:id};
  const embedded=req.body.embedded===true;
  const returnUrl=ORIGIN+'/liam-coins.html?mode=live';
  const s=await stripe.checkout.sessions.create({
   mode:'payment',managed_payments:{enabled:false},adaptive_pricing:{enabled:false},allowed_payment_method_types:['card'],
   line_items:[{price_data:{currency:'usd',unit_amount:p.cents,product_data:{name:p.coins+' iLiam Coins'}},quantity:1}],
   metadata,payment_intent_data:{metadata},client_reference_id:req.uid,
   ...(embedded?{ui_mode:'embedded_page',redirect_on_completion:'never'}:{success_url:returnUrl+'&coins=success&session_id={CHECKOUT_SESSION_ID}',cancel_url:returnUrl+'&coins=cancel'})
  },{idempotencyKey:'iliam-live:'+req.uid+':'+id+':'+(embedded?'embedded':'hosted')+':'+attempt});
  if(s.livemode!==true||(embedded?!s.client_secret:!s.url)||!s.id.startsWith('cs_live_'))throw Error('Live session mismatch');
  res.json(embedded?{clientSecret:s.client_secret,sessionId:s.id}:{url:s.url,sessionId:s.id});
 }catch(e){
  console.error('Live checkout failed',typeof e?.code==='string'?e.code:'unknown');
  res.status(503).json({error:'Live checkout unavailable'});
 }
});
app.post('/checkout-status',authorize,async(req,res)=>{
 const id=req.body?.sessionId;
 if(typeof id!=='string'||!/^cs_live_[A-Za-z0-9_]{1,200}$/.test(id))return res.status(400).json({error:'Invalid live session'});
 try{
  const s=await stripe.checkout.sessions.retrieve(id);
  if(s.livemode!==true||s.metadata?.app!==APP||s.metadata?.uid!==req.uid||s.client_reference_id!==req.uid)return res.status(404).json({error:'Session not found'});
  const order=liveSession(s);let record=order?(await ledger(order.pi).get()).data():null;
  // A confirmed paid session can be fulfilled on demand when the webhook is delayed.
  // The same transactional ledger reconciles both paths, so retries do not double-credit.
  if(order&&!record){
   const verifiedOrder=await getOrder(order.pi);
   if(!verifiedOrder||verifiedOrder.uid!==req.uid||verifiedOrder.id!==order.id||verifiedOrder.pi!==order.pi)throw Error('Payment mismatch');
   await applyOrder(verifiedOrder);
   record=(await ledger(order.pi).get()).data();
  }
  res.json({sessionStatus:s.status,paid:!!order,verified:!!record&&record.uid===req.uid&&record.pack===order.id,credited:record?.uid===req.uid?record.credited:0});
 }catch{return res.status(503).json({error:'Session status unavailable'})}
});
// Separate recurring subscription billing; never credits the coin wallet.
const proPublic=process.env.LIAMGPT_PRO_PUBLIC_CHECKOUT_ENABLED==='true';
const proPrice=process.env.LIAMGPT_PRO_PRICE_ID||'';
const legacyProPrice=process.env.LIAMGPT_PRO_LEGACY_PRICE_ID||'';
const proPortal=process.env.LIAMGPT_PRO_PORTAL_CONFIGURATION_ID||'';
const proEnabled=()=>enabled&&process.env.LIAMGPT_PRO_CHECKOUT_ENABLED==='true'&&/^price_[A-Za-z0-9]+$/.test(proPrice)&&/^bpc_[A-Za-z0-9]+$/.test(proPortal);
const proRef=uid=>db.collection('liamGptProSubscriptions').doc(uid);
const validProUid=uid=>typeof uid==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(uid);
const proReturn=ORIGIN+'/liamgpt.html';
async function reconcilePro(subId,expectedUid){
 if(typeof subId!=='string'||!subId.startsWith('sub_'))return null;
 const sub=await stripe.subscriptions.retrieve(subId,{expand:['latest_invoice','items.data.price']});
 const uid=sub.metadata?.uid;if(sub.metadata?.app!==PRO_APP||!validProUid(uid)||(expectedUid&&uid!==expectedUid))return null;
 const state=subscriptionSnapshot(sub,proPrice,Date.now(),legacyProPrice);
 if(!state.valid)throw Error('LiamGPT Pro price or identity mismatch');
 const customer=typeof sub.customer==='string'?sub.customer:sub.customer?.id;
 if(typeof customer!=='string'||!customer.startsWith('cus_'))throw Error('Pro customer missing');
 await db.runTransaction(async tx=>{
  const ref=proRef(uid),snap=await tx.get(ref),old=snap.data()||{};
  if(old.customerId&&old.customerId!==customer)throw Error('Pro customer mismatch');
  if(old.subscriptionId&&old.subscriptionId!==sub.id&&old.active===true&&old.periodEnd>Date.now())return;
  const blocked=old.blockedSubscription===sub.id;
  tx.set(ref,{customerId:customer,subscriptionId:sub.id,livemode:true,active:state.active&&!blocked,periodEnd:state.periodEnd,status:sub.status,cancelAtPeriodEnd:sub.cancel_at_period_end===true,updatedAt:FieldValue.serverTimestamp(),pendingSession:null},{merge:true});
 });
 return (await proRef(uid).get()).data();
}
async function proSession(s,expectedUid){
 if(s.livemode!==true||s.mode!=='subscription'||s.metadata?.app!==PRO_APP||s.metadata?.uid!==s.client_reference_id||!validProUid(s.metadata?.uid)||(expectedUid&&s.metadata.uid!==expectedUid))return null;
 if(s.status!=='complete'||s.payment_status!=='paid')return null;
 const sub=typeof s.subscription==='string'?s.subscription:s.subscription?.id;
 return reconcilePro(sub,s.metadata.uid);
}
async function proWebhook(event){
 const o=event.data.object;
 if(['checkout.session.completed','checkout.session.async_payment_succeeded'].includes(event.type)&&o.metadata?.app===PRO_APP){
  await proSession(await stripe.checkout.sessions.retrieve(o.id));return true;
 }
 if(event.type.startsWith('customer.subscription.')&&o.metadata?.app===PRO_APP){await reconcilePro(o.id);return true;}
 if(['invoice.paid','invoice.payment_failed','invoice.voided','invoice.marked_uncollectible'].includes(event.type)){
  const sub=o.parent?.subscription_details?.subscription||o.subscription;
  if(typeof sub==='string'){const s=await stripe.subscriptions.retrieve(sub);if(s.metadata?.app===PRO_APP){await reconcilePro(sub);return true;}}
 }
 // Refunds/disputes involving a Pro invoice must be reviewed before granting that subscription again.
 if(event.type==='charge.refunded'||event.type.startsWith('charge.dispute.')){
  const charge=event.type==='charge.refunded'?o:typeof o.charge==='string'?await stripe.charges.retrieve(o.charge):null;
  const customer=typeof charge?.customer==='string'?charge.customer:null;
  if(customer){const matches=await db.collection('liamGptProSubscriptions').where('customerId','==',customer).limit(2).get();if(matches.size===1){
   const record=matches.docs[0],d=record.data();if(d.subscriptionId){
    await record.ref.set({active:false,blockedSubscription:d.subscriptionId,status:'payment_review',updatedAt:FieldValue.serverTimestamp()},{merge:true});return true;
   }
  }}
 }
 return false;
}
async function proAuthorize(req,res,next){
 try{const token=(req.headers.authorization||'').match(/^Bearer (.+)$/)?.[1];if(!token)return res.status(401).json({error:'Sign in first'});
 const d=await auth.verifyIdToken(token,true);if(!validProUid(d.uid)||!(await db.collection('profiles').doc(d.uid).get()).exists)return res.status(403).json({error:'iLiam profile required'});req.uid=d.uid;next();}
 catch{return res.status(401).json({error:'Sign in again'});}
}
const proSummary=d=>({active:proEntitled(d),status:d?.status||'free',periodEnd:d?.periodEnd||0,cancelAtPeriodEnd:d?.cancelAtPeriodEnd===true,canManage:!!d?.customerId&&!!d?.subscriptionId&&!['canceled','incomplete_expired'].includes(d?.status)});
app.get('/pro/status',proAuthorize,async(req,res)=>{
 try{const d=(await proRef(req.uid).get()).data();const {checkoutEnabled,needsAdultConfirmation}=proPurchaseAccess({enabled:proEnabled(),publicEnabled:proPublic,isPilot:pilot.has(req.uid)});res.json({...proSummary(d),checkoutEnabled,needsAdultConfirmation});}
 catch{return res.status(503).json({error:'Subscription status unavailable'});}
});
app.post('/pro/checkout',proAuthorize,async(req,res)=>{
 if(!proEnabled())return res.status(503).json({error:'LiamGPT Pro checkout is not available yet.'});
 const access=proPurchaseAccess({enabled:proEnabled(),publicEnabled:proPublic,isPilot:pilot.has(req.uid),adultPurchaser:req.body?.adultPurchaser});
 if(!access.allowed)return res.status(403).json({error:access.needsAdultConfirmation?'Confirm you are 18 or older and authorized to pay.':'Pro purchases are currently limited to approved adult pilot accounts.'});
 const ref=proRef(req.uid);
 try{
  const p=await stripe.prices.retrieve(proPrice);if(!validProPrice(p,proPrice)||!p.active)throw Error('Invalid Pro price');
  // Stable Stripe customer per UID; no duplicate subscription for an active or recoverable account.
  let d=(await ref.get()).data()||{};
  if(!d.customerId){const c=await stripe.customers.create({metadata:{app:PRO_APP,uid:req.uid}},{idempotencyKey:'liamgpt-pro-customer:'+req.uid});await ref.set({customerId:c.id},{merge:true});d=(await ref.get()).data();}
  const subscriptions=await stripe.subscriptions.list({customer:d.customerId,status:'all',limit:100});
  if(subscriptions.data.some(s=>s.metadata?.app===PRO_APP&&!['canceled','incomplete_expired'].includes(s.status)))return res.status(409).json({error:'A Pro subscription already exists. Use Manage subscription.'});
  const lease=await db.runTransaction(async tx=>{
   const s=await tx.get(ref),v=s.data()||{};
   if(proEntitled(v))return {denied:true};
   if(v.pendingSession)return {session:v.pendingSession};
   if(v.checkoutLeaseUntil>Date.now())return {denied:true};
   const nonce=Date.now().toString(36);tx.set(ref,{checkoutLeaseUntil:Date.now()+90000,checkoutNonce:nonce},{merge:true});return {nonce};
  });
  if(lease.denied)return res.status(409).json({error:'A subscription or checkout is already in progress.'});
  if(lease.session){
   const previous=await stripe.checkout.sessions.retrieve(lease.session,{expand:['line_items.data.price']});
   if(previous.status==='open'){
    if(previous.metadata?.app!==PRO_APP||previous.metadata?.uid!==req.uid||previous.client_reference_id!==req.uid)throw Error('Checkout ownership mismatch');
    const items=previous.line_items?.data;
    if(previous.url&&items?.length===1&&items[0].quantity===1&&validProPrice(items[0].price,proPrice))return res.json({url:previous.url});
    // Do not reopen an unpaid checkout using the former $5 recurring price.
    await stripe.checkout.sessions.expire(previous.id);
   }
   if(previous.status==='complete'){await proSession(previous,req.uid);return res.status(409).json({error:'Checkout already completed. Refresh LiamGPT.'});}
   await ref.set({pendingSession:null,checkoutLeaseUntil:0},{merge:true});return res.status(409).json({error:'Previous checkout expired. Try again.'});
  }
  const metadata={app:PRO_APP,uid:req.uid};
  const s=await stripe.checkout.sessions.create({mode:'subscription',customer:d.customerId,client_reference_id:req.uid,metadata,subscription_data:{metadata,billing_mode:{type:'flexible'}},line_items:[{price:proPrice,quantity:1}],payment_method_types:['card'],success_url:proReturn+'?pro=success&session_id={CHECKOUT_SESSION_ID}',cancel_url:proReturn+'?pro=cancel'}, {idempotencyKey:'liamgpt-pro-checkout:'+req.uid+':'+lease.nonce});
  if(s.livemode!==true||!s.url)throw Error('Invalid subscription checkout');
  await ref.set({pendingSession:s.id,checkoutLeaseUntil:0},{merge:true});res.json({url:s.url});
 }catch(e){console.error('LiamGPT Pro checkout unavailable',e?.code||e?.name);res.status(503).json({error:'Pro checkout unavailable. Please try again later.'});}
});
app.post('/pro/verify',proAuthorize,async(req,res)=>{
 const id=req.body?.sessionId;if(typeof id!=='string'||!/^cs_live_[A-Za-z0-9_]{1,200}$/.test(id))return res.status(400).json({error:'Invalid checkout session'});
 try{const s=await stripe.checkout.sessions.retrieve(id),d=await proSession(s,req.uid);if(!d)return res.status(409).json({error:'Payment not verified yet.'});res.json(proSummary(d));}
 catch{return res.status(503).json({error:'Could not verify subscription.'});}
});
app.post('/pro/portal',proAuthorize,async(req,res)=>{
 try{const d=(await proRef(req.uid).get()).data();if(!d?.customerId||!proPortal)return res.status(409).json({error:'No subscription to manage.'});
 const s=await stripe.billingPortal.sessions.create({customer:d.customerId,configuration:proPortal,return_url:proReturn});res.json({url:s.url});}
 catch{return res.status(503).json({error:'Subscription management is unavailable.'});}
});

app.listen(Number(process.env.PORT)||8080,'0.0.0.0',()=>console.log('iLiam live backend ready; new checkout '+(enabled?'pilot enabled':'disabled')));
