// iLiam gallery: local curated files, stock search, and the moderated Liam Library.
(async function(){
 const grid=document.getElementById('gallery'),status=document.getElementById('gallery-status');
 const video=document.body.dataset.gallery==='videos',kind=video?'Video':'Image';
 const source=video?'videos.json':'photos.json',key=video?'video':'image';
 const labels=video?['iLiam Videos','Stock Videos','Liam Library']:['iLiam Photos','Stock Images','Liam Library'];
 const tabs=document.createElement('nav');tabs.className='gallery-tabs';tabs.setAttribute('aria-label','Media sources');
 const browse=document.createElement('button');browse.type='button';browse.className='gallery-browse';browse.hidden=true;
 const caption=document.createElement('p');caption.className='gallery-source-description';
 grid.before(tabs,caption,browse);
 const originals=[];
 function makeCard(item){
  const path=item[key];if(typeof path!=='string'||!path.trim())return null;
  const card=document.createElement('article');card.className='card';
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
   const mod=await import('./community-media.js?v=21');
   const {initializeApp,getApps,getApp}=await import('https://www.gstatic.com/firebasejs/12.2.1/firebase-app.js');
   const {getAuth}=await import('https://www.gstatic.com/firebasejs/12.2.1/firebase-auth.js');
   const {getFirestore}=await import('https://www.gstatic.com/firebasejs/12.2.1/firebase-firestore.js');
   const {firebaseConfig}=await import('./firebase-config.js');
   const app=getApps().length?getApp():initializeApp(firebaseConfig);
   const auth=getAuth(app);mod.configureLeonLibrary({db:getFirestore(app),getUser:()=>auth.currentUser,getAdmin:()=>false});
   mod.installMediaViewer();return mod;
  })();
  return modulePromise;
 }
 let selected=0;
 async function openBrowser(){
  try{
   const mod=await mediaModule(),source=selected===1?'stock':'library';
   mod.openMediaPicker(kind,m=>{
    grid.replaceChildren();
    const item=document.createElement('article');item.className='gallery-selection';
    const view=document.createElement('div');view.className='cm-attachment';view.dataset.cmMedia=JSON.stringify(m);
    item.append(view);grid.append(item);
    status.textContent='Selected '+kind.toLowerCase()+'. Download to save it to this device when prompted.';
   },source);
  }catch(e){status.textContent='Could not open media browser: '+e.message;}
 }
 browse.onclick=openBrowser;
 function setTab(index){
  selected=index;
  [...tabs.children].forEach((b,i)=>{b.setAttribute('aria-current',i===index?'page':'false');b.classList.toggle('active',i===index);});
  if(index===0){browse.hidden=true;caption.textContent='Official iLiam '+(video?'videos':'photos')+'.';grid.replaceChildren(...originals);status.textContent=originals.length?'':'No items yet.';return;}
  grid.replaceChildren();browse.hidden=false;browse.textContent='Browse '+labels[index];
  caption.textContent=index===1?'Search curated stock '+(video?'video clips':'images and photos')+'. Select one to preview or download.':'Browse approved community '+(video?'videos':'images')+'. Select a file to download into your browser cache.';
  status.textContent='Select “'+browse.textContent+'” to explore '+labels[index]+'.';
 }
 labels.forEach((label,i)=>{const button=document.createElement('button');button.type='button';button.textContent=label;button.onclick=()=>{setTab(i);if(i!==0)openBrowser();};tabs.append(button);});
 try{
  const response=await fetch(source,{cache:'no-cache'});if(!response.ok)throw Error(source+' HTTP '+response.status);
  const items=await response.json();if(!Array.isArray(items))throw Error('Invalid gallery data');
  items.forEach(item=>{const card=item&&makeCard(item);if(card)originals.push(card);});
  setTab(0);
 }catch(e){status.textContent='Could not load '+source+'. Please refresh the page.';setTab(0);}
})();
