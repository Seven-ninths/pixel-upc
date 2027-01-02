'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
global.window={};
for (const file of ['assets3d/engine','campus','campus-details','campus-view','world3d','paving3d','landscape3d','portrait3d','motion3d','sleeves3d','actors3d','architecture3d','avenue3d','assets3d/district','grounds3d','campus3d'])
  require('../'+file+'.js');
const T=window.PixelEngine.THREE;
const world=window.PixelCampusView;

test('琴岛之眼与南门使用同一坐标系，轮轴在陆地上，海面沿真实岸线闭合',()=>{
  const geo=window.PixelWorld3D.create(T,new T.Group(),world);
  const {center,outline,segments}=window.PixelLandscape.bayLayout(geo,world);
  assert.ok(Math.abs(center.x+142.57)<.1 && Math.abs(center.z-1008.17)<.1);
  assert.ok(Math.abs(Math.hypot(center.x-235.5,center.z-435)-686.63)<.1);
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
  for (const speed of [0,1.12,1.55,2.12,4.35,5,6.2,9,12]) {
    Object.assign(actor,{moving:speed>0,speed,cycling:speed===12});
    const feet=scene.getObjectByName(actor.cycling?'自行车胎':'运动鞋');
    const matrix=new T.Matrix4(),point=new T.Vector3(),positions=feet.geometry.attributes.position;
    let contacts=0,flight=0;
    for(let i=0;i<90;i++) {
      cast.update({actors:[actor],dt:1/30,time:i/30});
      scene.traverse(m=>{
        if (m.isInstancedMesh && m.count) assert.ok(m.instanceMatrix.array.subarray(0,m.count*16).every(Number.isFinite));
      });
      assert.equal(feet.count,actor.cycling ? 2 : 4);
      if(i<30) continue;
      // Sample two seconds of actual sole vertices. A running stride
      // includes a flight interval when neither foot touches the ground.
      let low=Infinity;
      for(let j=0;j<feet.count;j++) {
        feet.getMatrixAt(j,matrix);
        for (let k=0;k<positions.count;k++)
          low=Math.min(low,point.fromBufferAttribute(positions,k).applyMatrix4(matrix).y);
      }
      assert.ok(low>-.02 && low<.26,'speed='+speed+' minY='+low);
      if(Math.abs(low)<.055) contacts++;
      else flight++;
    }
    if(speed<=2.12 || actor.cycling) assert.equal(contacts,60);
    else assert.ok(contacts>=28 && flight>0,'speed='+speed+' contacts='+contacts);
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

test('四十三个取景点与南门共用地图坐标，环绕镜头还原眼位',()=>{
  const geo=window.PixelWorld3D.create(T,new T.Group(),world);
  const {point}=window.PixelAvenue;
  const views=window.PixelAvenue.viewpoints(T,world);
  const eyes=[[-24,26,392],[17,17,181],[82,58,434],[-141,13,543],
    [.2,5.65,-21],[-8,14,154],[-8,99,679],[-207,60,717],[196,128,684],[-10,24,106],[168,172,270],[289,78,376],
    [-419,17,578],[-281,25,646],[-261,71,269],[216,44,390],[-12,65,150],[-153,48,-58],[126,69,-102],[447,124,-123],[-137,75,58],[161,82,803],[-48,33,350],
    [-248,6.3,646],[-21,27,40],[12,21,25],[.8,20,102],
    [2.1,1.85,-45],[1,56,-226],[-104,115,456],[-304,36,658],[158,84,486],[78.72,1.63,572.52],[9.3,1.62,413],[-101.85,1.63,389.9],[-129.87,1.62,335.07],[-165.1,1.62,338.51],[-226.8,1.66,288.48],[-220,1.68,353.32],[-232.2,1.64,331.18],[-226.7,1.63,316.86],
    [-435,132,162],[155,960,355]];
  assert.equal(views.length,eyes.length);
  views.forEach(({bearing,pitch,distance,focus,fov},i)=>{
    const [east,height,north]=eyes[i];
    const angle=bearing-world.northAngle;
    const eye=focus.clone().addScaledVector(new T.Vector3(
      -Math.sin(angle)*Math.cos(pitch),Math.sin(pitch),Math.cos(angle)*Math.cos(pitch)),distance);
    const map=geo.toMap(eye.x,eye.z);
    assert.ok(eye.distanceTo(point(T,world,east,height,north))<1e-6);
    const roundTrip=geo.to3D(map);
    assert.ok(Math.hypot(roundTrip.x-eye.x,roundTrip.z-eye.z)<1e-6);
    assert.ok(Math.abs(eye.y-height)<1e-6 && fov>0 && fov<90);
  });
  geo.dispose();
});

test('只替换匹配的主楼上部，保留裙楼、原始网格与其他楼宇',()=>{
  const root=new T.Group(),tower=new T.Group();
  root.add(tower);
  const glass=new T.Mesh(new T.BufferGeometry(),new T.MeshLambertMaterial());
  const canopy=new T.Mesh();
  glass.material.name='实景立面 · mainlibrary';
  canopy.material.name='航拍屋顶 · central-canopy';
  const pos=new T.Float32BufferAttribute([0,0,0, 4,0,0, 4,27.9,0, 0,27.9,0,
    0,29,0, 4,29,0, 4,38,0, 0,38,0],3);
  glass.geometry.setAttribute('position',pos);
  glass.geometry.setIndex([0,1,2,0,2,3,4,5,6,4,6,7]);
  tower.add(glass,canopy);
  assert.equal(window.PixelAvenue.towerBase(root),false);
  assert.ok(canopy.visible);
  pos.setY(4,27.9);
  const other=glass.clone();
  other.geometry=glass.geometry.clone();
  root.add(other);
  assert.equal(window.PixelAvenue.towerBase(root),true);
  assert.equal(glass.geometry.drawRange.count,6);
  assert.equal(glass.geometry.index.count,12);
  assert.equal(glass.userData.baseVertices,4);
  assert.equal(other.geometry.drawRange.count,Infinity);
  assert.equal(canopy.visible,false);
});

test('步道行人按取景位置和时间出入，转弯时位置连续',()=>{
  const {point,pedestrians,viewpoints}=window.PixelAvenue;
  const walk=pedestrians(T,world);
  const dorm=viewpoints(T,world)[3].focus;
  const frame=(where,t,min=1056)=>{
    const actors=[];
    walk(actors,where,t,min);
    return actors;
  };
  const first=frame(dorm,0);
  assert.equal(first.filter(a=>a.id.startsWith('path-0-')).length,9);
  assert.equal(new Set(first.map(a=>a.id)).size,first.length);
  assert.equal(frame(dorm,1,35).length,0);
  assert.equal(frame(point(T,world,800,1,900),1).length,0);
  assert.ok(frame(point(T,world,22,0,245),0).length>0);
  let previous=first;
  for(let t=1;t<=165;t++) {
    const current=frame(dorm,t);
    for (let i=0;i<current.length;i++) {
      const a=current[i],b=previous[i];
      assert.equal(a.id,b.id);
      assert.ok(Math.hypot(a.x-b.x,a.z-b.z)<1.75);
      assert.ok(Number.isFinite(a.yaw));
    }
    previous=current;
  }
});

test('近景人物表面连续，运动时衣袖和裤管无无效顶点，退远后释放近景绘制',()=>{
  const scene=new T.Scene(),cast=window.PixelActors3D.create(T,scene);
  const camera=new T.PerspectiveCamera();
  const actor={kind:'player',id:'player',x:0,y:0,z:0,yaw:0,moving:true,speed:9};
  const fabric=scene.getObjectByName('连贯的衣袖与裤管');
  const head=scene.getObjectByName('面部轮廓');
  for (const cycling of [false,true]) {
    actor.cycling=cycling;
    for(let i=0;i<24;i++) {
      cast.update({actors:[actor],dt:1/30,time:i/30,camera});
      assert.equal(head.count,1);
      assert.equal(fabric.visible,true);
      const geometry=fabric.geometry;
      assert.ok(geometry.drawRange.count>0 && geometry.drawRange.count<=geometry.index.count);
      const active=geometry.drawRange.count/6;
      for(const key of ['position','normal','color']) {
        const attr=geometry.attributes[key];
        assert.ok(attr.updateRanges[0].count>=active*3);
        assert.ok(attr.array.subarray(0,attr.updateRanges[0].count).every(Number.isFinite));
      }
    }
  }
  camera.position.z=11;
  const peer={...actor,id:'peer',kind:'student',cycling:false};
  cast.update({actors:[peer],dt:1/30,time:1,camera});
  assert.equal(head.count,0);
  assert.equal(fabric.visible,false);
  assert.equal(fabric.geometry.drawRange.count,0);
  cast.dispose();
  assert.equal(scene.children.length,0);
});

test('宿舍阳台避让只在镜头与墙面相交时生效，远景不绘制细栏杆',()=>{
  const group=new T.Group(),scene=new T.Scene();
  const g=new T.BufferGeometry();
  const coords=[0,3.4,0, 3.7,3.4,0, 3.7,18.9,0, 0,18.9,0];
  g.setAttribute('position',new T.Float32BufferAttribute(coords,3));
  g.setAttribute('normal',new T.Float32BufferAttribute([0,0,1,0,0,1,0,0,1,0,0,1],3));
  g.setAttribute('uv',new T.Float32BufferAttribute([0,5,1,5,1,0,0,0],2));
  const mat=new T.MeshLambertMaterial();
  mat.name='学生公寓实景 · salmon';
  group.add(new T.Mesh(g,mat));
  const {updateTrim,shotLimit}=window.PixelArchitecture.prepare(T,scene,group);
  const target=new T.Vector3(2,12,9),dir=new T.Vector3(0,0,-1);
  const limit=shotLimit(target,dir,12);
  assert.ok(limit>5 && limit<7);
  assert.equal(shotLimit(new T.Vector3(2,1,9),dir,12),12);
  assert.equal(shotLimit(target,dir.clone().negate(),12),12);
  const trim=scene.getObjectByName('近景窗套、栏杆与空调');
  updateTrim({position:target},'medium');
  assert.ok(trim.visible && trim.count>40);
  updateTrim({position:new T.Vector3(0,0,400)},'medium');
  assert.ok(!trim.visible);
  assert.equal(g.attributes.position.count,4);
});

test('树冠高度图沿用现有坐标，合并重叠树冠，忽略低矮花坛和图外树木',()=>{
  const trees=[{x:1,z:1,base:0,length:3},{x:1,z:1,base:0,length:5},
    {x:-75,z:107,base:.5,length:3},{x:15,z:-65,base:0,length:.6,kind:'flowers'},
    {x:1029,z:-99,base:0,length:2}];
  const map=window.PixelLandscape.canopyMap(T,trees);
  const at=(x,z)=>map.image.data[Math.floor((x+1024)/2)+1024*Math.floor((z+1024)/2)]/10;
  assert.ok(at(1,1)>10 && at(1,1)<12);
  assert.ok(at(-75,107)>6);
  assert.equal(at(107,-75),0);
  assert.equal(at(15,-65),0);
  assert.equal(at(-1019,-97),0);
  map.dispose();
});

test('第一人称的阳光随镜头转到另一侧，身体不动时手腕不跟着光源旋转',()=>{
  const rig=window.PixelSleeves.create(T),pose=window.PixelMotion.create().state;
  const camera=new T.PerspectiveCamera(),sky={sunDir:{value:new T.Vector3(1,.5,0).normalize()}};
  const env={sun:new T.DirectionalLight(0xffe9c8,2.5),light:new T.HemisphereLight(),skyColors:sky};
  const frames=[];
  for(const yaw of [0,Math.PI]){
    camera.rotation.y=yaw;
    camera.updateMatrixWorld(true);
    rig.update(1.7,pose,{},.3,600,camera,env);
    rig.draw({autoClear:true,clearDepth(){},render(scene){
      frames.push([scene.children.find(s=>s.isDirectionalLight).position.x,
        scene.getObjectByName('右臂').skeleton.getBoneByName('wrist').rotation.x]);
    }});
  }
  assert.ok(frames[0][0]>.8 && frames[1][0]<-.8);
  assert.equal(frames[0][1],frames[1][1]);
  rig.dispose();
});

test('光华大道两处草叶沿绿化带内缘裁切，航拍及流畅模式不绘制近景草叶',()=>{
  const scene=new T.Scene(),camera=new T.PerspectiveCamera();
  const {avenueDetail,vergeAt,medians}=window.PixelPaving3D;
  const update=avenueDetail(T,scene,world,{},{}),matrix=new T.Matrix4();
  const grass=scene.children.filter(obj=>obj.isInstancedMesh);
  assert.ok(grass.length>0);
  const c=Math.cos(world.northAngle),s=Math.sin(world.northAngle);
  let tufts=0;
  for(const mesh of grass) {
    for(let i=0;i<mesh.count;i++) {
      mesh.getMatrixAt(i,matrix);
      const dx=matrix.elements[12]-235.5,dz=matrix.elements[14]-435;
      const x=dx*c-dz*s,n=-dx*s-dz*c;
      assert.ok(medians.some(m=>vergeAt(m,x,n)<-.20));
      tufts++;
    }
  }
  assert.ok(tufts>10000 && tufts<62000);
  const visible=(quality,aerial=false)=>{
    update(camera,quality,aerial,.016,'clear','summer');
    return grass.filter(t=>t.visible).length;
  };
  for(const n of [72,271]) {
    camera.position.copy(window.PixelAvenue.point(T,world,2,1.62,n));
    assert.ok(visible('high')>0 && visible('high')<grass.length);
    assert.equal(visible('low'),0);
    assert.equal(visible('high',true),0);
  }
  camera.position.copy(window.PixelAvenue.point(T,world,0,1.62,190));
  assert.equal(visible('high'),0);
});

function mockCrownCanvas(t) {
  // Only the instance transforms are under test here. Edge renders the atlas.
  const noop=()=>{};
  const ctx={save:noop,translate:noop,rotate:noop,scale:noop,beginPath:noop,moveTo:noop,
    quadraticCurveTo:noop,fill:noop,lineTo:noop,stroke:noop,restore:noop};
  global.document={createElement:()=>({getContext:()=>ctx})};
  t.after(()=>{delete global.document;});
}

test('近景树根与树冠共用树位，阴影按有效叶片裁剪，航拍收起近景树根',t=>{
  mockCrownCanvas(t);
  const scene=new T.Scene();
  const update=window.PixelLandscape.grove(T,scene,[
    {x:2,z:1,base:0,length:3,radius:.16,winterBare:true},
    {x:3,z:0,base:0,length:.6,kind:'hedge'},
    ...[3,19,52].map(x=>({x,z:2,base:0,length:.5,kind:'hedge',hedgeAngle:0})),
    {x:120,z:80,base:0,length:4}
  ],{crowns:new T.Texture(),stone:new T.Texture()},{},{value:0},{value:0});
  const eye=new T.Vector3(1,1.6,2);
  update(eye,110,'summer','high',false);
  const roots=scene.getObjectByName('近景树根'),limbs=scene.getObjectByName('树干分叉');
  const border=scene.getObjectByName('校园 · 成片绿篱'),shoots=scene.getObjectByName('校园 · 绿篱叶梢');
  assert.ok(border.isInstancedMesh && border.count===1 && shoots.visible);
  const initial=new T.Matrix4(),restored=new T.Matrix4();
  border.getMatrixAt(0,initial);
  update(new T.Vector3(500,2,400),220,'winter','low',false);
  assert.ok(!border.visible && !shoots.visible);
  update(eye,800,'winter','high',true);
  assert.ok(border.visible && !shoots.visible);
  update(eye,110,'summer','high',false);
  border.getMatrixAt(0,restored);
  assert.deepEqual(initial.elements,restored.elements);
  const tips=scene.getObjectByName('华东路 · 近景叶片');
  const mid=scene.getObjectByName(tips.name+' · 中景');
  assert.equal(tips.count,1);
  assert.equal(mid.count,1);
  assert.equal(mid.geometry.index.count*3,tips.geometry.index.count);
  assert.equal(mid.geometry.attributes.position,tips.geometry.attributes.position);
  assert.equal(mid.material,tips.material);
  // Woody bases must reach the soil and survive reduction to middle LOD.
  const body=scene.getObjectByName('华东路 · 修剪绿篱');
  for(const layer of [tips,mid]) {
    const {index,attributes:{position}}=layer.geometry;
    assert.ok(index.array.some(i=>position.getY(i)<=0));
    assert.ok(index.array.every(i=>i<position.count));
    const source=layer===tips?0:1;
    const tone=new T.Color(),original=new T.Color();
    layer.getColorAt(0,tone);body.getColorAt(source,original);
    assert.deepEqual(tone,original);
  }
  update(eye,110,'winter','low',false);
  assert.ok(!tips.visible && !mid.visible);
  update(eye,110,'summer','high',false);
  assert.ok(tips.visible && mid.visible);
  assert.equal(roots.count,1);
  assert.equal(limbs.count,3);
  const m=new T.Matrix4();
  roots.getMatrixAt(0,m);
  assert.equal(m.elements[12],2);
  assert.equal(m.elements[14],1);
  const crowns=scene.children.filter(obj=>obj.geometry.attributes.crown);
  assert.ok(crowns.length>0 && crowns.every(obj=>obj.customDepthMaterial?.isMeshDepthMaterial));
  for(const {geometry:g} of crowns) {
    assert.equal(g.attributes.phaseColor.count,g.attributes.position.count);
    assert.ok(g.attributes.phaseColor.array.every(v=>v>=0 && v<=1));
  }
  update(eye,1000,'summer','high',true);
  assert.ok(!roots.visible && !limbs.visible);
  update(eye,110,'autumn','high',false);
  assert.ok(roots.visible && limbs.visible);
  const bare=scene.getObjectByName('荟萃路 · 冬季落叶树枝');
  assert.equal(bare.instanceMatrix.count,1);
  assert.ok(!bare.visible);
  update(eye,110,'winter','high',false);
  assert.ok(bare.visible);
  assert.equal(bare.count,1);
  const far=scene.getObjectByName(bare.name+' · 远景');
  assert.ok(!far.visible && far.geometry.index.count<bare.geometry.index.count);
  update(new T.Vector3(80,1.6,2),110,'winter','high',false);
  assert.ok(!bare.visible && far.visible && far.count===1);
  assert.ok(crowns.some(c=>c.userData.winterBare && !c.visible));
  const outline=scene.getObjectByName(bare.name+' · 轮廓');
  update(new T.Vector3(155,1.6,2),220,'winter','high',false);
  assert.ok(outline.visible && outline.count===1 && !bare.visible && !far.visible);
  assert.ok(outline.geometry.index.count>0 && outline.geometry.index.count<far.geometry.index.count);
  // The seven-sided leader and six-sided limbs share reduced ring indices.
  for(const layer of [far,outline]) {
    const {index,attributes:{position}}=layer.geometry;
    const tri=new T.Triangle();
    for(let k=0;k<index.count;k+=3) {
      const a=index.getX(k),b=index.getX(k+1),c=index.getX(k+2);
      tri.setFromAttributeAndIndices(position,a,b,c);
      assert.ok(tri.getArea()>0 && tri.getArea()<.045);
    }
  }
  assert.equal(outline.geometry.attributes.position,bare.geometry.attributes.position);
  assert.ok(bare.geometry.attributes.normal.array.every(Number.isFinite));
  update(eye,110,'spring','high',false);
  assert.ok(!outline.visible && !bare.visible && !far.visible && crowns.some(c=>c.userData.winterBare && c.visible));
});

test('近树落叶与花瓣由季节和树位决定，回看位置稳定，雪天、航拍和流畅模式不绘制',()=>{
  const s=new T.Scene(),c=new T.PerspectiveCamera();
  const trees=[{x:1,z:2,base:0,length:3,kind:'blossom'},{x:-3,z:-2,base:0,length:3,kind:'alley'}];
  const update=window.PixelLandscape.litter(T,s,trees,{height:()=>0},{wet:{value:0}});
  const draw=(season,weather='clear',quality='high',aerial=false)=>update(c,quality,aerial,.1,weather,season);
  draw('spring','clear','low');
  assert.equal(s.children.length,0);
  draw('spring');
  const layer=s.getObjectByName('季节落叶与花瓣 · petal');
  assert.ok(layer?.visible && layer.count>0);
  const buffer=layer.instanceMatrix,positions=buffer.array.slice(0,layer.count*16);
  const v=buffer.version;
  const motion=layer.geometry.attributes.flight.array;
  assert.ok(motion[0]>0 && motion[(layer.count-1)*2]===0);
  c.position.x+=1;
  draw('spring','wind');
  assert.equal(buffer.version,v);
  c.position.x=200;
  draw('spring');
  assert.ok(!layer.visible);
  c.position.x=0;
  draw('spring');
  assert.deepEqual(buffer.array.slice(0,layer.count*16),positions);
  draw('autumn');
  assert.ok(!layer.visible);
  for(const args of [['winter'],['spring','snow'],['summer','clear','low'],['autumn','wind','high',true]]) {
    draw(...args);
    assert.ok(s.children.every(obj=>!obj.visible));
  }
});

test('树池共用一批网格，边石、土面、朝向和公寓行道树中心一致',()=>{
  const spots=[{x:21,z:7,base:.065,row:true},{x:6,z:-3,base:0}];
  const wells=window.PixelPaving3D.treeWells(T,spots,world.northAngle,{},{});
  const g=wells.geometry,m=new T.Matrix4();
  assert.equal(wells.count,spots.length);
  assert.ok(g.index.count/3<7*12);
  for(const [i,p] of spots.entries()) {
    wells.getMatrixAt(i,m);
    const center=new T.Vector3().setFromMatrixPosition(m);
    assert.ok(center.distanceTo(new T.Vector3(p.x,p.base,p.z))<1e-6);
    const x=new T.Vector3().setFromMatrixColumn(m,0);
    assert.ok(Math.abs(x.length()-(p.row ? .64 : 1))<1e-6);
    assert.ok(Math.abs(x.normalize().z+Math.sin(world.northAngle))<1e-6);
  }
  g.computeBoundingBox();
  assert.ok(Math.abs(g.boundingBox.max.x-1.035)<1e-6 && Math.abs(g.boundingBox.max.y-.115)<1e-6);
  assert.ok(g.attributes.normal.getY(0)>.99);
  assert.ok(g.attributes.normal.getZ(4)<-.99 && g.attributes.normal.getZ(20)>.99);
  assert.ok(g.attributes.normal.array.every(Number.isFinite));
});

test('树木分区跨过原点、负坐标及格线时与全量筛选相同，实例容量覆盖最密区域',()=>{
  const stems=Array.from({length:3000},(_,i)=>({x:i*37%1024-512,z:i*143%1152-576,id:i}));
  const tiles=window.PixelLandscape.treeTiles(stems);
  const edge={x:-64,z:128,id:stems.length};
  tiles.push(edge);stems.push(edge);
  for(const reach of [28,40,45,64,76,82,90,145]){
    const capacity=tiles.capacity(reach);
    assert.ok(capacity<stems.length);
    for(const x of [-128.01,-64,-.001,0,63.999,256]) {
      const z=128;
      const inView=t=>(t.x-x)**2+(t.z-z)**2<=reach**2;
      const near=tiles.near({x,z},reach);
      assert.ok(near.length<=capacity);
      assert.deepEqual(near.filter(inView).map(t=>t.id).sort((a,b)=>a-b),stems.filter(inView).map(t=>t.id));
    }
  }
});

test('唐岛湾冬季日照从东南移向西南，午后投影变长，夜间太阳落到地平线下',()=>{
  const at=m=>window.PixelLandscape.sunlight(m,'winter');
  const morning=at(500),noon=at(720),later=at(940);
  assert.ok(morning.east>.7 && later.east<-.7 && morning.south>0 && later.south>0);
  assert.ok(noon.up>.49 && noon.up<.58 && later.up>0 && later.up<noon.up*.5);
  assert.ok(at(1220).up<0);
  for(const p of [morning,noon,later]) assert.ok(Math.abs(Math.hypot(p.east,p.south,p.up)-1)<1e-6);
});

test('玻璃反射的树冠高度随季节更新，保留与落叶树重叠的常绿树',()=>{
  const map=window.PixelLandscape.canopyMap(T,[
    {x:1,z:1,base:0,length:5,winterBare:true},
    {x:1,z:1,base:0,length:3},
    {x:19,z:5,base:0,length:4,winterBare:true}
  ]);
  const summer=map.image.data;
  const mid=512+512*1024,east=521+514*1024;
  map.setDormant(true);
  assert.ok(map.image.data[mid]>0 && map.image.data[mid]<summer[mid]);
  assert.equal(map.image.data[east],0);
  const version=map.version;
  map.setDormant(true);
  assert.equal(map.version,version);
  map.setDormant(false);
  assert.equal(map.image.data,summer);
  assert.ok(map.image.data[east]>0);
  map.dispose();
});

test('院中方池宽于路侧树井，草丛不越石边，近景恢复后仍扎在同一位置',()=>{
  const here={x:2,z:-3,base:.015,row:true,yard:true};
  const spots=[here,{...here,x:22},{...here,x:4,yard:false}];
  const angle=.71,m=new T.Matrix4(),scene=new T.Scene();
  const frame=window.PixelPaving3D.treeWells(T,spots,angle,{},{});
  const size=i=>{
    frame.getMatrixAt(i,m);
    return new T.Vector3().setFromMatrixColumn(m,0).length();
  };
  assert.ok(size(0)>1.5*size(2));
  const update=window.PixelPaving3D.understory(T,scene,spots.slice(0,2),angle);
  const eye=new T.Vector3(2,1.6,-3),patch=scene.children[0];
  update(eye,'high',false,'winter');
  assert.equal(patch.count,2);
  const vertices=patch.geometry.attributes.position;
  for(let i=0;i<vertices.count;i++) {
    assert.ok(Math.max(Math.abs(vertices.getX(i)),Math.abs(vertices.getZ(i)))<.885);
    assert.ok(vertices.getY(i)>.066 && vertices.getY(i)<.19);
  }
  update(eye,'medium',false,'spring');
  assert.equal(patch.count,1);
  update(eye,'low',false,'summer');
  assert.ok(!patch.visible);
  update(eye,'high',true,'winter');
  assert.ok(!patch.visible);
  update(eye,'high',false,'winter');
  patch.getMatrixAt(0,m);
  assert.ok(patch.visible && patch.count===2);
  assert.ok(new T.Vector3().setFromMatrixPosition(m).distanceTo(new T.Vector3(here.x,here.base,here.z))<1e-6);
});

test('常绿树在近景和简化层之间保留树高、偏斜和树位，远离后剔除',()=>{
  const scene=new T.Group(),eye=new T.Vector3(2,1.6,1);
  const source=[{x:2,z:1,base:.06,length:4,leanX:.01},{x:96,z:2,base:0,length:5}];
  const update=window.PixelLandscape.coniferCrowns(T,scene,source);
  const [near,far]=scene.children;
  update(eye,'high',false,200);
  assert.ok(near.visible && far.visible && near.count===1 && far.count===1);
  assert.ok(far.geometry.index.count<near.geometry.index.count*.5);
  const m=new T.Matrix4(),p=new T.Vector3();
  near.getMatrixAt(0,m);
  p.set(0,1,0).applyMatrix4(m);
  assert.ok(p.distanceTo(new T.Vector3(2.04,4.06,1))<1e-6);
  for(const layer of [near,far]) {
    layer.geometry.computeBoundingBox();
    assert.ok(layer.geometry.boundingBox.max.y>=2.3);
    assert.ok(layer.castShadow && layer.receiveShadow);
    assert.equal(layer.geometry.attributes.position.count,layer.geometry.attributes.uv.count);
    assert.ok(layer.material.map.generateMipmaps && layer.material.alphaTest>0);
    const {data,width}=layer.material.map.image;
    assert.equal(data[(width/2*(width+1))*4+3],255);
    assert.equal(data[3],0);
    // Open intervals between adjacent sprays must survive a reduction
    // to 16 pixels. A fully opaque fan looks like a single broad leaf.
    let solid=0,empty=0;
    for(let y=32;y<192;y+=16) for(let x=32;x<224;x+=16) {
      let covered=0;
      for(let i=0;i<16;i++) for(let j=0;j<16;j++)
        covered+=data[((y+i)*width+x+j)*4+3]/255;
      if(covered/256>.325) solid++;
      else empty++;
    }
    assert.ok(solid>40 && empty>15);
  }
  update(eye,'low',false,200);
  assert.ok(!near.visible && far.count===2);
  update(eye,'high',true,200);
  assert.ok(!near.visible && far.count===2);
  eye.x=400;
  update(eye,'high',false,200);
  assert.ok(!near.visible && !far.visible);
  eye.x=2;
  update(eye,'medium',false,65);
  assert.ok(near.count===1 && near.visible && !far.visible);
});

test('第一人称保留随玩家移动的日照投影，骑行切换不留下车轮或遮挡镜头',()=>{
  const scene=new T.Scene(),cast=window.PixelActors3D.create(T,scene);
  const actor={kind:'player',id:'player',x:3,y:.04,z:8,yaw:0,moving:true,speed:2,shadowOnly:true};
  const body=scene.getObjectByName('第一人称 · 人影'),wheels=scene.getObjectByName('第一人称 · 骑行轮影');
  const step=()=>cast.update({actors:[actor],dt:1/30,time:0});
  step();
  assert.ok(body.visible && body.count>14 && !wheels.visible);
  assert.ok(body.castShadow && !body.material.colorWrite && !body.material.depthWrite);
  assert.ok(!scene.getObjectByName('面部轮廓').visible && !scene.getObjectByName('连贯的衣袖与裤管').visible);
  const before=body.instanceMatrix.array.slice(0,body.count*16);
  actor.y+=.5;
  step();
  assert.ok(Math.abs(body.instanceMatrix.array[13]-before[13]-.5)<.05);
  assert.ok(before.some((x,i)=>i%16===14 && Math.abs(x-body.instanceMatrix.array[i])>.002));
  actor.cycling=true;
  step();
  assert.ok(wheels.visible && wheels.count===2 && wheels.castShadow);
  actor.shadowOnly=false;
  step();
  assert.ok(!body.visible && !wheels.visible && scene.getObjectByName('面部轮廓').visible);
  cast.dispose();
});

test('篱下枝叶按玩家位置缩减绘制范围，季节和画质来回切换不串段',t=>{
  mockCrownCanvas(t);
  const scene=new T.Scene();
  const sites=[0,21,31,68,78,85].map(x=>({
    x,z:0,length:.41,base:0,kind:'hedge',hedgeAngle:0,rust:true
  }));
  const update=window.PixelLandscape.grove(T,scene,sites,
    {crowns:new T.Texture(),stone:new T.Texture()},{},{value:0},{value:0});
  const litter=scene.getObjectByName('南堂方向 · 篱下落叶与枝茬');
  const g=litter.geometry;
  const eye=new T.Vector3(0,1.61,0);
  const visible=()=>Array.from(g.index.array.slice(0,g.drawRange.count));
  update(eye,110,'winter','high',false);
  assert.ok(litter.visible && g.drawRange.count>0 && g.drawRange.count<g.index.count);
  const first=visible();
  assert.ok(first.every(k=>g.attributes.position.getX(k)<33));
  update(eye,110,'winter','medium',false);
  assert.ok(visible().length<first.length);
  for(const [season,quality,aerial] of [['winter','low',false],['winter','high',true],['summer','high',false]]) {
    update(eye,110,season,quality,aerial);
    assert.ok(!litter.visible);
  }
  eye.x=85;
  update(eye,110,'winter','high',false);
  assert.ok(litter.visible && visible().every(k=>g.attributes.position.getX(k)>65));
  eye.x=0;
  update(eye,110,'winter','high',false);
  assert.deepEqual(visible(),first);
});

test('窗玻璃按三维屋顶查高度，重叠楼层取最高处，院落与落叶季保持独立',()=>{
  const root=new T.Group();
  function roof(h,name,indexed) {
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute([0,h,0,10,h,0,0,h,10],3));
    if(indexed) g.setIndex([0,2,1]);
    const mesh=new T.Mesh(g,new T.MeshBasicMaterial({name}));
    root.add(mesh);
    return mesh;
  }
  root.position.set(14,0,8);
  roof(15.5,'航拍屋顶A',true);
  roof(9,'航拍屋顶B',false).position.x=4;
  roof(23,'墙面',true);
  const field=window.PixelLandscape.canopyMap(T,[{x:15,z:9,length:4,base:0,winterBare:true}],root);
  const at=(x,z,c=1)=>field.image.data[2*((x+1023)/2+1024*(z+1023)/2)+c];
  assert.equal(field.format,T.RGFormat);
  assert.equal(at(19,9),31);
  assert.equal(at(23,9),31); // shared diagonal belongs to the taller roof
  assert.equal(at(25,9),18);
  assert.equal(at(21,17),0);
  assert.equal(at(1,1),0);
  assert.ok(at(15,9,0)>0);
  field.setDormant(true);
  assert.equal(at(15,9),31);
  assert.equal(at(15,9,0),0);
  field.setDormant(false);
  assert.ok(at(15,9,0)>0);
});

test('接触阴影只绘制一次主场景，按实际像素更新，能力不足回退并释放缓存',()=>{
  const {contactLight}=window.PixelScene3D;
  const calls=[],canvas={width:801,height:555},gl={
    getExtension:()=>null,getInternalformatParameter:()=>[2]
  };
  let target=null;
  const renderer={
    getContext:()=>gl,domElement:canvas,setRenderTarget:t=>target=t,
    render:object=>calls.push({object,target})
  };
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(57,801/555,.075,1950);
  const sky={day:{value:1},cloudCover:{value:0}};
  assert.equal(contactLight(T,renderer,sky),null);
  gl.getExtension=()=>true;
  assert.equal(contactLight(T,renderer,sky),null);
  gl.getInternalformatParameter=()=>new Int32Array([4,2]);
  const fx=contactLight(T,renderer,sky);
  assert.ok(fx.draw(scene,camera));
  const [world,sample,resolve]=calls;
  assert.equal(calls.length,3);
  assert.equal(world.object,scene);
  assert.equal(world.target.width,801);
  assert.equal(sample.target.width,401);
  assert.equal(sample.target.height,278);
  assert.equal(resolve.target,null);
  assert.equal(world.target.depthTexture,resolve.object.material.uniforms.depthMap.value);
  assert.equal(sample.target.texture,resolve.object.material.uniforms.shadeMap.value);
  canvas.width=2560;canvas.height=1440;
  assert.equal(fx.draw(scene,camera),false);
  assert.equal(world.target.width,1);
  assert.equal(calls.length,3);
  canvas.width=900;canvas.height=500;
  assert.ok(fx.draw(scene,camera));
  assert.equal(sample.target.width,450);
  sky.day.value=0;
  calls.length=0;
  assert.ok(fx.draw(scene,camera));
  assert.equal(calls.filter(c=>c.object===scene).length,1);
  assert.equal(calls.length,5);
  const [,,bright,spill,last]=calls;
  assert.equal(bright.target.width,225);
  assert.equal(spill.target.width,75);
  assert.equal(spill.target.height,42);
  assert.equal(spill.object.material.uniforms.brightMap.value,bright.target.texture);
  assert.equal(last.object.material.uniforms.glowMap.value,spill.target.texture);
  assert.equal(last.target,null);
  sky.day.value=1;
  calls.length=0;
  assert.ok(fx.draw(scene,camera));
  assert.equal(calls.length,3);
  const released=new Set();
  for(const obj of [world.target,sample.target,sample.object.material,resolve.object.material,resolve.object.geometry,
    bright.target,spill.target,bright.object.material,spill.object.material])
    obj.addEventListener('dispose',()=>released.add(obj));
  fx.dispose();
  assert.equal(released.size,9);
});

test('楼间天光按屋顶仰角衰减，开阔地、树冠和高于檐口处不额外遮光',()=>{
  const size=128,heights=new Uint8Array(2*size*size);
  const field=new T.DataTexture(heights,size,size,T.RGFormat);
  const index=2*(32*64+32);
  for(let i=0;i<heights.length;i+=2) heights[i]=255;
  const bake=()=>window.PixelLandscape.skyObstruction(T,field);
  const open=bake();
  assert.equal(open.image.data[index],0);
  function row(end,h) {
    for(let x=end-11;x<end;x++) for(let z=20;z<108;z++)
      heights[2*(x+z*size)+1]=h*2;
  }
  row(60,10);
  const single=bake();
  assert.ok(single.image.data[index]>0);
  assert.equal(single.image.data[index+1],0);
  row(80,22);
  const lane=bake();
  assert.ok(lane.image.data[index]>single.image.data[index]);
  assert.ok(lane.image.data[index+1]>0 && lane.image.data[index+1]<lane.image.data[index]);
  assert.equal(lane.image.data[0],0);
  for(const t of [open,single,lane,field]) t.dispose();
});

test('图书馆门厅的玻璃、幕墙连接件和弯曲叶片共用原有入口与实例批次',()=>{
  const sky={day:{value:1},cloudCover:{value:0},clearSky:{value:new T.Texture()},
    crownsXZ:{value:window.PixelLandscape.canopyMap(T,[],new T.Group())}};
  const root=window.PixelAvenue.foyer(T,new T.Group(),sky);
  const glass=root.getObjectByName('门厅 · glass');
  const leaves=root.getObjectByName('门厅 · leaves');
  const pots=root.getObjectByName('门厅 · plants');
  assert.equal(glass.count,window.PixelAvenue.lobby.panes);
  assert.ok(glass.material.transparent && !glass.material.depthWrite);
  assert.ok(leaves.isInstancedMesh && leaves.material.side===T.DoubleSide);
  assert.equal(leaves.geometry.attributes.position.count,24);
  assert.ok(leaves.geometry.attributes.normal.array.every(Number.isFinite));
  const leaf=new T.Matrix4(),stem=new T.Matrix4();
  for(let i=0;i<leaves.count;i++){
    leaves.getMatrixAt(i,leaf);
    pots.getMatrixAt(i+3*(1+Math.floor(i/39)),stem);
    const tip=new T.Vector3(0,.5,0).applyMatrix4(stem);
    assert.ok(tip.distanceTo(new T.Vector3().setFromMatrixPosition(leaf))<.0001);
  }
  const shader={uniforms:{},fragmentShader:'#include <opaque_fragment>'};
  glass.material.onBeforeCompile(shader);
  assert.equal(shader.uniforms.libraryHeights,sky.crownsXZ);
  assert.equal(shader.uniforms.libraryDay,sky.day);
});

test('图书馆广场反光沿弧形门厅的柱间开口排列，留出两侧柱体',()=>{
  const lobby=window.PixelAvenue.lobby;
  const spans=window.PixelPaving3D.lobbyOpenings(T,lobby);
  assert.equal(spans.length,lobby.columns.length-1);
  assert.ok(spans.some(p=>p.w>.3) && spans.some(p=>Math.abs(p.w)<.01));
  for(const [i,p] of spans.entries()) {
    assert.ok(p.z>0);
    for(const side of [-1,1]) {
      const x=p.x+side*p.z;
      assert.ok(Math.abs(x+side*.226-lobby.columns[i+(side>0?1:0)])<1e-5);
      assert.ok(Math.abs(p.y+side*p.w+lobby.setback-lobby.front(x))<1e-5);
    }
  }
});

test('街边与庭院的树井按井宽铺草，升降画质后草根始终在土层上',()=>{
  const scene=new T.Scene(),eye=new T.Vector3(0,1.6,0);
  const sites=[{x:2,z:-3,base:.017,row:true},{x:5,z:-6,base:.031,row:true,yard:true}];
  const update=window.PixelPaving3D.understory(T,scene,sites,.49);
  const patch=scene.children[0],m=new T.Matrix4(),p=new T.Vector3();
  for(const level of ['high','low','medium']) {
    update(eye,level,false,'winter');
    if(level==='low') {assert.ok(!patch.visible);continue;}
    assert.ok(patch.visible && patch.count===2);
    sites.forEach(({x,z,base,yard},i)=>{
      patch.getMatrixAt(i,m);
      const width=yard?1:.64;
      for(const axis of [0,2]) assert.ok(Math.abs(p.setFromMatrixColumn(m,axis).length()-width)<1e-6);
      assert.equal(p.setFromMatrixColumn(m,1).length(),1);
      assert.ok(p.set(0,.067,0).applyMatrix4(m).distanceTo(new T.Vector3(x,base+.067,z))<1e-6);
    });
  }
});

test('庭院与街道绿篱共用可平铺的叶簇纹理，远处按层级过滤',t=>{
  mockCrownCanvas(t);
  const scene=new T.Scene(),textures={crowns:new T.Texture(),stone:new T.Texture()};
  window.PixelLandscape.grove(T,scene,[
    {x:3,z:2,base:0,length:.6,kind:'hedge'},
    {x:3,z:4,base:0,length:.5,kind:'hedge',hedgeAngle:0},
    {x:8,z:6,base:0,length:.51,kind:'hedge',hedgeAngle:0,inBed:true}
  ],textures,{},{value:0},{value:0});
  const map=textures.sprigs;
  assert.ok(map.isDataTexture && map.generateMipmaps);
  assert.equal(map.minFilter,T.LinearMipmapLinearFilter);
  assert.ok(map.wrapS===T.RepeatWrapping && map.wrapT===T.RepeatWrapping);
  for(const name of ['校园 · 成片绿篱','华东路 · 修剪绿篱','主楼前 · 冬青树池']) {
    const shader={vertexShader:'',fragmentShader:'',uniforms:{}};
    scene.getObjectByName(name).material.onBeforeCompile(shader);
    assert.equal(shader.uniforms.sprig.value,map);
  }
  const {data,width}=map.image;
  assert.equal(data[3],0);
  assert.equal(data[(width/2*(width+1))*4+3],255);
  for(const name of ['校园 · 绿篱叶梢','华东路 · 近景叶片','主楼前 · 冬青叶片']) {
    const layer=scene.getObjectByName(name);
    assert.equal(layer.material.map,map);
    const {uv,position}=layer.geometry.attributes;
    assert.equal(uv.count,position.count);
    assert.ok(uv.array.every(c=>c>=0 && c<=1));
    assert.ok(layer.geometry.index.array.every(i=>i<position.count));
  }
});

test('绿篱在转身和日照变化时保留投影，叶梢和枝干沿用同一处的颜色与位置',t=>{
  mockCrownCanvas(t);
  const cam=new T.PerspectiveCamera(55,1,.04,360),scene=new T.Scene();
  cam.position.y=1.6;
  const sun=new T.Vector3(0,.067,-1).normalize();
  const refresh=window.PixelLandscape.grove(T,scene,[-10,10,92].map(z=>({
    x:1,z,base:0,length:.5,kind:'hedge',inBed:true,hedgeAngle:z*.05
  })),{crowns:new T.Texture(),stone:new T.Texture()},{sunDir:{value:sun}},{value:0},{value:0});
  const core=scene.getObjectByName('主楼前 · 冬青树池');
  const tips=scene.getObjectByName('主楼前 · 冬青叶片');
  const run=(quality='high',aerial=false)=>{
    refresh(cam.position,420,'winter',quality,aerial,cam);
    const rows=mesh=>Array.from({length:mesh.count},(_,i)=>{
      const m=new T.Matrix4(),c=new T.Color();
      mesh.getMatrixAt(i,m);mesh.getColorAt(i,c);
      return {z:m.elements[14],matrix:m.elements,rgb:c.toArray()};
    });
    const visible=rows(core);
    if(tips.visible) for(const tip of rows(tips)) assert.deepEqual(tip,visible.find(e=>e.z===tip.z));
    return visible.map(e=>e.z).sort((a,b)=>a-b);
  };
  assert.deepEqual(run(),[-10]);
  const ver=core.instanceMatrix.version;
  assert.deepEqual(run(),[-10]);
  assert.equal(core.instanceMatrix.version,ver);
  sun.z*=-1;
  assert.deepEqual(run(),[-10,10]);
  assert.deepEqual(run('low'),[-10]);
  assert.ok(!tips.visible);
  cam.rotation.y=Math.PI;
  assert.deepEqual(run(),[10,92]);
  assert.ok(tips.visible && tips.count===1);
  assert.deepEqual(run('high',true),[-10,10,92]);
  assert.ok(!tips.visible);
  assert.deepEqual(run(),[10,92]);
});

test('玻璃倒影索引保留最近的落叶树、树形和离地高度，常绿树不占用枝干图',t=>{
  mockCrownCanvas(t);
  const scene=new T.Scene(),maps={crowns:new T.Texture(),stone:new T.Texture()};
  const trees=[
    {x:-.25,z:2.5,base:0,length:4,winterBare:true},
    {x:2.25,z:2,base:.5,length:3,winterBare:true,ornamental:true},
    {x:22,z:2,base:0,length:5}
  ];
  window.PixelLandscape.grove(T,scene,trees,maps,{},{value:0},{value:0});
  const field=maps.stemsXZ.image;
  const at=(x,z)=>{
    const i=(Math.floor((z+1024)/4)*field.width+Math.floor((x+1024)/4))*4;
    return Array.from(field.data.slice(i,i+4));
  };
  assert.deepEqual(at(2,2),[131,128,72,76]);
  assert.deepEqual(at(-2,2),[149,134,96,64]);
  assert.deepEqual(at(22,2),[0,0,0,0]);
  const {data,width}=maps.reflectedTwigs.image;
  for(const row of [0,192]) {
    assert.ok(data[(row+15)*width+96]>220);
    let twigs=0;
    for(let y=66;y<148;y++) for(let x=8;x<188;x++)
      if(Math.abs(x-96)>6 && data[(row+y)*width+x]) twigs++;
    assert.ok(twigs>100);
  }
  const material=new T.MeshLambertMaterial({name:'学生公寓实景 · dorm'});
  const sky={winterSky:{value:1}};
  assert.ok(window.PixelArchitecture.apply(material,sky,maps));
  const shader={uniforms:{},fragmentShader:'',vertexShader:''};
  material.onBeforeCompile(shader);
  assert.equal(shader.uniforms.winterSky,sky.winterSky);
  assert.equal(shader.uniforms.stemsXZ.value,maps.stemsXZ);
  assert.equal(shader.uniforms.reflectedTwigs.value,maps.reflectedTwigs);
});

test('镜头原地转身或改变视角时重新选取叶梢和远枝，背光处仍保留投影树枝',t=>{
  mockCrownCanvas(t);
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(57,1,.04,1000);
  camera.position.set(0,1.61,0);
  const update=window.PixelLandscape.grove(T,scene,[
    {x:0,z:9,base:0,length:3,winterBare:true},
    {x:0,z:146,base:0,length:3,winterBare:true},
    {x:0,z:11,base:0,length:.5,kind:'hedge',hedgeAngle:0},
    {x:16,z:-10,base:0,length:.5,kind:'hedge',hedgeAngle:0}
  ],{crowns:new T.Texture(),stone:new T.Texture()},{},{value:0},{value:0});
  const tips=scene.getObjectByName('华东路 · 近景叶片');
  const mid=scene.getObjectByName(tips.name+' · 中景');
  const wood=scene.getObjectByName('荟萃路 · 冬季落叶树枝');
  const outline=scene.getObjectByName('荟萃路 · 冬季落叶树枝 2 · 轮廓');
  const look=()=>update(camera.position,430,'winter','high',false,camera);
  look();
  assert.ok(!tips.visible && !mid.visible && !outline.visible);
  assert.ok(wood.visible && wood.castShadow);
  camera.rotation.y=Math.PI;
  look();
  assert.ok(tips.visible && !mid.visible && outline.visible && wood.visible);
  assert.deepEqual(tips.instanceMatrix.updateRanges,[{start:0,count:16}]);
  const rev=tips.instanceMatrix.version;
  camera.rotation.y+=.013;
  look();
  assert.equal(tips.instanceMatrix.version,rev);
  camera.rotation.y=0;
  camera.aspect=4;
  camera.updateProjectionMatrix();
  look();
  assert.ok(!tips.visible && mid.visible && !outline.visible && wood.visible);
  update(camera.position,430,'winter','high',true,camera);
  assert.ok(outline.visible && !mid.visible && !tips.visible);
});

test('近景树根延伸到土层下方，倾斜树干与针叶树均有根部，原地转身补齐枝叶',t=>{
  mockCrownCanvas(t);
  const scene=new T.Scene();
  const update=window.PixelLandscape.grove(T,scene,[
    {x:0,z:-4,base:.14,length:3.1,radius:.16,winterBare:true,leanX:.05,leanZ:-.04},
    {x:1,z:-4,base:0,length:3.6,radius:.17,conifer:true},
    {x:0,z:32,base:0,length:3,radius:.14}
  ],{crowns:new T.Texture(),stone:new T.Texture()},{},{value:0},{value:0});
  const camera=new T.PerspectiveCamera(60,1,.05,120);
  camera.position.y=1.6;
  const draw=(aerial=false)=>update(camera.position,110,'winter','high',aerial,camera);
  draw();
  const roots=scene.getObjectByName('近景树根'),sprays=scene.getObjectByName('近景枝叶');
  assert.equal(roots.count,3);
  const m=new T.Matrix4();
  let tilted=false;
  for(let i=0;i<roots.count;i++){
    roots.getMatrixAt(i,m);
    if(m.elements[13]<.1) continue;
    tilted=true;
    assert.ok(Math.abs(m.elements[4]-.05)<1e-6 && Math.abs(m.elements[6]+.04)<1e-6);
    const g=roots.geometry;
    g.computeBoundingBox();
    assert.ok(g.boundingBox.min.y<-.05 && g.boundingBox.max.y>.5);
  }
  assert.ok(tilted);
  assert.equal(sprays.count,0);
  camera.rotation.y=Math.PI;
  draw();
  assert.equal(sprays.count,32);
  draw(true);
  assert.equal(roots.count,0);
  draw();
  assert.equal(roots.count,3);
});

test('背后的树仍可投影到步道，太阳转向后只剔除不可见的树冠，低画质不依赖阴影',t=>{
  mockCrownCanvas(t);
  const scene=new T.Scene(),cam=new T.PerspectiveCamera(60,1,.05,120);
  cam.position.y=1.6;
  const light=new T.Vector3(0,.07,1).normalize();
  const update=window.PixelLandscape.grove(T,scene,[
    {x:0,z:31,length:3,base:0,winterBare:true},
    {x:1,z:32,length:3,base:0,conifer:true}
  ],{crowns:new T.Texture(),stone:new T.Texture()},{sunDir:{value:light}},{value:0},{value:0});
  function counts(quality='high'){
    update(cam.position,150,'winter',quality,false,cam);
    return ['荟萃路 · 冬季落叶树枝','主楼步道 · 常绿针叶树'].map(name=>
      scene.children.filter(o=>o.name.startsWith(name) && o.visible).reduce((count,o)=>count+o.count,0));
  }
  assert.deepEqual(counts(),[1,1]);
  light.z=-light.z;
  assert.deepEqual(counts(),[0,0]);
  light.z=-light.z;
  assert.deepEqual(counts('low'),[0,0]);
  cam.rotation.y=Math.PI;
  assert.deepEqual(counts('low'),[1,1]);
  assert.deepEqual(counts(),[1,1]);
});

test('冬装依照行人切换，步行和骑行共用衣袖批次，暖季和远景不绘制绗缝外套',()=>{
  const scene=new T.Scene(),cast=window.PixelActors3D.create(T,scene);
  const camera=new T.PerspectiveCamera();
  const puffer=scene.getObjectByName('冬季绗缝外套');
  const actors=Array.from({length:6},(_,i)=>({
    id:'path-2-'+i,kind:'passerby',x:i,y:0,z:0,moving:true,speed:1.3
  }));
  const run=season=>cast.update({actors,dt:1/30,time:1,camera,season});
  const fabric=scene.getObjectByName('连贯的衣袖与裤管');
  const {position,normal}=puffer.geometry.attributes;
  assert.ok(position.count<1600);
  for(let i=0;i<position.count;i++) {
    const n=new T.Vector3().fromBufferAttribute(normal,i);
    assert.ok(n.length()>.999 && n.length()<1.001);
  }
  run('winter');
  const cap=scene.getObjectByName('冬季针织帽');
  assert.ok(cap.visible && cap.count>0);
  const n=puffer.count;
  assert.ok(n>1 && n<actors.length && puffer.visible);
  const colors=puffer.instanceColor.array.slice(0,n*3);
  run('summer');
  assert.ok(!puffer.visible && !puffer.count && !cap.visible);
  actors[1].cycling=true;
  run('winter');
  assert.deepEqual(puffer.instanceColor.array.slice(0,n*3),colors);
  assert.ok(puffer.instanceMatrix.array.slice(0,n*16).every(Number.isFinite));
  assert.ok(fabric.geometry.attributes.position.array.every(Number.isFinite));
  camera.position.set(0,1.62,45);
  run('winter');
  assert.ok(!puffer.visible && !fabric.visible);
  cast.dispose();
});

test('不同身高行人每个步态周期的世界位移和移动速度相符，骑行保持轮距',()=>{
  const cast=window.PixelActors3D.create(T,new T.Scene());
  const gait=window.PixelMotion.gait,measured=[];
  window.PixelMotion.gait=(pose,dt,speed,cycling)=>{
    const phase=pose.phase;
    gait(pose,dt,speed,cycling);
    const scale=cycling?1:.928+(pose.seed%12)*.011;
    const step=(pose.phase-phase+Math.PI*2)%(Math.PI*2);
    measured.push({scale,speed:step*pose.stride*scale/(dt*2*Math.PI),cycling});
  };
  try {
    const actors=Array.from({length:10},(_,i)=>({id:'path-2-'+i,kind:'passerby',x:i,y:0,z:0,
      speed:1.36,moving:true,cycling:i===9}));
    cast.update({actors,time:1,dt:1/60,season:'winter'});
    assert.equal(measured.length,actors.length);
    assert.ok(new Set(measured.map(m=>m.scale)).size>=6);
    for(const m of measured) {
      if(m.cycling) assert.ok(Math.abs(m.speed-3.7*window.PixelMotion.cadence(1.36,true))<1e-9);
      else assert.ok(Math.abs(m.speed-1.36)<1e-9);
    }
  } finally {
    window.PixelMotion.gait=gait;
    cast.dispose();
  }
});

test('行道树切换远近和航拍时保留种植位置，视线外的投影树干可以重新出现',t=>{
  mockCrownCanvas(t);
  const scene=new T.Scene(),cam=new T.PerspectiveCamera(61,1,.08,940);
  const stems=new T.InstancedMesh(new T.CylinderGeometry(.084,.18,1,7,1,true),
    new T.MeshLambertMaterial(),4);
  const trees=[-7,9,172,-214].map((z,i)=>{
    const matrix=new T.Matrix4().makeScale(1,3,1).setPosition(.12,1.5,z);
    matrix.elements[6]=.17;
    stems.setMatrixAt(i,matrix);
    return {x:.12,z,length:3,base:0,winterBare:true};
  });
  scene.add(stems);
  const sun=new T.Vector3(0,.55,1).normalize();
  const update=window.PixelLandscape.grove(T,scene,trees,{crowns:new T.Texture(),stone:new T.Texture()},
    {sunDir:{value:sun}},{value:0},{value:0},stems);
  cam.position.set(0,1.61,0);
  const near=scene.getObjectByName('行道树 · 近景树皮');
  assert.ok(near.geometry.index.count>stems.geometry.index.count);
  assert.ok(near.geometry.attributes.normal.array.every(Number.isFinite));
  const check=(quality,aerial=false)=>{
    update(cam.position,430,'winter',quality,aerial,cam);
    return [near,stems].map(batch=>Array.from({length:batch.count},(_,i)=>{
      const m=new T.Matrix4();
      batch.getMatrixAt(i,m);
      assert.ok(Math.abs(m.elements[6]-.17)<1e-6);
      return m.elements[14];
    }));
  };
  assert.deepEqual(check('low'),[[-7],[-214]]);
  assert.deepEqual(check('high'),[[-7,9],[-214]]);
  const rev=stems.instanceMatrix.version;
  check('high');
  assert.equal(stems.instanceMatrix.version,rev);
  cam.rotation.y=Math.PI;
  assert.deepEqual(check('low'),[[9],[172]]);
  assert.deepEqual(check('high',true),[[],[-7,9,172,-214]]);
  assert.deepEqual(check('low'),[[9],[172]]);
  cam.position.z=169;
  assert.deepEqual(check('high'),[[172],[]]);
});

test('低层亮窗只朝建筑外侧投光，冷暖通道可分开采样',()=>{
  const {map,row}=window.PixelArchitecture.windowSpill(T);
  const at=(x,z,c)=>map.image.data[2*((x+1023)/2+1024*(z+1023)/2)+c];
  row(1,0,0,1,3.6,2,0,0,true,false);
  assert.ok(at(1,1,1)>at(1,9,1));
  assert.equal(at(1,1,0),0);
  assert.equal(at(1,-1,1),0);
  for(let i=0;i<8;i++) row(-36,1,-1,0,3.6,2,i,0,false,true);
  assert.ok(at(-37,1,0)>0);
  assert.equal(at(-37,1,1),0);
  assert.equal(at(-35,1,0),0);
  map.dispose();
});
