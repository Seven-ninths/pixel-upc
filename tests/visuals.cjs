'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
global.window={};
for (const file of ['assets3d/engine','campus','campus-details','campus-view','world3d','landscape3d','actors3d','architecture3d'])
  require('../'+file+'.js');
const T=window.PixelEngine.THREE;
const world=window.PixelCampusView;

test('琴岛之眼与南门使用同一坐标系，轮轴在陆地上，海面沿真实岸线闭合',()=>{
  const geo=window.PixelWorld3D.create(T,new T.Group(),world);
  const {center,outline,segments}=window.PixelLandscape.bayLayout(geo,world);
  assert.ok(Math.abs(center.x+142.25)<.1 && Math.abs(center.z-1010.33)<.1);
  assert.ok(Math.abs(Math.hypot(center.x-235.5,center.z-435)-688.26)<.1);
  const map=geo.toMap(center.x,center.z);
  assert.ok(geo.to3D(map).distanceTo(center)<1e-6);
  function wet(x,z) {
    let inside=false;
    for (let i=0,j=outline.length-1;i<outline.length;j=i++) {
      const [u,v]=outline[i], [s,t]=outline[j];
      if ((v>z)!==(t>z) && x<(s-u)*(z-v)/(t-v)+u) inside=!inside;
    }
    return inside;
  }
  assert.equal(wet(center.x,center.z),false);
  assert.equal(wet(center.x+80,center.z),true);
  assert.ok(segments.length>10);
  geo.dispose();
});

test('走跑和骑车姿态的关节坐标有效，脚和轮胎贴近地面',()=>{
  const scene=new T.Scene();
  const cast=window.PixelActors3D.create(T,scene);
  const actor={kind:'player',id:'player',x:0,y:0,z:0,yaw:0};
  for (const speed of [0,5,9,12]) {
    Object.assign(actor,{moving:speed>0,speed,cycling:speed===12});
    for(let i=0;i<60;i++) {
      cast.update({actors:[actor],dt:1/30,time:i/30});
      scene.traverse(m=>{
        if (m.isInstancedMesh && m.count) assert.ok(m.instanceMatrix.array.subarray(0,m.count*16).every(Number.isFinite));
      });
    }
    const feet=scene.getObjectByName(actor.cycling?'自行车胎':'运动鞋');
    assert.equal(feet.count,actor.cycling ? 2 : 4); // 两个轮胎或两只鞋各自的鞋面与鞋底
    // Rotating an axis-aligned bounding box overestimates a rolling tyre.
    const matrix=new T.Matrix4(),point=new T.Vector3(),positions=feet.geometry.attributes.position;
    let low=Infinity;
    for(let j=0;j<feet.count;j++) {
      feet.getMatrixAt(j,matrix);
      for (let k=0;k<positions.count;k++) {
        low=Math.min(low,point.fromBufferAttribute(positions,k).applyMatrix4(matrix).y);
      }
    }
    assert.ok(Math.abs(low)<.055, 'speed='+speed+' minY='+low);
  }
  cast.dispose();
  assert.equal(scene.children.length,0);
});

test('幕墙按楼层和墙宽分窗，保留原轮廓',()=>{
  const group=new T.Group(), scene=new T.Scene();
  const g=new T.BufferGeometry();
  const positions=[0,0,0, 19,0,0, 19,24,0, 0,24,0];
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  g.setAttribute('normal',new T.Float32BufferAttribute([0,0,1,0,0,1,0,0,1,0,0,1],3));
  g.setAttribute('uv',new T.Float32BufferAttribute([0,6,3,6,3,0,0,0],2));
  const material=new T.MeshLambertMaterial();
  material.name='实景立面 · mainlibrary_louvres';
  group.add(new T.Mesh(g,material));
  window.PixelArchitecture.prepare(T,scene,group);
  assert.equal(g.attributes.bayGrid.getX(2),3);
  assert.equal(g.attributes.bayGrid.getY(2),6);
  assert.deepEqual([...g.attributes.position.array],positions);
});
