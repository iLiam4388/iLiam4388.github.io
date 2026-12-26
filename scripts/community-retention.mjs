// iLiam Firestore retention. Run only on a trusted server / GitHub Actions.
// Never put the Firebase service-account key in browser JavaScript or this repository.
import {initializeApp,cert} from "firebase-admin/app";
import {maintainChatStorage} from "./chat-storage.mjs";
import {getFirestore,FieldValue,FieldPath} from "firebase-admin/firestore";
import {trimAiChats,cleanupDeletedChats,imagePrefix,deleteR2Prefix} from "../payments-server/ai-retention.mjs";
import {PUBLIC_CHAT_HISTORY,chatRetentionLimit,purgeOlderMessages,retainPosts} from "../payments-server/community-retention-core.mjs";

import {compressExistingPost,textBytes} from "../community-post-storage.mjs";
const raw=process.env.FIREBASE_SERVICE_ACCOUNT;
if(!raw){
 console.error("Community retention failed: FIREBASE_SERVICE_ACCOUNT GitHub Actions secret is missing.");
 process.exit(1);
}
const key=JSON.parse(raw);
const credential=cert(key);
initializeApp({credential,projectId:key.project_id});
const db=getFirestore();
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

async function chatStorage(){
 if(key.project_id!=="iliam-4d0c9")throw Error("Unexpected iLiam project");
 const token=await credential.getAccessToken();
 const metadata=await fetch("https://firestore.googleapis.com/v1/projects/iliam-4d0c9/databases/(default)",{
  headers:{authorization:"Bearer "+token.access_token},signal:AbortSignal.timeout(15000),redirect:"error"
 });
 if(!metadata.ok)throw Error("Cannot verify Firestore database: "+metadata.status);
 const {type,databaseEdition}=await metadata.json();
 if(type!=="FIRESTORE_NATIVE"||!["STANDARD","ENTERPRISE"].includes(databaseEdition))throw Error("Unsupported Firestore database");
 console.log("Firestore edition: "+databaseEdition);
 const result=await maintainChatStorage(db,FieldPath.documentId(),chatRetentionLimit,PUBLIC_CHAT_HISTORY);
 console.log("Chat storage complete. Estimated payload bytes saved: "+result.saved+". Ended call documents removed: "+result.removed);
}

async function main(){
 if(process.argv.includes("--storage-only"))return chatStorage();
 let compressedPosts=0,bytesSaved=0;
 console.log("Posts changed: "+await retainPosts(db,()=>FieldValue.delete(),{full:true,compressText:compressExistingPost,onCompression:(before,after)=>{compressedPosts++;bytesSaved+=textBytes(before)-textBytes(after);}}));
 console.log("Post compression: "+compressedPosts+" posts compressed; "+bytesSaved+" UTF-8 text bytes saved.");
 console.log("Public messages removed: "+await purgeOlderMessages(db,db.collection("publicChatMessages"),PUBLIC_CHAT_HISTORY));
 for await(const chat of db.collection("chats").stream()){
  const keep=chatRetentionLimit(chat.data().kind);
  await purgeOlderMessages(db,chat.ref.collection("messages"),keep);
 }
 await retainLiamGPT();
 await chatStorage();
 console.log("Community retention finished");
}
main().catch(e=>{console.error("Community retention failed",e);process.exitCode=1;});
