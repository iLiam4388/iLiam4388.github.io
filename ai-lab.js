import {initializeApp} from 'https://www.gstatic.com/firebasejs/12.2.1/firebase-app.js';
import {getAuth,onAuthStateChanged} from 'https://www.gstatic.com/firebasejs/12.2.1/firebase-auth.js';
import {firebaseConfig} from './firebase-config.js';
const auth=getAuth(initializeApp(firebaseConfig)),backend='https://iliam-payments.onrender.com';
const $=id=>document.getElementById(id);let current=null,ready=false,busy=false,remaining=null,revision=0,imageUrl='',conversation=[];
const memoryKey=uid=>'liamgpt-lab-chat-v2:'+uid;
const timezone=()=>{try{return Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC';}catch{return 'UTC';}};
function restoreConversation(uid){
 try{const data=JSON.parse(sessionStorage.getItem(memoryKey(uid))||'[]');
 if(!Array.isArray(data)||data.length%2||!data.every((m,i)=>m?.role===(i%2?'assistant':'user')&&typeof m.content==='string'&&m.content.trim()))return [];
 return data;}catch{return [];}
}
function saveConversation(){if(current)try{sessionStorage.setItem(memoryKey(current.uid),JSON.stringify(conversation));}catch{}}
function recentContext(){
 const out=[];let bytes=0;
 for(let i=conversation.length-2;i>=0&&out.length<16;i-=2){
  const pair=conversation.slice(i,i+2);
  const size=pair.reduce((n,m)=>n+new TextEncoder().encode(m.content).length,0);
  if(pair.some(m=>m.content.length>6000)||bytes+size>12000)break;
  out.unshift(...pair);bytes+=size;
 }
 return out;
}
function renderMemory(){
 $('memory-panel').hidden=!current;
 $('memory-summary').textContent=conversation.length?conversation.length+' messages in this conversation':'No messages yet';
 const nodes=conversation.map(m=>{const el=document.createElement('div'),label=document.createElement('b');el.className='memory-msg';label.textContent=m.role==='user'?'You':'LiamGPT';el.append(label,document.createTextNode(m.content));return el;});
 $('memory-list').replaceChildren(...nodes);
 const omitted=conversation.length-recentContext().length;
 $('memory-note').textContent='This chat stays in this browser tab. New conversation clears it. '+(omitted?'Older messages remain visible, but '+omitted+' are outside the current AI context window.':'Recent messages are included in LiamGPT’s context.')+' Image prompts are remembered, not image pixels.';
}
function addTurn(prompt,answer){conversation.push({role:'user',content:prompt},{role:'assistant',content:answer});saveConversation();renderMemory();}
$('new-chat').onclick=()=>{if(!current||busy)return;if(conversation.length&&!confirm('Clear this conversation and start a new one?'))return;conversation=[];saveConversation();resetResult();$('prompt').value='';$('status').textContent=ready?'New conversation started.':'Sign-in or server unavailable.';renderMemory();update();};
function resetResult(){if(imageUrl)URL.revokeObjectURL(imageUrl);imageUrl='';$('picture').removeAttribute('src');$('save').removeAttribute('href');$('result').hidden=true;$('picture').hidden=true;$('save').hidden=true;$('answer').hidden=true;$('answer').textContent='';}
function update(){ $('new-chat').disabled=!current||busy; $('send').disabled=!ready||busy||remaining?.[$('kind').value]===0;$('quota').textContent=remaining?'Remaining sandbox requests: '+remaining.text+' text · '+remaining.image+' images':'';}
async function api(user,path,body){
 const token=await user.getIdToken();
 const res=await fetch(backend+path,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(90000)});
 const data=await res.json().catch(()=>null);if(!res.ok){const error=Error(data?.error||'Server HTTP '+res.status);error.remaining=data?.remaining;throw error;}return data;
}
onAuthStateChanged(auth,async user=>{
 const id=++revision;
 if(current&&current.uid!==user?.uid){try{sessionStorage.removeItem(memoryKey(current.uid));}catch{}}
 current=user;ready=false;remaining=null;busy=false;conversation=user?restoreConversation(user.uid):[];resetResult();renderMemory();update();
 if(!user){$('status').textContent='Sign in on the Community page, then return here.';return;}
 $('status').textContent='Connecting to the sandbox server…';
 try{const s=await api(user,'/ai-test/status');if(id!==revision)return;remaining=s.remaining;ready=s.configured;$('status').textContent=ready?'Ready to test.':'Cloudflare AI is not configured.';}catch(e){if(id===revision)$('status').textContent=e.message;}finally{if(id===revision)update();}
});
$('kind').onchange=update;
$('form').onsubmit=async e=>{
 e.preventDefault();if(!current||!ready||busy)return;const id=revision,user=current,kind=$('kind').value,prompt=$('prompt').value.trim();if(!prompt)return;
 busy=true;resetResult();$('status').textContent='Generating…';update();
 try{
  const r=await api(user,'/ai-test/generate',{kind,prompt,timezone:timezone(),...(kind==='text'?{history:recentContext()}:{})});if(id!==revision)return;
  remaining=r.remaining;$('result').hidden=false;
  if(r.kind==='text'){$('answer').textContent=r.text;$('answer').hidden=false;}
  else{const bytes=Uint8Array.from(atob(r.image),c=>c.charCodeAt(0));imageUrl=URL.createObjectURL(new Blob([bytes],{type:'image/jpeg'}));$('picture').src=imageUrl;$('picture').hidden=false;$('save').href=imageUrl;$('save').hidden=false;}
  addTurn(kind==='image'?'[Image request] '+prompt:prompt,r.kind==='text'?r.text:'[Image generated successfully. The image itself is not in the text model’s context.]');
  $('status').textContent='Generation complete.';
 }catch(e){if(id===revision){if(e.remaining)remaining=e.remaining;$('status').textContent=e.message;}}finally{if(id===revision){busy=false;update();}}
};
window.addEventListener('pagehide',()=>{if(imageUrl)URL.revokeObjectURL(imageUrl);});
