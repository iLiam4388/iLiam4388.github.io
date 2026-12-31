import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read = name => readFileSync(new URL("../"+name,import.meta.url),"utf8");
test("texture polish is opt-in to the eight main pages; Other and editors are untouched",()=>{
 for(const page of ["index","photos","videos","downloads","community","store","games","liamgpt"])
  assert.match(read(page+".html"),/href="texture-polish\.css\?v=1"/);
 for(const page of ["other","whiteboard","3d-rider","2d-rider","arcade","vr-forge"])
  assert.doesNotMatch(read(page+".html"),/texture-polish\.css/);
});
test("only equipped textures change LiamGPT and the popup chrome stays neutral",()=>{
 const css=read("texture-polish.css"), popup=read("lithium-test.css");
 assert.match(css,/body\.lc-texture\[data-lc-skin\] \.shell :is\(aside,\.chat-head,\.composer\)/);
 assert.match(css,/body\.lc-texture\[data-lc-skin\] \.shell :is\(\.chat,#messages\)/);
 assert.match(css,/\.shell \.input-row #prompt \{\s*color: var\(--skin-fg\) !important;\s*background: transparent !important;/);
 assert.match(popup,/body\.lc-texture\[data-lc-skin\] :is\(#lithium-test, #media-preview\) header \{\s*background: transparent !important;/);
 assert.match(popup,/background: #101a28 !important;/);
 assert.match(read("index.html"),/lithium-test\.css\?v=6/);
});
