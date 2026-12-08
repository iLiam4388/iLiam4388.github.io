import jpeg from 'jpeg-js';
// Image generation is successful only when the provider returned a complete decodable JPEG.
export function decodeGeneratedImage(raw){
 if(typeof raw!=='string'||raw.length<100||raw.length>=8*1024*1024||raw.length%4!==0||!/^[A-Za-z0-9+/]+={0,2}$/.test(raw))throw Error('Invalid image payload');
 const bytes=Buffer.from(raw,'base64');
 if(bytes.length<100||bytes[0]!==255||bytes[1]!==216||bytes[bytes.length-2]!==255||bytes[bytes.length-1]!==217)throw Error('Incomplete JPEG');
 const decoded=jpeg.decode(bytes,{useTArray:true,maxResolutionInMP:8,maxMemoryUsageInMB:64,tolerantDecoding:false});
 if(!decoded?.width||!decoded?.height||decoded.data?.length!==decoded.width*decoded.height*4)throw Error('Invalid decoded JPEG');
 return bytes;
}
export function activeImageReservations(value,now=Date.now()){
 return Array.isArray(value)?value.filter(x=>x&&typeof x.id==='string'&&typeof x.uid==='string'&&Number.isFinite(x.expires)&&x.expires>now):[];
}
