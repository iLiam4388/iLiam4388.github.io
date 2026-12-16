import {Readable, Writable} from 'node:stream';
import {pipeline} from 'node:stream/promises';

const MAX_BYTES=6*1024*1024;
export function firebaseImages(bucket,timeout=12000){
 return {
  async save(key,bytes){
   if(!Buffer.isBuffer(bytes)||!bytes.length||bytes.length>MAX_BYTES)throw Error('Invalid image size');
   const file=bucket.file(key);
   await pipeline(Readable.from([bytes]),file.createWriteStream({
    resumable:false,validation:'crc32c',preconditionOpts:{ifGenerationMatch:0},
    metadata:{contentType:'image/jpeg',cacheControl:'private, no-store'}
   }),{signal:AbortSignal.timeout(timeout)});
  },
  async load(key){
   let total=0;
   const chunks=[];
   try{
    await pipeline(bucket.file(key).createReadStream(),new Writable({write(chunk,_encoding,done){
     total+=chunk.length;
     if(total>MAX_BYTES)return done(Error('Stored image exceeds size limit'));
     chunks.push(chunk);done();
    }}),{signal:AbortSignal.timeout(timeout)});
   }catch(e){if(Number(e?.code)===404)return null;throw e;}
   return Buffer.concat(chunks,total);
  },
  async removeConversation(prefix){
   if(!/^liamgpt\/[^/]+\/[\w-]{16,80}\/$/.test(prefix))throw Error('Invalid image cleanup prefix');
   await bucket.deleteFiles({prefix});
  }
 };
}
