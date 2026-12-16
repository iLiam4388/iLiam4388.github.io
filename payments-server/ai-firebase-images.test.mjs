import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Readable,Writable} from 'node:stream';
import {firebaseImages} from './ai-firebase-images.mjs';
import {imagePrefix} from './ai-retention.mjs';

function fixture(){
 const objects=new Map(),options=[];
 const bucket={
  file(key){return {
   createWriteStream(opts){
    options.push(opts);const chunks=[];
    return new Writable({write(chunk,_enc,done){chunks.push(chunk);done();},final(done){
     if(objects.has(key)&&opts.preconditionOpts.ifGenerationMatch===0)return done(Object.assign(Error('Exists'),{code:412}));
     objects.set(key,Buffer.concat(chunks));done();
    }});
   },
   createReadStream(){
    if(objects.has(key))return Readable.from([objects.get(key)]);
    return Readable.from((async function*(){throw Object.assign(Error('Missing'),{code:404});})());
   }
  };},
  async deleteFiles({prefix}){for(const key of objects.keys())if(key.startsWith(prefix))objects.delete(key);}
 };
 return {objects,options,writer:firebaseImages(bucket),reader:firebaseImages(bucket)};
}
const prefix=imagePrefix('account-a','conversation-00001');
const key=prefix+'0000000000.jpg',other=imagePrefix('account-b','conversation-00001')+'0000000000.jpg';
test('separate instances read the same private persisted bytes without overwrite or cross-account collisions',async()=>{
 const {writer,reader,options}=fixture();
 const jpeg=Buffer.from([255,216,42,255,217]);
 await writer.save(key,jpeg);
 assert.deepEqual(await reader.load(key),jpeg);
 assert.equal(await reader.load(other),null);
 assert.equal(options[0].metadata.cacheControl,'private, no-store');
 assert.equal(options[0].metadata.firebaseStorageDownloadTokens,undefined);
 await assert.rejects(writer.save(key,Buffer.from([1])),{code:412});
 assert.deepEqual(await reader.load(key),jpeg);
});
test('retention removes only the intended conversation objects and rejects broad deletion',async()=>{
 const {writer,reader}=fixture();
 await writer.save(key,Buffer.from([1]));await writer.save(other,Buffer.from([2]));
 await assert.rejects(writer.removeConversation('liamgpt/'));
 await writer.removeConversation(prefix);
 assert.equal(await reader.load(key),null);
 assert.deepEqual(await reader.load(other),Buffer.from([2]));
});
test('bounds object downloads and failed uploads',async()=>{
 const {writer,reader,objects}=fixture(),bytes=Buffer.alloc(6*1024*1024+1);
 await assert.rejects(writer.save(key,bytes),/Invalid image size/);
 objects.set(key,bytes);
 await assert.rejects(reader.load(key),/size limit/);
});
