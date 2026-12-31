import test from 'node:test';
import assert from 'node:assert/strict';
import {aiSystem,HYPOTHETICAL_INSTRUCTIONS} from './ai-prompt.mjs';
import {autoInstructions,parseAutoReply} from './ai-auto.mjs';
import {PRO_FREE_MODEL,PRO_MODEL} from './ai-pro-core.mjs';

test('normal and Pro chat use the same conditional reasoning guidance',()=>{
 const clock={date:'Wednesday, December 30, 2026',time:'7:00 PM',tz:'America/Los_Angeles'};
 for(const model of [PRO_FREE_MODEL,PRO_MODEL]){
  const prompt=aiSystem(clock,model,'No previous image');
  assert.ok(prompt.includes(HYPOTHETICAL_INSTRUCTIONS));
  assert.ok(prompt.includes('distinguishing assumptions from real-world facts'));
  assert.ok(prompt.includes('You have no live web access'));
 }
 assert.match(aiSystem(clock,PRO_FREE_MODEL,''),/GPT-OSS 20B/);
 assert.match(aiSystem(clock,PRO_MODEL,''),/GPT-OSS 120B/);
});
test('Auto shares what-if guidance and distinguishes description from actual image requests',()=>{
 const prompt=autoInstructions({actualTokenCount:null});
 assert.ok(prompt.includes(HYPOTHETICAL_INSTRUCTIONS));
 assert.match(prompt,/imagined scene would look like is TEXT/);
 assert.match(prompt,/If the user wants actual visual output/);
 assert.deepEqual(parseAutoReply('TEXT\nIf Earth had two moons, tides could be more complex.'),{kind:'text',answer:'If Earth had two moons, tides could be more complex.'});
});
