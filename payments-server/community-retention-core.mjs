// Server-owned retention. Browser hints cannot choose limits or deletion targets.
export const ACTIVE_POSTS=50,LEGACY_POSTS=200,PUBLIC_CHAT_HISTORY=500,DIRECT_CHAT_HISTORY=100,GROUP_CHAT_HISTORY=50;
export function postRetentionState(rank){
 if(!Number.isInteger(rank)||rank<0)throw new RangeError("Invalid post rank");
 return rank<ACTIVE_POSTS?"active":rank<ACTIVE_POSTS+LEGACY_POSTS?"legacy":"deleted";
}
export function chatRetentionLimit(kind){return kind==="group"?GROUP_CHAT_HISTORY:DIRECT_CHAT_HISTORY;}
const FETCH=300;
const media=/⟦iLiam-media:v1:(?:Image|Video):[^⟧]+⟧|\[iLiam (?:Image|Video)\]\(https?:\/\/[^\s)]+\)/g;
const textOnly=text=>String(text||"").replace(media,"").trim();
export async function purgeOlderMessages(db,ref,keep){
 if((await ref.count().get()).data().count<=keep)return 0;
 // Keep the ordered field for snapshot cursors; omit large image/text payloads.
 const ordered=ref.orderBy("createdAt","desc").select("createdAt");
 const boundary=await ordered.offset(keep-1).limit(1).get();
 if(boundary.empty)return 0;
 let cursor=boundary.docs[0],removed=0;
 while(true){
  const page=await ordered.startAfter(cursor).limit(FETCH).get();
  if(page.empty)break;
  cursor=page.docs[page.docs.length-1];
  const writer=db.bulkWriter();
  const results=Promise.allSettled(page.docs.map(d=>writer.delete(d.ref,{lastUpdateTime:d.updateTime})));
  await writer.close();
  if((await results).some(x=>x.status==="rejected"))throw Error("Retention cleanup incomplete");
  removed+=page.size;
 }
 return removed;
}
export async function retainPosts(db,fieldDelete,{full=false,compressText=null,onCompression=()=>{}}={}){
 const chooseText=async (text,data)=>compressText&&data.compressionDisabled!==true&&typeof text==='string'?await compressText(text):text;
 const posts=db.collection("posts");
 if(!full&&(await posts.count().get()).data().count<=ACTIVE_POSTS)return 0;
 let cursor=null,index=full?0:ACTIVE_POSTS,changed=0;
 while(true){
  let q=posts.orderBy("createdAt","desc").limit(FETCH);
  if(cursor)q=q.startAfter(cursor);else if(!full)q=q.offset(ACTIVE_POSTS);
  const page=await q.get();if(page.empty)break;
  cursor=page.docs[page.docs.length-1];
  for(const post of page.docs){
   const state=postRetentionState(index++);
   if(state==="active"){
    const data=post.data(),patch={};
    for(const k of ["imageUrl","videoUrl"])if(Object.prototype.hasOwnProperty.call(data,k))patch[k]=fieldDelete();
    // The scheduled full sweep already has these snapshots; avoid an extra
    // scan. Recheck each eligible record transactionally before writing.
    const compressed=await chooseText(data.text,data);
    if(compressed!==data.text){
     const result=await db.runTransaction(async tx=>{
      const current=await tx.get(post.ref);if(!current.exists)return {changed:false};
      const latest=current.data(),next=await chooseText(latest.text,latest),update={};
      for(const k of ["imageUrl","videoUrl"])if(Object.prototype.hasOwnProperty.call(latest,k))update[k]=fieldDelete();
      if(next!==latest.text)update.text=next;
      if(!Object.keys(update).length)return {changed:false};
      tx.update(post.ref,update);return {changed:true,compressed:next!==latest.text,before:latest.text,after:next};
     });
     if(result.changed)changed++;
     if(result.compressed)onCompression(result.before,result.after);
    }else if(Object.keys(patch).length){await post.ref.update(patch);changed++;}
    continue;
   }
   if(state==="deleted"){await db.recursiveDelete(post.ref);changed++;continue;}
   const marked=await db.runTransaction(async tx=>{
    const current=await tx.get(post.ref);if(!current.exists)return {changed:false};
    const data=current.data(),clean=textOnly(data.text),next=await chooseText(clean,data),allowed=new Set(["uid","username","text","createdAt","legacy","compressionDisabled"]);
    const compressed=next!==clean;
    // Already-archived records only need a text update. Never delete their
    // subcollections again merely because their caption was compressed.
    if(data.legacy===true&&data.text===clean&&Object.keys(data).every(k=>allowed.has(k))){
     if(!compressed)return {changed:false};
     tx.update(post.ref,{text:next});return {changed:true,cleanup:false,compressed,before:clean,after:next};
    }
    tx.set(post.ref,{uid:String(data.uid||""),username:String(data.username||"unknown"),text:next,createdAt:data.createdAt,legacy:true,retentionPending:true,...(data.compressionDisabled===true?{compressionDisabled:true}:{})});
    return {changed:true,cleanup:true,compressed,before:clean,after:next};
   });
   if(!marked.changed)continue;
   if(marked.compressed)onCompression(marked.before,marked.after);
   if(!marked.cleanup){changed++;continue;}
   for(const child of ["votes","comments","images"])await db.recursiveDelete(post.ref.collection(child));
   // A failure keeps retentionPending set so a future sweep can retry.
   await db.runTransaction(async tx=>{const current=await tx.get(post.ref);if(current.exists&&current.data().retentionPending===true)tx.update(post.ref,{retentionPending:fieldDelete()});});
   changed++;
  }
 }
 return changed;
}
const safeId=id=>typeof id==="string"&&/^[A-Za-z0-9_-]{1,150}$/.test(id);
export async function authorizedTarget(db,uid,body){
 if(!safeId(body?.id))return null;
 let ref,key,keep;
 if(body.scope==="posts"){ref=db.collection("posts");key="posts";}
 else if(body.scope==="public"){ref=db.collection("publicChatMessages");key="public";keep=PUBLIC_CHAT_HISTORY;}
 else if(body.scope==="chat"&&safeId(body.chatId)){
  const chat=db.collection("chats").doc(body.chatId),data=(await chat.get()).data();
  if(!Array.isArray(data?.members)||!data.members.includes(uid)||data.deleting===true||!["group","direct"].includes(data.kind))return null;
  ref=chat.collection("messages");key="chat:"+body.chatId;keep=chatRetentionLimit(data.kind);
 }else return null;
 const data=(await ref.doc(body.id).get()).data(),time=data?.createdAt?.toMillis?.();
 if(data?.uid!==uid||!Number.isFinite(time)||Math.abs(Date.now()-time)>300000)return null;
 return {key,ref,keep};
}
export function createRetentionRunner(work,maxTargets=8){
 const running=new Map();
 return async target=>{
  const prior=running.get(target.key);
  if(prior){prior.dirty=true;return prior.promise;}
  if(running.size>=maxTargets)return false;
  const state={dirty:false,promise:null};running.set(target.key,state);
  state.promise=(async()=>{try{for(let i=0;i<3;i++){state.dirty=false;await work(target);if(!state.dirty)break;}return true;}finally{running.delete(target.key);}})();
  return state.promise;
 };
}
