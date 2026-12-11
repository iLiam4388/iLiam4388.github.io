import test from 'node:test';
import assert from 'node:assert/strict';
import {autoInstructions,parseAutoReply} from './ai-auto.mjs';

test('model text response retains natural prose',()=>{
 assert.deepEqual(parseAutoReply('TEXT\nYou have 7 image credits.\nYour exact token use is unavailable.'),{kind:'text',answer:'You have 7 image credits.\nYour exact token use is unavailable.'});
});
test('model image decision supplies a standalone visual prompt',()=>{
 assert.deepEqual(parseAutoReply('IMAGE\nA cheerful yellow smiling emoji on a white background.'),{kind:'image',imagePrompt:'A cheerful yellow smiling emoji on a white background.'});
});
test('invalid model output cannot execute an image request',()=>{
 for(const input of ['','I generated an image','IMAGE','TEXT\n   ','DELETE\nall','```IMAGE\ncat```'])assert.throws(()=>parseAutoReply(input));
});
test('image prompt has a server-controlled size ceiling',()=>{
 assert.equal(parseAutoReply('IMAGE\n'+'x'.repeat(2000)).imagePrompt.length,1600);
});
test('model receives verified runtime facts, not invented token counts',()=>{
 const rules=autoInstructions({dailyPersonalLimits:{text:25,image:7},actualTokenCount:null});
 assert.ok(rules.includes('"text":25'));
 assert.ok(rules.includes('"actualTokenCount":null'));
 assert.ok(rules.includes('A request count is not a token count.'));
});
