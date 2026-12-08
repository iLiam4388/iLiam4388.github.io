export const PRO_APP='liamgpt-pro-v1';
export const PRO_FREE_MODEL='@cf/openai/gpt-oss-20b';
export const PRO_MODEL='@cf/openai/gpt-oss-120b';
export const PRO_COST=500;
export function validProPrice(p,expected){
 return !!p&&p.id===expected&&p.livemode===true&&p.currency==='usd'&&p.unit_amount===PRO_COST&&p.recurring?.interval==='month'&&p.recurring?.interval_count===1&&p.recurring?.usage_type==='licensed';
}
export function proEntitled(d,now=Date.now()){
 return d?.active===true&&d?.livemode===true&&typeof d.subscriptionId==='string'&&d.subscriptionId.startsWith('sub_')&&Number.isFinite(d.periodEnd)&&d.periodEnd>now;
}
export function selectProModel(request,entitled){
 return entitled&&request!=='free'?PRO_MODEL:PRO_FREE_MODEL;
}
export function subscriptionSnapshot(s,priceId,now=Date.now()){
 const item=s?.items?.data?.[0],invoice=s?.latest_invoice;
 const valid=s?.livemode===true&&s.metadata?.app===PRO_APP&&typeof s.metadata?.uid==='string'&&s.items?.data?.length===1&&item?.quantity===1&&validProPrice(item.price,priceId);
 const periodEnd=Number(item?.current_period_end||s?.current_period_end||0)*1000;
 const paid=typeof invoice==='object'&&invoice!==null&&invoice.status==='paid'&&invoice.currency==='usd'&&invoice.amount_paid>=PRO_COST;
 return {valid:!!valid,active:!!(valid&&s.status==='active'&&paid&&periodEnd>now),periodEnd:Number.isFinite(periodEnd)?periodEnd:0};
}

// Only the verified admins/{uid} document grants complimentary Pro access.
// Mini Admin has no special AI privileges; paid subscriptions work normally.
export function aiAccountAccess(limits,admin,subscription,now=Date.now()){
 const pro=proEntitled(subscription,now),isAdmin=admin===true;
 return {admin:isAdmin,pro,proAccess:isAdmin||pro,text:isAdmin?100:pro?limits.proText:Math.min(10,limits.userText),image:isAdmin?7:pro?limits.proImage:limits.userImage};
}
