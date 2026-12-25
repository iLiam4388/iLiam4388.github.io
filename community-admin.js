import {doc,collection,getDoc,getDocs,setDoc,deleteDoc,query,limit,orderBy,documentId,startAfter,onSnapshot,runTransaction,serverTimestamp,Timestamp,GeoPoint,Bytes,DocumentReference} from 'https://www.gstatic.com/firebasejs/12.2.1/firebase-firestore.js';

import {encodePostText,decodePostText,isCompressedPostText,textBytes,ROOT_COLLECTIONS,childCollections,postImagePath,removeSharedImage} from './community-post-storage.mjs?v=1';

// Authority always comes from admins/{auth.uid}; badges never grant access.
export function installAdmin({db,getUser,onRole,escapeHtml,richText}) {
  const $=id=>document.getElementById(id);
  const panel=document.createElement('section');
  panel.innerHTML=`
    <style>
      .control-section{margin:18px 0;padding:14px;border:1px solid #fff8;border-radius:14px;background:#0003}
      .control-section h3{margin-top:0}.control-actions{display:flex;gap:8px;flex-wrap:wrap;margin:10px 0}
      .control-list{max-height:260px;overflow:auto;display:grid;gap:8px}.control-item{padding:10px;background:#0003;border-radius:10px;overflow-wrap:anywhere}
      #adminJSON{height:260px;font:13px monospace}#adminNotice{white-space:pre-wrap;overflow-wrap:anywhere}
      .announcement-card{padding:18px;border:2px solid gold;border-radius:14px;background:#473300;margin-bottom:18px;text-align:left}
    </style>
    <p class="hint">Deploy the matching firestore.rules first. Real admins can edit all community data and promote others. Cosmetic ADMIN badges grant no permissions.</p>
    <section class="control-section"><h3>Users & roles</h3>
      <label for="adminSearch">Filter loaded users by name or UID</label><input id="adminSearch" placeholder="Username, nickname, or UID">
      <div class="control-actions"><button class="small-btn" id="adminLoadUsers">Load users (up to 200)</button></div><div class="control-list" id="adminUsers"></div>
      <label for="adminUID">Target Firebase UID</label><input id="adminUID" placeholder="Select a user or paste their UID">
      <div class="control-actions"><button class="small-btn" id="adminEditProfile">Edit profile</button><button class="small-btn" id="adminFakeOn">Add cosmetic ADMIN</button><button class="small-btn" id="adminFakeOff">Remove cosmetic ADMIN</button><button class="small-btn" id="adminPromote">Make real admin</button><button class="small-btn danger" id="adminDemote">Remove real admin</button></div>
      <div class="control-actions"><button class="small-btn" id="miniGrant">Make Mini Admin</button><button class="small-btn danger" id="miniRevoke">Remove Mini Admin</button></div><p class="hint">Mini Admin can feature and edit their own posts and delete posts, but has no full admin panel access.</p>
      <p class="hint">Profile username changes affect public identity, not the original login username. Firebase Auth passwords, emails, and account deletion require a trusted backend or Firebase Console. Never put an Admin SDK key here.</p>
    </section>
    <section class="control-section"><h3>Media card sizing</h3><p>Open <a href="photos.html">Photos</a>, <a href="videos.html">Videos</a> or <a href="downloads.html">Downloads</a> and use the admin-only Enlarge 2× button on an existing card. Items stay in their original order.</p><div class="control-actions"><button class="small-btn" id="loadFeaturedImages">Manage old image selections</button></div><div id="featuredImageList" class="control-list"></div></section>
    <section class="control-section"><h3>New stuff tags</h3>
      <p class="hint">Choose a home page navigation button, enable or disable its tag, and customize its text. Changes appear live for visitors.</p>
      <label for="adminTagPage">Page</label><select id="adminTagPage"><option value="videos">Videos</option><option value="photos">Photos</option><option value="downloads">Downloads</option><option value="community">Community</option><option value="liamgpt">LiamGPT</option><option value="store">Store</option><option value="games">Games</option><option value="other">Other</option></select>
      <label><input id="adminTagEnabled" type="checkbox" style="width:auto"> Show tag</label>
      <label for="adminTagText">Tag text</label><input id="adminTagText" maxlength="80" value="New stuff">
      <label><input id="adminTagTemporary" type="checkbox" style="width:auto"> Temporary tag</label>
      <label for="adminTagDuration">Duration (from saving)</label>
      <div style="display:flex;gap:8px"><input id="adminTagDuration" type="number" min="1" step="1" value="30" style="flex:1"><select id="adminTagUnit" style="flex:1"><option value="seconds">Seconds</option><option value="minutes">Minutes</option><option value="hours">Hours</option><option value="days">Days</option></select></div>
      <label for="adminTagEnd">Or choose exact end time (local)</label><input id="adminTagEnd" type="datetime-local" step="1">
      <p class="hint">Exact end time takes priority. Expired tags disappear automatically; uncheck Temporary tag to keep a tag indefinitely.</p>
      <div class="control-actions"><button class="small-btn" id="adminTagLoad" type="button">Load tag</button><button class="small-btn" id="adminTagSave" type="button" disabled>Save tag</button></div>
      <p id="adminTagStatus" class="hint" role="status"></p>
    </section>
    <section class="control-section"><h3>Announcements</h3>
      <label for="adminAnnTitle">Title</label><input id="adminAnnTitle" maxlength="100">
      <label for="adminAnnText">Message</label><textarea id="adminAnnText" maxlength="2000"></textarea>
      <label><input id="adminAnnTemporary" type="checkbox" style="width:auto"> Temporary announcement</label>
      <label for="adminAnnDuration">Duration</label>
      <div style="display:flex;gap:8px"><input id="adminAnnDuration" type="number" min="1" value="30" style="flex:1"><select id="adminAnnUnit" style="flex:1"><option value="seconds">Seconds</option><option value="minutes">Minutes</option><option value="hours">Hours</option></select></div>
      <label for="adminAnnEnd">Or choose an exact end time (local)</label><input id="adminAnnEnd" type="datetime-local">
      <p class="hint">For temporary announcements, the exact end time takes priority over duration. The banner fades out when expired, disabled, or deleted.</p>
      <div class="control-actions"><button class="small-btn" id="adminPublish">Publish announcement</button><button class="small-btn" id="adminBrowseAnnouncements">Manage announcements</button></div>
      <p class="hint">Edit an announcement below to change title/text or set enabled to false. Disabled announcements remain readable database records, not private drafts.</p>
    </section>
    <section class="control-section"><h3>Database explorer & full editor</h3>
      <label for="adminCollectionMenu">Collection</label><select id="adminCollectionMenu">${ROOT_COLLECTIONS.map(c=>`<option value="${c}">${c}</option>`).join('')}<option value="custom">Nested / custom path</option></select>
      <details><summary>Advanced collection path</summary><label for="adminCollection">Collection path</label><input id="adminCollection" value="posts"></details>
      <p class="hint" id="adminCollectionLabel">posts</p><div class="control-actions"><button class="small-btn" id="adminBrowse">Browse</button><button class="small-btn" id="adminBrowseParent" hidden>Parent collection</button><button class="small-btn" id="adminMore" hidden>Next 200</button></div><div class="control-list" id="adminDocuments"></div>
      <p class="hint">Select a document to open it. Browse its subcollections using the buttons below.</p>
      <label for="adminPath">Selected document (or enter an exact path)</label><input id="adminPath" placeholder="posts/POST_ID">
      <div id="adminChildren" class="control-actions"></div>
      <div id="adminCompression" hidden><p id="adminCompressionStatus" class="hint" role="status"></p><label for="adminStorage">Save post content as</label><select id="adminStorage"><option value="auto">Compressed if smaller</option><option value="plain">Keep uncompressed</option></select><div class="control-actions"><button id="adminRawToggle" type="button" class="small-btn">Show stored JSON</button></div></div>
      <div id="adminImagePreview" hidden><img id="adminImage" alt="Selected Community image" style="display:block;max-width:100%;max-height:320px;object-fit:contain;margin:8px auto"><p id="adminImageInfo" class="hint"></p><button id="adminDeleteImage" class="small-btn danger" type="button">Delete image from post</button></div>
      <label for="adminJSON">Fields (JSON)</label><textarea id="adminJSON" spellcheck="false">{}</textarea>
      <div class="control-actions"><button class="small-btn" id="adminRead">Load</button><button class="small-btn" id="adminMerge">Merge fields</button><button class="small-btn" id="adminReplace">Replace all fields</button><button class="small-btn danger" id="adminDelete">Delete document</button></div>
      <p class="hint">Edit upvotes/likes, username/nickname snapshots, text, media URLs, featured, profile photoURL/bio/fakeAdmin, or custom fields. Counters are independent of vote/like records. Timestamp values use {"$timestamp":{"seconds":0,"nanoseconds":0}}. Replace removes omitted fields; merge keeps them. Deleting a document does NOT delete its subcollections. Use Delete Post for a complete post cleanup. Following/follower documents are mirrored: update both sides.</p>
    </section><p id="adminNotice" role="status" aria-live="polite"></p>`;
  $('adminModal').querySelector('.modal-head').after(panel);
  // All pages use the shared, fixed viewport announcement overlay.
  let role=false,users=[],stops=[],session=0;
  const profileBadges=new Map(),realAdmins=new Set(),badgeStops=new Map();
  function notify(message){$('adminNotice').textContent=message;}
  async function requireAdmin(){const user=getUser();if(!user||!(await getDoc(doc(db,'admins',user.uid))).exists())throw Error('Real administrator access required.');return user;}
  function action(id,fn){$(id).onclick=async()=>{const button=$(id);button.disabled=true;try{await requireAdmin();await fn();}catch(error){notify(error.message);}finally{button.disabled=false;}};}
  function pathParts(value,documentPath=true){const parts=value.trim().split('/');if(parts.some(p=>!p)||parts.length%2!==(documentPath?0:1))throw Error('Invalid '+(documentPath?'document':'collection')+' path.');if(!ROOT_COLLECTIONS.includes(parts[0]))throw Error('This editor is scoped to community collections.');return parts;}
  function targetUID(){const uid=$('adminUID').value.trim();if(!uid||uid.includes('/'))throw Error('Select a valid Firebase UID.');return uid;}
  function encode(value){
    if(value instanceof Timestamp)return {$timestamp:{seconds:value.seconds,nanoseconds:value.nanoseconds}};
    if(value instanceof GeoPoint)return {$geo:[value.latitude,value.longitude]};
    if(value instanceof Bytes)return {$bytes:value.toBase64()};
    if(value instanceof DocumentReference)return {$ref:value.path};
    if(Array.isArray(value))return value.map(encode);
    if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,encode(v)]));
    return value;
  }
  function decode(value){
    if(Array.isArray(value))return value.map(decode);
    if(value&&typeof value==='object'){
      if(Object.keys(value).length===1){
        if(value.$timestamp)return new Timestamp(value.$timestamp.seconds,value.$timestamp.nanoseconds);
        if(value.$geo)return new GeoPoint(...value.$geo);
        if(value.$bytes)return Bytes.fromBase64String(value.$bytes);
        if(value.$ref)return doc(db,value.$ref);
      }
      return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,decode(v)]));
    }return value;
  }
  function inputData(){const value=JSON.parse($('adminJSON').value);if(!value||Array.isArray(value)||typeof value!=='object')throw Error('Enter a JSON object.');return decode(value);}
  let openVersion=0,loadedPath='',rawMode=false,originalText=null,originalReadable=null,previewURL=null,browseVersion=0,browseCursor=null,browsePath='';
  const isPost=parts=>parts[0]==='posts'&&parts.length===2;
  const allowedImages=['image/jpeg','image/png','image/webp','image/gif','image/avif'];
  function clearPreview(){if(previewURL)URL.revokeObjectURL(previewURL);previewURL=null;$('adminImage').removeAttribute('src');$('adminImagePreview').hidden=true;}
  function resetDocument(){openVersion++;loadedPath='';rawMode=false;originalText=originalReadable=null;clearPreview();$('adminCompression').hidden=true;$('adminChildren').replaceChildren();$('adminRawToggle').textContent='Show stored JSON';}
  function compressionStatus(){if(!loadedPath)return;const old=typeof originalText==='string'?textBytes(originalText):0,plain=typeof originalReadable==='string'?textBytes(originalReadable):0;$('adminCompressionStatus').textContent='Stored: '+(isCompressedPostText(originalText)?'compressed':'uncompressed')+' · '+old+' bytes'+(plain?' · Readable: '+plain+' bytes':'')+(rawMode?' · Editing stored JSON':' · Editing readable JSON')+($('adminStorage').value==='plain'?' · Keep uncompressed on future sweeps':' · Automatic compression enabled');}
  function renderChildren(parts){$('adminChildren').replaceChildren();for(const name of childCollections(parts))$('adminChildren').append(button('Browse '+name,()=>browse(parts.join('/')+'/'+name)));}
  async function openDocument(path){
    const parts=pathParts(path),version=++openVersion,user=await requireAdmin(),snap=await getDoc(doc(db,...parts));
    if(version!==openVersion||getUser()?.uid!==user.uid)return;
    resetDocument();const accepted=openVersion;loadedPath=path;const data=snap.exists()?snap.data():{};let warning='';
    if(isPost(parts)){
      originalText=typeof data.text==='string'?data.text:'';originalReadable=originalText;
      if(isCompressedPostText(originalText)){try{originalReadable=await decodePostText(originalText);}catch{rawMode=true;warning=' Compression data could not be decoded; raw JSON is shown.';}}
      if(getUser()?.uid!==user.uid||loadedPath!==path||openVersion!==accepted)return;
      $('adminCompression').hidden=false;$('adminStorage').value=data.compressionDisabled===true?'plain':'auto';data.text=rawMode?originalText:originalReadable;
      $('adminRawToggle').textContent=rawMode?'Show readable JSON':'Show stored JSON';compressionStatus();
    }
    $('adminPath').value=path;$('adminCollection').value=parts.slice(0,-1).join('/');syncCollectionMenu();renderChildren(parts);
    $('adminJSON').value=JSON.stringify(encode(data),null,2);
    if(postImagePath(parts)&&snap.exists()&&allowedImages.includes(data.mime)&&data.bytes instanceof Bytes){const bytes=data.bytes.toUint8Array();if(bytes.length<=786432){previewURL=URL.createObjectURL(new Blob([bytes],{type:data.mime}));$('adminImage').src=previewURL;$('adminImageInfo').textContent=data.mime+' · '+bytes.length+' bytes';$('adminImagePreview').hidden=false;}}
    $('adminModal').classList.add('show');notify((snap.exists()?'Loaded '+path:'New document: '+path)+warning);$('adminPath').scrollIntoView({block:'center'});
  }
  async function storedPostValue(value){if(typeof value!=='string')throw Error('Post text must be a string.');const plain=rawMode?await decodePostText(value):value;if($('adminStorage').value==='auto'&&plain===originalReadable&&isCompressedPostText(originalText)&&!rawMode)return originalText;return encodePostText(plain,{compress:$('adminStorage').value==='auto'});}
  action('adminRawToggle',async()=>{if(loadedPath!==$('adminPath').value.trim()||!isPost(pathParts(loadedPath)))throw Error('Load a post first.');const data=JSON.parse($('adminJSON').value);if(!data||typeof data!=='object'||Array.isArray(data))throw Error('Enter a JSON object.');if(typeof data.text==='string')data.text=rawMode?await decodePostText(data.text):await storedPostValue(data.text);rawMode=!rawMode;$('adminJSON').value=JSON.stringify(data,null,2);$('adminRawToggle').textContent=rawMode?'Show readable JSON':'Show stored JSON';compressionStatus();});
  $('adminPath').oninput=()=>{if($('adminPath').value.trim()!==loadedPath){resetDocument();$('adminJSON').value='{}';notify('Load the selected document before editing.');}};

  function button(text,fn){const b=document.createElement('button');b.type='button';b.className='small-btn';b.textContent=text;b.onclick=async()=>{b.disabled=true;try{await requireAdmin();await fn();}catch(e){notify(e.message);$('adminModal').classList.add('show');}finally{b.disabled=false;}};return b;}
  function renderUsers(){const filter=$('adminSearch').value.toLowerCase();$('adminUsers').replaceChildren();for(const u of users){if(![u.id,u.username,u.nickname].join(' ').toLowerCase().includes(filter))continue;const row=document.createElement('div');row.className='control-item';const label=document.createElement('div');label.textContent=(u.nickname||'User')+' @'+(u.username||'')+' · '+u.id+(realAdmins.has(u.id)?' · REAL ADMIN':u.fakeAdmin?' · COSMETIC ADMIN':'');row.append(label,button('Select',()=>{$('adminUID').value=u.id;}));$('adminUsers').append(row);}}
  $('adminSearch').oninput=renderUsers;
  action('adminLoadUsers',async()=>{const snap=await getDocs(query(collection(db,'profiles'),limit(200)));users=snap.docs.map(d=>({...d.data(),id:d.id}));renderUsers();notify('Loaded '+users.length+' profiles. Paste a UID to access a user outside this page.');});
  action('adminEditProfile',()=>openDocument('profiles/'+targetUID()));
  for(const [id,value] of [['adminFakeOn',true],['adminFakeOff',false]])action(id,async()=>{const ref=doc(db,'profiles',targetUID());await runTransaction(db,async tx=>{if(!(await tx.get(ref)).exists())throw Error('Profile not found.');tx.update(ref,{fakeAdmin:value});});notify('Cosmetic badge '+(value?'added':'removed')+'. No permissions changed.');});
  action('adminPromote',async()=>{const uid=targetUID();if(!confirm('Give '+uid+' full community control, including promoting and removing other admins?'))return;if(!(await getDoc(doc(db,'profiles',uid))).exists())throw Error('Profile not found.');await setDoc(doc(db,'admins',uid),{grantedBy:getUser().uid,grantedAt:serverTimestamp()},{merge:true});notify('Real admin granted.');});
  action('adminDemote',async()=>{const uid=targetUID();if(uid===getUser().uid)throw Error('Self-removal is blocked to prevent lockout.');if(!confirm('Revoke real admin for '+uid+'?'))return;await deleteDoc(doc(db,'admins',uid));notify('Admin revoked. Cosmetic badges are separate.');});
  action('miniGrant',async()=>{const uid=targetUID();if(!(await getDoc(doc(db,'profiles',uid))).exists())throw Error('Profile not found.');if((await getDoc(doc(db,'admins',uid))).exists())throw Error('Remove full admin first.');await setDoc(doc(db,'miniAdmins',uid),{grantedBy:getUser().uid,grantedAt:serverTimestamp()});notify('Mini Admin granted.');});
  action('miniRevoke',async()=>{await deleteDoc(doc(db,'miniAdmins',targetUID()));notify('Mini Admin revoked.');});
  async function loadFeaturedImages(){const list=$('featuredImageList');list.replaceChildren();const snap=await getDocs(collection(db,'featuredImages'));for(const d of snap.docs){const row=document.createElement('div');row.textContent=d.data().title||d.data().url;row.append(button('Unfeature',async()=>{await deleteDoc(d.ref);await loadFeaturedImages();}));list.append(row);}}
  action('loadFeaturedImages',loadFeaturedImages);
  let tagLoadVersion=0,loadedTagPage=null;
  function resetTag(){tagLoadVersion++;loadedTagPage=null;$('adminTagEnabled').checked=false;$('adminTagText').value='New stuff';$('adminTagTemporary').checked=false;$('adminTagDuration').value='30';$('adminTagUnit').value='minutes';$('adminTagEnd').value='';$('adminTagSave').disabled=true;$('adminTagStatus').textContent='Load the selected tag before saving.';}
  async function loadTag(){
    resetTag();const page=$('adminTagPage').value,version=tagLoadVersion;
    const snap=await getDoc(doc(db,'navBadges',page));
    if(version!==tagLoadVersion||page!==$('adminTagPage').value)return;
    const data=snap.exists()?snap.data():{};
    $('adminTagEnabled').checked=data.enabled===true;$('adminTagText').value=typeof data.text==='string'?data.text:'New stuff';
    const end=data.endsAt?.toDate?.();
    if(end&&Number.isFinite(end.getTime())){
      $('adminTagTemporary').checked=true;
      const local=new Date(end.getTime()-end.getTimezoneOffset()*60000);
      $('adminTagEnd').value=local.toISOString().slice(0,19);
      if(end.getTime()<=Date.now())$('adminTagEnabled').checked=false;
    }
    loadedTagPage=page;$('adminTagSave').disabled=false;$('adminTagStatus').textContent='Loaded '+page+' tag.'+(end&&end.getTime()<=Date.now()?' (Expired)':'');
  }
  $('adminTagPage').onchange=resetTag;
  action('adminTagLoad',loadTag);
  $('adminTagSave').onclick=async()=>{
    const button=$('adminTagSave'),page=$('adminTagPage').value,version=tagLoadVersion;
    if(loadedTagPage!==page)return;
    const enabled=$('adminTagEnabled').checked,text=$('adminTagText').value.trim()||'New stuff';
    const temporary=$('adminTagTemporary').checked,exact=$('adminTagEnd').value,duration=Number($('adminTagDuration').value),unit=$('adminTagUnit').value;
    button.disabled=true;
    try{
      await requireAdmin();if(version!==tagLoadVersion)return;
      let endsAt=null;
      if(enabled&&temporary){
        const units={seconds:1000,minutes:60000,hours:3600000,days:86400000};
        const end=exact?new Date(exact).getTime():Date.now()+duration*units[unit];
        if((!exact&&(!Number.isSafeInteger(duration)||duration<1))||!Number.isFinite(end)||end<=Date.now()||end>253402300799999)throw Error('Choose a valid future end time or positive duration.');
        endsAt=Timestamp.fromMillis(end);
      }
      await setDoc(doc(db,'navBadges',page),{enabled,text,endsAt});
      if(version===tagLoadVersion){
        $('adminTagStatus').textContent='Saved '+page+' tag.'+(endsAt?' Expires '+endsAt.toDate().toLocaleString()+'.':'');
        if(endsAt){const end=endsAt.toDate();$('adminTagEnd').value=new Date(end.getTime()-end.getTimezoneOffset()*60000).toISOString().slice(0,19);}
        else $('adminTagEnd').value='';
      }
    }
    catch(error){notify(error.message);}finally{if(version===tagLoadVersion&&loadedTagPage===page)button.disabled=false;}
  };
  action('adminPublish',async()=>{
    const title=$('adminAnnTitle').value.trim(),text=$('adminAnnText').value.trim();
    if(!title||!text)throw Error('Enter a title and message.');
    const temporary=$('adminAnnTemporary').checked;
    let endsAt=null;
    if(temporary){
      const end=$('adminAnnEnd').value;
      if(end)endsAt=Timestamp.fromDate(new Date(end));
      else{
        const duration=Number($('adminAnnDuration').value);
        const units={seconds:1000,minutes:60000,hours:3600000};
        if(!Number.isFinite(duration)||duration<=0)throw Error('Enter a positive duration.');
        endsAt=Timestamp.fromDate(new Date(Date.now()+duration*units[$('adminAnnUnit').value]));
      }
      if(!endsAt||endsAt.toMillis()<=Date.now())throw Error('End time must be in the future.');
    }
    const ref=doc(collection(db,'announcements'));
    await setDoc(ref,{title,text,enabled:true,startsAt:serverTimestamp(),endsAt,createdAt:serverTimestamp(),createdBy:getUser().uid});
    $('adminAnnTitle').value='';$('adminAnnText').value='';$('adminAnnEnd').value='';
    notify('Announcement published.');
  });
  function syncCollectionMenu(){const path=$('adminCollection').value.trim();$('adminCollectionMenu').value=ROOT_COLLECTIONS.includes(path)?path:'custom';$('adminCollectionLabel').textContent=path;$('adminBrowseParent').hidden=path.split('/').length<3;}
  async function browse(path=$('adminCollection').value,more=false){
    const parts=pathParts(path,false),version=++browseVersion,user=await requireAdmin();
    const normalized=parts.join('/'),cursor=more&&browsePath===normalized?browseCursor:null;
    const snap=await getDocs(query(collection(db,...parts),orderBy(documentId()),...(cursor?[startAfter(cursor)]:[]),limit(200)));
    if(version!==browseVersion||getUser()?.uid!==user.uid)return;
    $('adminCollection').value=normalized;syncCollectionMenu();browsePath=normalized;browseCursor=snap.docs.at(-1)||null;
    if(!cursor)$('adminDocuments').replaceChildren();
    for(const d of snap.docs){const row=document.createElement('div');row.className='control-item';const data=d.data();const label=document.createElement('div');label.textContent=d.id+(typeof data.nickname==='string'?' · '+data.nickname:typeof data.username==='string'?' · @'+data.username:typeof data.title==='string'?' · '+data.title:'');row.append(label,button(postImagePath(d.ref.path.split('/'))?'View image':'Open',()=>openDocument(d.ref.path)));for(const child of childCollections(d.ref.path.split('/')))row.append(button(child,()=>browse(d.ref.path+'/'+child)));$('adminDocuments').append(row);}
    $('adminMore').hidden=snap.size<200;notify('Loaded '+snap.size+' documents in '+normalized+'.');
  }
  $('adminCollectionMenu').onchange=()=>{const value=$('adminCollectionMenu').value;if(value==='custom'){$('adminCollection').closest('details').open=true;$('adminCollection').focus();return;}$('adminCollection').value=value;syncCollectionMenu();browse(value).catch(e=>notify(e.message));};
  $('adminCollection').oninput=()=>{browseVersion++;browseCursor=null;$('adminMore').hidden=true;syncCollectionMenu();};
  action('adminBrowse',()=>browse());action('adminBrowseAnnouncements',()=>browse('announcements'));
  action('adminMore',()=>browse($('adminCollection').value,true));
  action('adminBrowseParent',()=>browse(pathParts($('adminCollection').value,false).slice(0,-2).join('/')));
  action('adminRead',()=>openDocument($('adminPath').value));
  async function deleteImage(parts){
    const path=parts.join('/');if(!confirm('Delete this image permanently and remove it from its Community post?'))return;
    const image=doc(db,...parts),parent=doc(db,...parts.slice(0,2));
    await runTransaction(db,async tx=>{const current=await tx.get(parent),imageSnap=await tx.get(image);if(!imageSnap.exists())throw Error('Image no longer exists.');if(current.exists()){const stored=current.data().text||'',plain=await decodePostText(stored),next=removeSharedImage(plain,parts[1],parts[3]);if(next!==plain)tx.update(parent,{text:await encodePostText(next,{compress:current.data().compressionDisabled!==true})});}tx.delete(image);});
    resetDocument();$('adminJSON').value='{}';$('adminPath').value='';await browse(parts.slice(0,-1).join('/'));notify('Deleted image '+path+' and removed its post reference.');
  }
  action('adminDeleteImage',async()=>{const parts=pathParts($('adminPath').value);if(!postImagePath(parts)||loadedPath!==parts.join('/'))throw Error('Select an image document first.');await deleteImage(parts);});
  async function write(mode){const parts=pathParts($('adminPath').value),path=parts.join('/');if(parts[0]==='admins')throw Error('Use Make real admin / Remove real admin for role changes.');if(path==='profiles/'+getUser().uid&&(mode==='delete'||mode==='replace'))throw Error('Deleting or replacing your own profile is blocked. Use Merge fields.');if(loadedPath!==path)throw Error('Load the selected document before making changes.');if(mode==='delete'&&postImagePath(parts))return deleteImage(parts);const data=mode==='delete'?null:inputData();if(isPost(parts)&&data&&Object.prototype.hasOwnProperty.call(data,'text')){data.text=await storedPostValue(data.text);data.compressionDisabled=$('adminStorage').value==='plain';}if(!confirm(mode.toUpperCase()+' '+path+'?'+(mode==='replace'?' Omitted fields will be removed.':mode==='delete'?' Subcollections remain.':'')))return;const ref=doc(db,...parts);if(mode==='delete')await deleteDoc(ref);else await setDoc(ref,data,{merge:mode==='merge'});if(mode==='delete'){resetDocument();$('adminJSON').value='{}';$('adminPath').value='';}else await openDocument(path);notify('Completed '+mode+' on '+path);}
  action('adminMerge',()=>write('merge'));action('adminReplace',()=>write('replace'));action('adminDelete',()=>write('delete'));
  function drawBadge(el){const uid=el.dataset.communityBadge;el.textContent=realAdmins.has(uid)||profileBadges.get(uid)?'ADMIN':'';el.hidden=!el.textContent;}
  function badges(){document.querySelectorAll('[data-community-badge]').forEach(el=>{
    const uid=el.dataset.communityBadge;if(!uid)return;
    if(!badgeStops.has(uid)&&getUser()){
      badgeStops.set(uid,onSnapshot(doc(db,'profiles',uid),snap=>{profileBadges.set(uid,snap.exists()&&snap.data().fakeAdmin===true);document.querySelectorAll('[data-community-badge]').forEach(drawBadge);},()=>{}));
    }drawBadge(el);
  });}
  function decorate(root,path){if(!role)return;const actions=root.querySelector('.actions,.comment-actions');if(actions)actions.append(button('Admin edit',()=>openDocument(path)));}
  function stop(){resetTag();resetDocument();browseVersion++;browseCursor=null;$('adminPath').value='';$('adminMore').hidden=true;session++;stops.forEach(fn=>fn());stops=[];badgeStops.forEach(fn=>fn());badgeStops.clear();profileBadges.clear();realAdmins.clear();role=false;users=[];$('adminUsers').replaceChildren();$('adminDocuments').replaceChildren();$('adminJSON').value='{}';$('adminUID').value='';$('adminModal').classList.remove('show');}
  function start(uid){stop();const active=session;
    stops.push(onSnapshot(doc(db,'admins',uid),snap=>{if(active!==session)return;role=snap.exists();onRole(role);if(!role){resetDocument();browseVersion++;$('adminJSON').value='{}';$('adminPath').value='';$('adminDocuments').replaceChildren();$('adminModal').classList.remove('show');}},e=>{role=false;onRole(false);notify(e.message);}));
    stops.push(onSnapshot(collection(db,'admins'),snap=>{realAdmins.clear();snap.forEach(d=>realAdmins.add(d.id));badges();renderUsers();},()=>{}));

    badges();
  }
  return {start,stop,badges,decorate,openDocument};
}
