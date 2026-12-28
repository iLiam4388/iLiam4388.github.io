import {autoModReason} from "./automod.mjs?v=2";
import {watchLogout} from "./iliam-push.mjs?v=2";
import {initializeApp} from "https://www.gstatic.com/firebasejs/12.2.1/firebase-app.js";
import {getAuth,onAuthStateChanged,signInWithEmailAndPassword,createUserWithEmailAndPassword,signOut} from "https://www.gstatic.com/firebasejs/12.2.1/firebase-auth.js";
import {getFirestore,doc,getDoc,getDocFromServer,setDoc,serverTimestamp} from "https://www.gstatic.com/firebasejs/12.2.1/firebase-firestore.js";
import {firebaseConfig} from "./firebase-config.js";

let mount=document.getElementById("iliam-account");
const floating=!mount;
if(!mount){mount=document.createElement("div");mount.id="iliam-account";mount.className="account-floating";document.body.append(mount);}
if(mount){
  const app=initializeApp(firebaseConfig),auth=getAuth(app),db=getFirestore(app);
  watchLogout(auth);
  const lithiumDialog=document.getElementById("lithium-test");
  const lithiumPopup=lithiumDialog?import("./lithium-test.mjs?v=1").then(({bindLithiumTest})=>bindLithiumTest(lithiumDialog,{
    read: async uid=>(await getDocFromServer(doc(db,"lithiumTestDismissals",uid))).exists(),
    save: uid=>setDoc(doc(db,"lithiumTestDismissals",uid),{dismissedAt:serverTimestamp()}),
    currentUid: ()=>auth.currentUser?.uid
  })).catch(()=>null):null;

  const mediaPopup=document.getElementById("media-preview") ? import("./media-preview.mjs?v=1").catch(()=>null) : null;
  async function previewFor(uid){
    const [media,lithium]=await Promise.all([mediaPopup,lithiumPopup]);
    if(auth.currentUser?.uid!==uid)return;
    if(media)await media.showPreview(uid,lithium,()=>auth.currentUser?.uid);
    else await lithium?.showFor(uid);
  }

  const profileSvg='<svg aria-hidden="true" viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-.14em;flex:none"><circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/></svg>';
  mount.innerHTML='<button class="account-button" type="button" id="iliam-account-toggle">'+profileSvg+' Sign in</button><div class="account-panel" id="iliam-account-panel" hidden><p id="iliam-account-label"></p><a href="/community.html">Open Community profile</a><p></p><button id="iliam-account-signout" type="button">Sign out</button></div>';
  const button=mount.querySelector("#iliam-account-toggle");
  const menu=mount.querySelector("#iliam-account-panel");
  const label=mount.querySelector("#iliam-account-label");
  const overlay=document.createElement("div");
  overlay.id="iliam-login-overlay";overlay.hidden=true;
  overlay.innerHTML=[
    '<div class="login-card" role="dialog" aria-modal="true" aria-labelledby="iliam-login-title">',
    '<div class="login-head"><h2 id="iliam-login-title">Sign in to iLiam</h2></div>',
    '<div class="login-tabs"><button type="button" class="login-tab active" id="iliam-login-tab">LOG IN</button><button type="button" class="login-tab" id="iliam-signup-tab">SIGN UP</button></div>',
    '<p class="login-hint">Log in with your existing username and password.</p>',
    '<form id="iliam-login-form"><label for="iliam-login-username">Username</label><input id="iliam-login-username" autocomplete="username" maxlength="20" placeholder="Example: geometryking" required>',
    '<div id="iliam-signup-nickname" hidden><label for="iliam-login-nickname">Public nickname</label><input id="iliam-login-nickname" maxlength="24" autocomplete="nickname" placeholder="Example: Liam"></div>',
    '<label for="iliam-login-password">Password</label><input id="iliam-login-password" type="password" autocomplete="current-password" minlength="6" maxlength="72" placeholder="Password" required>',
    '<div id="iliam-signup-confirm" hidden><label for="iliam-login-confirm">Confirm password</label><input id="iliam-login-confirm" type="password" autocomplete="new-password" minlength="6" maxlength="72" placeholder="Type the password again"></div>',
    '<button class="login-submit" id="iliam-login-submit" type="submit">LOG IN</button></form>',
    '<p class="login-error" id="iliam-login-error" role="alert"></p></div>'
  ].join("");
  document.body.append(overlay);
  const $=id=>overlay.querySelector("#"+id);
  let mode="login",user=null,profile=null,creating=false;
  function setMode(next){
    mode=next;const signup=next==="signup";
    $("iliam-signup-nickname").hidden=!signup;
    $("iliam-signup-confirm").hidden=!signup;
    $("iliam-login-tab").classList.toggle("active",!signup);
    $("iliam-signup-tab").classList.toggle("active",signup);
    $("iliam-login-title").textContent=signup?"Create your iLiam account":"Sign in to iLiam";
    $("iliam-login-submit").textContent=signup?"SIGN UP":"LOG IN";
    overlay.querySelector(".login-hint").textContent=signup?"Choose a new username and password. If that username already has an account, use Log In instead.":"Log in with your existing username and password.";
    $("iliam-login-password").autocomplete=signup?"new-password":"current-password";
    $("iliam-login-error").textContent="";
  }
  function open(){menu.hidden=true;overlay.hidden=false;$("iliam-login-username").focus();}
  function close(){overlay.hidden=true;$("iliam-login-error").textContent="";}
  function refreshButton(){
    const name=profile?(profile.nickname||profile.username):user?"Account setup":"Sign in";
    button.replaceChildren();
    button.insertAdjacentHTML("afterbegin",profileSvg);
    button.append(document.createTextNode(" "+name));
    if(floating)mount.hidden=!!profile;
    label.textContent=profile?(profile.nickname||profile.username)+" · @"+profile.username:"Account";
  }
  button.onclick=()=>{
    if(profile)menu.hidden=!menu.hidden;
    else open();
  };
  document.getElementById("login")?.addEventListener("click",e=>{if(!user){e.preventDefault();open();}});
  $("iliam-login-tab").onclick=()=>setMode("login");
  $("iliam-signup-tab").onclick=()=>setMode("signup");
  mount.querySelector("#iliam-account-signout").onclick=async()=>{menu.hidden=true;await signOut(auth);};
  async function loadProfile(current){
    if(!current){profile=null;refreshButton();return;}
    try{
      const snap=await getDoc(doc(db,"profiles",current.uid));
      if(auth.currentUser?.uid!==current.uid)return;
      profile=snap.exists()?snap.data():null;
      refreshButton();
      if(profile){close();void previewFor(current.uid);}
      else {setMode("signup");open();$("iliam-login-username").value=(current.email||"").split("@")[0];$("iliam-login-error").textContent="Finish setting up your account: enter your public nickname and password.";}
    }catch(e){$("iliam-login-error").textContent="Could not load profile: "+e.message;refreshButton();}
  }
  onAuthStateChanged(auth,async current=>{
    user=current;profile=null;refreshButton();
    if(lithiumPopup)void lithiumPopup.then(popup=>popup?.reset());
    if(mediaPopup)void mediaPopup.then(media=>media?.resetPreview());
    if(!current){setMode("login");open();}
    else if(!creating)await loadProfile(current);
  });
  $("iliam-login-form").onsubmit=async e=>{
    e.preventDefault();
    const username=$("iliam-login-username").value.trim().toLowerCase().replace(/[^a-z0-9_]/g,"");
    const password=$("iliam-login-password").value,nickname=$("iliam-login-nickname").value.trim();
    const submit=$("iliam-login-submit"),error=$("iliam-login-error");
    error.textContent="";
    if(username.length<3){error.textContent="Username must have at least three characters.";return;}
    if(password.length<6){error.textContent="Password must have at least six characters.";return;}
    if(mode==="signup"&&(!nickname||password!==$("iliam-login-confirm").value)){
      error.textContent="Enter a public nickname and matching passwords.";return;
    }
    if(mode==="signup"){const blocked=autoModReason(username)||autoModReason(nickname);if(blocked){error.textContent="AutoMod: "+blocked;return;}}
  submit.disabled=true;
    try{
      const email=username+"@users.iliam.app";
      if(mode==="signup"){
        creating=true;
        const existing=auth.currentUser;
        const result=existing?.email===email&&!profile?await signInWithEmailAndPassword(auth,email,password):await createUserWithEmailAndPassword(auth,email,password);
        await setDoc(doc(db,"profiles",result.user.uid),{
          username,nickname,photoURL:"",createdAt:serverTimestamp()
        });
        creating=false;user=result.user;await loadProfile(result.user);
        if(profile&&/\/liamgpt\.html$/i.test(location.pathname)){location.reload();return;}
      }else await signInWithEmailAndPassword(auth,email,password);
      $("iliam-login-password").value="";$("iliam-login-confirm").value="";
    }catch(ex){
      error.textContent=/invalid-credential|wrong-password|user-not-found/.test(ex.code||"")?"Incorrect username or password.":
        /email-already-in-use/.test(ex.code||"")?"That username is taken. Log in instead.":ex.message;
    }finally{creating=false;submit.disabled=false;}
  };
}
