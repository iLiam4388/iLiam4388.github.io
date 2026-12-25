// Store the compressed caption in the existing text field so older retention jobs
// preserve it. Media markers stay readable for Firestore achievement rules.
export const GZIP_PREFIX='⟦iLiam-gzip:v1:';
const MEDIA_START=/⟦iLiam-media(?:-meta)?:v1:|\[iLiam (?:Image|Video)\]\(/;
const MAX_TEXT=24000, MAX_UTF8=MAX_TEXT*4;
const encoder=new TextEncoder();
const decoder=()=>new TextDecoder('utf-8',{fatal:true,ignoreBOM:true});
export const textBytes=s=>encoder.encode(s).length;
export const isCompressedPostText=s=>typeof s==='string'&&s.startsWith(GZIP_PREFIX);
function base64(bytes){let binary='';for(let at=0;at<bytes.length;at+=8192)binary+=String.fromCharCode(...bytes.subarray(at,at+8192));return btoa(binary);}
async function readBounded(stream,max){const reader=stream.getReader(),parts=[];let size=0;try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>max){await reader.cancel();throw Error('Compressed post exceeds its size limit.');}parts.push(value);}const result=new Uint8Array(size);let i=0;for(const p of parts){result.set(p,i);i+=p.byteLength;}return result;}finally{reader.releaseLock();}}
export async function encodePostText(text,{compress=true}={}){
 if(typeof text!=='string'||text.length>MAX_TEXT)throw Error('Post content exceeds 24,000 characters.');
 const reserved=isCompressedPostText(text);
 if(!compress&&!reserved)return text;
 if(!globalThis.CompressionStream||!globalThis.DecompressionStream){if(reserved)throw Error('This browser cannot safely encode the reserved post prefix.');return text;}
 const at=text.search(MEDIA_START),head=at<0?text:text.slice(0,at),tail=at<0?'':text.slice(at);
 if(!head)return text;
 try{
  const bytes=encoder.encode(head);if(decoder().decode(bytes)!==head){if(reserved)throw Error('Invalid Unicode post content.');return text;}
  const compressed=await readBounded(new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip')),MAX_UTF8+1024);
  const stored=GZIP_PREFIX+base64(compressed)+'⟧'+tail;
  if(stored.length<=MAX_TEXT&&(reserved||textBytes(stored)<textBytes(text)))return stored;
  if(reserved)throw Error('Post content uses the reserved storage prefix.');
 }catch(e){if(reserved)throw e;}
 return text;
}
// Server sweep uses the same codec, respecting existing marker and size limits.
export async function compressExistingPost(text){
 if(typeof text!=='string'||isCompressedPostText(text)||text.length>MAX_TEXT)return text;
 return encodePostText(text);
}
export async function decodePostText(stored){
 if(!isCompressedPostText(stored))return typeof stored==='string'?stored:'';
 if(stored.length>MAX_TEXT||!globalThis.DecompressionStream)throw Error('Compressed post cannot be read in this browser.');
 const end=stored.indexOf('⟧',GZIP_PREFIX.length);
 const payload=stored.slice(GZIP_PREFIX.length,end);
 if(end<0||!payload||!/^([A-Za-z0-9+/]{4})*([A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(payload))throw Error('Invalid compressed post data.');
 const bytes=Uint8Array.from(atob(payload),c=>c.charCodeAt(0));
 const decoded=await readBounded(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')),MAX_UTF8);
 const head=decoder().decode(decoded),tail=stored.slice(end+1);
 // Media markers must remain outside the compressed segment. Never render hidden
 // attachment instructions or expand content beyond the existing post limit.
 if(MEDIA_START.test(head)||head.length+tail.length>MAX_TEXT)throw Error('Invalid compressed post content.');
 return head+tail;
}
export async function readablePost(data){try{return {...data,text:await decodePostText(data.text)};}catch{return {...data,text:'[This post could not be decompressed.]',compressionError:true};}}
export const ROOT_COLLECTIONS=['posts','profiles','announcements','admins','usernames','reviews','games'];
export function postImagePath(parts){return parts.length===4&&parts[0]==='posts'&&parts[2]==='images';}
export function childCollections(parts){
 if(parts.length===2&&parts[0]==='posts')return ['comments','votes','images'];
 if(parts.length===2&&parts[0]==='profiles')return ['followers','following','savedPosts'];
 if(parts.length===4&&parts[0]==='posts'&&parts[2]==='comments')return ['likes'];
 return [];
}
// Remove a shared image token and its metadata, shifting attachment indices.
export function removeSharedImage(text,postId,imageId){
 const target='shared:'+postId+':'+imageId,removed=[];let index=0;
 let result=text.replace(/⟦iLiam-media:v1:(Image|Video|Sketch):([^⟧]+)⟧/g,(whole,kind,url)=>{
  let decoded;try{decoded=decodeURIComponent(url);}catch{return whole;}
  const at=index++;if(kind==='Image'&&decoded===target){removed.push(at);return '';}return whole;
 });
 if(!removed.length)return text;
 return result.replace(/⟦iLiam-media-meta:v1:(\d+):([A-Za-z0-9_-]+)⟧/g,(whole,n,payload)=>{
  const at=Number(n);if(removed.includes(at))return '';const shift=removed.filter(i=>i<at).length;return '⟦iLiam-media-meta:v1:'+(at-shift)+':'+payload+'⟧';
 }).trim();
}
