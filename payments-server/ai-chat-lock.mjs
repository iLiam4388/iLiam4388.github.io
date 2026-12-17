// Use committed personal quotas, not shared capacity or pending image reservations.
export function shouldLockChat({pro,usage,limits,kind}){
 return pro===false
  && (usage?.text||0)>=limits.text
  && (usage?.image||0)+(kind==='image'?1:0)>=limits.image;
}
