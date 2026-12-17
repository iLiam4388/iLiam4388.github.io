import {test} from 'node:test';
import assert from 'node:assert/strict';
import jpeg from 'jpeg-js';
import {decodeGeneratedImage} from './ai-image-core.mjs';
import {MAX_SYNC_IMAGE_BYTES,syncImageBytes,writeTurnImage,readTurnImage} from './ai-firestore-images.mjs';

const rgba=(width,height)=>{
 const pixels=Buffer.alloc(width*height*4);
 let x=317;
 for(let i=0;i<pixels.length;i+=4){
  x=(1664525*x+1013904223)>>>0;
  pixels[i]=x>>>24;pixels[i+1]=(x>>>16)&255;pixels[i+2]=(x>>>8)&255;pixels[i+3]=255;
 }
 return jpeg.encode({width,height,data:pixels},95).data;
};
test('small JPEGs remain byte-identical while large generated images stay viewable under the document budget',()=>{
 const small=rgba(50,50);assert.deepEqual(syncImageBytes(small),small);
 const large=rgba(1100,900);assert.ok(large.length>MAX_SYNC_IMAGE_BYTES);
 const compressed=syncImageBytes(large);
 assert.ok(compressed.length<=MAX_SYNC_IMAGE_BYTES);
 assert.ok(decodeGeneratedImage(compressed.toString('base64')).equals(compressed));
});
test('a second device can retrieve the same image bytes without IndexedDB, isolated by account and turn',async()=>{
 const cloud=new Map(),tx={create:(ref,data)=>cloud.set(ref.path,data)};
 const turn=(uid,id)=>({collection:sub=>({doc:key=>{
  const path=uid+'/turns/'+id+'/'+sub+'/'+key;
  return {path,get:async()=>({data:()=>cloud.get(path)})};
 }})});
 const img=rgba(40,40);
 writeTurnImage(tx,turn('owner','0'),img);
 assert.deepEqual(await readTurnImage(turn('owner','0')),img);
 assert.equal(await readTurnImage(turn('owner','1')),null);
 assert.equal(await readTurnImage(turn('other','0')),null);
 assert.throws(()=>writeTurnImage(tx,turn('owner','0'),Buffer.alloc(MAX_SYNC_IMAGE_BYTES+1)),/size/);
});
