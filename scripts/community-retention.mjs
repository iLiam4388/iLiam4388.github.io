// iLiam Firestore retention. Run only on a trusted server / GitHub Actions.
// Never put the Firebase service-account key in browser JavaScript or this repository.
import {initializeApp,cert} from "firebase-admin/app";
import {getFirestore,FieldValue} from "firebase-admin/firestore";
import {trimAiChats,cleanupDeletedChats,imagePrefix,deleteR2Prefix} from "../payments-server/ai-retention.mjs";
import {ACTIVE_POSTS,LEGACY_POSTS,PUBLIC_CHAT_HISTORY,postRetentionState,chatRetentionLimit} from "./community-retention-policy.js";

const raw=process.env.FIREBASE_SERVICE_ACCOUNT;
if(!raw){
 console.error("Community retention failed: FIREBASE_SERVICE_ACCOUNT GitHub Actions secret is missing.");
 process.exit(1);
}
const key=JSON.parse(raw);
initializeApp({credential:cert(key),projectId:key.project_id});
const db=getFirestore();
const FETCH=300;

const legacyMediaPattern=/⟦iLiam-media:v1:(?:Image|Video):[^⟧]+⟧|\[iLiam (?:Image|Video)\]\(https?:\/\/[^\s)]+\)/g;
function textOnly(text){
 return String(text||"").replace(legacyMediaPattern,"").trim();
}


async function purgeOlderMessages(collectionRef,description,keep){
 // Count aggregation avoids reading 500 messages in every inactive chat.
 const count=await collectionRef.count().get();
 if(count.data().count<=keep)return 0;
 const latest=await collectionRef.orderBy("createdAt","desc").limit(keep).get();
 if(latest.size<keep)return 0;
 const cutoff=latest.docs[latest.docs.length-1];
 let cursor=cutoff,removed=0;
 while(true){
  const batch=await collectionRef.orderBy("createdAt","desc").startAfter(cursor).limit(FETCH).get();
  if(batch.empty)break;
  cursor=batch.docs[batch.docs.length-1];
  // Messages have no subcollections; deletions only run with Admin credentials.
  for(const d of batch.docs)await d.ref.delete();
  removed+=batch.size;
 }
 if(removed)console.log(description+": removed "+removed+" oldest messages");
 return removed;
}

async function retainPosts(){
 const count=await db.collection("posts").count().get();
 // Check active posts even if there are fewer than 50 posts.
 let cursor=null,index=0,archived=0,removed=0,obsoleteMediaRemoved=0;
 while(true){
  let query=db.collection("posts").orderBy("createdAt","desc").limit(FETCH);
  if(cursor)query=query.startAfter(cursor);
  const snap=await query.get();
  if(snap.empty)break;
  cursor=snap.docs[snap.docs.length-1];
  for(const post of snap.docs){
   const rank=index++;
   const state=postRetentionState(rank);
   if(state==="active"){
    const data=post.data(),fields={};
    if(Object.prototype.hasOwnProperty.call(data,"imageUrl"))fields.imageUrl=FieldValue.delete();
    if(Object.prototype.hasOwnProperty.call(data,"videoUrl"))fields.videoUrl=FieldValue.delete();
    if(Object.keys(fields).length){await post.ref.update(fields);obsoleteMediaRemoved++;}
    continue;
   }
   if(state==="deleted"){
    // recursiveDelete removes votes, comments and likes as well as the post.
    await db.recursiveDelete(post.ref);
    removed++;
    continue;
   }
   const data=post.data();
   const cleanText=textOnly(data.text);
   // Even posts already marked legacy may still contain obsolete media fields.
   const allowed=new Set(["uid","username","text","createdAt","legacy"]);
   const needsCleanup=data.legacy!==true || data.text!==cleanText ||
     Object.keys(data).some(key=>!allowed.has(key));
   if(!needsCleanup)continue;
   // Delete reactions from archives; replace the post with text-only data.
   await db.recursiveDelete(post.ref.collection("votes"));
   await db.recursiveDelete(post.ref.collection("comments"));
   await post.ref.set({
    uid:String(data.uid||""),
    username:String(data.username||"unknown"),
    text:cleanText,
    createdAt:data.createdAt,
    legacy:true
   });
   archived++;
  }
 }
 console.log("Posts: "+archived+" archived, "+removed+" older than 250 deleted, "+obsoleteMediaRemoved+" active posts stripped of obsolete media fields");
}

async function retainLiamGPT(){
 const configured=['R2_ACCOUNT_ID','R2_ACCESS_KEY_ID','R2_SECRET_ACCESS_KEY','R2_BUCKET'].every(k=>process.env[k]);
 let removeImages=null;
 if(configured){
  const {S3Client,ListObjectsV2Command,DeleteObjectsCommand}=await import('@aws-sdk/client-s3');
  const client=new S3Client({region:'auto',endpoint:'https://'+process.env.R2_ACCOUNT_ID+'.r2.cloudflarestorage.com',credentials:{accessKeyId:process.env.R2_ACCESS_KEY_ID,secretAccessKey:process.env.R2_SECRET_ACCESS_KEY}});
  removeImages=(uid,id)=>deleteR2Prefix(client,process.env.R2_BUCKET,imagePrefix(uid,id),ListObjectsV2Command,DeleteObjectsCommand);
 }
 let accounts=0,cleaned=0,pending=0;
 // listDocuments includes missing parent documents with existing subcollections.
 for(const account of await db.collection('liamGptAccounts').listDocuments()){
  const snap=await trimAiChats(db,account.collection('chats'),()=>FieldValue.serverTimestamp());
  const result=await cleanupDeletedChats(db,snap.docs,removeImages);
  accounts++;cleaned+=result.cleaned;pending+=result.pending;
 }
 console.log('LiamGPT retention: '+accounts+' accounts checked, '+cleaned+' image cleanups completed, '+pending+' pending'+(configured?'':' (R2 secrets not configured; AI service can retry)'));
}

async function main(){
 await retainPosts();
 await purgeOlderMessages(db.collection("publicChatMessages"),"Public Chat",PUBLIC_CHAT_HISTORY);
 for await(const chat of db.collection("chats").stream()){
  const keep=chatRetentionLimit(chat.data().kind);
  await purgeOlderMessages(chat.ref.collection("messages"),"Chat "+chat.id,keep);
 }
 await retainLiamGPT();
 console.log("Community retention finished");
}
main().catch(e=>{console.error("Community retention failed",e);process.exitCode=1;});
