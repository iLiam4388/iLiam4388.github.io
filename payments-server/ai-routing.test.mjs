import test from 'node:test';
import assert from 'node:assert/strict';
import {aiRoute,needsImageContext,unsupportedImageClaim,safeChatAnswer} from './ai-routing.mjs';
const cases=[
  [
    "Explain what you drew",
    "image",
    "text"
  ],
  [
    "Can you write a story?",
    "image",
    "text"
  ],
  [
    "Make it into text",
    "image",
    "text"
  ],
  [
    "Make it shorter",
    "image",
    "text"
  ],
  [
    "Generate a picture of a castle",
    "text",
    "image"
  ],
  [
    "Can you create an image of a cat?",
    "text",
    "image"
  ],
  [
    "Make it brighter",
    "image",
    "image"
  ],
  [
    "Another one",
    "image",
    "image"
  ],
  [
    "I want you to generate an image of a robot",
    "text",
    "image"
  ],
  [
    "Could you please help me create a beautiful picture of Mars?",
    "text",
    "image"
  ],
  [
    "Show me what a moon base would look like",
    "text",
    "image"
  ],
  [
    "Can you generate images?",
    "text",
    "text"
  ],
  [
    "Give me a prompt for generating an image",
    "image",
    "text"
  ],
  [
    "How can I make an image?",
    "image",
    "text"
  ],
  [
    "Create an image without text",
    "text",
    "image"
  ],
  [
    "Please add a hat",
    "image",
    "image"
  ],
  [
    "Make her look like a superhero",
    "image",
    "image"
  ],
  [
    "Generate one",
    "text",
    "text"
  ],
  [
    "Tell me about a picture",
    "image",
    "text"
  ],
  [
    "Do not generate an image",
    "image",
    "text"
  ],
  [
    "Generate a logo for a website",
    "text",
    "image"
  ],
  [
    "What is the capital of France?",
    "image",
    "text"
  ],
  [
    "Make it more realistic",
    "text",
    "image",
    [
      {
        "role": "user",
        "content": "Generate a picture of a castle"
      },
      {
        "role": "assistant",
        "content": "[Image generated and attached]"
      }
    ]
  ],
  [
    "Yes please",
    "text",
    "image",
    [
      {
        "role": "user",
        "content": "I like castles"
      },
      {
        "role": "assistant",
        "content": "Would you like me to generate an image of a castle?"
      }
    ]
  ],
  [
    "Make one",
    "text",
    "image",
    [
      {
        "role": "user",
        "content": "I like castles"
      },
      {
        "role": "assistant",
        "content": "I can create a picture of one."
      }
    ]
  ],
  [
    "Yes",
    "text",
    "text",
    [
      {
        "role": "user",
        "content": "Help me with homework"
      },
      {
        "role": "assistant",
        "content": "Would you like another example?"
      }
    ]
  ]
];
test('Auto routes explicit, contextual, and text requests',()=>{for(const [p,k,e,h] of cases)assert.equal(aiRoute('auto',p,k,h),e,p);});
test('manual modes always win',()=>{assert.equal(aiRoute('text','Draw a cat','image'),'text');assert.equal(aiRoute('image','A cat','text'),'image');});
test('short visual follow-ups require context',()=>{assert.equal(needsImageContext('Yes please','text',true),true);assert.equal(needsImageContext('A standalone picture of a cat','text',false),false);});
test('unverified image claims are replaced, ordinary text survives',()=>{for(const c of ["[Image generated and attached]","I have generated your image.","Here is your generated picture.","Your image has been successfully created.","![cat](attachment:cat.jpg)"]){assert.equal(unsupportedImageClaim(c),true,c);assert.notEqual(safeChatAnswer(c),c);}for(const c of ["You can generate an image using Create image mode.","I cannot generate an image in Chat mode.","To draw a cat, start with a circle."])assert.equal(safeChatAnswer(c),c);});

test('short image format corrections use even non-visual previous context',()=>{
 const history=[{role:'user',content:'Show me a smiling emoji'},{role:'assistant',content:'😀'}];
 for(const prompt of ['As a image','as an image','No, as a picture instead','in picture form, please.','an image instead']){
  assert.equal(aiRoute('auto',prompt,'text',history),'image',prompt);
  assert.equal(needsImageContext(prompt,'text',true),true,prompt);
  assert.equal(aiRoute('auto',prompt,'text',[]),'text',prompt);
  assert.equal(needsImageContext(prompt,'text',false),false,prompt);
  assert.equal(aiRoute('text',prompt,'text',history),'text',prompt);
 }
});
test('image format discussions and corrections without an image request stay in Chat',()=>{
 const history=[{role:'user',content:'Show me a smiling emoji'},{role:'assistant',content:'😀'}];
 for(const prompt of ['Can that be saved as an image?','What does as an image mean?','Explain it as an image might appear.','No you are in auto mode','Not as an image','Use text instead']){
  assert.equal(aiRoute('auto',prompt,'text',history),'text',prompt);
 }
});


test('Auto mode correction resumes a missed image request without changing modes',()=>{
 const history=[{role:'user',content:'Show me a smiling emoji'},{role:'assistant',content:'😀'},{role:'user',content:'As an image'},{role:'assistant',content:"I'm in chat mode right now, so I can't generate an image directly. Please switch to Create image mode."}];
 for(const prompt of ['YOU ARE IN AUTO','No, you are in Auto mode','I am already using Auto','Auto is enabled','Try again']){
  assert.equal(aiRoute('auto',prompt,'text',history),'image',prompt);
  assert.equal(needsImageContext(prompt,'text',true),true,prompt);
 }
 assert.equal(aiRoute('auto','YOU ARE IN AUTO','text',[]),'text');
 assert.equal(aiRoute('text','YOU ARE IN AUTO','text',history),'text');
 assert.equal(aiRoute('auto','Explain what an emoji is','text',history),'text');
 assert.doesNotMatch(safeChatAnswer(history.at(-1).content,'auto'),/switch to Create image/i);
});
