// Use the signed-in recipient's existing invitation. Never write a chat message.
const day = 86400000;
const ms = stamp => stamp?.toMillis?.() || 0;
export function missedInvite(room, member, uid, now=Date.now()){
  if(!room || !member || member.uid!==uid || member.status!=="ringing" ||
     !room.participants?.includes(uid) || !["audio","video"].includes(room.type))return;
  const caller=member.invitedBy || room.hostId, created=ms(member.updatedAt);
  if(!caller || caller===uid || !room.participants.includes(caller) || !created || created<=now-30*day)return;
  if(room.status!=="ended" && now-created<120000)return;
  return {caller,created,type:room.type};
}

let owner="", rooms=new Map(), members=new Map(), blocked=new Set(), fetchMember;
let generation=0, onChange=()=>{}, timer, watching=false;
const pending=new Set();
export function resetMissed(){
  generation++;
  owner="";rooms.clear();members.clear();blocked=new Set();fetchMember=null;
  pending.clear();clearTimeout(timer);onChange();
}
export function observeMissed(callback){onChange=callback;}
export function checkMissed(){watching=true;sync();}
export function hideMissed(){watching=false;clearTimeout(timer);}
export function setCallBlocks(ids){blocked=new Set(ids);onChange();}
export function setRooms(uid,docs,load){
  if(owner&&owner!==uid)resetMissed();
  owner=uid;fetchMember=load;
  const now=Date.now();
  const previous=rooms;
  rooms=new Map(docs.map(d=>[d.id,d.data()])
    .filter(([,r])=>r.hostId!==uid&&ms(r.createdAt)>now-30*day)
    .sort((a,b)=>ms(b[1].createdAt)-ms(a[1].createdAt)).slice(0,50));
  for(const id of members.keys()){
    if(!rooms.has(id)||(previous.get(id)?.status==="open"&&rooms.get(id).status==="ended"&&members.get(id)?.status==="ringing"))
      members.delete(id);
  }
  sync();
}
export function setMember(uid,id,data){
  if(uid!==owner||!rooms.has(id))return;
  members.set(id,data);sync();
}
function sync(){
  clearTimeout(timer);
  if(!watching||!owner)return;
  const ticket=generation;
  let next=Infinity;
  for(const [id,r] of rooms){
    const m=members.get(id);
    if(r.status==="open"){
      if(m?.status==="ringing"&&ms(m.updatedAt)+120000>Date.now())
        next=Math.min(next,ms(m.updatedAt)+120000);
    }else if(!members.has(id)&&!pending.has(id)){
      pending.add(id);
      fetchMember(id).then(data=>{
        if(ticket===generation&&rooms.has(id)&&!members.has(id))members.set(id,data);
      }).catch(()=>{}).finally(()=>{
        if(ticket===generation){pending.delete(id);scheduleDraw();}
      });
    }
  }
  if(Number.isFinite(next))timer=setTimeout(sync,Math.max(1,next-Date.now()+25));
  scheduleDraw();
}
let drawTimer;
function scheduleDraw(){clearTimeout(drawTimer);drawTimer=setTimeout(onChange,40);}
export function missedFor(uid){
  if(!uid||uid!==owner)return [];
  const list=[];
  for(const [id,r] of rooms){
    const item=missedInvite(r,members.get(id),uid);
    if(item&&!blocked.has(item.caller)&&!blocked.has(r.hostId))list.push({id,...item});
  }
  return list.sort((a,b)=>b.created-a.created);
}
