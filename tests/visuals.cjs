'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
global.window={};
for (const file of ['assets3d/engine','campus','campus-details','campus-view','world3d','paving3d','landscape3d','portrait3d','motion3d','sleeves3d','actors3d','architecture3d','avenue3d','assets3d/district','grounds3d'])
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

test('三十四个取景点与南门共用地图坐标，环绕镜头还原眼位',()=>{
  const geo=window.PixelWorld3D.create(T,new T.Group(),world);
  const {point}=window.PixelAvenue;
  const views=window.PixelAvenue.viewpoints(T,world);
  const eyes=[[-24,26,392],[17,17,181],[82,58,434],[-141,13,543],
    [.2,5.65,-21],[-8,14,154],[-8,99,679],[-207,60,717],[196,128,684],[-10,24,106],[168,172,270],[289,78,376],
    [-419,17,578],[-281,25,646],[-261,71,269],[216,44,390],[-12,65,150],[-153,48,-58],[126,69,-102],[447,124,-123],[-137,75,58],[161,82,803],[-48,33,350],
    [-248,6.3,646],[-21,27,40],[12,21,25],[.8,20,102],
    [2.1,1.85,-45],[1,56,-226],[-104,115,456],[-304,36,658],[158,84,486],[-435,132,162],[155,960,355]];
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
