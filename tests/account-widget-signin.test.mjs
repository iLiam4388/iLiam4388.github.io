import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import {join, relative} from 'node:path';
import {fileURLToPath} from 'node:url';
import vm from 'node:vm';
import {autoModReason} from '../automod.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const source=readFileSync(join(root,'account-widget.js'),'utf8');
const css=readFileSync(join(root,'account-widget.css'),'utf8');

function htmlFiles(dir){
  return readdirSync(dir,{withFileTypes:true}).flatMap(entry=>{
    const path=join(dir,entry.name);
    return entry.isDirectory()&&!entry.name.startsWith('.')&&entry.name!=='node_modules'
      ?htmlFiles(path):entry.isFile()&&entry.name.endsWith('.html')?[path]:[];
  });
}

test('all account sign-in pages use the same versioned styles and widget',()=>{
  const widgetPages=htmlFiles(root).filter(path=>/src="[^"]*account-widget\.js\?v=/.test(readFileSync(path,'utf8')));
  // The redundant hidden-games directory was intentionally removed. Require the
  // remaining named pages, and still validate every page that imports the widget.
  for(const file of ['2d-rider.html','3d-rider.html','downloads.html','games.html','index.html','liam-coins.html','liamgpt.html','other.html','photos.html','store.html','videos.html','vr-forge/index.html','whiteboard.html']) assert.ok(widgetPages.includes(join(root,file)),file);
  const version=(file,ext)=>readFileSync(file,'utf8').match(new RegExp('account-widget\\.'+ext+'\\?v=([^"]+)'))?.[1];
  const homeVersion=version(join(root,'index.html'),'js');
  assert.ok(homeVersion);
  for(const path of widgetPages){
    assert.equal(version(path,'js'),homeVersion,relative(root,path));
    assert.equal(version(path,'css'),homeVersion,relative(root,path));
    assert.doesNotMatch(readFileSync(path,'utf8'),/account-widget-classic\.css/);
  }
  const community=readFileSync(join(root,'community.html'),'utf8');
  assert.equal(version(join(root,'community.html'),'css'),homeVersion);
  const dialog=community.slice(community.indexOf('id="authModal"'),community.indexOf('id="profileModal"'));
  for(const cls of ['login-card','login-tabs','login-hint','login-tab','login-submit','login-error']){
    assert.match(dialog,new RegExp(cls));
    assert.ok(css.includes('.'+cls));
  }
  assert.doesNotMatch(dialog,/aria-label="Close"|close-modal|login-close/);
  assert.match(community,/authModal\.classList\.remove\("show"\)/); // hides after account initialization
  assert.doesNotMatch(source,/login-close|communityStyle|homePage|Escape/);
});

// Lightweight DOM and Firebase doubles exercise the real widget without real accounts.
function node(id=''){
  return {id,hidden:false,value:'',textContent:'',disabled:false,children:[],className:'',
    classList:{toggle(){}},focus(){},replaceChildren(){},insertAdjacentHTML(){},
    append(...children){this.children.push(...children);}};
}

async function mountWidget(path){
  let overlay,markup='',authListener,profileExists=true,auth={currentUser:null},calls=[];
  const nodes=new Map(), events=new Map();
  const get=id=>{if(!nodes.has(id))nodes.set(id,node(id));return nodes.get(id)};
  const mount=get('iliam-account');
  mount.querySelector=sel=>get(sel.slice(1));
  const document={
    getElementById:id=>id==='iliam-account'?mount:null,
    createElement(){
      overlay=node();
      Object.defineProperty(overlay,'innerHTML',{
        set(value){markup=value;for(const m of value.matchAll(/id="([^"]+)"/g))get(m[1]);},
        get(){return markup;}
      });
      overlay.querySelector=sel=>sel.startsWith('#')?get(sel.slice(1)):get(sel);
      return overlay;
    },
    body:node(),createTextNode:t=>t,
    addEventListener:(name,handler)=>events.set(name,handler)
  };
  const login=async(_auth,email,password)=>{
    calls.push(['login',email,password]);
    if(password==='wrong123'){const error=new Error('bad credentials');error.code='auth/invalid-credential';throw error}
    auth.currentUser={uid:'test',email};await authListener(auth.currentUser);return {user:auth.currentUser};
  };
  const context={autoModReason,document,location:{pathname:path,reload(){calls.push(['reload'])}},firebaseConfig:{},
    watchLogout(){},initializeApp:()=>({}),getAuth:()=>auth,getFirestore:()=>({}),
    onAuthStateChanged:(_,handler)=>{authListener=handler},
    signInWithEmailAndPassword:login,createUserWithEmailAndPassword:async(a,email,password)=>{
      calls.push(['signup',email,password]);auth.currentUser={uid:'new',email};await authListener(auth.currentUser);return {user:auth.currentUser};
    },
    signOut:async()=>{auth.currentUser=null;await authListener(null)},
    doc:()=>({}),getDoc:async()=>({exists:()=>profileExists,data:()=>({username:'tester',nickname:'Tester'})}),
    setDoc:async()=>{profileExists=true;calls.push(['profile'])},serverTimestamp:()=>0
  };
  vm.runInNewContext(source.replace(/^import .*;$/gm,''),context);
  await authListener(null);
  return {overlay,get,markup,events,calls};
}

for(const path of ['/index.html','/photos.html','/liamgpt.html','/vr-forge/index.html']){
  test('uniform non-dismissible account form: '+path,async()=>{
    const {overlay,get,markup,events,calls}=await mountWidget(path);
    assert.equal(overlay.hidden,false);
    assert.match(markup,/LOG IN<\/button>/);assert.match(markup,/SIGN UP<\/button>/);
    assert.match(markup,/placeholder="Example: geometryking"/);
    assert.doesNotMatch(markup,/login-close|aria-label="Close"/);
    assert.equal(typeof overlay.onclick,'undefined');
    assert.equal(events.has('keydown'),false);
    const login=get('iliam-login-tab'),signup=get('iliam-signup-tab');
    const username=get('iliam-login-username'),password=get('iliam-login-password');
    const submit=get('iliam-login-submit'),error=get('iliam-login-error'),nickname=get('iliam-login-nickname');
    const confirm=get('iliam-login-confirm'),form=get('iliam-login-form');
    const submitForm=()=>form.onsubmit({preventDefault(){}});
    assert.equal(get('iliam-login-title').textContent,'Sign in to iLiam');
    assert.equal(get('iliam-signup-nickname').hidden,true);
    signup.onclick();
    assert.equal(get('iliam-login-title').textContent,'Create your iLiam account');
    assert.equal(get('iliam-signup-confirm').hidden,false);
    assert.equal(submit.textContent,'SIGN UP');
    login.onclick();
    assert.equal(get('iliam-signup-confirm').hidden,true);
    username.value='tester';password.value='wrong123';
    await submitForm();
    assert.equal(error.textContent,'Incorrect username or password.');
    assert.equal(overlay.hidden,false);
    password.value='good123';
    await submitForm();
    assert.equal(overlay.hidden,true);
    assert.deepEqual(calls.at(-1),['login','tester@users.iliam.app','good123']);
    await get('iliam-account-signout').onclick();
    assert.equal(overlay.hidden,false);
    signup.onclick();username.value='newtester';password.value='good123';nickname.value='New Tester';
    confirm.value='mismatch';
    await submitForm();assert.match(error.textContent,/matching passwords/);
    assert.equal(overlay.hidden,false);
    confirm.value='good123';
    nickname.value='k.y.s';
    await submitForm();
    assert.match(error.textContent,/AutoMod/);
    assert.equal(calls.some(call=>call[0]==='signup'),false);
    nickname.value='New Tester';
    await submitForm();
    assert.ok(calls.some(call=>call[0]==='signup'));
    assert.ok(calls.some(call=>call[0]==='profile'));
    assert.equal(overlay.hidden,true);
  });
}
