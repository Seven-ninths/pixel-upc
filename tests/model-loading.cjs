'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(require.resolve('../campus3d.js'), 'utf8');

// Stop at the GLTF loader boundary. This needs neither a GPU nor the full campus file.
async function download(bytes, response, expectedError = /到达解析器/) {
  const stages = [];
  let received;
  const engine = {GLTFLoader: class {
    parse(buffer) {
      received = Array.from(new Uint8Array(buffer));
      throw Error('到达解析器');
    }
  }};
  const window = new Proxy({PixelEngine:engine, PixelLandscape:{load(){}}},
    {get:(target, key) => target[key] ?? {}});
  const document = {querySelector:() => ({content:'campus.glb', dataset:{bytes}})};
  vm.runInNewContext(source, {window, document, fetch:async () => response});
  await assert.rejects(window.PixelScene3D.create({
    canvas:{getContext:() => true}, progress:(value, text) => stages.push({value, text}),
  }), expectedError);
  return {received, stages};
}

test('模型按解压后的实际字节汇报进度，与压缩响应头无关', async () => {
  const stream = new ReadableStream({start(controller) {
    for (const data of [[1,2],[3],[4,5]]) controller.enqueue(Uint8Array.from(data));
    controller.close();
  }});
  const {received,stages} = await download('5', new Response(stream, {headers:{'Content-Length':'3'}}));
  assert.deepEqual(received, [1,2,3,4,5]);
  assert.deepEqual(stages.map(s=>s.value), [25,25+29*2/5,25+29*3/5,54,55]);
  assert.match(stages[1].text, /MB/);
});

test('不将截断或错版的模型传入解析器', async () => {
  for (const [size, message] of [['4', /未下载完整/], ['2', /版本已更改/]]) {
    const result = await download(size, new Response(Uint8Array.of(1,2,3)), message);
    assert.equal(result.received, undefined);
  }
});

test('兼容旧网页和没有流式接口的浏览器', async () => {
  const fallback = {ok:true, arrayBuffer:async () => Uint8Array.of(6,7).buffer};
  assert.deepEqual((await download('2',fallback)).received,[6,7]);
  assert.deepEqual((await download(undefined,new Response(Uint8Array.of(8)))).received,[8]);
});

test('3D 中断后跳过树干涂白参数，贴图、材质数组与共享模型均只释放一次',()=>{
  const window={};
  vm.runInNewContext(source,{window});
  const freed=[];
  const resource=name=>({dispose(){freed.push(name);}});
  const map={...resource('bark'),isTexture:true};
  const gloss={...resource('gloss'),isTexture:true};
  const geometry=resource('stem'),material={...resource('wood'),map,roughnessMap:gloss};
  const objects=[{geometry,material,isInstancedMesh:true,...resource('tree')},
    {geometry,material:[material,resource('bench')],customDepthMaterial:material},
    {shadow:resource('sun')}];
  window.PixelScene3D.disposeScene({traverse:visit=>objects.forEach(visit)},
    {stone:map,whitewash:{value:1},sky:{...resource('sky'),isTexture:true}});
  assert.deepEqual(freed.sort(),['bark','bench','gloss','sky','stem','sun','tree','wood']);
});
