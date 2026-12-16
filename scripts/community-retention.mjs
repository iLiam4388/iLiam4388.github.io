// iLiam Firestore retention. Run only on a trusted server / GitHub Actions.
// Never put the Firebase service-account key in browser JavaScript or this repository.
import {initializeApp,cert} from "firebase-admin/app";
import {getFirestore,FieldValue} from "firebase-admin/firestore";
import {getStorage} from "firebase-admin/storage";
import {firebaseImages} from "../payments-server/ai-firebase-images.mjs";
import {trimAiChats,cleanupDeletedChats,imagePrefix,deleteR2Prefix} from "../payments-server/ai-retention.mjs";
import {PUBLIC_CHAT_HISTORY,chatRetentionLimit,purgeOlderMessages,retainPosts} from "../payments-server/community-retention-core.mjs";

const raw=process.env.FIREBASE_SERVICE_ACCOUNT;
if(!raw){
 console.error("Community retention failed: FIREBASE_SERVICE_ACCOUNT GitHub Actions secret is missing.");
 process.exit(1);
}
const key=JSON.parse(raw);
initializeApp({credential:cert(key),projectId:key.project_id});
const db=getFirestore();
async function retainLiamGPT(){
 const configured=['R2_ACCOUNT_ID','R2_ACCESS_KEY_ID','R2_SECRET_ACCESS_KEY','R2_BUCKET'].every(k=>process.env[k]);
 let removeImages=null;
 if(configured){
  const {S3Client,ListObjectsV2Command,DeleteObjectsCommand}=await import('@aws-sdk/client-s3');
  const client=new S3Client({region:'auto',endpoint:'https://'+process.env.R2_ACCOUNT_ID+'.r2.cloudflarestorage.com',credentials:{accessKeyId:process.env.R2_ACCESS_KEY_ID,secretAccessKey:process.env.R2_SECRET_ACCESS_KEY}});
  removeImages=(uid,id)=>deleteR2Prefix(client,process.env.R2_BUCKET,imagePrefix(uid,id),ListObjectsV2Command,DeleteObjectsCommand);
 }
 const imageBucket=process.env.LIAMGPT_FIREBASE_STORAGE_BUCKET?.trim();
 if(imageBucket){
  const images=firebaseImages(getStorage().bucket(imageBucket)),legacy=removeImages;
  removeImages=async(uid,id)=>{
   await images.removeConversation(imagePrefix(uid,id));
   if(legacy)await legacy(uid,id);
  };
 }
 let accounts=0,cleaned=0,pending=0;
 // listDocuments includes missing parent documents with existing subcollections.
 for(const account of await db.collection('liamGptAccounts').listDocuments()){
  const snap=await trimAiChats(db,account.collection('chats'),()=>FieldValue.serverTimestamp());
  const result=await cleanupDeletedChats(db,snap.docs,removeImages);
  accounts++;cleaned+=result.cleaned;pending+=result.pending;
 }
 console.log('LiamGPT retention: '+accounts+' accounts checked, '+cleaned+' image cleanups completed, '+pending+' pending'+(removeImages?'':' (image storage not configured; AI service can retry)'));
}

async function main(){
 console.log("Posts changed: "+await retainPosts(db,()=>FieldValue.delete(),{full:true}));
 console.log("Public messages removed: "+await purgeOlderMessages(db,db.collection("publicChatMessages"),PUBLIC_CHAT_HISTORY));
 for await(const chat of db.collection("chats").stream()){
  const keep=chatRetentionLimit(chat.data().kind);
  await purgeOlderMessages(db,chat.ref.collection("messages"),keep);
 }
 await retainLiamGPT();
 console.log("Community retention finished");
}
main().catch(e=>{console.error("Community retention failed",e);process.exitCode=1;});
