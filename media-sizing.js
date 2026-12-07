// Admin-only, live sizing for existing official gallery cards.
import {initializeApp,getApps,getApp} from 'https://www.gstatic.com/firebasejs/12.2.1/firebase-app.js';
import {getAuth,onAuthStateChanged} from 'https://www.gstatic.com/firebasejs/12.2.1/firebase-auth.js';
import {getFirestore,doc,collection,onSnapshot,setDoc,deleteDoc} from 'https://www.gstatic.com/firebasejs/12.2.1/firebase-firestore.js';
import {firebaseConfig} from './firebase-config.js';
const app=getApps().length?getApp():initializeApp(firebaseConfig),db=getFirestore(app),auth=getAuth(app);
function canonical(value){try{const u=new URL(value,document.baseURI);return u.origin===location.origin?u.pathname+u.search:u.href;}catch{return String(value);}}
async function keyFor(kind,path){const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(kind+'\n'+path));return [...new Uint8Array(bytes)].map(x=>x.toString(16).padStart(2,'0')).join('');}
export async function installMediaSizing(kind,cards){
 if(!['photos','videos','downloads'].includes(kind))return;
 const entries=await Promise.all(cards.filter(c=>c.dataset.mediaKey).map(async card=>{const path=canonical(card.dataset.mediaKey);return {card,path,id:await keyFor(kind,path),button:null};}));
 let sizes=new Set(),legacy=new Map(),admin=false,stopRole=null,epoch=0;
 function paint(){for(const e of entries){const enlarged=sizes.has(e.id)||legacy.has(e.path);e.card.classList.toggle('media-enlarged',enlarged);if(!admin){e.button?.remove();e.button=null;continue;}if(!e.button){const b=document.createElement('button');b.type='button';b.className='media-size-toggle';b.onclick=async()=>{if(!admin||!auth.currentUser)return;b.disabled=true;try{const ref=doc(db,'mediaFeatures',e.id);if(sizes.has(e.id)||legacy.has(e.path)){if(sizes.has(e.id))await deleteDoc(ref);for(const old of legacy.get(e.path)||[])await deleteDoc(old);}else await setDoc(ref,{kind,path:e.path});}catch(err){console.warn('Media sizing update rejected',err);alert('Could not change media size. Admin access and updated rules are required.');}finally{b.disabled=false;}};e.card.append(b);e.button=b;}e.button.textContent=enlarged?'Restore normal size':'Enlarge 2×';e.button.setAttribute('aria-pressed',String(enlarged));}}
 onSnapshot(collection(db,'mediaFeatures'),snap=>{sizes=new Set(snap.docs.filter(d=>d.data().kind===kind).map(d=>d.id));paint();},e=>console.warn('Media sizing unavailable',e));
 if(kind==='photos')onSnapshot(collection(db,'featuredImages'),snap=>{legacy=new Map();for(const d of snap.docs){const url=d.data().url;if(typeof url!=='string')continue;const path=canonical(url);const list=legacy.get(path)||[];list.push(d.ref);legacy.set(path,list);}paint();},()=>{});
 onAuthStateChanged(auth,user=>{const current=++epoch;stopRole?.();stopRole=null;admin=false;paint();if(user)stopRole=onSnapshot(doc(db,'admins',user.uid),s=>{if(current===epoch){admin=s.exists();paint();}},()=>{if(current===epoch){admin=false;paint();}});});
}
