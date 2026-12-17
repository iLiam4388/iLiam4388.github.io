import jpeg from 'jpeg-js';

export const MAX_SYNC_IMAGE_BYTES=256*1024;
export function syncImageBytes(validated){
 if(validated.length<=MAX_SYNC_IMAGE_BYTES)return validated;
 const raw=jpeg.decode(validated,{useTArray:true,maxResolutionInMP:8,maxMemoryUsageInMB:64,tolerantDecoding:false});
 // Keep smaller uploads as-is. Scale large images progressively to stay below the
 // Community image budget without spreading one image across multiple documents.
 for(const edge of [1280,1024,768,512,320,192]){
  const scale=Math.min(1,edge/Math.max(raw.width,raw.height));
  const width=Math.max(1,Math.round(raw.width*scale)),height=Math.max(1,Math.round(raw.height*scale));
  const data=new Uint8Array(width*height*4);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
   const from=(Math.floor(y*raw.height/height)*raw.width+Math.floor(x*raw.width/width))*4;
   const to=(y*width+x)*4;
   data[to]=raw.data[from];data[to+1]=raw.data[from+1];data[to+2]=raw.data[from+2];data[to+3]=255;
  }
  const encoded=Buffer.from(jpeg.encode({data,width,height},78).data);
  if(encoded.length<=MAX_SYNC_IMAGE_BYTES)return encoded;
 }
 throw Error('Image could not be compressed for cloud sync');
}
export const turnImageRef=turn=>turn.collection('media').doc('image');
export function writeTurnImage(tx,turn,bytes){
 if(!Buffer.isBuffer(bytes)||!bytes.length||bytes.length>MAX_SYNC_IMAGE_BYTES)throw Error('Invalid cloud image size');
 tx.create(turnImageRef(turn),{bytes});
}
export async function readTurnImage(turn){
 const bytes=(await turnImageRef(turn).get()).data()?.bytes;
 return Buffer.isBuffer(bytes)&&bytes.length&&bytes.length<=MAX_SYNC_IMAGE_BYTES?bytes:null;
}
