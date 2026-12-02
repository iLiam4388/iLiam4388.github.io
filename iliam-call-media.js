// Shared WebRTC capture for private and group calls. A browser permission
// request is not abortable; release any stream that arrives after timeout.
const pending=new Map();
const TIMEOUT_MS=20000;
export async function captureCallMedia(type){
 const devices=navigator.mediaDevices;
 if(!devices?.getUserMedia||typeof RTCPeerConnection==="undefined")
  throw Error("This browser does not support WebRTC calls.");
 const video=type==="video";
 const key=video?"video":"audio";
 if(pending.has(key))
  throw Error("A previous media request is still open in your browser. Close its permission prompt or reload the page before retrying.");
 const vr=/OculusBrowser|Quest|Mobile VR|Meta Quest/i.test(navigator.userAgent||"");
 const constraints={audio:true,video:video?(vr?true:{facingMode:"user",width:{ideal:640},height:{ideal:480}}):false};
 let timedOut=false,timer;
 const native=devices.getUserMedia(constraints);
 pending.set(key,native);
 const result=native.then(stream=>{
  if(timedOut){stream.getTracks().forEach(track=>track.stop());return;}
  if(!stream.getAudioTracks().length||(video&&!stream.getVideoTracks().length)){
   stream.getTracks().forEach(track=>track.stop());
   throw Error(video?"No camera or microphone was received. Check permissions or try an audio call.":"No microphone was received. Check your browser permissions.");
  }
  return stream;
 }).finally(()=>{if(pending.get(key)===native)pending.delete(key);});
 try{
  return await Promise.race([result,new Promise((_,reject)=>{
   timer=setTimeout(()=>{
    timedOut=true;
    reject(Error(video?"Camera/microphone request timed out. Check browser permissions, or try an audio call. If the permission prompt is stuck, reload the page.":"Microphone request timed out. Check your headset and browser microphone permissions, then reload and retry."));
   },TIMEOUT_MS);
  })]);
 }finally{clearTimeout(timer);}
}
