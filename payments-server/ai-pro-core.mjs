export const PRO_APP='liamgpt-pro-v1';
export const PRO_FREE_MODEL='@cf/openai/gpt-oss-20b';
export const PRO_MODEL='@cf/openai/gpt-oss-120b';
export const PRO_COST=200;
export const LEGACY_PRO_COST=500;
// A public launch never removes sign-in, the global kill switch, or adult attestation.
export function proPurchaseAccess({enabled,publicEnabled,isPilot,adultPurchaser}){
 const needsAdultConfirmation=enabled===true&&publicEnabled===true;
 const checkoutEnabled=enabled===true&&(needsAdultConfirmation||isPilot===true);
 return {checkoutEnabled,needsAdultConfirmation,allowed:checkoutEnabled&&(!needsAdultConfirmation||adultPurchaser===true)};
}
export function validProPrice(p,expected,amount=PRO_COST){
 return !!p&&typeof expected==='string'&&expected.startsWith('price_')&&p.id===expected&&p.livemode===true&&p.currency==='usd'&&p.unit_amount===amount&&p.recurring?.interval==='month'&&p.recurring?.interval_count===1&&p.recurring?.usage_type==='licensed';
}
export function proEntitled(d,now=Date.now()){
 return d?.active===true&&d?.livemode===true&&typeof d.subscriptionId==='string'&&d.subscriptionId.startsWith('sub_')&&Number.isFinite(d.periodEnd)&&d.periodEnd>now;
}
// fullAdminExists must come from the server's admins/{verifiedUid} lookup.
export function liamGptAccess(fullAdminExists, subscription, limits, now=Date.now()){
 const adminPro=fullAdminExists===true, paidPro=proEntitled(subscription,now);
 return {adminPro,pro:adminPro||paidPro,limits:adminPro?{text:limits.adminText??100,image:limits.adminImage??7}:paidPro?{text:limits.proText,image:limits.proImage}:{text:limits.userText,image:limits.userImage}};
}
export function selectProModel(request,entitled){
 return entitled&&request!=='free'?PRO_MODEL:PRO_FREE_MODEL;
}
export function subscriptionSnapshot(s,priceId,now=Date.now(),legacyPriceId){
 const item=s?.items?.data?.[0],invoice=s?.latest_invoice;
 const priceValid=validProPrice(item?.price,priceId)||validProPrice(item?.price,legacyPriceId,LEGACY_PRO_COST);
 const valid=s?.livemode===true&&s.metadata?.app===PRO_APP&&typeof s.metadata?.uid==='string'&&s.items?.data?.length===1&&item?.quantity===1&&priceValid;
 const periodEnd=Number(item?.current_period_end||s?.current_period_end||0)*1000;
 const paid=typeof invoice==='object'&&invoice!==null&&invoice.status==='paid'&&invoice.currency==='usd'&&invoice.amount_paid>=item?.price?.unit_amount;
 return {valid:!!valid,active:!!(valid&&s.status==='active'&&paid&&periodEnd>now),periodEnd:Number.isFinite(periodEnd)?periodEnd:0};
}

// Deployed personal limits apply to every account, including legacy configurations.
export const AI_POLICY_VERSION=3;
export const aiDefaults=Object.freeze({userText:10,userImage:3,globalText:802,globalImage:51,proText:25,proImage:7,adminText:100,adminImage:7});
export function aiLimitsFrom(data){
 const out={...aiDefaults};
 // Shared capacity can be lowered by server configuration, but personal
 // allowances are fixed by the deployed policy and never reset usage counters.
 for(const key of ['globalText','globalImage']){
  const value=data?.[key],def=aiDefaults[key];
  const legacy=(key==='globalText'&&value===500)||(key==='globalImage'&&value===50);
  out[key]=!legacy&&Number.isSafeInteger(value)&&value>=0?Math.min(value,def):def;
 }
 return out;
}
