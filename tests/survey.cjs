'use strict';
const path=require('node:path');
const {test}=require('node:test');
const assert=require('node:assert/strict');
const repo=path.resolve(__dirname,'..');
global.window={};
for(const lib of ['assets3d/engine','assets3d/campus-data','assets3d/district','campus','campus-details','campus-view','collision','navigation','world3d','paving3d','avenue3d','grounds3d','elevations3d','terraces3d','architecture3d','motion3d','frontages3d'])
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
    geom.setAttribute('normal',attr(p.attributes.NORMAL,3));
    geom.setIndex(attr(p.indices,1));
    const mesh=new T.Mesh(geom);
    mesh.material.name=gltf.materials[p.material].name;
    g.add(mesh);
  }
}
window.PixelGrounds.alignClock(T,root,world);
window.PixelElevations.calibrate(root);
window.PixelElevations.academic(T,root,world);
window.PixelFrontages.refit(T,root,world);
const overlap=window.PixelGrounds.prepareStone(T,root);
const geo=window.PixelWorld3D.create(T,root,world);
// Reuse the model centres to exercise the same supplementary planting
// and exclusion distances that the browser applies on scene creation.
const trunksInModel=[];
root.traverse(node=>{
  if(!node.material?.name.includes('树干')) return;
  const p=node.geometry.attributes.position;
  for(let i=0;i+19<p.count;i+=20) {
    let x=0,z=0;
    for(let k=i;k<i+20;k+=4) {x+=p.getX(k)*.2;z+=p.getZ(k)*.2;}
    trunksInModel.push({x,z,length:p.getY(i+2)-p.getY(i)});
  }
});
const extras=window.PixelAvenue.planting(T,world,trunksInModel).concat(window.PixelGrounds.planting(T,world));
const courts=window.PixelAvenue.precincts(T,world,geo,trunksInModel,extras);
geo.indexCourts(courts);
const piers=[];
const residenceScene=new T.Scene();
const arcade=window.PixelArchitecture.prepare(T,residenceScene,root,{
  height:geo.height,
  indexPier(...post) {piers.push(post);geo.indexPier(...post);}
});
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

test('从出生点沿 86 条道路导航，每 15 厘米检查三维、二维碰撞和传送落点',()=>{
  let count=0;
  for(const dest of [...world.labels,...world.cycleParking]) {
    const line=geo.correctRoute(nav.route(world.spawn,dest,geo.approach));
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
  assert.equal(count,86);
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
  assert.equal(root.children.filter(n=>n.userData.heightProfile).length,21);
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
  assert.equal(shots.length,43);
  const {shotLimit}=window.PixelArchitecture.prepare(T,new T.Scene(),root);
  for(const {name,focus,bearing,pitch,distance} of shots.slice(12,-2)) {
    const a=bearing-world.northAngle;
    const back=new T.Vector3(-Math.sin(a)*Math.cos(pitch),Math.sin(pitch),Math.cos(a)*Math.cos(pitch));
    const actual=shotLimit(focus,back,geo.cameraDistance(focus,back,distance));
    assert.ok(actual>=distance-.01,name+' '+actual+' / '+distance);
  }
});

function byWay(id) {
  return root.children.find(n=>n.children.some(m=>m.material.name==='航拍屋顶 · way-'+id));
}
function checkRows(mesh,expected) {
  const {position:p,uv}=mesh.geometry.attributes;
  for(let i=0;i<p.count;i+=4) {
    const rows=Math.abs(uv.getY(i)-uv.getY(i+2));
    assert.equal(rows,p.getY(i+2)<3.41?1:expected,mesh.parent.name+' '+mesh.material.name);
  }
}
test('22 栋编号公寓的入口独立计层，屋顶、窗排和楼梯间同步',()=>{
  const halls=root.children.filter(n=>/^(\d+号学生公寓|研究生公寓\d号楼)$/.test(n.name));
  assert.equal(halls.length,22);
  for(const g of halls) {
    const grad=g.name.startsWith('研究生'),id=Number(g.name.match(/\d+/)[0]);
    const rows=grad?(id===3?8:6):id>=18?7:id>=10?6:5;
    const top=3.4+rows*(grad?3.22:3.1)+.42;
    assert.ok(Math.abs(new T.Box3().setFromObject(g,true).max.y-top)<.003,g.name);
    for(const m of g.children) {
      if(/公寓实景|实景立面/.test(m.material.name)) checkRows(m,rows);
      if(!g.userData.heightProfile || !/^(metal|white|brick|concrete)$/.test(m.material.name)) continue;
      for(const i of m.geometry.index.array) assert.ok(m.geometry.attributes.position.getY(i)>top-.44);
    }
  }
});

test('4 座连廊连接对应楼梯间，地面留通道，相机避开桥面',()=>{
  const {links,shotLimit}=window.PixelArchitecture.prepare(T,new T.Scene(),root);
  assert.deepEqual(links.map(o=>o.id),[10,12,14,16]);
  for(const {a,b} of links) {
    const mid=new T.Vector3((a.x+b.x)/2,1.7,(a.z+b.z)/2);
    assert.ok(!geo.blocked(mid.x,mid.z,0));
    assert.ok(Math.abs(a.y-9.6)<.01);
    const d=shotLimit(mid,new T.Vector3(0,1,0),18);
    assert.ok(d>6 && d<8);
    assert.equal(shotLimit(mid,new T.Vector3(1,0,0),4),4);
  }
});

test('E 座塔楼加裙房共 21 层，两个特种实验楼块分高低，保留各入口原标高',()=>{
  window.PixelElevations.academic(T,root,world);
  for(const [id,rows,top] of [[924350773,3,81.9],[924350774,15,52.75],
    [924350834,4,17.82],[924350835,5,21.62],[581429222,5,21.50],[856247224,5,24.42]]) {
    const g=byWay(id);
    assert.ok(Math.abs(new T.Box3().setFromObject(g,true).max.y-top)<.003,g.name);
    for(const m of g.children) {
      if(m.material.name.startsWith('实景立面')) checkRows(m,m.userData.upperBlock?18:rows);
      if(m.material.name.startsWith('实景入口')) {
        assert.ok(Math.abs(m.geometry.attributes.position.getY(0)-.45)<.002);
      }
    }
  }
  const g=byWay(924350773);
  assert.equal(g.children.filter(m=>m.userData.upperBlock).length,1);
  const down=new T.Vector3(0,-1,0);
  function roofAt(u,n) {
    const origin=window.PixelAvenue.point(T,world,u,100,n);
    const ray=new T.Raycaster(origin,down);
    return ray.intersectObject(g,true)[0]?.point.y;
  }
  assert.ok(Math.abs(roofAt(260,30)-81.9)<.01);
  assert.ok(Math.abs(roofAt(209,31)-13.08)<.01);
  assert.equal(roofAt(220,43),undefined);
  assert.equal(roofAt(260,48),undefined);
  assert.ok(Math.abs(roofAt(260,58)-13.08)<.01);
  assert.equal(g.children.filter(m=>m.name==='工科楼E座 · 内庭院').length,1);
});

test('两组基础实验楼的挑高首层和五层标准层共用同一条楼板线',()=>{
  for(const id of [924350836,924350837]) {
    const g=byWay(id);
    assert.ok(Math.abs(new T.Box3().setFromObject(g,true).max.y-27.9)<.003);
    const wall=g.children.find(m=>m.material.name==='实景立面 · foundation');
    const {position:p,uv,normal}=wall.geometry.attributes;
    for(let i=0;i<p.count;i+=8) {
      assert.ok(Math.abs(p.getY(i+2)-p.getY(i)-6)<.001);
      assert.equal(uv.getY(i),1);
      assert.equal(uv.getY(i+4),5);
      assert.ok(Math.abs(p.getY(i+6)-p.getY(i+4)-21)<.001);
      for(let j=0;j<2;j++) {
        const a=new T.Vector3().fromBufferAttribute(p,i+3-j);
        const b=new T.Vector3().fromBufferAttribute(p,i+4+j);
        assert.ok(a.equals(b));
      }
      assert.ok(Math.abs(new T.Vector3().fromBufferAttribute(normal,i).length()-1)<.001);
    }
  }
});

test('四栋工科楼各七层，三组架空走廊和观海平台下方留空',()=>{
  for(let id=924350849;id<=924350852;id++) {
    const g=byWay(id);
    assert.ok(Math.abs(new T.Box3().setFromObject(g,true).max.y-28.92)<.01);
    checkRows(g.children.find(m=>m.material.name==='实景立面 · eng_abc'),7);
    assert.equal(g.children.filter(m=>m.name==='工科楼 · 南立面桁架').length,1);
  }
  assert.equal(root.children.filter(g=>g.userData.gallery).length,3);
  for(const [x,z] of [[-432,58],[-343,58],[-256,61],[-180,65]]) {
    const p=window.PixelAvenue.point(T,world,x,1.65,z);
    assert.ok(!geo.blocked(p.x,p.z,0));
    const up=geo.cameraDistance(p,new T.Vector3(0,1,0),12);
    assert.ok(up>1.3 && up<3,x+' '+up);
  }
});

test('一至三号楼之间只保留沿街连廊和屋面',()=>{
  for(const id of [924350832,924350833]) {
    const g=byWay(id);
    assert.equal(g.userData.arcade,true);
    assert.ok(Math.abs(new T.Box3().setFromObject(g,true).max.y-3.4)<.001);
    assert.deepEqual(g.children.map(m=>m.material.name),['stone','学生公寓实景 · base','航拍屋顶 · way-'+id]);
  }
});

test('逸夫楼两级屋面、钟塔、采光院和外阶与碰撞表一致',()=>{
  const group=byWay(924350814),original=group.children.length;
  window.PixelFrontages.refit(T,root,world);
  assert.equal(group.children.length,original);
  const p=(x,n,y=0)=>window.PixelAvenue.point(T,world,x,y,n);
  const roof=(x,n)=>new T.Raycaster(p(x,n,60),new T.Vector3(0,-1,0)).intersectObject(group,true)[0]?.point.y;
  assert.equal(roof(-146,71),undefined);
  assert.equal(roof(-144,85),19);
  assert.equal(roof(-50,128),9.5);
  const tower=root.children.find(g=>g.name==='逸夫楼钟塔');
  assert.ok(Math.abs(new T.Box3().setFromObject(tower,true).max.y-40.3)<.002);
  let y=0;
  for(let i=0;i<31;i++){
    const step=p(-85.45-i*.42,70);
    y=geo.height(step.x,step.z,y);
    assert.ok(Math.abs(y-.141*(i+1))<.001);
    assert.equal(geo.blocked(step.x,step.z,y),false);
    const t=geo.toMap(step.x,step.z);
    assert.ok(!collisionAt(t.x,t.y));
  }
});

test('五个店铺和三个服务点的入口可达，附有位置参考和地图来源',()=>{
  assert.deepEqual(world.shops.map(s=>s.name),['肯德基（石油大学店）','超市（11 号公寓）','超市（15 号公寓）',
    '超市（17 号公寓）','超市（研 2 公寓）','中国邮政营业厅','后勤服务大厅','中国石油大学警务室']);
  const ids=new Set();
  for(const shop of world.shops){
    const {id,east,north,u,v,width}=shop.shop;
    assert.ok(shop.sources.some(link=>new URL(link.url).hostname.endsWith('.upc.edu.cn')));
    const type=shop.shop.kind==='service'?'way':'node';
    assert.ok(shop.sources.some(link=>link.url==='https://www.openstreetmap.org/'+type+'/'+id));
    assert.ok(!ids.has(id));
    ids.add(id);
    const point=window.PixelAvenue.point(T,world,east,1.3,north);
    const dest=geo.to3D(nav.landing(shop));
    assert.ok(dest.distanceTo(geo.to3D(shop.entrance))<.001,shop.name);
    dest.y=point.y;
    const stop=shop.shop.kind==='service'?4.65:2.65;
    if(id===924350817) assert.ok(v>.99);
    if(id===932310170) assert.ok(u<-.99);
    assert.ok(Math.abs(dest.distanceTo(point)-stop)<.001);
    const ray=new T.Raycaster(dest,point.clone().sub(dest).normalize(),0,stop+.14);
    assert.ok(ray.intersectObject(root,true).some(hit=>Math.abs(hit.distance-stop)<.19),shop.name);
    for(const other of world.shops){
      if(other===shop || other.shop.u!==u || other.shop.v!==v)continue;
      const d=Math.hypot(other.shop.east-east,other.shop.north-north);
      assert.ok(d>(width+other.shop.width)/2+.04,shop.name+' '+other.name);
    }
  }
  const kfc=world.shops.find(t=>t.shop.id===8579025243);
  const marker=geo.fromLonLat(120.1670222,35.9423991);
  assert.ok(geo.to3D(kfc).distanceTo(marker)<.01);
  assert.ok(kfc.shop.v<-.99 && kfc.shop.north>654 && kfc.shop.north<684);
});

test('上下逸夫楼外阶时左右脚独立落地，镜头平滑过渡',()=>{
  const motion=window.PixelMotion.create();
  let y=0,last=0;
  for(const dir of [-1,1]){
    let gap=0,jerk=0,incline=0;
    for(let i=0;i<=360;i++) {
      const e=-84.8-(dir<0?i:360-i)*.02;
      const p=window.PixelAvenue.point(T,world,e,0,70);
      p.y=y=geo.height(p.x,p.z,y);
      const s=motion.advance(.02,1,false,y,()=>false);
      window.PixelMotion.fitGround(s,geo,p,world.northAngle+dir*Math.PI/2,.02,false);
      gap=Math.max(gap,Math.abs(s.plusFoot-s.minusFoot));
      jerk=Math.max(jerk,Math.abs(y+s.bodyLift-last));
      incline=Math.max(incline,-dir*s.grade);
      last=y+s.bodyLift;
    }
    assert.ok(gap>.13,'foot separation '+gap);
    assert.ok(jerk<.1,'height change '+jerk);
    assert.ok(incline>.2,'slope '+incline);
  }
  assert.equal(y,0);
});

test('石阶的分块坐标沿模型原边界，雕塑下的重叠树干和碰撞一起移除',()=>{
  assert.equal(overlap,1);
  assert.equal(window.PixelGrounds.prepareStone(T,root),0);
  const widths=[];
  root.traverse(mesh=>{
    if(!mesh.isMesh) return;
    const {index,attributes:a}=mesh.geometry;
    if(mesh.material.name.includes('树干')) {
      assert.equal(a.position.count%20,0);
      assert.equal(a.normal.count,a.position.count);
      assert.ok(index.array.every(v=>v<a.position.count));
    }
    if(!a.stoneUV) return;
    assert.equal(a.stoneUV.count,a.position.count);
    assert.equal(a.stoneLevel.count,a.position.count);
    assert.ok(a.stoneLevel.array.every(Number.isFinite));
    widths.push(a.stoneUV.getZ(0)*2);
  });
  assert.equal(widths.length,5);
  for(const w of [18.2,14.42,13.92,16.6,14]) assert.ok(widths.some(v=>Math.abs(v-w)<.02));
  const y=geo.height(131.92,278.08,0);
  assert.ok(Math.abs(y-.19)<.01);
  assert.equal(geo.blocked(131.92,278.08,y),false);
});

test('两片教学区和公寓区按原地图绿地布置，停车点和新增行道树与碰撞一致',()=>{
  assert.equal(new Set(courts.zones.map(z=>z.id)).size,34);
  assert.equal(courts.pitch.ring.length,5);
  const p=geo.fromLonLat(120.1757188,35.9416076);
  const corner=courts.pitch.ring[0];
  assert.ok(p.distanceTo(window.PixelAvenue.point(T,world,corner[0],0,corner[1]))<1);
  assert.deepEqual([...new Set(courts.cycles.map(b=>b.id))],[9122015335,9122015336,9122015337,9122015338]);
  const trunks=courts.plants.filter(t=>{
    const p=geo.toMap(t.x,t.z);
    return (t.kind==='alley'||t.kind==='blossom') && p.x>=0 && p.y>=0 && p.x<=world.width && p.y<=world.height;
  });
  assert.ok(trunks.length>0);
  for(const t of trunks) assert.ok(geo.blocked(t.x,t.z,0));
  for(const b of courts.cycles) {
    const p=window.PixelAvenue.point(T,world,b.x,0,b.n);
    assert.ok(geo.blocked(p.x,p.z,0));
    if(!b.slot) {
      const site=world.cycleParking.find(s=>s.id===b.id);
      assert.ok(p.distanceTo(geo.to3D(site))<1.21);
      assert.ok(p.distanceTo(geo.to3D(nav.landing(site)))<8);
    }
    assert.ok(trunks.every(t=>Math.hypot(p.x-t.x,p.z-t.z)>1.26));
  }
  const scene=new T.Scene(),camera=new T.PerspectiveCamera();
  const update=window.PixelAvenue.bicycleSites(T,scene,world,geo,courts);
  const bikes=scene.children.filter(m=>m.name.startsWith('自行车停放点'));
  assert.equal(bikes.reduce((n,m)=>n+m.count,0),courts.cycles.length);
  assert.equal(new Set(bikes.map(m=>m.geometry)).size,2);
  camera.position.copy(window.PixelAvenue.point(T,world,35,1.6,320));
  update(camera,false,false);
  assert.equal(bikes.filter(m=>m.visible).length,2);
  const pads=scene.getObjectByName('车轮接地阴影');
  for(const [x,n,low] of [[35,320,false],[-206,385,true],[16,424,true]]) {
    camera.position.copy(window.PixelAvenue.point(T,world,x,1.6,n));
    update(camera,low,false);
    const m=new T.Matrix4(),q=new T.Matrix4();
    let count=0;
    for(const b of scene.children) if(b!==pads && b.visible) for(let i=0;i<b.count;i++) {
      b.getMatrixAt(i,m);
      pads.getMatrixAt(count++,q);
      assert.equal(m.elements[12],q.elements[12]);
      assert.equal(m.elements[14],q.elements[14]);
    }
    assert.equal(pads.count,count);
    assert.equal(pads.visible,count>0);
  }
  update(camera,false,true);
  assert.ok(scene.children.every(m=>!m.visible));
});

test('从四处停车点两侧出发时，绕开车列再接入原有步行路线',()=>{
  const destination=world.labels.find(p=>p.name==='南门');
  assert.ok(destination);
  let connections=0;
  for(const park of courts.cycles.filter(b=>b.slot===0)) for(const side of [-1,1]) {
    const p=window.PixelAvenue.point(T,world,park.x-side*Math.sin(park.row)*1.8,0,park.n+side*Math.cos(park.row)*1.8);
    const origin=geo.toMap(p.x,p.z);
    const route=geo.correctRoute(nav.route(origin,destination,geo.approach));
    assert.ok(route?.length);
    assert.deepEqual(route.at(-1),geo.landing(nav.landing(destination)));
    let before=p;
    for(const node of route) {
      const next=geo.to3D(node,before.y);
      const count=Math.ceil(before.distanceTo(next)/.11);
      for(let j=0;j<count;j++) {
        const v=before.clone().lerp(next,j/count);
        const m=geo.toMap(v.x,v.z);
        assert.ok(!geo.blocked(v.x,v.z,v.y) && !collisionAt(m.x,m.y),park.id+' '+side+' '+v.x+' '+v.z);
      }
      before=next;
    }
    connections++;
  }
  assert.equal(connections,8);
});

test('楼间草叶只更新相机附近的实例，低画质、航拍和离开绿地时不绘制',()=>{
  const scene=new T.Scene(),camera=new T.PerspectiveCamera();
  const update=window.PixelPaving3D.avenueDetail(T,scene,world,{}, {},courts);
  const refresh=(level='high',aerial=false)=>update(camera,level,aerial,.01,'clear','summer');
  const tile=[...courts.grass.values()].sort((a,b)=>b.xz.length-a.xz.length)[0];
  camera.position.copy(tile.center);
  refresh('low');
  const name='楼间绿地 · 近景草叶';
  assert.equal(scene.getObjectByName(name),undefined);
  refresh();
  const mesh=scene.getObjectByName(name);
  const count=mesh.count,version=mesh.instanceMatrix.version;
  assert.ok(mesh.visible && count>0 && count<mesh.instanceMatrix.count);
  const first=mesh.instanceMatrix.array.slice(0,count*16);
  for(let i=0;i<count;i++) assert.ok(Math.hypot(first[16*i+12]-tile.center.x,first[16*i+14]-tile.center.z)<=22.01);
  camera.position.x+=1;
  refresh();
  assert.equal(mesh.instanceMatrix.version,version);
  camera.position.set(-2000,2,-2000);
  refresh();
  assert.equal(mesh.visible,false);
  camera.position.copy(tile.center);
  refresh();
  assert.equal(mesh.count,count);
  assert.deepEqual(mesh.instanceMatrix.array.slice(0,count*16),first);
  refresh('high',true);
  assert.equal(mesh.visible,false);
  refresh('medium');
  assert.ok(mesh.visible && mesh.count<=count);
  refresh('low');
  assert.equal(mesh.visible,false);
});

test('骑行前轮先于骑手碰到树干和停放车辆，反向可以脱离',()=>{
  const trunk=courts.plants.find(t=>t.row);
  const parked=courts.cycles.find(t=>t.id===9122015336 && !t.slot);
  const bike=window.PixelAvenue.point(T,world,parked.x,0,parked.n);
  const axis=new T.Vector3(Math.cos(world.northAngle),0,-Math.sin(world.northAngle));
  for(const [center,gap] of [[new T.Vector3(trunk.x,0,trunk.z),.8],[bike,1.35]]) {
    const rider=center.clone().addScaledVector(axis,gap);
    const here=geo.toMap(rider.x,rider.z);
    const closer=rider.clone().addScaledVector(axis,-.06);
    assert.equal(geo.blocked(closer.x,closer.z,0),false);
    assert.equal(geo.wheelClear(here,closer),false);
    assert.equal(geo.wheelClear(here,rider.clone().addScaledVector(axis,.06)),true);
  }
});

test('四个停车点互相通行，最后一段和反向离开时避开车列与树木',()=>{
  for(const site of world.cycleParking) {
    const start=nav.landing(site);
    for(const dest of world.cycleParking) {
      if(site===dest) continue;
      verifyWalk(start,dest);
    }
  }
});

test('东馆弧形桥下和桥东坡道按模型实际高度起跳，头顶不穿桥、落地不陷入路面',()=>{
  for(const [x,n,ceiling] of [[345.41,501.66,true],[383,554,false]]){
    const m=window.PixelMotion.create();
    const p=window.PixelAvenue.point(T,world,x,0,n);
    let y=geo.height(p.x,p.z,0);
    const roof=h=>geo.blocked(p.x,p.z,y+h);
    assert.ok(!roof(0));
    m.advance(.01,0,false,y,roof);
    assert.ok(m.requestJump());
    let maxHeight=0,touch=0;
    for(let i=0;i<110;i++) {
      if(!ceiling) p.copy(window.PixelAvenue.point(T,world,x,0,n+.025*i));
      y=geo.height(p.x,p.z,y);
      const s=m.advance(.01,2.5,false,y,roof);
      assert.ok(!roof(s.offset) && s.offset>=0);
      if(s.landed) touch++;
      maxHeight=Math.max(maxHeight,s.offset);
    }
    assert.equal(touch,1);
    assert.ok(ceiling ? maxHeight>.15 && maxHeight<.25 : maxHeight>.57 && maxHeight<.62);
    assert.equal(m.state.offset,0);
  }
});

test('公寓底层廊柱接地，去掉接缝重柱，步行、腾空、前轮和第三人称镜头都避开柱头',()=>{
  assert.equal(piers.length,69);
  let exposed=0;
  for(const [x,z,nx,nz,y,top,w,d] of piers) {
    const dir=new T.Vector3(nx,0,nz),base=new T.Vector3(x,y,z);
    assert.ok(Math.abs(y)<.01 && top>3);
    const face=base.clone().addScaledVector(dir,d/2+.18);
    const free=base.clone().addScaledVector(dir,d/2+.45);
    const eye=base.clone().addScaledVector(dir,2.2);
    const map=geo.toMap(eye.x,eye.z);
    if(collisionAt(map.x,map.y)) continue;
    for(const lift of [0,.57]) assert.ok(geo.blocked(face.x,face.z,y+lift));
    assert.ok(!geo.blocked(free.x,free.z,y));
    assert.equal(geo.wheelClear(map,free),false);
    const retreat=base.clone().addScaledVector(dir,d/2+.38);
    assert.equal(geo.wheelClear(geo.toMap(retreat.x,retreat.z),free),true);
    eye.y=1.61;
    const reach=arcade.shotLimit(eye,dir.clone().negate(),5);
    assert.ok(reach>1 && reach<2.2-d/2);
    exposed++;
  }
  assert.ok(exposed>=55);
});

test('公寓石基与首层墙面按相同端点拼接，未匹配的三级石阶保留原高',()=>{
  let matched=0;
  const steps=[];
  for(const g of root.children) {
    const wall=g.children.find(m=>['学生公寓实景 · base','实景立面 · grad'].includes(m.material.name));
    const skirt=g.children.find(m=>m.material.name==='stone');
    if(!wall || !skirt) continue;
    const p=skirt.geometry.attributes.position,q=wall.geometry.attributes.position;
    for(let i=0;i<p.count;i+=4) {
      let joint;
      for(let j=0;j<q.count;j+=4) if([0,1].every(k=>p.getX(i+k)===q.getX(j+k) && p.getZ(i+k)===q.getZ(j+k))) {
        joint=q.getY(j);break;
      }
      if(joint!==undefined) {
        assert.equal(p.getY(i+2),joint);
        assert.equal(p.getY(i+3),joint);
        matched++;
      } else steps.push(Math.round(p.getY(i+2)*100));
    }
  }
  assert.equal(matched,141);
  assert.deepEqual(steps,[15,30,45].flatMap(y=>Array(5).fill(y)));
});

test('中心绿地、主轴花树和运动场旁的步道共用可通行边界，草叶避开斜穿绿地的小路',()=>{
  const east=window.PixelAvenue.point(T,world,5.65,0,202);
  assert.ok(geo.blocked(east.x,east.z,0));
  assert.ok(geo.blocked(east.x,east.z,.57));
  const between=window.PixelAvenue.point(T,world,1.1,0,202);
  assert.ok(!geo.blocked(between.x,between.z,0));
  for(let n=746;n<761;n+=.1) {
    const p=window.PixelAvenue.point(T,world,-169.4,0,n);
    assert.ok(!geo.blocked(p.x,p.z,0));
  }
  const zone=courts.zones.find(z=>z.id===924354537);
  const paths=courts.roads.filter(r=>r.x0<zone.x1+3 && r.x1>zone.x0-3 && r.n0<zone.n1+3 && r.n1>zone.n0-3);
  const c=Math.cos(world.northAngle),s=Math.sin(world.northAngle);
  let grass=0;
  for(const {xz} of courts.grass.values()) for(let i=0;i<xz.length;i+=2) {
    const x=(xz[i]-235.5)*c-(xz[i+1]-435)*s,n=-(xz[i]-235.5)*s-(xz[i+1]-435)*c;
    if(x<zone.x0+6 || x>zone.x1-6 || n<zone.n0+6 || n>zone.n1-6) continue;
    grass++;
    for(const r of paths) for(let k=1;k<r.ring.length;k++){
      const [a,b]=r.ring[k-1],[u,v]=r.ring[k],dx=u-a,dy=v-b;
      const t=Math.min(1,Math.max(0,((x-a)*dx+(n-b)*dy)/(dx*dx+dy*dy||1)));
      assert.ok((x-a-t*dx)**2+(n-b-t*dy)**2>(r.radius+.41)**2);
    }
  }
  assert.ok(grass>2000);
});

function verifyWalk(start,dest) {
  const route=geo.correctRoute(nav.route(start,dest,geo.approach));
  assert.ok(route?.length,dest.name);
  assert.deepEqual(route.at(-1),geo.landing(nav.landing(dest)));
  let p=geo.to3D(start);
  for(const waypoint of route) {
    const q=geo.to3D(waypoint,p.y),n=Math.max(1,Math.ceil(p.distanceTo(q)/.12));
    for(let j=0;j<=n;j++) {
      const v=p.clone().lerp(q,j/n),m=geo.toMap(v.x,v.z);
      assert.ok(!geo.blocked(v.x,v.z,v.y) && !collisionAt(m.x,m.y),dest.name+' '+v.x+' '+v.z);
    }
    p=q;
  }
}

test('警务室、邮政和后勤服务点可往返公寓并跨区导航',()=>{
  for(const pair of [['中国邮政营业厅','13号学生公寓'],['后勤服务大厅','18号学生公寓'],['后勤服务大厅','中国邮政营业厅'],['中国石油大学警务室','后勤服务大厅'],['中国石油大学警务室','19号学生公寓']]) {
    const [a,b]=pair.map(name=>world.labels.find(t=>t.name===name));
    verifyWalk(nav.landing(a),b);
    verifyWalk(nav.landing(b),a);
  }
});

test('五处停车区沿地图边界划线，车身、跳跃和自行车前轮共用碰撞范围',()=>{
  assert.deepEqual(courts.lots.map(l=>l.id),[935425213,935425214,982163075,930702747,924350924]);
  assert.equal(courts.lots.find(l=>l.id===982163075).bays.length,20);
  for(const lot of courts.lots) {
    const ring=lot.ring.map(([e,n])=>window.PixelAvenue.point(T,world,e,0,n));
    function inside(p) {
      let odd=false;
      for(let i=0;i<ring.length;i++) {
        const a=ring[i],b=ring[(i+1)%ring.length];
        if((a.z>p.z)!==(b.z>p.z) && p.x<a.x+(p.z-a.z)*(b.x-a.x)/(b.z-a.z)) odd=!odd;
      }
      return odd;
    }
    for(const bay of lot.bays) assert.ok(bay.every(inside));
    const cars=courts.cars.filter(t=>t.lot===lot.id);
    assert.ok(cars.length>0);
    for(const {x,z,yaw} of cars) {
      const at=(side,d)=>new T.Vector3(x+side*Math.cos(yaw)+d*Math.sin(yaw),0,z-side*Math.sin(yaw)+d*Math.cos(yaw));
      for(const side of [-.94,.94]) for(const d of [-2,2]) {
        const p=at(side,d);
        assert.ok(inside(p) && geo.blocked(p.x,p.z,0) && geo.blocked(p.x,p.z,.57));
      }
      for(const dir of [-1,1]) {
        const p=at(0,2.78*dir),q=at(0,2.72*dir),m=geo.toMap(p.x,p.z);
        assert.ok(!geo.blocked(q.x,q.z,0));
        assert.ok(!geo.wheelClear(m,q));
        assert.ok(geo.wheelClear(m,at(0,2.84*dir)));
      }
      assert.ok(trunksInModel.concat(courts.plants).every(t=>(t.x-x)**2+(t.z-z)**2>2.5**2));
    }
  }
});

test('从车头、车尾和车侧起步，自动导航能绕过停放车辆到达附近入口',()=>{
  const names={935425213:'逸夫实验楼',935425214:'逸夫实验楼',982163075:'工科楼C',
    930702747:'12号学生公寓',924350924:'唐岛湾餐厅'};
  for(const {x,z,yaw,lot} of courts.cars) {
    const dest=world.labels.find(t=>t.name===names[lot]);
    for(const [side,d] of [[0,2.7],[0,-2.7],[-1.39,0],[1.39,0]]) {
      const a=x+side*Math.cos(yaw)+d*Math.sin(yaw),b=z-side*Math.sin(yaw)+d*Math.cos(yaw);
      const start=geo.toMap(a,b);
      if(geo.blocked(a,b,0) || collisionAt(start.x,start.y)) continue;
      verifyWalk(start,dest);
    }
  }
});

test('荟萃苑南阶两侧可上下，切回三维仍在踏面，廊柱和中间栏杆不可穿过',()=>{
  const step=(x,d)=>window.PixelFrontages.approach(T,world,x,d);
  for(const x of [-5.2,-2.1,2.1,5.2]) {
    let y=0;
    for(const dir of [1,-1]) for(let j=0;j<=30;j++) {
      const i=dir>0?j:30-j,p=step(x,9.295-i*.29),q=geo.toMap(p.x,p.z);
      y=geo.height(p.x,p.z,y);
      assert.ok(Math.abs(y-.158*Math.min(25,Math.max(0,i-2)))<.002);
      assert.ok(Math.abs(geo.to3D(q).y-y)<.002);
      assert.ok(!geo.blocked(p.x,p.z,y));
      // The final two samples are within the building clearance, beyond
      // the landing at 1.175 m. The wall must still stop the walker.
      if(i<=28) assert.ok(!collisionAt(q.x,q.y));
      else assert.equal(collisionAt(q.x,q.y).name,'荟萃苑餐厅');
    }
  }
  for(const x of [-7.39,0,7.39]) {
    const p=step(x,5);
    assert.ok(geo.blocked(p.x,p.z,geo.height(p.x,p.z)+.57));
  }
});

test('路口街景四个机位映射到实体，华东路步行和骑车均避开绿化、门廊与树池',()=>{
  const shots=window.PixelAvenue.viewpoints(T,world);
  assert.deepEqual(shots.slice(-6,-2).map(t=>t.name),['十八号公寓街角','华东路人行道','九号公寓街角','荟萃苑南阶']);
  const walk=window.PixelAvenue.pedestrians(T,world);
  const center=window.PixelAvenue.point(T,world,-227,1,343);
  for(let i=0;i<360;i++) {
    const actors=[];
    walk(actors,center,.17*i,522);
    const here=actors.filter(a=>a.cycling || a.id.startsWith('path-2-'));
    assert.equal(here.length,12);
    for(const t of here) {
      const q=geo.toMap(t.x,t.z);
      assert.ok(!geo.blocked(t.x,t.z,0) && !collisionAt(q.x,q.y),t.id+' '+i);
    }
  }
});

test('西区篮球架的篮圈、立柱、镜头遮挡和篮网可见距离一致',()=>{
  const scene=new T.Scene();
  const update=window.PixelGrounds.westEquipment(T,scene,world);
  const rims=scene.getObjectByName('西区 · 篮圈'),nets=scene.getObjectByName('西区 · 篮网');
  const frames=window.PixelGrounds.westFrames;
  assert.equal(rims.count,16);
  const coords=window.PixelDistrict.pitches.find(([id])=>id===924350848)[2];
  const polygon=new T.Shape();
  for(let k=0;k<coords.length;k+=2) {
    if(!k) polygon.moveTo(coords[k],coords[k+1]);
    else polygon.lineTo(coords[k],coords[k+1]);
  }
  const field=new T.Mesh(new T.ShapeGeometry(polygon),new T.MeshBasicMaterial({side:T.DoubleSide}));
  scene.updateMatrixWorld();
  for(const [i,{u,n,post,side}] of frames.entries()) {
    const m=new T.Matrix4();rims.getMatrixAt(i,m);
    const center=new T.Vector3().setFromMatrixPosition(m).applyMatrix4(rims.matrixWorld);
    assert.ok(center.distanceTo(window.PixelAvenue.point(T,world,u,3.05,n-side*.43))<.001);
    const p=window.PixelAvenue.point(T,world,u,1.3,post);
    assert.ok(geo.blocked(p.x,p.z,.57));
    assert.ok(new T.Raycaster(new T.Vector3(p.x,p.z,2),new T.Vector3(0,0,-1)).intersectObject(field).length);
    const eye=window.PixelAvenue.point(T,world,u+2,1.3,post);
    assert.ok(geo.cameraDistance(eye,p.clone().sub(eye).normalize(),4)<2);
    update({position:eye});assert.ok(nets.visible);
  }
  update({position:new T.Vector3(0,500,0)});assert.ok(!nets.visible);
});

test('18号楼下原步道全程双向通行，允许起跳和空中变向，内墙、楼板和四根挡车柱有碰撞',()=>{
  const [a,b]=world.roads.find(t=>t.osmWay===924350863).points.slice(-2)
    .map(([x,y])=>geo.to3D({x,y}));
  const path=b.clone().sub(a).normalize();
  const side=new T.Vector3(-path.z,0,path.x);
  const body=window.PixelMotion.create();
  for(const reverse of [false,true]) {
    const from=reverse?b:a,dir=reverse?-1:1;
    body.reset(0);
    let landings=0;
    for(let j=0;j<565;j++) {
      const p=from.clone().addScaledVector(path,j*.087*dir);
      const q=geo.toMap(p.x,p.z);
      assert.ok(!collisionAt(q.x,q.y) && !geo.blocked(p.x,p.z,0),'path '+j);
      if(j%79===0) assert.ok(body.requestJump());
      if(j%79===10) assert.ok(!body.requestJump());
      const pose=body.advance(.02,4.35,false,geo.height(p.x,p.z,0),h=>geo.blocked(p.x,p.z,h));
      if(pose.landed) landings++;
      assert.ok(pose.offset>=0 && pose.offset<.58);
      if(j%79===15) {
        assert.ok(pose.offset>.57);
        for(const d of [-.21,.21]) {
          const v=p.clone().addScaledVector(side,d);
          assert.ok(!geo.blocked(v.x,v.z,pose.offset));
        }
      }
    }
    assert.equal(landings,7);
  }
  const mid=a.clone().lerp(b,.4);
  assert.ok(geo.cameraDistance(mid,new T.Vector3(0,1,0),8)<3.4);
  for(const sign of [-1,1]) {
    const p=mid.clone().addScaledVector(side,3.05*sign);
    const q=geo.toMap(p.x,p.z);
    assert.ok(collisionAt(q.x,q.y) && geo.blocked(p.x,p.z,.57));
  }
  const stops=window.PixelFrontages.bollards;
  assert.equal(stops.length,4);
  for(const [x,n] of stops) {
    const p=window.PixelAvenue.point(T,world,x,0,n);
    for(const y of [0,.24,.575]) assert.ok(geo.blocked(p.x,p.z,y));
  }
});

test('街角弯臂灯的光源在灯头下方，住宅区域路口和通道可从地面视角查看',()=>{
  const lights=window.PixelFrontages.lights(T,world);
  const poles=window.PixelFrontages.junctionPosts.filter(p=>p[2]===.12);
  assert.equal(lights.length,poles.length);
  for(const [i,p] of lights.entries()) {
    const [x,n]=poles[i],base=window.PixelAvenue.point(T,world,x,p.y,n);
    assert.ok(p.y>7.2 && p.y<7.35 && Math.abs(base.distanceTo(p)-1.62)<1e-5);
  }
  const shots=window.PixelAvenue.viewpoints(T,world);
  assert.deepEqual(shots.slice(-9,-6).map(t=>t.name),['风华路警务室','十八号楼下通道','后勤服务大厅']);
});

test('主楼前的铺装、冬季树位和碰撞对齐，行人和自行车能纵穿步道并从树池间横穿',()=>{
  const beds=courts.forecourtBeds;
  const site=(x,n)=>window.PixelAvenue.point(T,world,x,0,n);
  const free=(x,n)=>{
    const p=site(x,n);
    assert.ok(!geo.blocked(p.x,p.z,0),x+' / '+n);
  };
  assert.ok(beds.length>=24 && beds.filter(b=>b.lamp).length>=4);
  const trunks=trunksInModel.concat(courts.plants).filter(t=>t.inBed && t.winterBare);
  assert.equal(trunks.length,beds.length);
  for(const {x,n,halfWidth:w,halfLength:l} of beds) {
    const p=site(x,n);
    assert.ok(trunks.some(t=>Math.hypot(t.x-p.x,t.z-p.z)<.85));
    const edge=site(x+w-.05,n-l+.1);
    assert.ok(geo.blocked(edge.x,edge.z,0));
    assert.ok(geo.blocked(edge.x,edge.z,.56));
    for(let offset=-2;offset<=2;offset+=.2) free(x+offset,n+3.375);
  }
  for(let n=406;n<=550;n+=.2) for(const x of [8.3,9.3,11.45]) {
    // The original oval at the flag extends to x=7.7, inside the line
    // of the western beds. Stay on the paved side of that island.
    free(x,n);
    const p=site(x,n),m=geo.toMap(p.x,p.z);
    assert.ok(!collisionAt(m.x,m.y));
    assert.ok(geo.wheelClear(m,site(x,n+.13)));
  }
  const kerb=window.PixelPaving3D.kerbStones(T,new T.Scene(),world,courts,{},{});
  assert.ok(kerb.count>beds.length*12);
  const normals=kerb.geometry.attributes.normal,face=new T.Vector3(),other=new T.Vector3();
  assert.equal(kerb.geometry.index,null);
  for(let k=0;k<normals.count;k+=3) {
    face.fromBufferAttribute(normals,k);
    assert.ok(Math.abs(face.length()-1)<1e-5);
    for(const j of [1,2]) assert.ok(face.equals(other.fromBufferAttribute(normals,k+j)));
  }
  const matrix=new T.Matrix4(),p=new T.Vector3();
  for(let i=0;i<kerb.count;i++) {
    kerb.getMatrixAt(i,matrix);
    p.setFromMatrixPosition(matrix);
    assert.ok(p.distanceTo(site(-231.4,343.22))>9);
    assert.ok(p.distanceTo(site(-207.7,353.84))>2.5);
  }
});

test('木座后的草丛留在石墙内侧，切到低画质、航拍或离开步道时隐藏',()=>{
  const scene=new T.Scene(),camera=new T.PerspectiveCamera();
  const draw=window.PixelPaving3D.avenueDetail(T,scene,world,{}, {},courts);
  const patch=scene.getObjectByName('南堂方向 · 座后草丛');
  const {wall,seat}=courts.eastWalk;
  const m=new T.Matrix4(),p=new T.Vector3();
  const c=Math.cos(world.northAngle),s=Math.sin(world.northAngle);
  for(let i=0;i<patch.count;i++) {
    patch.getMatrixAt(i,m);
    p.setFromMatrixPosition(m);
    const x=(p.x-235.5)*c-(p.z-435)*s,n=-(p.x-235.5)*s-(p.z-435)*c;
    assert.ok(x>wall.x+wall.halfWidth && n<seat.n-seat.halfLength);
  }
  camera.position.copy(window.PixelAvenue.point(T,world,seat.x,1.61,seat.n+1.6));
  for(const [quality,aerial,visible] of [['high',false,true],['medium',false,true],['low',false,false],['high',true,false]]) {
    draw(camera,quality,aerial,.016,'clear','winter');
    assert.equal(patch.visible,visible);
  }
  camera.position.x+=60;
  draw(camera,'high',false,.016,'clear','winter');
  assert.ok(!patch.visible);
});

test('图书馆往南堂的步道路肩连通，墙面和座椅拦截人物、前轮与镜头',()=>{
  const {eastWalk,point,walkStart}=window.PixelAvenue;
  const p=(x,n)=>point(T,world,x,0,n);
  for(const name of ['nantang','plaza','library','grove']) {
    const spawn=walkStart(T,world,geo,name);
    assert.ok(spawn && !collisionAt(spawn.x,spawn.y));
  }
  assert.equal(walkStart(T,world,geo,'constructor'),null);
  const path=[[55,eastWalk.centre(55)],...eastWalk.shoulder];
  for(let j=1;j<path.length;j++) {
    const a=p(...path[j-1]),b=p(...path[j]),len=a.distanceTo(b);
    for(let i=0;i<len;i+=.15) {
      const q=a.clone().lerp(b,i/len),m=geo.toMap(q.x,q.z);
      assert.ok(!collisionAt(m.x,m.y) && !geo.blocked(q.x,q.z,0),'segment '+j+' at '+i);
      for(const d of [-.1,.1])
        assert.ok(geo.wheelClear(m,a.clone().lerp(b,(i+d)/len)),'wheel '+j+' at '+i);
    }
  }
  const wall=window.PixelPaving3D.seatWall(T,new T.Scene(),world,eastWalk,{});
  const surface=wall.children[1].geometry;
  assert.ok(surface.attributes.position.count>400);
  assert.ok(surface.attributes.normal.array.every(Number.isFinite));
  for(const b of [eastWalk.wall,eastWalk.seat]) {
    const q=p(b.x,b.n),edge=p(b.x,b.n+b.halfLength+.71);
    assert.ok(geo.blocked(q.x,q.z,0));
    assert.ok(!geo.blocked(edge.x,edge.z,0));
    assert.ok(!geo.wheelClear(geo.toMap(edge.x,edge.z),p(b.x,b.n+b.halfLength+.65)));
    edge.y=q.y=b.height*.78;
    assert.ok(geo.cameraDistance(edge,q.clone().sub(edge).normalize(),3)<1);
  }
  const sight=p(eastWalk.wall.x,eastWalk.wall.n);
  assert.ok(geo.blocked(sight.x,sight.z,.57));
});

test('十一处街景落点可沿自动路线通往南堂、图书馆和生活区，地图与模型均不穿墙',()=>{
  const names=['南堂','图书馆总馆','图书馆东馆','基础实验楼群','基础实验楼群D区',
    '荟萃苑餐厅','后勤服务大厅','中国石油大学警务室'];
  for(const key of ['plaza','nantang','library','huicui','avenue','gate','dorm','garden','huadong','balcony','passage18']) {
    const start=window.PixelAvenue.walkStart(T,world,geo,key);
    for(const name of names) verifyWalk(start,world.labels.find(label=>label.name===name));
  }
});

test('光华大道和图书馆周边行人绕树行走，转弯不瞬间掉头，街景落点留出空间',()=>{
  const {walkStart,point,pedestrians}=window.PixelAvenue;
  const walk=pedestrians(T,world);
  const eyes=['plaza','nantang'].map(key=>geo.to3D(walkStart(T,world,geo,key)));
  const observed=new Set();
  for(const focus of [point(T,world,0,0,165),...eyes]) {
    const last=new Map();
    // The 139 m forecourt path takes just under 240 s at the slowest pace.
    for(let step=0;step<=1920;step++) {
      const actors=[];
      walk(actors,focus,step/8,576);
      for(const t of actors) {
        const q=geo.toMap(t.x,t.z),old=last.get(t.id);
        assert.ok(!geo.blocked(t.x,t.z,0) && !collisionAt(q.x,q.y),t.id+' at '+step);
        if(old) {
          assert.ok(Math.cos(t.yaw-old.yaw)>.76,t.id+' turn at '+step);
          assert.ok(Math.hypot(t.x-old.x,t.z-old.z)<.25,t.id+' step at '+step);
        }
        for(const eye of eyes) assert.ok(Math.hypot(t.x-eye.x,t.z-eye.z)>.74,t.id+' at spawn');
        last.set(t.id,t);
        observed.add(t.id);
      }
    }
  }
  assert.ok(observed.size>=32);
});

test('图书馆弧形台阶的踏面与脚下高度一致，玻璃、圆柱、车列不能穿过',()=>{
  const {point,lobby,foyer}=window.PixelAvenue;
  const p=(x,n)=>point(T,world,x,0,n);
  const shell=foyer(T,new T.Group(),{day:{value:0}});
  shell.updateMatrixWorld(true);
  const steps=shell.children.filter(o=>o.name==='花岗岩踏步');
  assert.equal(steps.length,3);
  assert.equal(shell.getObjectByName('门厅 · glass').count,lobby.panes);
  const ray=new T.Raycaster();
  for(const x of [-43,-39.5,-35,-31.5,-26.75,-20,-15,-11,-8.5]) {
    const n=lobby.front(x);
    const start=p(x,n-3);
    assert.equal(geo.height(start.x,start.z),0);
    for(const [offset,i] of [[2.44,1],[2.05,2],[1.41,3]]) {
      const foot=p(x,n-offset);
      ray.set(new T.Vector3(x,1.2,offset-n),new T.Vector3(0,-1,0));
      const hit=ray.intersectObjects(steps)[0];
      assert.ok(hit && Math.abs(hit.point.y-i*lobby.rise)<.002);
      assert.ok(Math.abs(geo.height(foot.x,foot.z)-hit.point.y)<.002);
    }
    const face=p(x,n);
    assert.ok(geo.blocked(face.x,face.z,lobby.rise*3+.57));
    assert.ok(geo.cameraDistance(start.setY(1.62),face.sub(start).setY(0).normalize(),5)<3.1);
  }
  for(const x of lobby.columns) {
    const post=p(x,lobby.front(x)-lobby.setback);
    assert.ok(geo.blocked(post.x,post.z,1));
    assert.ok(!geo.blocked(post.x,post.z,7.9));
  }
  // The inside line of the colonnade remains open, including the bends.
  for(let x=lobby.left+.4;x<lobby.right-.4;x+=.045) {
    const q=p(x,lobby.front(x)-.615);
    assert.ok(!geo.blocked(q.x,q.z,lobby.rise*3),'column at '+x);
  }
  const x=-26.75,n=lobby.front(x);
  for(let d=3.6;d>.56;d-=.04) {
    const q=p(x,n-d);
    assert.ok(!geo.blocked(q.x,q.z,geo.height(q.x,q.z)),d);
  }
  assert.ok(courts.libraryBikes.length>=4);
  for(const b of courts.libraryBikes) {
    const q=p(b.x,b.n);
    assert.ok(geo.blocked(q.x,q.z,0));
  }
});

test('图书馆往南堂沿线冬树保留原树根，庭院灯树池与绿篱避开过街口',()=>{
  const {point,eastWalk}=window.PixelAvenue;
  const trees=trunksInModel.concat(courts.plants);
  const lean=trees.filter(t=>t.leanX!==undefined);
  assert.ok(lean.length>32);
  assert.ok(lean.every(t=>Math.hypot(t.leanX,t.leanZ)<.071));
  assert.equal(courts.forecourtBeds.filter(b=>b.x<0 && b.lamp).length,4);
  const shrubs=courts.plants.filter(t=>t.rust);
  assert.ok(shrubs.length>90);
  for(const x of [81.93,114.22]) {
    const q=point(T,world,x,0,eastWalk.centre(x)+2.36);
    assert.ok(shrubs.every(t=>Math.hypot(t.x-q.x,t.z-q.z)>1.8));
  }
});

test('生活区、南门及教学区共用冬季树形，漫游入口与自行车停放区错开',()=>{
  const all=trunksInModel.concat(courts.plants);
  for(const key of ['huicui','dorm','avenue','gate','nantang','plaza','library']) {
    const start=window.PixelAvenue.walkStart(T,world,geo,key);
    assert.ok(start && !collisionAt(start.x,start.y),key);
    const a=geo.to3D(start);
    assert.equal(geo.blocked(a.x,a.z,a.y),false);
    const near=all.filter(t=>t.length>1 && Math.hypot(t.x-a.x,t.z-a.z)<66);
    assert.ok(near.some(t=>t.winterBare && Math.abs(t.leanX)>0),key);
  }
  assert.ok(all.filter(t=>t.winterBare).length>1000);
  assert.ok(all.filter(t=>t.kind==='hedge' && Number.isFinite(t.bankAngle)).length>1000);
  assert.ok(courts.courtBikes.length>=20);
  for(const b of courts.courtBikes) {
    const pos=window.PixelAvenue.point(T,world,b.x,0,b.n);
    assert.ok(geo.blocked(pos.x,pos.z,0));
    assert.ok(!all.some(t=>t.length>1 && Math.hypot(t.x-pos.x,t.z-pos.z)<1.8));
  }
  // The cross path between 8 and 9 remains walkable through the courtyard.
  for(let x=-231;x<=-164;x+=.2) {
    const q=window.PixelAvenue.point(T,world,x,0,383.4);
    assert.ok(!geo.blocked(q.x,q.z,0),x);
  }
});

test('路缘跟随道路，两侧避开人行横道，镜头移远后释放近处分段实例',()=>{
  const {streetEdges,kerbStones}=window.PixelPaving3D;
  const roads=[{street:true,ring:[[45,305],[145,305]],radius:3.6},
    {ring:[[95,292],[95,319]],radius:1.5}];
  const edges=streetEdges(roads);
  assert.equal(edges.length,4);
  for(const {a,b} of edges) {
    assert.ok(Math.abs(Math.abs(a[1]-305)-3.69)<.001);
    assert.ok(b[0]<92.4 || a[0]>97.6);
  }
  const mesh=kerbStones(T,new T.Scene(),world,courts,{},{});
  const focus=mesh.userData.focus,permanent=mesh.count;
  let busiest=0;
  for(const [x,n] of [[-225,402],[263,435],[-210,691],[110,148]]) {
    const eye=window.PixelAvenue.point(T,world,x,1.6,n);
    focus(eye,'high',false);
    const high=mesh.count;
    assert.ok(high<=mesh.instanceMatrix.count);
    busiest=Math.max(busiest,high);
    focus(eye,'low',false);
    assert.ok(mesh.count<=high);
    focus(eye,'low',true);
    assert.equal(mesh.count,permanent);
  }
  assert.ok(busiest>permanent+200 && busiest<permanent+5000);
});

test('宿舍院树冠与停车带错开，8、9 号楼两侧车列均留出步行空间',()=>{
  const p=(x,n)=>window.PixelAvenue.point(T,world,x,0,n);
  const yard=courts.plants.filter(t=>t.yard);
  assert.ok(yard.length>5 && yard.every(t=>t.winterBare && t.row && t.length>2.8));
  const bikes=courts.courtBikes.filter(b=>b.x> -222 && b.x< -164 && b.n>379 && b.n<395);
  for(const side of [-1,1]) {
    const strip=bikes.filter(b=>(b.n-386)*side>0);
    assert.ok(strip.length>12);
    for(const bike of strip) {
      const q=p(bike.x,bike.n);
      assert.ok(yard.every(t=>Math.hypot(t.x-q.x,t.z-q.z)>2.54));
      assert.ok(geo.blocked(q.x,q.z,0));
    }
  }
  for(const n of [382.5,385,387.4]) for(let x=-221;x< -164;x+=.2) {
    const q=p(x,n);
    assert.ok(!geo.blocked(q.x,q.z,0));
  }
});

test('主楼步道东侧树组冬季常绿，树干有碰撞，两处横穿口保持畅通',()=>{
  const pines=courts.plants.filter(t=>t.conifer);
  assert.ok(pines.length>=6);
  for(const t of pines) {
    assert.ok(!t.winterBare && geo.blocked(t.x,t.z,0));
  }
  for(const n of [424.815,445.065]) for(let x=15;x<35;x+=.15) {
    const q=window.PixelAvenue.point(T,world,x,0,n);
    assert.ok(!geo.blocked(q.x,q.z,0));
    assert.ok(pines.every(t=>Math.hypot(t.x-q.x,t.z-q.z)>3.5));
  }
});

test('拼石种植床地面与草根衔接，木座随距离简化，冬夏切换保留同一处几何',()=>{
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(),plan=courts.eastWalk;
  const frame=window.PixelPaving3D.seatWall(T,scene,world,plan,{});
  const update=window.PixelPaving3D.avenueDetail(T,scene,world,{}, {},courts);
  const grass=scene.getObjectByName('南堂方向 · 座后草丛');
  const [,,soil,screws]=frame.children,b=plan.terrace;
  const m=new T.Matrix4(),p=new T.Vector3();
  const root=window.PixelAvenue.point(T,world,b.x,0,b.n);
  assert.ok(geo.blocked(root.x,root.z,0));
  assert.ok(Math.abs(soil.position.y+soil.geometry.parameters.height/2-b.height)<1e-5);
  frame.updateMatrixWorld();
  for(let i=0;i<grass.count;i++) {
    grass.getMatrixAt(i,m);
    frame.worldToLocal(p.setFromMatrixPosition(m));
    assert.ok(Math.abs(p.x-b.x)<b.halfWidth && Math.abs(p.z+b.n)<b.halfLength);
    assert.ok(p.y<=b.height && p.y>b.height-.029);
  }
  const colors=[];
  for(const season of ['winter','summer']) {
    camera.position.copy(root).y=1.61;
    frame.userData.focus(camera.position,'high',false,season);
    update(camera,'high',false,.016,'clear',season);
    assert.ok(frame.visible && screws.visible && grass.visible);
    colors.push([soil,grass].map(x=>x.material.color.getHex()));
  }
  for(let i=0;i<2;i++) assert.notEqual(colors[0][i],colors[1][i]);
  frame.userData.focus(root,'low',false,'summer');
  assert.ok(frame.visible && !screws.visible);
  frame.userData.focus(root.clone().addScalar(205),'high',false,'summer');
  assert.ok(!frame.visible);
});

test('宿舍区收集站、消防栓挡住人物、车轮和镜头，站前步道双向通行',()=>{
  const scene=new T.Scene(),sites=courts.furniture;
  const p=(x,n)=>window.PixelAvenue.point(T,world,x,0,n);
  const frames=window.PixelPaving3D.streetFurniture(T,scene,world,sites);
  assert.deepEqual(sites.map(b=>b.kind),['station','hydrant']);
  const station=sites[0];
  const origin=p(0,0),c=Math.cos(world.northAngle),s=Math.sin(world.northAngle);
  for(const {xz} of courts.grass.values()) for(let i=0;i<xz.length;i+=2) {
    const u=xz[i]-origin.x,v=xz[i+1]-origin.z;
    const x=u*c-v*s,n=-u*s-v*c;
    assert.ok(Math.abs(x-station.x)>station.halfWidth || n<station.n-1.53 || n>station.n+station.halfLength);
  }
  for(const plant of courts.plants) if(plant.foundation)
    assert.ok(p(station.x,station.n).distanceTo(new T.Vector3(plant.x,0,plant.z))>station.halfWidth+.7);
  for(const [i,b] of sites.entries()) {
    const f=frames[i],centre=p(b.x,b.n);
    assert.ok(centre.distanceTo(f.position)<1e-5);
    assert.ok(geo.blocked(centre.x,centre.z,0) && geo.blocked(centre.x,centre.z,.57));
    const outside=p(b.x,b.n-b.halfLength-.72);
    assert.ok(!geo.blocked(outside.x,outside.z,0));
    assert.ok(!geo.wheelClear(geo.toMap(outside.x,outside.z),p(b.x,b.n-b.halfLength-.61)));
    outside.y=centre.y=b.height*.63;
    assert.ok(geo.cameraDistance(outside,centre.clone().sub(outside).normalize(),3)<1);
    f.userData.focus(outside,'high',false);
    assert.ok(f.visible && f.children[0].visible);
    f.userData.focus(outside,'high',true);
    assert.ok(!f.children[0].visible);
    f.userData.focus(outside.clone().addScalar(120),'high',false);
    assert.ok(!f.visible);
  }
  for(const [lo,hi,n] of [[-225.5,-190.1,353.6],[-221.9,-212.1,355.58],[-223.9,-216.1,334.9]]) {
    for(let x=lo;x<hi;x+=.12) {
      const q=p(x,n),loc=geo.toMap(q.x,q.z);
      assert.ok(!collisionAt(loc.x,loc.y) && !geo.blocked(q.x,q.z,0));
      for(const side of [-1,1]) assert.ok(geo.wheelClear(loc,p(x+side*.1,n)));
    }
  }
});

test('主楼东侧低分枝树和草根在四块种植区内，地面通道不被占用',()=>{
  const origin=window.PixelAvenue.point(T,world,0,0,0);
  const c=Math.cos(world.northAngle),s=Math.sin(world.northAngle);
  const within=(x,z,margin)=>{
    const u=x-origin.x,v=z-origin.z;
    const east=u*c-v*s,north=-u*s-v*c;
    return courts.sideGardens.find(({ring})=>{
      const [[west,lo],[right],[,hi]]=ring;
      return east>west+margin && east<right-margin && north>lo+margin && north<hi-margin;
    });
  };
  const trees=courts.plants.filter(t=>t.ornamental);
  assert.ok(trees.length>5);
  for(const t of trees) assert.ok(t.winterBare && within(t.x,t.z,1) && geo.blocked(t.x,t.z,0));
  const scene=new T.Scene(),camera=new T.PerspectiveCamera();
  const update=window.PixelPaving3D.avenueDetail(T,scene,world,{}, {},courts);
  const tiles=scene.children.filter(g=>g.name==='主楼东侧 · 林下草丛');
  const m=new T.Matrix4(),beds=new Set();
  for(const tile of tiles) for(let i=0;i<tile.count;i++) {
    tile.getMatrixAt(i,m);
    const bed=within(m.elements[12],m.elements[14],.13);
    assert.ok(bed && Math.abs(m.elements[13])<.01);
    beds.add(bed);
  }
  assert.equal(beds.size,4);
  camera.position.copy(window.PixelAvenue.point(T,world,18,1.61,427));
  update(camera,'high',false,.016,'clear','winter');
  assert.ok(tiles.some(g=>g.visible) && tiles.some(g=>!g.visible));
  update(camera,'low',false,.016,'clear','winter');
  assert.ok(tiles.every(g=>!g.visible));
});

test('南堂步道旁低楼四面防穿，挑檐挡镜头，横穿花园的道路仍可骑行',()=>{
  const {eastWalk,point}=window.PixelAvenue;
  const p=(x,n)=>point(T,world,x,0,n),b=eastWalk.annex;
  const dest=window.PixelAvenue.walkStart(T,world,geo,'grove');
  const origin=geo.to3D(dest,0);
  assert.ok(origin.distanceTo(p(86.55,573.36))<.01);
  for(const t of trunksInModel.concat(courts.plants)) {
    if(t.length<1) continue;
    const local=new T.Vector3(t.x,0,t.z).sub(p(b.x,b.n)).applyAxisAngle(new T.Vector3(0,1,0),-world.northAngle);
    assert.ok(Math.abs(local.x)>b.halfWidth+b.eave.x || Math.abs(local.z)>b.halfLength+b.eave.n);
  }
  const core=window.PixelPaving3D.seatWall(T,new T.Scene(),world,eastWalk,{}).children[0];
  const m=new T.Matrix4();
  let slats=0;
  for(let i=0;i<core.count;i++) {
    core.getMatrixAt(i,m);
    if(Math.abs(m.elements[1])>.001) slats++;
  }
  assert.equal(slats,21);
  for(const [dx,dn] of [[1,0],[-1,0],[0,1],[0,-1]]) {
    const at=gap=>p(b.x+dx*(b.halfWidth+gap),b.n+dn*(b.halfLength+gap));
    const edge=at(1.04),inside=at(-.01);
    assert.ok(!geo.blocked(edge.x,edge.z,0));
    for(const y of [0,.57]) assert.ok(geo.blocked(inside.x,inside.z,y));
    assert.ok(!geo.wheelClear(geo.toMap(edge.x,edge.z),at(.57)));
    const dir=inside.clone().sub(edge).normalize();
    edge.y=1.55;
    const distance=geo.cameraDistance(edge,dir,3);
    assert.ok(distance<1.04);
    edge.y=3.02;
    assert.ok(geo.cameraDistance(edge,dir,3)<distance-.35);
  }
  for(let n=561;n<=574;n+=.2) {
    const q=p(114.2,n);
    assert.ok(!geo.blocked(q.x,q.z,0),'crossing '+n);
    assert.ok(geo.wheelClear(geo.toMap(q.x,q.z),p(114.2,n+.1)),'wheel '+n);
  }
});

test('9 号公寓回收站到楼前一路可骑行，门前步道和花园灯柱不占用同一位置',()=>{
  const p=(x,n)=>window.PixelAvenue.point(T,world,x,0,n);
  const start=window.PixelAvenue.walkStart(T,world,geo,'balcony');
  assert.ok(geo.to3D(start).distanceTo(p(-226.3,353.1))<.1);
  const trees=courts.plants.filter(t=>t.orchard);
  assert.equal(trees.length,4);
  for(const t of trees) {
    assert.ok(t.winterBare && t.length>2 && t.length<2.6);
    assert.ok(geo.blocked(t.x,t.z,0) && geo.blocked(t.x,t.z,.57));
    assert.ok(p(-207.7,356.95).distanceTo(new T.Vector3(t.x,0,t.z))>4.5);
  }
  for(const [x,n,r,h] of window.PixelFrontages.junctionPosts.filter(a=>a[2]===.072)) {
    const t=p(x,n);
    assert.ok(geo.blocked(t.x,t.z,0) && geo.blocked(t.x,t.z,.57));
    const from=p(x,n-.84);
    assert.ok(!geo.blocked(from.x,from.z,0));
    assert.ok(!geo.wheelClear(geo.toMap(from.x,from.z),p(x,n-.58)));
    from.y=t.y=h/2;
    assert.ok(geo.cameraDistance(from,t.clone().sub(from).normalize(),2)<.85-r);
  }
  const open=(x,n,dx,dn)=>{
    const q=p(x,n),m=geo.toMap(q.x,q.z);
    assert.ok(!collisionAt(m.x,m.y) && !geo.blocked(q.x,q.z,0) && !geo.blocked(q.x,q.z,.57),x+','+n);
    for(const i of [-1,1]) assert.ok(geo.wheelClear(m,p(x+dx*i,n+dn*i)),x+','+n);
  };
  for(let x=-224.8;x< -186.2;x+=.17) for(const d of [-.9,0,1.06])
    open(x,352.81+(x+231.4)*.0433+d,.11,.0048);
  // The actual doorway is east of the north-south path.
  for(let n=352.97;n<356.94;n+=.12) for(const x of [-208.41,-207.7,-206.99,-202.73,-201.52,-200.31])
    open(x,n,0,.11);
  for(let x=-207.7;x< -201.52;x+=.17)
    open(x,354.12+(x+207.7)*.439,.12,.053);
  for(const t of courts.plants) if(t.foundation || t.orchard)
    assert.ok(p(-201.52,357.04).distanceTo(new T.Vector3(t.x,0,t.z))>3.75);
});

test('9 号楼与 18 号楼的分片雨棚、外机和花园灯共用街景批次，灯罩在碰撞柱上方',()=>{
  const scene=new T.Scene(),old=global.document;
  const gradient=()=>({addColorStop(){}});
  const ctx={createLinearGradient:gradient,createRadialGradient:gradient};
  for(const method of ['arc','beginPath','closePath','ellipse','fill','fillRect','fillText',
    'lineTo','moveTo','restore','rotate','save','stroke','translate']) ctx[method]=()=>{};
  try {
    global.document={createElement:()=>({getContext:()=>ctx})};
    window.PixelFrontages.build(T,scene,world,new T.Group(),{},{},arcade.entranceGlass);
  } finally {
    if(old===undefined) delete global.document;
    else global.document=old;
  }
  const detail=scene.getObjectByName('荟萃路口 · 餐厅廊架与公寓阳台');
  const rack=scene.getObjectByName('后勤服务大厅 · 阳台织物');
  assert.ok(rack.castShadow && rack.receiveShadow && !rack.material.map);
  const cloth=rack.geometry.attributes.position;
  assert.ok(cloth.count>300 && rack.geometry.boundingSphere.radius<5);
  for(let i=0;i<cloth.count;i++) assert.ok(cloth.getY(i)>4.65 && cloth.getY(i)<5.84);
  const kinds=detail.geometry.getAttribute('finish');
  const lamps=[],hoods=[],fans=[],panes=[];
  for(let i=0;i<detail.count;i++) {
    const m=new T.Matrix4();
    detail.getMatrixAt(i,m);
    assert.ok(m.elements.every(Number.isFinite));
    const p=new T.Vector3().setFromMatrixPosition(m);
    if(kinds.getX(i)===-3) lamps.push(p);
    if(kinds.getX(i)===-2) hoods.push(p);
    if(kinds.getX(i)===-1) fans.push(p);
    if(Math.abs(kinds.getX(i)-3.72)<.001) panes.push(p);
  }
  assert.equal(hoods.filter(p=>p.z< -350 && p.y>18 && p.y<19).length,5);
  assert.equal(hoods.filter(p=>p.z> -310 && p.y>24).length,4);
  assert.ok(fans.some(p=>p.y<.6) && fans.some(p=>p.y>4));
  assert.equal(panes.length,arcade.entranceGlass.length);
  assert.equal(panes.filter(p=>Math.abs(p.x+201.52)<2 && Math.abs(p.z+357.8)<.22).length,5);
  assert.equal(lamps.length,2);
  for(const p of lamps) assert.ok(window.PixelFrontages.junctionPosts.some(([x,n,r,h])=>
    r<.1 && Math.abs(x-p.x)<.01 && Math.abs(n+p.z-.306)<.01 && Math.abs(h-p.y)<.17));
});

test('公寓的晾晒织物按片区合并，折面有法线且可按镜头距离移出渲染',()=>{
  const blocks=residenceScene.children.filter(m=>m.name==='公寓阳台 · 晾晒织物');
  assert.ok(blocks.length>0 && blocks.length<40);
  assert.equal(new Set(blocks.map(m=>m.material)).size,1);
  for(const mesh of blocks) {
    const g=mesh.geometry,{position,normal,color}=g.attributes;
    assert.ok(g.index.count>90 && g.boundingSphere.radius>0);
    assert.equal(position.count,color.count);
    for(const i of g.index.array) assert.ok(i>=0 && i<position.count);
    for(let j=0;j<normal.count;j++)
      assert.ok(new T.Vector3().fromBufferAttribute(normal,j).length()>.998);
  }
  arcade.updateTrim({position:new T.Vector3(0,1600,0)},'low');
  assert.ok(blocks.every(m=>!m.visible));
  arcade.updateTrim({position:blocks[0].geometry.boundingSphere.center},'high');
  assert.ok(blocks[0].visible);
});

test('三条公寓路的弧臂灯光源对齐面板，灯柱挡住人和镜头，步道仍可走',()=>{
  const {walkLamps,paths,point}=window.PixelAvenue,scene=new T.Scene(),sources=[];
  const setNight=paths(T,world,scene,sources);
  setNight(1);
  scene.updateMatrixWorld(true);
  assert.equal(walkLamps.length,30);
  assert.equal(sources.length,walkLamps.length);
  const rods=scene.getObjectByName('公寓步道 · 圆杆与弧形撑臂');
  rods.computeBoundingSphere();
  assert.ok(Number.isFinite(rods.boundingSphere.radius) && rods.boundingSphere.radius>100);
  const panel=scene.children[0].children.find(m=>m.material.emissive.r>1);
  const matrix=new T.Matrix4();
  for(const [i,{foot,head}] of walkLamps.entries()) {
    const p=point(T,world,foot[0],0,foot[1]),q=point(T,world,head[0],0,head[1]);
    assert.ok(geo.blocked(p.x,p.z,0) && geo.blocked(p.x,p.z,.57));
    assert.ok(!geo.blocked(q.x,q.z,0) && !geo.blocked(q.x,q.z,.57),String(head));
    // Approach from the light pool. The front tyre reaches the post
    // while the rider is still safely outside the pedestrian radius.
    const rider=p.clone().lerp(q,.96/1.31),next=p.clone().lerp(q,.8/1.31);
    assert.ok(!geo.blocked(next.x,next.z,0) && !geo.wheelClear(geo.toMap(rider.x,rider.z),next));
    p.y=q.y=1.62;
    assert.ok(geo.cameraDistance(q,p.clone().sub(q).normalize(),2)<1.31);
    rods.getMatrixAt(i*rods.count/walkLamps.length,matrix);
    const top=new T.Vector3(0,.5,0).applyMatrix4(matrix).applyMatrix4(rods.matrixWorld);
    p.y=4.94;
    assert.ok(top.distanceTo(p)<.001);
    panel.getMatrixAt(i,matrix);
    const glow=new T.Vector3().setFromMatrixPosition(matrix).applyMatrix4(panel.matrixWorld);
    assert.ok(glow.y>sources[i].y && glow.distanceTo(sources[i])<.09);
  }
  setNight(0);
  assert.equal(panel.material.emissive.r,0);
});

test('后勤大厅路边灯杆在低帧率跳跃和斜向落地时保持碰撞，离杆后能重新起跳',()=>{
  const {walkLamps,point}=window.PixelAvenue;
  const {foot:[x,n]}=walkLamps[23];
  const at=(u,v)=>point(T,world,x+u,0,n+v);
  for(const fps of [20,30,60]) for(const steer of [0,1]) {
    const motor=window.PixelMotion.create(),dt=1/fps;
    let u=0,v=-1.27,peak=0,touchdowns=0;
    motor.reset(0);
    for(let i=0;i<fps*1.5;i++) {
      if(i===Math.floor(.2*fps)) assert.ok(motor.requestJump());
      const turning=steer && i>.32*fps;
      const [du,dv]=motor.drive(turning?2:0,turning?0:2,dt);
      const free=p=>!geo.blocked(p.x,p.z,motor.state.offset) && !geo.blocked(p.x,p.z,0);
      if(free(at(u+du*dt,v))) u+=du*dt;
      if(free(at(u,v+dv*dt))) v+=dv*dt;
      const p=at(u,v),floor=geo.height(p.x,p.z,0);
      const pose=motor.advance(dt,Math.hypot(du,dv),false,floor,h=>geo.blocked(p.x,p.z,floor+h));
      if(pose.landed) touchdowns++;
      peak=Math.max(peak,pose.offset);
      assert.ok(free(p) && Math.hypot(u,v)>.4049);
    }
    assert.ok(peak>.55 && peak<.59 && motor.state.offset===0);
    assert.equal(touchdowns,1);
    assert.ok(steer?u>1.3:v<-.404 && v>-.52);
    assert.ok(motor.requestJump());
  }
});
