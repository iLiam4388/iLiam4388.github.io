import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const source=readFileSync(new URL('../gallery.js',import.meta.url),'utf8').replace(/\bimport\(/g,'loadModule(');
const element=()=>({
  dataset:{},children:[],textContent:'',classList:{toggle(){}},
  setAttribute(){},append(...nodes){this.children.push(...nodes);},
  replaceChildren(...nodes){this.children=nodes;},
});
async function gallery(kind,user){
  const grid=element(),status=element(),mounted=[];
  let tabs;
  grid.before=(nav)=>{tabs=nav;};
  const modules=new Map([
    ['community-media.js',{configureLeonLibrary(){},installMediaViewer(){},mountGalleryBrowser(kind,panel,source){mounted.push([kind,source]);return ()=>{};}}],
    ['firebase-app.js',{getApps:()=>[],initializeApp:()=>({})}],
    ['firebase-auth.js',{getAuth:()=>({currentUser:user,authStateReady:async()=>{}})}],
    ['firebase-firestore.js',{getFirestore:()=>({})}],
    ['firebase-config.js',{firebaseConfig:{}}],
    ['media-sizing.js',{installMediaSizing(){}}],
  ]);
  await vm.runInNewContext(source,{
    document:{body:{dataset:{gallery:kind}},getElementById:id=>id==='gallery'?grid:status,createElement:element},
    fetch:async()=>({ok:true,json:async()=>[]}),
    loadModule:async spec=>modules.get(spec.split('/').at(-1).split('?')[0]),
    console,
  });
  return {grid,tabs,mounted};
}
for(const [kind,mediaType] of [['photos','Image'],['videos','Video']]){
  test(kind+': signed-out Library explains sign-in without querying the catalog',async()=>{
    const {grid,tabs,mounted}=await gallery(kind,null);
    await tabs.children[2].onclick();
    const message=grid.children[0].children[0];
    assert.match(message.textContent,/Sign in to browse Liam Library/);
    assert.equal(message.children[0].href,'community.html');
    assert.deepEqual(mounted,[]);
    await tabs.children[1].onclick();
    assert.deepEqual(mounted,[[mediaType,'stock']]);
  });
  test(kind+': signed-in Library still opens',async()=>{
    const {tabs,mounted}=await gallery(kind,{uid:'fixture'});
    await tabs.children[2].onclick();
    assert.deepEqual(mounted,[[mediaType,'library']]);
  });
}
