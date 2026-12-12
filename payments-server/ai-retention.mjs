// Shared by the authenticated AI service and scheduled Community retention.
export const AI_CHAT_LIMIT=20;
export const IMAGE_CLEANUP_GRACE_MS=120000;
export function rankedChats(docs){
 return docs.filter(s=>!s.data().deleted).sort((a,b)=>
  (b.data().updatedAt?.toMillis?.()||0)-(a.data().updatedAt?.toMillis?.()||0)||a.id.localeCompare(b.id));
}
export function excessChats(docs){return rankedChats(docs).slice(AI_CHAT_LIMIT);}
export function imagePrefix(uid,id){return 'liamgpt/'+encodeURIComponent(uid)+'/'+id+'/';}
export function deletionMarker(now){return {deleted:true,count:0,updatedAt:now,cleanupPending:true};}
export async function trimAiChats(db,collection,stamp,initial){
 let snap=initial||await collection.get();
 // Only transact on overflow; re-read the ranking within the transaction so
 // a concurrent update cannot silently delete a recently used conversation.
 while(excessChats(snap.docs).length){
  const removed=await db.runTransaction(async tx=>{
   const current=await tx.get(collection),old=excessChats(current.docs).slice(0,100);
   for(const chat of old)tx.set(chat.ref,deletionMarker(stamp()));
   return old.length;
  });
  snap=await collection.get();
  if(!removed&&!excessChats(snap.docs).length)break;
 }
 return snap;
}
export async function cleanupDeletedChats(db,docs,removeImages){
 let cleaned=0,pending=0;
 for(const s of docs){
  const data=s.data();
  if(!data.deleted||data.cleanupPending!==true)continue;
  try{
   await db.recursiveDelete(s.ref.collection('turns'));
   // A recently completed generation may still be writing its R2 image.
   const deletedAt=data.updatedAt?.toMillis?.()||0;
   if(!removeImages||!deletedAt||Date.now()-deletedAt<IMAGE_CLEANUP_GRACE_MS){pending++;continue;}
   await removeImages(s.ref.parent.parent.id,s.id);
   await s.ref.update({cleanupPending:false});
   cleaned++;
  }catch(e){pending++;console.warn('LiamGPT retention cleanup will retry:',e?.name||'Error');}
 }
 return {cleaned,pending};
}
export async function deleteR2Prefix(client,bucket,prefix,ListObjectsV2Command,DeleteObjectsCommand){
 // Always list the first remaining page; do not skip keys while deleting pages.
 for(;;){
  const page=await client.send(new ListObjectsV2Command({Bucket:bucket,Prefix:prefix}));
  const keys=(page.Contents||[]).map(x=>({Key:x.Key})).filter(x=>typeof x.Key==='string'&&x.Key.startsWith(prefix));
  if(!keys.length){if(page.IsTruncated)throw Error('Unexpected empty R2 listing');return;}
  const result=await client.send(new DeleteObjectsCommand({Bucket:bucket,Delete:{Objects:keys,Quiet:true}}));
  if(result.Errors?.length)throw Error('R2 image deletion failed');
 }
}
