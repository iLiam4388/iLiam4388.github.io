// iLiam gallery: local curated files, stock search, and the moderated Liam Library.
(async function(){
 const grid=document.getElementById('gallery'),status=document.getElementById('gallery-status');
 const video=document.body.dataset.gallery==='videos',kind=video?'Video':'Image';
 const source=video?'videos.json':'photos.json',key=video?'video':'image';
 const labels=video?['iLiam Videos','Stock Videos','Liam Library']:['iLiam Photos','Stock Images','Liam Library'];
 const tabs=document.createElement('nav');tabs.className='gallery-tabs';tabs.setAttribute('aria-label','Media sources');
 const browse=document.createElement('button');browse.type='button';browse.className='gallery-browse';browse.hidden=true;
 const caption=document.createElement('p');caption.className='gallery-source-description';
 grid.before(tabs,caption);
 const originals=[];
 function makeCard(item){
  const path=item[key];if(typeof path!=='string'||!path.trim())return null;
  const card=document.createElement('article');card.className='card';card.dataset.mediaKey=path;
  const mediaBox=document.createElement('div');mediaBox.className='media';
  const media=document.createElement(video?'video':'img');media.src=path;
  if(video){media.controls=true;media.preload='metadata';media.playsInline=true;}
  else{media.loading='lazy';media.decoding='async';media.alt=item.title||'iLiam photo';}
  mediaBox.append(media);
  const title=document.createElement('div');title.className='file-name';title.textContent=item.title||path.split('/').pop();
  const download=document.createElement('a');download.className='download-btn';download.href=item.download||path;
  download.download=path.split('/').pop()||'iliam-media';download.textContent='DOWNLOAD';
  card.append(mediaBox,title,download);return card;
 }
 let modulePromise;
 async function mediaModule(){
  if(!modulePromise)modulePromise=(async()=>{
   const mod=await import('./community-media.js?v=27');
   const {initializeApp,getApps,getApp}=await import('https://www.gstatic.com/firebasejs/12.2.1/firebase-app.js');
   const {getAuth}=await import('https://www.gstatic.com/firebasejs/12.2.1/firebase-auth.js');
   const {getFirestore}=await import('https://www.gstatic.com/firebasejs/12.2.1/firebase-firestore.js');
   const {firebaseConfig}=await import('./firebase-config.js');
   const app=getApps().length?getApp():initializeApp(firebaseConfig);
   const auth=getAuth(app);await auth.authStateReady();mod.configureLeonLibrary({db:getFirestore(app),getUser:()=>auth.currentUser,getAdmin:()=>false});
   mod.installMediaViewer();return {mod,auth};
  })();
  return modulePromise;
 }
 let selected=0,dispose=null,revision=0;
 async function setTab(index){
  const rev=++revision;selected=index;dispose?.();dispose=null;
  [...tabs.children].forEach((b,i)=>{b.setAttribute('aria-current',i===index?'page':'false');b.classList.toggle('active',i===index);});
  grid.classList.toggle('gallery-external',index!==0);
  if(index===0){caption.textContent='Official iLiam '+(video?'videos':'photos')+'.';grid.replaceChildren(...originals);status.textContent=originals.length?'':'No items yet.';return;}
  caption.textContent=index===1?'Explore stock '+(video?'videos':'images')+'.':'Explore media shared by the iLiam community.';
  grid.replaceChildren();status.textContent='Loading…';
  const panel=document.createElement('section');panel.className='gallery-inline-browser';grid.append(panel);
  try{
   const {mod,auth}=await mediaModule();if(rev!==revision)return;
   status.textContent='';
   // The approved catalog requires an account; don't issue a denied query for guests.
   if(index===2&&!auth.currentUser){
    const message=document.createElement('p'),link=document.createElement('a');
    message.textContent='Sign in to browse Liam Library. ';
    link.href='community.html';link.textContent='Sign in through Community';
    message.append(link);panel.append(message);return;
   }
   dispose=mod.mountGalleryBrowser(kind,panel,index===1?'stock':'library',m=>{
    const preview=document.createElement('div');preview.className='gallery-inline-preview';
    const close=document.createElement('button');close.type='button';close.textContent='×';close.title='Close preview';close.setAttribute('aria-label','Close preview');close.style.cssText='float:right;font-size:24px;line-height:1;padding:6px 10px';close.onclick=()=>preview.remove();
    const view=document.createElement('div');view.className='cm-attachment';view.dataset.cmMedia=JSON.stringify(m);
    const save=document.createElement('button');save.type='button';save.textContent='Download '+kind;const notice=document.createElement('p');notice.setAttribute('role','status');save.onclick=async()=>{save.disabled=true;notice.textContent='Downloading…';try{const existing=view.querySelector('button');const fileButton=[...view.querySelectorAll('button')].find(b=>b.textContent==='Save file');if(fileButton){fileButton.click();notice.textContent='';return;}if(!/^https:\/\//i.test(m.url)||mod.isLibraryMedia(m.url,kind)){if(existing&&existing.textContent==='Preview')existing.click();notice.textContent='Load the preview, then use Save file.';return;}const response=await fetch(m.url,{credentials:'omit'});if(!response.ok)throw Error('Download unavailable');const blob=await response.blob();if(!blob.type.startsWith(kind.toLowerCase()+'/'))throw Error('Not a media file');const u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download=decodeURIComponent(new URL(m.url).pathname.split('/').pop())||'iliam-'+kind.toLowerCase();a.click();setTimeout(()=>URL.revokeObjectURL(u),60000);notice.textContent='';}catch(e){notice.textContent='This provider blocks direct downloads. ';const link=document.createElement('a');link.href=m.url;link.target='_blank';link.rel='noopener noreferrer';link.textContent='Open original to save';notice.append(link);}finally{save.disabled=false;}};preview.append(close,save,notice,view);panel.querySelector('.gallery-inline-preview')?.remove();panel.prepend(preview);preview.scrollIntoView({block:'nearest'});
   });
  }catch(e){if(rev===revision)status.textContent='Could not load media: '+e.message;}
 }
 labels.forEach((label,i)=>{const button=document.createElement('button');button.type='button';button.textContent=label;button.onclick=()=>setTab(i);tabs.append(button);});
 try{
  const response=await fetch(source,{cache:'no-cache'});if(!response.ok)throw Error(source+' HTTP '+response.status);
  const items=await response.json();if(!Array.isArray(items))throw Error('Invalid gallery data');
  items.forEach(item=>{const card=item&&makeCard(item);if(card)originals.push(card);});
  setTab(0);
  import('./media-sizing.js?v=1').then(m=>m.installMediaSizing(video?'videos':'photos',originals)).catch(e=>console.warn('Media sizing unavailable',e));
 }catch(e){status.textContent='Could not load '+source+'. Please refresh the page.';setTab(0);}
})();
