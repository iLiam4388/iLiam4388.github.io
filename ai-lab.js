import {initializeApp} from 'https://www.gstatic.com/firebasejs/12.2.1/firebase-app.js';
import {getAuth,onAuthStateChanged} from 'https://www.gstatic.com/firebasejs/12.2.1/firebase-auth.js';
import {firebaseConfig} from './firebase-config.js';
const auth=getAuth(initializeApp(firebaseConfig)),backend='https://iliam-payments.onrender.com';
const $=id=>document.getElementById(id);let current=null,ready=false,busy=false,remaining=null,revision=0,imageUrl='';
function resetResult(){if(imageUrl)URL.revokeObjectURL(imageUrl);imageUrl='';$('picture').removeAttribute('src');$('save').removeAttribute('href');$('result').hidden=true;$('picture').hidden=true;$('save').hidden=true;$('answer').hidden=true;$('answer').textContent='';}
function update(){ $('send').disabled=!ready||busy||remaining?.[$('kind').value]===0;$('quota').textContent=remaining?'Remaining sandbox requests: '+remaining.text+' text · '+remaining.image+' images':'';}
async function api(user,path,body){
 const token=await user.getIdToken();
 const res=await fetch(backend+path,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(90000)});
 const data=await res.json().catch(()=>null);if(!res.ok){const error=Error(data?.error||'Server HTTP '+res.status);error.remaining=data?.remaining;throw error;}return data;
}
onAuthStateChanged(auth,async user=>{
 const id=++revision;current=user;ready=false;remaining=null;busy=false;resetResult();update();
 if(!user){$('status').textContent='Sign in on the Community page, then return here.';return;}
 $('status').textContent='Connecting to the sandbox server…';
 try{const s=await api(user,'/ai-test/status');if(id!==revision)return;remaining=s.remaining;ready=s.configured;$('status').textContent=ready?'Ready to test.':'Cloudflare AI is not configured.';}catch(e){if(id===revision)$('status').textContent=e.message;}finally{if(id===revision)update();}
});
$('kind').onchange=update;
$('form').onsubmit=async e=>{
 e.preventDefault();if(!current||!ready||busy)return;const id=revision,user=current,kind=$('kind').value,prompt=$('prompt').value.trim();if(!prompt)return;
 busy=true;resetResult();$('status').textContent='Generating…';update();
 try{
  const r=await api(user,'/ai-test/generate',{kind,prompt});if(id!==revision)return;
  remaining=r.remaining;$('result').hidden=false;
  if(r.kind==='text'){$('answer').textContent=r.text;$('answer').hidden=false;}
  else{const bytes=Uint8Array.from(atob(r.image),c=>c.charCodeAt(0));imageUrl=URL.createObjectURL(new Blob([bytes],{type:'image/jpeg'}));$('picture').src=imageUrl;$('picture').hidden=false;$('save').href=imageUrl;$('save').hidden=false;}
  $('status').textContent='Generation complete.';
 }catch(e){if(id===revision){if(e.remaining)remaining=e.remaining;$('status').textContent=e.message;}}finally{if(id===revision){busy=false;update();}}
};
window.addEventListener('pagehide',()=>{if(imageUrl)URL.revokeObjectURL(imageUrl);});
