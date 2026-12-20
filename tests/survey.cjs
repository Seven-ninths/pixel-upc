'use strict';
const path=require('node:path');
const {test}=require('node:test');
const assert=require('node:assert/strict');
const repo=path.resolve(__dirname,'..');
global.window={};
for(const lib of ['assets3d/engine','assets3d/campus-data','assets3d/district','campus','campus-details','campus-view','collision','navigation','world3d','avenue3d','grounds3d','elevations3d','terraces3d'])
  require(path.join(repo,lib+'.js'));
const T=window.PixelEngine.THREE,world=window.PixelCampusView;
// Load actual geometry without decoding embedded GLTF images in Node.
const data=Buffer.from(window.PixelCampusGLB,'base64');
delete window.PixelCampusGLB;
const len=data.readUInt32LE(12),gltf=JSON.parse(data.subarray(20,20+len));
function attr(k,n) {
  const a=gltf.accessors[k],b=gltf.bufferViews[a.bufferView];
  const ArrayType={5126:Float32Array,5123:Uint16Array,5125:Uint32Array}[a.componentType];
  return new T.BufferAttribute(new ArrayType(data.buffer,data.byteOffset+28+len+b.byteOffset+(a.byteOffset||0),a.count*n),n);
}
const root=new T.Group();
for (const n of gltf.nodes){
  const g=new T.Group();g.name=n.name;
  root.add(g);
  for(const p of gltf.meshes[n.mesh].primitives) {
    const geom=new T.BufferGeometry();
    geom.setAttribute('position',attr(p.attributes.POSITION,3));
    if(p.attributes.TEXCOORD_0!==undefined) geom.setAttribute('uv',attr(p.attributes.TEXCOORD_0,2));
    geom.setIndex(attr(p.indices,1));
    const mesh=new T.Mesh(geom);
    mesh.material.name=gltf.materials[p.material].name;
    g.add(mesh);
  }
}
window.PixelGrounds.alignClock(T,root,world);
window.PixelElevations.calibrate(root);
const geo=window.PixelWorld3D.create(T,root,world);
const {collisionAt}=window.PixelCollision.create(world,1.1*world.geo.unitsPerMeter);
const nav=window.PixelNavigation.build(world,(x,y)=>!!collisionAt(x,y));

test('地图经纬度落在真实 GLB 屋顶顶点，校准钟塔后四角贴合地图',()=>{
  const anchors=[
    ['581429222',120.1741128,35.9406041],
    ['924350767',120.1695167,35.9419958],
    ['924350849',120.1678964,35.9369193],
  ];
  for(const [id,lon,lat] of anchors) {
    const p=geo.fromLonLat(lon,lat);
    let distance=Infinity;
    root.traverse(mesh=>{
      if(!mesh.material?.name.includes('way-'+id)) return;
      const v=mesh.geometry.attributes.position;
      for(let i=0;i<v.count;i++) distance=Math.min(distance,Math.hypot(v.getX(i)-p.x,v.getZ(i)-p.z));
    });
    assert.ok(distance<.01,id+' '+distance);
  }
  const tower=root.children.find(g=>g.name==='逸夫楼钟塔');
  const pos=tower.children.find(m=>m.material.name==='stone').geometry.attributes.position;
  const corners=[[120.1717923,35.9396291],[120.1718424,35.9396543],
    [120.1718112,35.9396923],[120.1717631,35.9396669]];
  [0,1,5,9].forEach((v,i)=>{
    const p=geo.fromLonLat(...corners[i]);
    assert.ok(Math.hypot(pos.getX(v)-p.x,pos.getZ(v)-p.z)<.01);
  });
});

test('从出生点沿 74 条道路导航，每 30 厘米检查三维、二维碰撞和传送落点',()=>{
  let count=0;
  for(const dest of world.labels) {
    const line=geo.correctRoute(nav.route(world.spawn,dest));
    if(!line) continue;
    count++;
    assert.deepEqual(line.at(-1),geo.landing(nav.landing(dest)),dest.name);
    let last;
    for(let i=1;i<line.length;i++) {
      const a=line[i-1],b=line[i];
      const steps=Math.ceil(Math.hypot(b.x-a.x,b.y-a.y)/.15);
      for(let j=0;j<=steps;j++) {
        const t=j/steps;
        const q={x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t};
        const p=geo.to3D(q,last);
        last=p.y;
        assert.ok(!geo.blocked(p.x,p.z,p.y) && !collisionAt(q.x,q.y),dest.name);
      }
    }
  }
  assert.equal(count,74);
});

test('校外建筑保留地图编号和已知层数，场地与外部道路分层',()=>{
  const {buildings,roads,pitches}=window.PixelDistrict;
  assert.equal(buildings.length,152);
  assert.equal(buildings.filter(([,n])=>n>0).length,41);
  assert.equal(new Set(buildings.map(([id])=>id)).size,buildings.length);
  assert.equal(pitches.length,27);
  for(const item of [...buildings,...roads,...pitches]) {
    const ring=item.at(-1);
    assert.ok(ring.length>=4 && ring.length%2===0 && ring.every(Number.isFinite));
  }
});

test('东馆天窗随三层屋面起伏，绿篱不越过雕塑前的两侧路缘',()=>{
  const scene=new T.Scene();
  const update=window.PixelTerraces.build(T,scene,root,{day:{value:1}},{});
  const glass=scene.getObjectByName('东馆 · 玻璃天窗');
  const vertices=glass.geometry.attributes.position;
  assert.equal(vertices.count,114);
  assert.ok(vertices.array.every(Number.isFinite));
  glass.geometry.computeBoundingBox();
  assert.ok(glass.geometry.boundingBox.min.y>7 && glass.geometry.boundingBox.max.y<30);
  assert.ok(scene.getObjectByName('东馆 · 屋顶绿篱').count>450);
  const eye=new T.Vector3(310,65,-155);
  update({position:eye},'medium');
  assert.ok(glass.parent.visible);
  update({position:new T.Vector3(900,90,900)},'low');
  assert.ok(!glass.parent.visible);
  const {northAngle:a}=world,c=Math.cos(a),s=Math.sin(a);
  const hedge=window.PixelGrounds.planting(T,world).filter(item=>item.kind==='hedge');
  assert.ok(hedge.length>0);
  for (const {x,z} of hedge) {
    const u=(x-235.5)*c-(z-435)*s,v=-(x-235.5)*s-(z-435)*c;
    assert.ok(u>-5.6 && u<8.2 && v>181 && v<186.8);
  }
});

test('调整五组建筑的标高，保留门廊、连桥和场馆台阶，重复加载不再拉伸',()=>{
  const byPart=key=>root.children.find(node=>node.children.some(mesh=>mesh.material.name===key));
  const targets=[
    ['体育馆 · 航拍主馆金属屋顶',31.4],
    ['训练馆 · 航拍银色弧形屋面',23.8],
    ['航拍屋顶 · way-924350798',15.3],
    ['航拍屋顶 · way-924350799',25.2],
    ['东馆第3台地 · 实拍花园与铺装',25.53],
    ['体育中心 · 铺装平台',4.089],
  ];
  for(let pass=0;pass<2;pass++) {
    window.PixelElevations.calibrate(root);
    for(const [key,y] of targets) {
      const node=byPart(key);
      const box=new T.Box3().setFromObject(node,true);
      assert.ok(Math.abs(box.max.y-y)<.002,key+' '+box.max.y);
      for(const child of node.children) {
        const g=child.geometry;
        assert.ok(g.attributes.position.array.every(Number.isFinite));
        if(g.attributes.normal) assert.ok(g.attributes.normal.array.every(Number.isFinite));
      }
    }
  }
  const east=byPart('东馆第3台地 · 实拍花园与铺装');
  const bridge=root.children.find(n=>n.name.includes('弧形步行桥'));
  assert.ok(!bridge.userData.heightProfile && east.userData.heightProfile);
  assert.equal(root.children.filter(n=>n.userData.heightProfile).length,5);
  const lobby=byPart('体育馆 · 航拍主馆金属屋顶').children.find(m=>m.material.name==='体育馆 · 门廊后墙');
  assert.ok(Math.abs(lobby.geometry.boundingBox.max.y-4.28)<.001);
  assert.equal(root.children.filter(n=>n.children.some(m=>m.material.name.includes('gatehouse'))).length,2);
});

test('两个屋盖洞口竖直通透，洞间和外圈仍有实体屋面',()=>{
  const shell=window.PixelAvenue.canopy(T);
  shell.updateMatrixWorld(true);
  const ray=new T.Raycaster();
  function cover(x,n) {
    ray.set(new T.Vector3(x,95,-n),new T.Vector3(0,-1,0));
    return ray.intersectObject(shell,true).length>0;
  }
  for(const [x,n] of [[-40.725,591.17],[-13.827,591.40]]) {
    assert.ok(!cover(x,n) && !cover(x+10.9,n) && !cover(x,n-10.9));
    assert.ok(cover(x+12,n) && cover(x,n-12));
  }
  assert.ok(cover(-27,591) && cover(27,591));
});

test('新增航拍视线避开建筑、台阶和树干，不被相机碰撞强制拉近',()=>{
  const shots=window.PixelAvenue.viewpoints(T,world);
  for(const {name,focus,bearing,pitch,distance} of shots.slice(12,17)) {
    const a=bearing-world.northAngle;
    const back=new T.Vector3(-Math.sin(a)*Math.cos(pitch),Math.sin(pitch),Math.cos(a)*Math.cos(pitch));
    const actual=geo.cameraDistance(focus,back,distance);
    assert.ok(actual>=distance-.01,name+' '+actual+' / '+distance);
  }
});
