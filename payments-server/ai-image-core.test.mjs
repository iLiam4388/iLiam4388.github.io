import test from 'node:test';
import assert from 'node:assert/strict';
import {decodeGeneratedImage,activeImageReservations} from './ai-image-core.mjs';
const fixture='/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAAIAAgDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAf/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAABQf/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCOALiMf//Z';
test('a real generated JPEG is accepted',()=>{assert.deepEqual(decodeGeneratedImage(fixture),Buffer.from(fixture,'base64'));});
test('empty, fake, corrupt and incomplete image payloads are rejected',()=>{const fake=Buffer.alloc(200);fake[0]=255;fake[1]=216;fake[198]=255;fake[199]=217;for(const bad of [null,'','[Image generated and attached]',fixture.slice(0,-4),fake.toString('base64')])assert.throws(()=>decodeGeneratedImage(bad));});
test('expired image slots do not consume user or global allowance',()=>{const a={id:'a',uid:'u1',expires:200},b={id:'b',uid:'u2',expires:100};assert.deepEqual(activeImageReservations([a,b,null],150),[a]);assert.deepEqual(activeImageReservations([a,b],200),[]);assert.deepEqual(activeImageReservations(null,200),[]);});
