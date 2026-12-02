import {collection,doc,query,where,limit,startAfter,getDocsFromServer,getDocFromServer,addDoc,deleteDoc,runTransaction,serverTimestamp,Bytes} from 'https://www.gstatic.com/firebasejs/12.2.1/firebase-firestore.js';

const PUBLIC='leonLibrary',PENDING='leonLibraryPending',MAX=128*1024,PAGE=12;
let ctx;
export function configureLeonLibrary(options){ctx=options;}
export const isLibraryMedia=u=>/^leon:[A-Za-z0-9]{20}$/.test(u);
const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;};
const button=(text,fn)=>{const b=el('button',text);b.type='button';b.onclick=fn;return b;};
function session(){const user=ctx?.getUser();if(!ctx?.db||!user)throw Error('Sign in to use the Leon Library.');return {db:ctx.db,uid:user.uid};}
function blobOf(data){if(!data?.image||typeof data.image.toUint8Array!=='function')throw Error('Image unavailable.');const bytes=data.image.toUint8Array();if(bytes.length<4||bytes.length>MAX||bytes[0]!==255||bytes[1]!==216||bytes[2]!==255)throw Error('Invalid library image.');return new Blob([bytes],{type:'image/jpeg'});}
export async function downloadLeonImage(url){
 if(!isLibraryMedia(url)||!ctx?.db)throw Error('Library image unavailable.');
 const snap=await getDocFromServer(doc(ctx.db,PUBLIC,url.slice(5)));
 if(!snap.exists())throw Error('This image is no longer available in the Leon Library.');
 return {blob:blobOf(snap.data()),duration:0};
}
async function compress(file){
 if(!file||!/^image\/(jpeg|png|webp|gif|avif|bmp|heic|heif)$/i.test(file.type)||file.size>20*1024*1024)throw Error('Choose a supported image under 20 MB.');
 const url=URL.createObjectURL(file),img=el('img');
 try{
  await new Promise((ok,fail)=>{img.onload=ok;img.onerror=()=>fail(Error('This image could not be opened.'));img.src=url;});
  if(!img.naturalWidth||!img.naturalHeight)throw Error('Invalid image.');
  const canvas=el('canvas'),x=canvas.getContext('2d');
  for(const size of [960,720,540,400,280]){
   const scale=Math.min(1,size/Math.max(img.naturalWidth,img.naturalHeight));canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
   x.fillStyle='#fff';x.fillRect(0,0,canvas.width,canvas.height);x.drawImage(img,0,0,canvas.width,canvas.height);
   for(const quality of [.82,.65,.48]){
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',quality));
    if(blob&&blob.size<=MAX)return Bytes.fromUint8Array(new Uint8Array(await blob.arrayBuffer()));
   }
  }
  throw Error('This image could not be compressed enough.');
 }finally{URL.revokeObjectURL(url);}
}
export function openLeonLibrary(d,panel,add,isBlocked){
 panel.replaceChildren();const head=el('h3','Leon Library'),hint=el('p','Browse images shared by the community. Upload images you own or have permission to share. A moderator must approve each upload before other users can see it.'),tabs=el('div',undefined,'cm-tools'),content=el('div'),status=el('p');
 panel.append(head,hint,tabs,status,content);
 let rev=0,disposed=false;const urls=new Set();const active=()=>!disposed&&d.open&&content.isConnected;
 function clear(){for(const u of urls)URL.revokeObjectURL(u);urls.clear();content.replaceChildren();status.textContent='';return ++rev;}
 function preview(data,parent){const url=URL.createObjectURL(blobOf(data));urls.add(url);const img=el('img');img.alt='Library image';img.loading='lazy';img.decoding='async';img.src=url;const slot=el('div',undefined,'cm-stock-thumb');slot.append(img);parent.append(slot);}
 function fail(e,id){if(id===rev&&active())status.textContent=e.code==='permission-denied'?'Leon Library access is unavailable. The updated Firebase rules must be deployed.':(e.message||'Library request failed.');}
 function confirmRemove(){return confirm('Remove this image? Existing posts referencing it will no longer be able to download it.');}
 function browse(mode){
  const id=clear(),field=el('input'),grid=el('div',undefined,'cm-results'),more=button('Load more',load);let cursor=null,busy=false,done=false;
  field.placeholder='Filter loaded images by title';field.maxLength=80;
  const cards=[];field.oninput=()=>{const q=field.value.trim().toLowerCase(),blocked=isBlocked(q);for(const [card,title] of cards)card.hidden=blocked||!title.toLowerCase().includes(q);status.textContent=blocked?'This search is blocked by SafeSearch.':'';};
  if(mode==='public')content.append(field);
  content.append(grid,more);
  async function load(){
   if(busy||done||id!==rev||!active())return;busy=true;more.disabled=true;status.textContent='Loading…';
   try{
    const {db,uid}=session(),ref=collection(db,mode==='public'?PUBLIC:PENDING),parts=[];
    if(mode==='mine')parts.push(where('uid','==',uid));
    if(mode==='review'&&!ctx.getAdmin())throw Error('Moderator access required.');
    if(cursor)parts.push(startAfter(cursor));parts.push(limit(PAGE));
    const snap=await getDocsFromServer(query(ref,...parts));if(id!==rev||!active())return;
    for(const item of snap.docs){
     const data=item.data(),title=String(data.title||'Untitled').slice(0,80),card=el('div',undefined,'cm-leon-card');
     if(mode==='public'){
      if(isBlocked(title))continue;
      try{preview(data,card);}catch{continue;}
      card.append(el('strong',title),button('Use image',()=>add({kind:'Image',url:'leon:'+item.id})));
      if(ctx.getAdmin()||data.uid===uid)card.append(button('Remove',async()=>{if(!confirmRemove())return;try{await deleteDoc(item.ref);browse(mode);}catch(e){fail(e,id);}}));
     }else{
      card.append(el('strong',title),el('small',mode==='mine'?'Pending approval':'Unreviewed upload'));
      if(mode==='review'){
       const reveal=button('View for moderation',()=>{try{preview(data,card);reveal.remove();approve.disabled=false;}catch(e){fail(e,id);}});
       const approve=button('Approve',async()=>{if(!confirm('Confirm you reviewed this image and it is appropriate for the community.'))return;approve.disabled=true;try{
        await runTransaction(db,async tx=>{const pending=await tx.get(item.ref);if(!pending.exists())throw Error('Submission no longer exists.');const value=pending.data();blobOf(value);if(isBlocked(value.title))throw Error('This title is blocked.');tx.set(doc(db,PUBLIC,item.id),{...value,approvedAt:serverTimestamp()});tx.delete(item.ref);});
        browse(mode);
       }catch(e){approve.disabled=false;fail(e,id);}});approve.disabled=true;card.append(reveal,approve);
      }
      card.append(button(mode==='review'?'Reject':'Withdraw',async()=>{if(!confirm('Remove this pending upload?'))return;try{await deleteDoc(item.ref);browse(mode);}catch(e){fail(e,id);}}));
     }
     cards.push([card,title]);grid.append(card);
    }
    if(snap.docs.length)cursor=snap.docs[snap.docs.length-1];done=snap.size<PAGE;more.hidden=done;status.textContent=cards.length?'':done?'No images yet.':'Load more to see additional images.';
   }catch(e){fail(e,id);}finally{busy=false;more.disabled=false;}
  }
  load();
 }
 function upload(){
  const id=clear(),title=el('input'),file=el('input'),consent=el('input'),label=el('label'),send=button('Submit image',submit);
  title.placeholder='Image title';title.maxLength=80;file.type='file';file.accept='image/jpeg,image/png,image/webp,image/gif,image/avif,image/bmp,image/heic,image/heif';consent.type='checkbox';
  label.append(consent,document.createTextNode(' I have permission to share this image. It is appropriate and contains no private or identifying information.'));
  content.append(el('p','Images are compressed to reduce database usage. Animated images become still images.'),title,file,label,send);
  async function submit(){
   const name=title.value.trim();if(!name||isBlocked(name)){status.textContent='Enter an appropriate image title.';return;}if(!consent.checked||!file.files[0]){status.textContent='Choose an image and confirm sharing permission.';return;}
   send.disabled=true;status.textContent='Compressing image…';
   try{const {db,uid}=session(),image=await compress(file.files[0]);if(ctx.getUser()?.uid!==uid)throw Error('Please sign in again.');await addDoc(collection(db,PENDING),{uid,title:name,image,createdAt:serverTimestamp()});if(id===rev&&active()){browse('mine');status.textContent='Submitted for moderator approval.';}}
   catch(e){fail(e,id);}finally{send.disabled=false;}
  }
 }
 tabs.append(button('Browse',()=>browse('public')),button('Upload image',upload),button('My pending uploads',()=>browse('mine')));
 if(ctx?.getAdmin())tabs.append(button('Moderation queue',()=>browse('review')));
 function dispose(){if(disposed)return;disposed=true;clear();observer.disconnect();d.removeEventListener('close',dispose);}
 const observer=new MutationObserver(()=>{if(!content.isConnected)dispose();});observer.observe(panel,{childList:true});d.addEventListener('close',dispose,{once:true});browse('public');
}
