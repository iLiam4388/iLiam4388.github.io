import {autoModReason} from "./automod.mjs?v=2";
import {collection,doc,query,where,limit,startAfter,getDocsFromServer,getDocFromServer,addDoc,deleteDoc,runTransaction,writeBatch,serverTimestamp,Bytes} from 'https://www.gstatic.com/firebasejs/12.2.1/firebase-firestore.js';

const IMAGE_PUBLIC='leonLibrary',IMAGE_PENDING='leonLibraryPending',VIDEO_PUBLIC='leonLibraryVideos',VIDEO_PENDING='leonLibraryVideosPending',MAX=128*1024,VIDEO_MAX=5*1024*1024,CHUNK_SIZE=768*1024,CHUNKS='leonLibraryVideoData';
let ctx;
function safeLibraryURL(value){try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password&&u.href.length<=2048?u.href:null;}catch{return null;}}
export function configureLeonLibrary(options){ctx=options;}
export const isLibraryMedia=(u,kind)=>kind==='Video'?/^leon-video:[A-Za-z0-9]{20}$/.test(u):kind==='Image'?/^leon:[A-Za-z0-9]{20}$/.test(u):/^(?:leon|leon-video):[A-Za-z0-9]{20}$/.test(u);
const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;};
const button=(text,fn)=>{const b=el('button',text);b.type='button';b.onclick=fn;return b;};
function session(){const user=ctx?.getUser();if(!ctx?.db||!user)throw Error('Sign in to use the Liam Library.');return {db:ctx.db,uid:user.uid};}
function blobOf(data){if(!data?.image||typeof data.image.toUint8Array!=='function')throw Error('Image unavailable.');const bytes=data.image.toUint8Array();if(bytes.length<4||bytes.length>MAX||bytes[0]!==255||bytes[1]!==216||bytes[2]!==255)throw Error('Invalid library image.');return new Blob([bytes],{type:'image/jpeg'});}
function validVideoMeta(data){
 if(data?.url&&safeLibraryURL(data.url))return;
 if(!data||!['video/mp4','video/webm'].includes(data.mime)||typeof data.duration!=='number'||!Number.isFinite(data.duration)||data.duration<=0||data.duration>60)throw Error('Invalid library video.');
}
function checkedVideoBlob(bytes,data){
 validVideoMeta(data);
 if(bytes.length<12||bytes.length>VIDEO_MAX)throw Error('Invalid library video size.');
 const webm=bytes[0]===26&&bytes[1]===69&&bytes[2]===223&&bytes[3]===163,mp4=bytes[4]===102&&bytes[5]===116&&bytes[6]===121&&bytes[7]===112;
 if(data.mime==='video/webm'?!webm:!mp4)throw Error('Invalid video format.');
 return new Blob([bytes],{type:data.mime});
}
function chunkRef(db,id,index){return doc(db,CHUNKS,id,'chunks',String(index));}
async function videoBlob(data,db,id){
 validVideoMeta(data);
 if(data.video&&typeof data.video.toUint8Array==='function')return checkedVideoBlob(data.video.toUint8Array(),data);
 if(!Number.isInteger(data.size)||data.size<12||data.size>VIDEO_MAX||data.chunkCount!==Math.ceil(data.size/CHUNK_SIZE))throw Error('Invalid library video size.');
 const parts=await Promise.all(Array.from({length:data.chunkCount},(_,i)=>getDocFromServer(chunkRef(db,id,i))));
 const bytes=new Uint8Array(data.size);let offset=0;
 for(const snap of parts){
  const part=snap.data()?.bytes?.toUint8Array?.();
  if(!snap.exists()||!part||part.length!==Math.min(CHUNK_SIZE,data.size-offset))throw Error('A video segment is unavailable.');
  bytes.set(part,offset);offset+=part.length;
 }
 if(offset!==data.size)throw Error('Incomplete video.');
 return checkedVideoBlob(bytes,data);
}
async function submitVideo(db,uid,title,prepared){
 const {bytes,mime,duration}=prepared,ref=doc(collection(db,VIDEO_PENDING)),size=bytes.length,chunkCount=Math.ceil(size/CHUNK_SIZE),batch=writeBatch(db);
 batch.set(ref,{uid,title,mime,duration,size,chunkCount,createdAt:serverTimestamp()});
 for(let i=0;i<chunkCount;i++)batch.set(chunkRef(db,ref.id,i),{bytes:Bytes.fromUint8Array(bytes.slice(i*CHUNK_SIZE,(i+1)*CHUNK_SIZE))});
 await batch.commit();
}
async function removeMedia(db,ref,data,video){
 if(!video||!Number.isInteger(data.chunkCount)){await deleteDoc(ref);return;}
 const batch=writeBatch(db);batch.delete(ref);for(let i=0;i<data.chunkCount;i++)batch.delete(chunkRef(db,ref.id,i));await batch.commit();
}
async function videoDuration(blob){
 const v=el('video'),u=URL.createObjectURL(blob);v.preload='metadata';
 try{
  await new Promise((ok,fail)=>{const timer=setTimeout(()=>fail(Error('Video could not be opened.')),15000);v.onloadedmetadata=()=>{clearTimeout(timer);ok();};v.onerror=()=>{clearTimeout(timer);fail(Error('Unsupported video.'));};v.src=u;});
  if(!Number.isFinite(v.duration)||v.duration<=0||v.duration>60)throw Error('Videos must be 60 seconds or shorter.');
  return v.duration;
 }finally{v.removeAttribute('src');v.load();URL.revokeObjectURL(u);}
}
async function prepareVideo(file){
 if(!file||!['video/mp4','video/webm'].includes(file.type)||file.size>VIDEO_MAX||file.size<12)throw Error('Choose an MP4 or WebM clip up to 5 MB.');
 const bytes=new Uint8Array(await file.arrayBuffer()),duration=await videoDuration(file),data={mime:file.type,duration};
 checkedVideoBlob(bytes,data);return {...data,bytes};
}
export async function downloadLeonMedia(url,kind){
 if(!isLibraryMedia(url,kind)||!ctx?.db)throw Error('Library media unavailable.');
 const video=kind==='Video',id=url.slice(video?11:5);
 const snap=await getDocFromServer(doc(ctx.db,video?VIDEO_PUBLIC:IMAGE_PUBLIC,id));
 if(!snap.exists())throw Error('This media is no longer available in the Liam Library.');
 const data=snap.data();
 if(data.url){const source=safeLibraryURL(data.url);if(!source)throw Error('This library link is invalid.');const response=await fetch(source,{credentials:'omit',referrerPolicy:'no-referrer'});if(!response.ok)throw Error('Library download failed.');const limitBytes=video?20*1024*1024:100*1024*1024;if(Number(response.headers.get('content-length'))>limitBytes)throw Error('Library file is too large.');const blob=await response.blob();if(blob.size>limitBytes||!(video?/^video\/(mp4|webm)$/.test(blob.type):/^image\//.test(blob.type)))throw Error('Unsupported library file.');return {blob,duration:video?data.duration||0:0};}
 const blob=video?await videoBlob(data,ctx.db,id):blobOf(data);
 return {blob,duration:video?await videoDuration(blob):0};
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
export function openLeonLibrary(d,panel,add,isBlocked,kind='Image'){
 const video=kind==='Video',noun=video?'video':'image',plural=video?'videos':'images',PUBLIC=video?VIDEO_PUBLIC:IMAGE_PUBLIC,PENDING=video?VIDEO_PENDING:IMAGE_PENDING,PAGE=video?4:12;
 panel.replaceChildren();const head=el('h3','Liam Library'),hint=el('p','Browse '+plural+' shared by the community. Upload media you own or have permission to share. A moderator must approve each upload before other users can see it.'),tabs=el('div',undefined,'cm-tools'),content=el('div'),status=el('p');
 panel.append(head,hint,tabs,status,content);
 let rev=0,disposed=false;const urls=new Set();const active=()=>!disposed&&d.open&&content.isConnected;
 function clear(){for(const v of content.querySelectorAll('video')){v.pause();v.removeAttribute('src');v.load();}for(const u of urls)URL.revokeObjectURL(u);urls.clear();content.replaceChildren();status.textContent='';return ++rev;}
 function preview(data,parent,loadedBlob){const url=data.url?safeLibraryURL(data.url):URL.createObjectURL(video?loadedBlob:blobOf(data));if(!url)throw Error('Invalid media URL.');if(!data.url)urls.add(url);const media=el(video?'video':'img');if(video){media.controls=true;media.playsInline=true;media.preload='none';}else{media.alt='Library image';media.loading='lazy';media.decoding='async';}media.referrerPolicy='no-referrer';media.src=url;const slot=el('div',undefined,'cm-stock-thumb');slot.append(media);parent.append(slot);return media;}
 function fail(e,id){if(id===rev&&active())status.textContent=e.code==='permission-denied'?'Liam Library access is unavailable. The updated Firebase rules must be deployed.':(e.message||'Library request failed.');}
 function confirmRemove(){return confirm('Remove this '+noun+'? Existing posts referencing it will no longer be able to download it.');}
 function browse(mode){
  const id=clear(),field=el('input'),grid=el('div',undefined,'cm-results'),more=button('Load more',load);let cursor=null,busy=false,done=false;
  field.placeholder='Search '+plural+' by title';field.maxLength=80;
  const cards=[];field.oninput=()=>{const q=field.value.trim().toLowerCase(),blocked=isBlocked(q);for(const [card,title] of cards)card.hidden=blocked||!title.toLowerCase().includes(q);status.textContent=blocked?'This search is blocked by SafeSearch.':'';if(!blocked&&q&&!done&&!busy)load();};
  if(mode==='public')content.append(field);
  content.append(grid,more);
  async function load(){
   if(busy||done||id!==rev||!active())return;busy=true;more.disabled=true;status.textContent='Loading…';
   try{
    const {db,uid}=mode==='public'?{db:ctx?.db,uid:ctx?.getUser()?.uid||''}:session(),ref=collection(db,mode==='public'?PUBLIC:PENDING),parts=[];if(!db)throw Error('Liam Library unavailable.');
    if(mode==='mine')parts.push(where('uid','==',uid));
    if(mode==='review'&&!ctx.getAdmin())throw Error('Moderator access required.');
    if(cursor)parts.push(startAfter(cursor));parts.push(limit(PAGE));
    const snap=await getDocsFromServer(query(ref,...parts));if(id!==rev||!active())return;
    for(const item of snap.docs){
     const data=item.data(),title=String(data.title||'Untitled').slice(0,80),card=el('div',undefined,'cm-leon-card');
     if(mode==='public'){
      if(isBlocked(title))continue;
      if(video){const show=button('Load preview',async()=>{show.disabled=true;try{const blob=data.url?null:await videoBlob(data,db,item.id);if(id!==rev||!active())return;preview(data,card,blob);show.remove();}catch(e){show.disabled=false;fail(e,id);}});card.append(show);}else{try{preview(data,card);}catch{continue;}}
      card.append(el('strong',title),button('Use '+noun,()=>add({kind,url:(video?'leon-video:':'leon:')+item.id})));
      if(ctx.getAdmin()||data.uid===uid)card.append(button('Remove',async()=>{if(!confirmRemove())return;try{await removeMedia(db,item.ref,data,video);browse(mode);}catch(e){fail(e,id);}}));
     }else{
      card.append(el('strong',title),el('small',mode==='mine'?'Pending approval':'Unreviewed upload'));
      if(mode==='review'){
       const reveal=button('View for moderation',async()=>{reveal.disabled=true;try{const blob=video&&!data.url?await videoBlob(data,db,item.id):null;if(id!==rev||!active())return;if(video&&!data.url)await videoDuration(blob);if(id!==rev||!active())return;const media=preview(data,card,blob);reveal.remove();if(video){media.addEventListener('ended',()=>{approve.disabled=false;},{once:true});status.textContent='Watch the entire video before approving.';}else approve.disabled=false;}catch(e){reveal.disabled=false;fail(e,id);}});
       const approve=button('Approve',async()=>{if(!confirm('Confirm you reviewed this '+noun+' and it is appropriate for the community.'))return;approve.disabled=true;try{
        await runTransaction(db,async tx=>{const pending=await tx.get(item.ref);if(!pending.exists())throw Error('Submission no longer exists.');const value=pending.data();if(value.url){if(!safeLibraryURL(value.url))throw Error('Invalid library URL.');}else if(video){validVideoMeta(value);}else blobOf(value);if(isBlocked(value.title))throw Error('This title is blocked.');tx.set(doc(db,PUBLIC,item.id),{...value,approvedAt:serverTimestamp()});tx.delete(item.ref);});
        browse(mode);
       }catch(e){approve.disabled=false;fail(e,id);}});approve.disabled=true;card.append(reveal,approve);
      }
      card.append(button(mode==='review'?'Reject':'Withdraw',async()=>{if(!confirm('Remove this pending upload?'))return;try{await removeMedia(db,item.ref,data,video);browse(mode);}catch(e){fail(e,id);}}));
     }
     cards.push([card,title]);card.hidden=mode==='public'&&(isBlocked(field.value)||!title.toLowerCase().includes(field.value.trim().toLowerCase()));grid.append(card);
    }
    if(snap.docs.length)cursor=snap.docs[snap.docs.length-1];done=snap.size<PAGE;more.hidden=done;status.textContent=cards.length?'':done?'No '+plural+' yet.':'Load more to see additional '+plural+'.';
   }catch(e){fail(e,id);}finally{busy=false;more.disabled=false;}
  }
  load();
 }
 function upload(){
  const id=clear(),title=el('input'),urlInput=el('input'),consent=el('input'),label=el('label'),send=button('Submit '+noun,submit);
  title.placeholder=video?'Video title':'Image title';title.maxLength=80;
  urlInput.type='url';urlInput.placeholder=video?'https://example.com/clip.mp4':'https://example.com/picture.png';urlInput.maxLength=2048;
  consent.type='checkbox';
  label.append(consent,document.createTextNode(' I have permission to share this '+noun+'. It is suitable for the community and contains no private information.'));
  content.append(el('p','Paste a public direct '+noun+' URL. Liam Library stores only the link and metadata, not the file. Viewers download shared files manually into their browser cache.'),title,urlInput,label,send);
  async function submit(){
   const name=title.value.trim(),url=safeLibraryURL(urlInput.value.trim());
   const blocked=autoModReason(name);if(blocked){status.textContent="AutoMod: "+blocked;return;}
  if(!name||isBlocked(name)){status.textContent='Enter an appropriate '+noun+' title.';return;}
   if(!url){status.textContent='Enter a public HTTPS media URL.';return;}
   if(!consent.checked){status.textContent='Confirm that you have permission to share.';return;}
   send.disabled=true;status.textContent='Checking URL…';
   try{
    const {db,uid}=session();
    let extra={};
    if(video){
      const mime=/\.webm(?:$|[?#])/i.test(url)?'video/webm':/\.mp4(?:$|[?#])/i.test(url)?'video/mp4':null;
      if(!mime)throw Error('Use a direct MP4 or WebM URL.');
      const v=el('video');v.preload='metadata';v.muted=true;v.playsInline=true;
      const duration=await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Could not read video duration.')),15000);v.onloadedmetadata=()=>{clearTimeout(timer);resolve(v.duration);};v.onerror=()=>{clearTimeout(timer);reject(Error('Video unavailable.'));};v.src=url;});
      v.removeAttribute('src');v.load();
      if(!Number.isFinite(duration)||duration<=0||duration>60)throw Error('Video must be 60 seconds or shorter.');
      extra={mime,duration};
    }else{
      const img=el('img');await new Promise((ok,fail)=>{const timer=setTimeout(()=>fail(Error('Image unavailable.')),15000);img.onload=()=>{clearTimeout(timer);ok();};img.onerror=()=>{clearTimeout(timer);fail(Error('Image unavailable.'));};img.src=url;});
    }
    if(ctx.getUser()?.uid!==uid)throw Error('Please sign in again.');
    await addDoc(collection(db,PENDING),{uid,title:name,url,...extra,createdAt:serverTimestamp()});
    if(id===rev&&active()){browse('mine');status.textContent='Submitted for moderator approval. The file is not stored in Firestore.';}
   }catch(e){fail(e,id);}finally{send.disabled=false;}
  }
 }
 tabs.append(button('Browse',()=>browse('public')),button('Upload '+noun,upload),button('My pending uploads',()=>browse('mine')));
 if(ctx?.getAdmin())tabs.append(button('Moderation queue',()=>browse('review')));
 function dispose(){if(disposed)return;disposed=true;clear();observer.disconnect();d.removeEventListener('close',dispose);}
 const observer=new MutationObserver(()=>{if(!content.isConnected)dispose();});observer.observe(panel,{childList:true});d.addEventListener('close',dispose,{once:true});browse('public');
}
