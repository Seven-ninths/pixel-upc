// Map survey, campus landmarks and the outdoor sports complex. Units are metres.
(() => {
  'use strict';

  // OSM way 935425216, SW, SE, NE, NW in the GLB coordinate system.
  // Refit the four corners before creating either collisions or shadow bounds.
  function alignClock(T,root,world) {
    const tower=root.children.find(group=>group.children.some(part=>part.material?.name.includes('钟面')));
    const wall=tower?.children.find(part=>part.material?.name==='stone')?.geometry.attributes.position;
    if (!wall || wall.count!==16 || tower.userData.surveyed) return;
    const src=[0,1,5,9].map(i=>new T.Vector3().fromBufferAttribute(wall,i));
    const [sw,se,ne,nw]=[[-64.918,157.992],[-59.620,157.562],[-59.386,162.627],[-64.552,162.931]]
      .map(([u,v])=>window.PixelAvenue.point(T,world,u,0,v));
    const x=src[1].clone().sub(src[0]), y=src[3].clone().sub(src[0]);
    const d=new T.Vector3(),a=new T.Vector3(),b=new T.Vector3();
    for (const mesh of tower.children) {
      const g=mesh.geometry,p=g.attributes.position;
      for (let i=0;i<p.count;i++) {
        d.fromBufferAttribute(p,i).sub(src[0]);
        const u=d.dot(x)/x.lengthSq(),v=d.dot(y)/y.lengthSq();
        a.lerpVectors(sw,se,u).lerp(b.lerpVectors(nw,ne,u),v);
        // The university specifies 40.3 m including the crown. Keep
        // the four dials square in projection and lower their datum together.
        const h=p.getY(i);
        p.setXYZ(i,a.x,h>=35 ? h-.72:h*(34.58/35.3),a.z);
      }
      p.needsUpdate=true;
      g.computeVertexNormals();
      g.computeBoundingBox();
      g.computeBoundingSphere();
    }
    tower.userData.surveyed=true;
  }

  function clockFace(T,root) {
    let dial;
    root.traverse(mesh=>{ if (mesh.material?.name.includes('钟面')) dial=mesh; });
    if (!dial) return ()=>{};
    const face=document.createElement('canvas');
    face.width=face.height=384;
    const ctx=face.getContext('2d');
    ctx.translate(192,192);
    const tex=new T.CanvasTexture(face);
    tex.colorSpace=T.SRGBColorSpace;
    // GLTF UVs run from the upper left.
    tex.flipY=false;
    dial.material=new T.MeshLambertMaterial({map:tex,emissiveMap:tex,emissive:0x737373});
    let last=-1;
    return minutes=>{
      const minute=Math.floor(minutes);
      if (last===minute) return;
      last=minute;
      ctx.fillStyle='#708b9b';
      ctx.fillRect(-192,-192,384,384);
      ctx.fillStyle='#122f48';
      ctx.fillRect(-181,-181,362,362);
      function stroke(minute,length,width,base,color) {
        ctx.save();
        ctx.rotate(minute*Math.PI/30);
        ctx.fillStyle=color;
        ctx.fillRect(-width/2,-length,width,length-base);
        ctx.restore();
      }
      ctx.strokeStyle='#abc7ce';
      ctx.lineWidth=4;
      ctx.beginPath(); ctx.arc(0,0,166,0,Math.PI*2); ctx.stroke();
      for(let i=0;i<60;i++) stroke(i,157,i%5?2:10,i%5?150:124,'#e4f2ef');
      stroke(minute/12,93,15,-19,'#fff3d2');
      stroke(minute,132,9,-21,'#fffff7');
      ctx.fillStyle='#eec17f';
      ctx.beginPath(); ctx.arc(0,0,11,0,Math.PI*2); ctx.fill();
      tex.needsUpdate=true;
    };
  }

  function ring(T,coords) {
    const points=[];
    for(let i=0;i<coords.length;i+=2) points.push(new T.Vector2(coords[i],-coords[i+1]));
    return points;
  }

  // Mapped outer boundaries only. Don't infer a row of buildings from a
  // residential parcel when no individual ways were surveyed.
  function district(T,scene,sky) {
    const data=window.PixelDistrict;
    const surface={wood:0x748951,forest:0x728553,grass:0x8aa864,commercial:0xb2aea3,
      retail:0xb7b4ac,residential:0x98a38a,construction:0xb5a58b};
    const layers=new Map();
    function layer(points) {
      const tile=Math.floor(points[0].x/350)+','+Math.floor(points[0].y/350);
      if (!layers.has(tile)) layers.set(tile,{pos:[],uv:[],color:[]});
      return layers.get(tile);
    }
    const shade=new T.Color();
    function vertex(batch,p,h,u,v,color) {
      batch.pos.push(p.x,h,-p.y);
      batch.uv.push(u,v);
      shade.setHex(color).toArray(batch.color,batch.color.length);
    }
    function slab(points,height,tint) {
      const batch=layer(points);
      for(const triangle of T.ShapeUtils.triangulateShape(points,[])) {
        for(const i of triangle) vertex(batch,points[i],height,0,-1,tint);
      }
    }
    for(const [,type,coords] of data.land) slab(ring(T,coords),-.096,surface[type]);
    // Below the detailed campus pavement, above the outer parcel colours.
    // Do not connect over these visual-only roads in the navigation graph.
    for(const [,width,coords] of data.roads) {
      const pts=ring(T,coords);
      for(let i=1;i<pts.length;i++) {
        const a=pts[i-1],b=pts[i];
        if(a.distanceToSquared(b)<.01) continue;
        const d=b.clone().sub(a).normalize();
        const r=new T.Vector2(-d.y,d.x).multiplyScalar(width/2);
        slab([a.clone().add(r),a.clone().sub(r),b.clone().sub(r),b.clone().add(r)],-.046,
          width<6 ? 0x888c89 : 0x687077);
      }
    }
    for(const [id,levels,type,coords] of data.buildings) {
      const points=ring(T,coords);
      if (T.ShapeUtils.isClockWise(points)) points.reverse();
      const size=Math.abs(T.ShapeUtils.area(points));
      const floors=levels || (type==='apartments'?6:type==='commercial'?5:size>850?3:2);
      const height=floors*(type==='apartments'?3.05:3.7);
      const paint=[0xd6c8b9,0xe0d9c9,0xc9c1b7,0xd3b5a1,0xded8cf][id%5];
      slab(points,height+0.35,id%3===0?0x8c8c89:0xa5a6a2);
      const batch=layer(points);
      for(let i=0;i<points.length;i++) {
        const a=points[i],b=points[(i+1)%points.length];
        const bays=Math.max(1,Math.round(a.distanceTo(b)/3.15));
        const h=height+.35;
        vertex(batch,a,-.2,0,0,paint); vertex(batch,b,-.2,bays,0,paint); vertex(batch,b,h,bays,floors,paint);
        vertex(batch,a,-.2,0,0,paint); vertex(batch,b,h,bays,floors,paint); vertex(batch,a,h,0,floors,paint);
      }
    }
    const material=new T.MeshLambertMaterial({vertexColors:true});
    material.onBeforeCompile=shader=>{
      shader.uniforms.day=sky.day;
      shader.vertexShader='varying vec2 units;\n'+shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\nunits=uv;');
      shader.fragmentShader='varying vec2 units; uniform float day;\n'+shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',`
          #include <emissivemap_fragment>
          vec2 w=max(fwidth(units)*.55,vec2(.015));
          vec2 pane=1.-smoothstep(vec2(.32,.30)-w,vec2(.32,.30)+w,abs(fract(units)-.5));
          float mask=pane.x*pane.y*step(0.,units.y);
          float room=fract(sin(dot(floor(units),vec2(39.71,4.17)))*4389.);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.07,.128,.18)*(.62+room*.5),mask);
          diffuseColor.rgb*=mix(.64,1.,smoothstep(-.1,1.25,units.y)+1.-step(0.,units.y));
          totalEmissiveRadiance+=vec3(.95,.58,.23)*mask*step(.68,room)*(1.-day);
        `);
    };
    for(const {pos,uv,color} of layers.values()) {
      const g=new T.BufferGeometry();
      for(const [name,values,size] of [['position',pos,3],['uv',uv,2],['color',color,3]])
        g.setAttribute(name,new T.Float32BufferAttribute(values,size));
      g.computeVertexNormals();
      const mesh=new T.Mesh(g,material);
      mesh.name='校外街区 · 地图建筑与地块';
      mesh.receiveShadow=true;
      scene.add(mesh);
    }
  }

  // The dormitory wall starts at 25 cm, but some stone skirts continue
  // up to 48 cm in the exact same plane. Stop only the matching quads at
  // that joint. Wings without a matching wall retain their original skirt.
  function alignSkirting(node) {
    const g=node.geometry,p=g.attributes.position;
    if(p.count%4) return;
    const wall=node.parent.children.find(m=>m.material?.name==='学生公寓实景 · base' ||
      m.material?.name==='实景立面 · grad')?.geometry.attributes.position;
    if(!wall) return;
    let changed=false;
    for(let i=0;i<p.count;i+=4) {
      const same=(a,b)=>p.getX(i+a)===wall.getX(b) && p.getZ(i+a)===wall.getZ(b);
      for(let j=0;j+3<wall.count;j+=4) {
        const joint=wall.getY(j);
        if(joint!==wall.getY(j+1) || joint<=p.getY(i) || joint>=p.getY(i+2) ||
            !same(0,j) || !same(1,j+1) || !same(2,j+1) || !same(3,j)) continue;
        p.setY(i+2,joint);p.setY(i+3,joint);
        changed=true;
        break;
      }
    }
    if(changed) {
      p.needsUpdate=true;
      g.computeBoundingBox();
      g.computeBoundingSphere();
    }
  }

  // The vertex order is shared by the exported stone blocks and the
  // walkable Yifu treads. Use the bottom quad to measure each local frame.
  function prepareStone(T,root) {
    let footprint;
    const trunks=[];
    root.traverse(node=>{
      if(!node.isMesh) return;
      const name=node.material.name;
      if(name==='stone') alignSkirting(node);
      if(name.includes('树干')) trunks.push(node);
      const lab=name==='逸夫楼混凝土阶梯';
      const granite=name==='创造太阳 · 广场花岗岩阶';
      const slab=name==='创造太阳 · 灰色台座石板';
      if(!lab && !granite && !slab && name!=='创造太阳 · 深色基脚') return;
      const g=node.geometry, pos=g.attributes.position;
      const count=lab ? 8 : slab ? 20 : 24;
      if(pos.count%count) return;
      const metric=new Float32Array(4*pos.count),level=new Float32Array(2*pos.count);
      for(let k=0;k<pos.count;k+=count) {
        const vertex=i=>new T.Vector3().fromBufferAttribute(pos,k+i);
        const origin=vertex(0),u=vertex(1).sub(origin),v=vertex(3).sub(origin);
        const w=u.length()/2,d=v.length()/2,center=origin.clone().lerp(vertex(2),.5);
        u.normalize(); v.normalize();
        let top=origin.y;
        for(let i=k;i<k+count;i++) top=Math.max(top,pos.getY(i));
        const bottom=lab ? top-.141 : origin.y;
        for(let i=k;i<k+count;i++) {
          const p=vertex(i-k).sub(center);
          metric.set([p.dot(u),p.dot(v),w,d],4*i);
          level.set([pos.getY(i)-bottom,top-pos.getY(i)],2*i);
        }
        if(granite && k===0) footprint={center,u,v,w,d};
      }
      g.setAttribute('stoneUV',new T.BufferAttribute(metric,4));
      g.setAttribute('stoneLevel',new T.BufferAttribute(level,2));
    });
    if(!footprint) return 0;

    // The exported grove overlaps the first granite tread. Remove enclosed
    // trunks before canopy, shade and collision indices read the same buffer.
    const {center,u,v,w,d}=footprint;
    let removed=0;
    for(const mesh of trunks) {
      const g=mesh.geometry,pos=g.attributes.position;
      if(!g.index || pos.count%20) continue;
      const keep=[],remap=new Int32Array(pos.count).fill(-1);
      const offset=new T.Vector3(),corner=new T.Vector3();
      for(let k=0;k<pos.count;k+=20) {
        offset.set(0,0,0);
        for(let j=0;j<20;j+=4) offset.add(corner.fromBufferAttribute(pos,k+j));
        offset.multiplyScalar(.2).sub(center);
        if(Math.abs(offset.y)<.5 && Math.abs(offset.dot(u))<w && Math.abs(offset.dot(v))<d) {
          removed++;
          continue;
        }
        for(let j=k;j<k+20;j++) {remap[j]=keep.length; keep.push(j);}
      }
      if(keep.length===pos.count) continue;
      const indices=[];
      for(let i=0;i<g.index.count;i+=3) {
        const a=remap[g.index.getX(i)],b=remap[g.index.getX(i+1)],c=remap[g.index.getX(i+2)];
        if(a>=0 && b>=0 && c>=0) indices.push(a,b,c);
      }
      for(const [key,attr] of Object.entries(g.attributes)) {
        const dst=new T.BufferAttribute(new attr.array.constructor(keep.length*attr.itemSize),attr.itemSize,attr.normalized);
        keep.forEach((source,i)=>dst.copyAt(i,attr,source));
        g.setAttribute(key,dst);
      }
      g.setIndex(indices);
      g.computeBoundingBox();
      g.computeBoundingSphere();
    }
    return removed;
  }

  function planting(T,world) {
    const trees=[];
    let seed=321;
    const rand=()=>(seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296;
    // Roadside rows along Changjiang West Road, with gaps at the gates.
    const line=[[-393,966],[-239,944],[-189,935],[-14,919],[183,897],[289,886],[380,876]];
    for(let i=1;i<line.length;i++) {
      const [a,b]=line[i-1],[c,d]=line[i];
      for(const offset of [-22,-14,26,39]) for(let u=a+3;u<c;u+=6+rand()*3) {
        if (Math.abs(u+200)<14 || Math.abs(u-279)<18 || Math.abs(u+10)<11) continue;
        const v=b+(d-b)*(u-a)/(c-a)+offset+rand()*3;
        const {x,z}=window.PixelAvenue.point(T,world,u,0,v);
        trees.push({x,z,base:0,length:3.1+rand()*2.45,kind:'alley'});
      }
    }
    // The two tree belts flank the athletics stand and the training courts.
    for(const [u,lo,hi] of [[-27,716,777],[-28,810,880],[-169,743,855],[-211,786,858]]) {
      for(let n=lo;n<hi;n+=5+rand()*1.8) {
        const {x,z}=window.PixelAvenue.point(T,world,u+rand()-.5,0,n);
        trees.push({x,z,base:0,length:3.1+rand()*1.25,kind:'alley'});
      }
    }
    for(const side of [-1,1]) {
      for(let j=0;j<18;j++) for(let row=0;row<3;row++) {
        // The plinth is offset east of the road median. Keep the entire
        // crown inside the curb, a clear central stair and an open landing.
        const a=.46+j*.036;
        const {x,z}=window.PixelAvenue.point(T,world,1.3+side*(6.54+row*.5)*Math.sin(a),0,189.94-(7.0+row*.47)*Math.cos(a));
        trees.push({x,z,base:0,length:.44+rand()*.1,kind:'hedge'});
      }
    }
    // Sample only inside mapped woodlands. Keep the distant canopy sparse.
    for(const [,type,coords] of window.PixelDistrict.land) {
      if(type!=='wood' && type!=='forest') continue;
      const pts=ring(T,coords);
      const box=new T.Box2().setFromPoints(pts);
      for(let x=box.min.x;x<box.max.x;x+=16) for(let y=box.min.y;y<box.max.y;y+=16) {
        const u=x+rand()*12,v=y+rand()*12;
        let inside=false;
        for(let i=0,j=pts.length-1;i<pts.length;j=i++) {
          const a=pts[i],b=pts[j];
          if((a.y>v)!==(b.y>v) && u<(b.x-a.x)*(v-a.y)/(b.y-a.y)+a.x) inside=!inside;
        }
        if(inside) trees.push({x:u,z:-v,base:0,length:4+rand()*3,kind:'alley'});
      }
    }
    // Roadside planting beside the south entrance. Keep the fan-shaped
    // forecourt and the west slip road clear through to Lijiang West Road.
    for(let i=-27;i<=27;i++) {
      const x=i*7.1;
      if(Math.abs(x)<47 || Math.abs(x+64)<6 || Math.abs(x-78)<6) continue;
      for(const offset of [0,38]) {
        const pos=window.PixelAvenue.point(T,world,x+rand(),0,-52-x*.046-offset);
        trees.push({x:pos.x,z:pos.z,base:0,length:2.8+rand()*1.18,kind:'alley'});
      }
    }
    for(const sign of [-1,1]) {
      for(let i=0;i<7;i++) {
        const pos=window.PixelAvenue.point(T,world,sign*(43+i*3.45),0,-20-i*2.45);
        trees.push({x:pos.x,z:pos.z,base:0,length:3.1+rand()*.92,kind:'alley'});
      }
    }
    return trees;
  }

  // Draw in metres, then mipmap once. All courts of one type share a texture.
  function paint(T,w,h,draw) {
    const canvas=document.createElement('canvas');
    const px=w>100?14:24;
    canvas.width=Math.round(w*px);
    canvas.height=Math.round(h*px);
    const ctx=canvas.getContext('2d');
    ctx.translate(canvas.width/2,canvas.height/2);
    ctx.scale(px,px);
    ctx.strokeStyle='#fff9e9';
    ctx.lineWidth=.12;
    const arc=(x,y,r,a=0,b=Math.PI*2)=>{
      ctx.beginPath(); ctx.arc(x,y,r,a,b); ctx.stroke();
    };
    const line=(x,y,a,b)=>{
      ctx.beginPath(); ctx.moveTo(x,y); ctx.lineTo(a,b); ctx.stroke();
    };
    const rect=(x,y,a,b,color)=>{
      ctx.fillStyle=color; ctx.fillRect(x,y,a,b);
    };
    rect(-w/2,-h/2,w,h,'#b45c4d');
    draw(ctx,rect,line,arc);
    // Fine surface grain, stable across reloads and changes in weather.
    let seed=37;
    const raw=ctx.getImageData(0,0,canvas.width,canvas.height);
    for(let i=0;i<raw.data.length;i+=4) {
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      const v=(seed>>>28)-7;
      for(let n=0;n<3;n++) raw.data[i+n]+=v;
    }
    ctx.putImageData(raw,0,0);
    const texture=new T.CanvasTexture(canvas);
    texture.colorSpace=T.SRGBColorSpace;
    texture.anisotropy=4;
    return new T.MeshLambertMaterial({map:texture,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
  }

  function field(ctx,rect,line,arc,small=false) {
    const x=small?10.3:33.95,y=small?20.85:51.78;
    const depth=small?5:16.5,half=small?6:20.16;
    for(let i=0;i<16;i++) rect(-x-1.8,-y-1.7+i*(y+1.7)/8,x*2+3.6,(y+1.7)/8+.05,
      small?(i%2?'#517a40':'#588343'):(i%2?'#66833c':'#859947'));
    ctx.lineWidth=small ? .105 : .17;
    ctx.strokeRect(-x,-y,2*x,2*y);
    arc(0,0,small?3:9.15);
    line(-x,0,x,0);
    for(let i=0;i<2;i++) {
      ctx.rotate(Math.PI);
      ctx.strokeRect(-half,y-depth,half*2,depth);
      if(!small) {
        ctx.strokeRect(-9.16,y-5.5,18.32,5.5);
        arc(0,y-11,9.15,Math.PI+.646,Math.PI*2-.646);
        arc(x,y,1,Math.PI,Math.PI*1.5);
        arc(-x,y,1,Math.PI*1.5,Math.PI*2);
        arc(0,y-11,.12);
      }
    }
  }

  function track(ctx,rect,line,arc) {
    rect(-55,-95,110,190,'#bdb8a9');
    for(let i=0;i<2;i++) {
      ctx.rotate(Math.PI);
      rect(35,-52,12.6,116,'#b14a38');
      for(let j=0;j<=8;j++) line(36.5+j*1.22,42.2,36.5+j*1.22,64);
      for(let j=0;j<=6;j++) line(36.5,47+j*2,46.26,47+j*2);
    }
    function oval(radius) {
      ctx.beginPath();
      ctx.arc(0,42.2,radius,0,Math.PI);
      ctx.arc(0,-42.2,radius,Math.PI,Math.PI*2);
      ctx.closePath();
    }
    for(const [r,color] of [[47.4,'#ab4534'],[46.26,'#c65340'],[36.5,'#a24939']]) {
      oval(r); ctx.fillStyle=color; ctx.fill();
    }
    ctx.lineWidth=.115;
    for(let i=0;i<=8;i++) { oval(36.5+i*1.22); ctx.stroke(); }
    for(const sign of [-1,1]) for(let j=0;j<8;j++) {
      const a=.018+.17*j,r=36.5+j*1.22;
      line(sign*r*Math.cos(a),sign*(42.2+r*Math.sin(a)),
        sign*(r+1.22)*Math.cos(a),sign*(42.2+(r+1.22)*Math.sin(a)));
    }
    ctx.save();
    oval(36.5); ctx.clip();
    rect(-34,-73,68,146,'#bd533d');
    for(let i=0;i<2;i++) {
      ctx.rotate(Math.PI);
      for (const sign of [-1,1]) {
        ctx.beginPath();
        ctx.moveTo(sign*1.4,56); ctx.lineTo(sign*30,56);
        ctx.quadraticCurveTo(sign*23,72,sign*2.3,75); ctx.closePath();
        ctx.fillStyle='#439472'; ctx.fill(); ctx.stroke();
      }
    }
    field(ctx,rect,line,arc);
    ctx.restore();
    ctx.fillStyle='#fff8ea';
    ctx.font='bold .87px sans-serif';
    ctx.textAlign='center';
    for(let i=0;i<8;i++) ctx.fillText(i+1,37.11+i*1.22,41.9);
    line(36.5,42.3,46.26,42.3);
  }

  function basketball(ctx,rect,line,arc) {
    rect(-7.5,-14,15,28,'#397d69');
    ctx.lineWidth=.11;
    ctx.strokeRect(-7.5,-14,15,28);
    line(-7.5,0,7.5,0);
    arc(0,0,1.8);
    for(let i=0;i<2;i++) {
      ctx.rotate(Math.PI);
      rect(-2.45,8.2,4.9,5.8,'#bb604b');
      ctx.strokeRect(-2.45,8.2,4.9,5.8);
      arc(0,8.2,1.8);
      arc(0,12.4,6.75,Math.PI+.212,Math.PI*2-.212);
      for(const sign of [-1,1]) line(sign*6.6,11,sign*6.6,14);
    }
  }

  function racket(ctx,rect,line,arc,type) {
    const tennis=type==='tennis',badminton=type==='badminton';
    const w=tennis?5.49:badminton?3.05:4.5,h=tennis?11.89:badminton?6.7:9;
    rect(-w,-h,w*2,h*2,tennis?'#477997':badminton?'#51957b':'#d38960');
    ctx.lineWidth=.082;
    ctx.strokeRect(-w,-h,2*w,2*h);
    line(-w,0,w,0);
    for(const sign of [-1,1]) {
      const a=tennis?4.115:2.59,b=tennis?6.4:badminton?1.98:3;
      line(-w,b*sign,w,b*sign);
      if(type==='volleyball') continue;
      line(sign*a,-h,sign*a,h);
      line(0,sign*b,0,badminton?sign*h:0);
      if (badminton) line(-w,5.94*sign,w,5.94*sign);
    }
  }

  // Way 924350848 is one stepped polygon. The original aerial has a path
  // at u=-450 with short courts on the west and two basketball rows east.
  function west(ctx,rect,line,arc) {
    rect(-72,-41,144,82,'#647c45');
    function court(x,y,width,height,basket) {
      ctx.save();
      ctx.translate(x,y);
      ctx.scale(width/(basket?19.5:14),height/(basket?32:23));
      rect(basket?-9.75:-7,basket?-16:-11.5,basket?19.5:14,basket?32:23,'#ab5b4e');
      if(basket) basketball(ctx,rect,line,arc);
      else {
        rect(-4.5,-9,9,18,'#669373');
        ctx.lineWidth=.12;
        ctx.strokeRect(-4.5,-9,9,18);
        for(const offset of [-3,0,3]) line(-4.5,offset,4.5,offset);
      }
      ctx.restore();
    }
    for(let j=0;j<2;j++) for(let i=0;i<4;i++) court(10.5+i*16.6,j?8:-21.87,16.6,j?30.7:29,true);
    for(let j=0;j<3;j++) for(let i=j===0?1:0;i<3;i++) court(-59+i*15.85,-24+j*23.2,15.8,22.3,false);
    rect(-12,-40,3.6,80,'#cfc4ad');
  }

  function beach(ctx,rect,line) {
    rect(-10,-13.5,20,27,'#cfb990');
    rect(-9.3,-12.7,18.6,25.4,'#dfccab');
    ctx.strokeStyle='#386e8d';
    ctx.lineWidth=.105;
    ctx.strokeRect(-4,-8,8,16);
    line(-5,0,5,0);
  }

  function fitness(ctx,rect,line,arc) {
    rect(-12,-15,24,30,'#898b72');
    for(let i=-2;i<=2;i++) {
      rect(-9,i*5-1.8,18,3.6,'#749183');
      for(let k=-2;k<=2;k++) arc(k*3.5,i*5,.74);
    }
  }

  // Use local metres for the two sand nets and the western court hardware.
  // The model already supplies the north complex's goals, nets and boards.
  const westFrames=[];
  for(let i=0;i<4;i++) for(let j=0;j<2;j++) for(const side of [-1,1]) {
    const u=-429.01+i*16.7+j*.6-side*.23;
    // The northern survey edge slopes south. Keep the post and its
    // base inside the parcel at the north-east corner.
    const n=(j?177.13:207.54)+i*.317+side*(j?12.35:11.76);
    westFrames.push({u,n,side,post:n+side*1.9});
  }
  function westEquipment(T,scene,world) {
    const bars=[];
    function add(u,n,h,w,d,y,color,yaw=0) {
      const mat=new T.Matrix4().makeRotationY(yaw);
      mat.scale(new T.Vector3(w,y,d)).setPosition(u,h,-n);
      bars.push([mat,color]);
    }
    const blue=0x266f7c,white=0xe5e7dd;
    for(const sign of [-1,1]) {
      const a=-Math.atan(.227),c=Math.cos(a),s=Math.sin(a);
      const u=-473.29-sign*13.34*s,n=480.31+sign*13.34*c;
      for(const side of [-1,1]) add(u+side*5*c,n+side*5*s,1.25,.14,.14,2.5,blue,a);
      for(let j=0;j<=9;j++) add(u,n,1.44+j*.106,10,.024,j===9 ? .07 : .019,j===9?white:0x374854,a);
      for(let j=-40;j<=40;j++) add(u+j*.12*c,n+j*.12*s,1.91,.019,.019,.96,0x405054,a);
    }
    const rims=new T.InstancedMesh(new T.TorusGeometry(.235,.012,6,32),
      new T.MeshLambertMaterial({color:0xe35b2e}),westFrames.length);
    const thread=[];
    for(const [i,{u,n,side,post}] of westFrames.entries()) {
      add(u,post,1.73,.17,.18,3.46,blue);
      add(u,post,.104,.43,.46,.18,0x606869);
      add(u,post,.904,.258,.265,1.5,blue);
      add(u,n+side*.94,3.27,.14,1.88,.16,blue);
      add(u,n,3.45,1.8,.09,1.04,white);
      for(const k of [-1,1]) {
        add(u+k*.885,n,3.45,.042,.117,1.06,blue);
        add(u,n,3.45+k*.51,1.8,.112,.039,blue);
        add(u+k*.29,n-side*.055,3.28,.041,.024,.45,0xae4730);
        add(u,n-side*.055,3.28+k*.207,.62,.024,.041,0xae4730);
      }
      add(u,n-side*.14,3.05,.145,.21,.048,0xc84c21);
      const center=n-side*.43;
      rims.setMatrixAt(i,new T.Matrix4().makeRotationX(-Math.PI/2).setPosition(u,3.05,-center));
      // Stagger the knots by half a mesh per tier to form diamonds.
      const knot=(k,t)=>{
        const a=(k+.5*(t%2))*Math.PI/6,r=.23-.032*Math.min(3,t);
        return [u+r*Math.cos(a),3.047-t*.091,-center+r*Math.sin(a)];
      };
      for(let k=0;k<12;k++) for(let t=0;t<5;t++) {
        const a=knot(k,t);
        thread.push(...a,...knot(k,t+1),...a,...knot(k+(t%2?1:-1),t+1));
      }
    }
    const cords=new T.BufferGeometry();
    cords.setAttribute('position',new T.Float32BufferAttribute(thread,3));
    const nets=new T.LineSegments(cords,new T.LineBasicMaterial({color:0xe3dfcd}));
    rims.name='西区 · 篮圈';
    nets.name='西区 · 篮网';
    for(const obj of [rims,nets]) {
      obj.position.copy(window.PixelAvenue.point(T,world,0,0,0));
      obj.rotation.y=world.northAngle;
      scene.add(obj);
    }
    const mesh=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshLambertMaterial(),bars.length);
    bars.forEach(([m,color],i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,new T.Color(color));});
    mesh.position.copy(window.PixelAvenue.point(T,world,0,0,0));
    mesh.rotation.y=world.northAngle;
    mesh.name='西区 · 沙排球网与篮板';
    mesh.castShadow=true;
    scene.add(mesh);
    cords.computeBoundingSphere();
    const center=cords.boundingSphere.center.clone().applyQuaternion(nets.quaternion).add(nets.position);
    return camera=>{ nets.visible=camera.position.distanceToSquared(center)<95**2; };
  }

  function pitches(T,scene,world,root) {
    const updateNets=westEquipment(T,scene,world);
    const materials=new Map();
    function surface(key,w,h,draw) {
      if(!materials.has(key)) materials.set(key,paint(T,w,h,draw));
      return materials.get(key);
    }
    function place(geom,material) {
      const mesh=new T.Mesh(geom,material);
      mesh.receiveShadow=true;
      mesh.name='运动区 · 场地铺装';
      scene.add(mesh);
      return mesh;
    }
    // Registration is to the goal posts, not to the edge of the apron.
    const main=place(new T.PlaneGeometry(110,190),surface('track',110,190,track));
    main.position.copy(window.PixelAvenue.point(T,world,-118.4,.022,793.27));
    main.rotation.order='YXZ';
    main.rotation.set(-Math.PI/2,world.northAngle+.0076,0);

    // Keep the original boundaries, including the skew of each parcel.
    // Pitch UVs follow the long axis of the playing surface.
    const c=Math.cos(world.northAngle),s=Math.sin(world.northAngle);
    for (const [id,type,coords] of window.PixelDistrict.pitches) {
      if (id===764688533) continue;
      const pts=ring(T,coords),g=new T.ShapeGeometry(new T.Shape(pts));
      const v=g.attributes.position,uv=g.attributes.uv,locals=[];
      const angle=type==='beach' ? -.227 : type==='west' ? .019 :
        id>=934524976 && id<=934524981 ? .018 : .009;
      for(let i=0;i<v.count;i++) {
        const x=v.getX(i),y=v.getY(i),u=x*c+y*s,n=y*c-x*s;
        locals.push(new T.Vector2(u+n*angle,n-u*angle));
      }
      const bounds=new T.Box2().setFromPoints(locals), size=bounds.getSize(new T.Vector2());
      const horizontal=type==='volleyball' || (type==='tennis' && id>=934524992);
      const [w,h,cols,rows]=type==='west'?[144,80,1,1]:
        type==='beach'?[20,27,1,2]:type==='fitness'?[24,30,1,1]:
        type==='skate'?[74,52,1,1]:
        type==='basketball'?[19.5,32,3,1]:
        type==='badminton'?[8,16.5,9,2]:type==='volleyball'?[12,30,6,1]:
        type==='tennis'?[16.8,34,2,1]:[24,43,1,1];
      for(const [i,p] of locals.entries()) {
        p.sub(bounds.min).divide(size);
        uv.setXY(i,horizontal?p.y*cols:p.x*cols,horizontal?(1-p.x)*rows:p.y*rows);
      }
      const mat=surface(type,w,h,(...args)=>{
        if(type==='west') west(...args);
        else if(type==='beach') beach(...args);
        else if(type==='fitness') fitness(...args);
        else if(type==='skate') {
          const [ctx,rect,line,arc]=args;
          rect(-37,-26,74,52,'#b86859');
          rect(-35,-24,25,48,'#7eb3bd');
          ctx.strokeRect(-34,-23,23,46);
          line(-34,0,-11,0);
          arc(-22.5,0,3.3);
          for(const sign of [-1,1]) arc(-22.5,sign*17,3);
        }
        else if(type==='soccer') field(...args,true);
        else if(type==='basketball') basketball(...args);
        else racket(...args,type);
      });
      mat.map.wrapS=mat.map.wrapT=T.RepeatWrapping;
      const mesh=place(g,mat);
      mesh.rotation.x=-Math.PI/2;
      mesh.position.y=type==='west' ? .011 : .021;
    }
    // Two short basketball rows west of the track have a separate fitness
    // area in the same parcel. Align these four surfaces with actual boards.
    root.traverse(mesh=>{
      if(!mesh.material?.name.startsWith('篮板')) return;
      const p=mesh.geometry.attributes.position;
      for(let i=0;i+7<p.count;i+=8) {
        const mid=new T.Vector3();
        for(let j=i;j<i+8;j++) mid.add(new T.Vector3().fromBufferAttribute(p,j));
        mid.multiplyScalar(1/8);
        if((mid.x-235.5)*c-(mid.z-435)*s>-170) continue;
        const court=place(new T.PlaneGeometry(18.8,31),materials.get('basketball'));
        court.position.set(mid.x,.024,mid.z);
        court.rotation.set(-Math.PI/2,world.northAngle-.004,0,'YXZ');
      }
    });
    return updateNets;
  }

  function stand(T,root,scene) {
    const seats=[];
    const vec=new T.Vector3(),forward=new T.Vector3();
    const bar=new T.Object3D();
    root.traverse(mesh=>{
      if(!mesh.material?.name.includes('看台坐席')) return;
      const p=mesh.geometry.attributes.position;
      for(let i=0;i+3<p.count;i+=4) {
        const a=new T.Vector3().fromBufferAttribute(p,i);
        const b=new T.Vector3().fromBufferAttribute(p,i+1);
        const d=new T.Vector3().fromBufferAttribute(p,i+3);
        const length=a.distanceTo(b);
        if(length<10 || Math.abs(a.y-d.y)>.1) continue;
        forward.subVectors(d,a).normalize();
        bar.rotation.y=Math.atan2(forward.x,forward.z);
        for(let t=1;t<length-1;t+=.55) {
          if(t%16<1.25) continue;
          const tint=(t%16<2 || a.y>7.3 || a.y<3.4)?0xf2eddb:a.y<5.8?0x3c84ac:0x255b8c;
          vec.lerpVectors(a,b,t/length);
          for (const [depth,up,h,w] of [[.58,.19,.15,.49],[.8,.4,.42,.085]]) {
            bar.scale.set(.48,h,w);
            bar.position.copy(vec).addScaledVector(forward,depth);
            bar.position.y+=up;
            bar.updateMatrix();
            seats.push([bar.matrix.clone(),tint]);
          }
        }
      }
    });
    if(!seats.length) return;
    const mesh=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshLambertMaterial(),seats.length);
    const color=new T.Color();
    seats.forEach(([m,tint],i)=>{ mesh.setMatrixAt(i,m); mesh.setColorAt(i,color.setHex(tint)); });
    mesh.name='体测中心 · 分区座椅';
    mesh.receiveShadow=true;
    mesh.computeBoundingSphere();
    scene.add(mesh);
    return mesh;
  }

  function landmarks(T,scene,root,world,sky) {
    // Keep the original photographic inscription and glass. The black
    // granite cap above it has a row of six openings, visible from both sides.
    const gate=root.children.find(g=>g.children.some(p=>p.material?.name.startsWith('南门校名')));
    if(gate) {
      const granite=0x292c32;
      const parts=[];
      function box(x,h,n,w,y,d,color) { parts.push([x,h,n,w,y,d,color]); }
      for(const part of gate.children) {
        if(!['stone','dark'].includes(part.material?.name)) continue;
        part.material=part.material.clone();
        part.material.color.setHex(granite);
      }
      box(0,2.938,0,17.64,.29,1.52,granite);
      for(const side of [-1,1]) box(8*side,2.66,0,1.62,.36,1.51,granite);
      for(let i=-2;i<=2;i++) box(i*2.38,2.66,0,.32,.36,1.51,granite);
      box(0,.44,-.57,17.67,.18,.54,granite);
      box(0,2.482,-.807,14.12,.044,.064,0x9db4b8);
      for(const u of [-7,-4.15,-2.15,-.1,1.91,3.98,7]) box(u,1.49,-.819,.022,1.94,.039,0x384f55);
      const stones=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshLambertMaterial(),parts.length);
      stones.position.copy(window.PixelAvenue.point(T,world,-.1,0,.7));
      stones.rotation.y=world.northAngle-.0065;
      const m=new T.Matrix4();
      parts.forEach(([u,h,n,w,y,d,color],i)=>{
        stones.setMatrixAt(i,m.makeScale(w,y,d).setPosition(u,h,-n));
        stones.setColorAt(i,new T.Color(color));
      });
      stones.name='南门 · 镂空花岗岩压顶';
      stones.castShadow=stones.receiveShadow=true;
      scene.add(stones);
      const apron=paint(T,31,21,(ctx,rect,line)=>{
        rect(-16,-11,32,22,'#bcb4a9');
        ctx.strokeStyle='#968f86';
        ctx.lineWidth=.035;
        for(let k=-12;k<=12;k++) line(k*1.34,-11,k*1.34,11);
        for(let i=-12;i<=12;i++) line(-16,i*.86,16,i*.86);
        rect(-10,-6.6,20,4.2,'#8d8883');
      });
      const square=new T.Mesh(new T.PlaneGeometry(31,21),apron);
      square.rotation.set(-Math.PI/2,world.northAngle,0,'YXZ');
      square.position.copy(window.PixelAvenue.point(T,world,-.1,.064,-3.8));
      square.receiveShadow=true;
      scene.add(square);
      // From the end of the existing apron to the mapped northern curb.
      // Extend only the pavement, keeping the two carriageways unobstructed.
      const paving=paint(T,78,44,(ctx,rect,line)=>{
        rect(-39,-22,78,44,'#a8a9a6');
        for(let j=-22;j<22;j++) {
          for(let i=-26;i<26;i++) {
            const shade=(i*11+j*7)%5;
            const value=166+shade;
            rect(i*1.5,j,1.5,1,'rgb('+value+','+(value+1)+','+(value-2)+')');
          }
        }
        ctx.strokeStyle='#7c8081'; ctx.lineWidth=.038;
        for(let j=-22;j<=22;j++) line(-39,j,39,j);
        for(let i=-26;i<=26;i++) line(i*1.5,-22,i*1.5,22);
        for(const x of [-27,-12,12,27]) rect(x-.16,-22,.32,44,'#7c8184');
        for(const y of [-16,-8,0,8,16]) rect(-39,y-.12,78,.24,'#81878a');
      });
      const plan=new T.BufferGeometry();
      plan.setAttribute('position',new T.Float32BufferAttribute(
        [-29,0,-22, 29,0,-22, 39,0,22, -39,0,22],3));
      plan.setAttribute('uv',new T.Float32BufferAttribute([10/78,1,68/78,1,1,0,0,0],2));
      plan.setIndex([0,2,1,0,3,2]);
      plan.computeVertexNormals();
      const forecourt=new T.Mesh(plan,paving);
      forecourt.name='南门 · 临街铺装';
      forecourt.rotation.y=world.northAngle;
      forecourt.position.copy(window.PixelAvenue.point(T,world,0,.05,-36.25));
      forecourt.receiveShadow=true;
      scene.add(forecourt);
    }
    // Flush paving beneath the sculpture and its existing three steps.
    const plaza=paint(T,16,18,(ctx,rect,line,arc)=>{
      rect(-8,-9,16,18,'#c4b4a7');
      ctx.strokeStyle='#aa998e';
      ctx.lineWidth=.038;
      for(let i=-9;i<=9;i++) {
        line(-8,i,8,i);
        line(i,-9,i,9);
      }
      ctx.strokeStyle='#967e73';
      ctx.lineWidth=.14;
      for(const r of [6.42,7.85,8.26]) arc(0,0,r);
    });
    const inset=new T.Mesh(new T.CircleGeometry(1,80),plaza);
    inset.position.copy(window.PixelAvenue.point(T,world,1.3,.052,190));
    inset.rotation.set(-Math.PI/2,world.northAngle,0,'YXZ');
    inset.scale.set(8,9,1);
    inset.receiveShadow=true;
    scene.add(inset);
    // Metric standing seams follow the saddle and vault without flattening
    // the membrane, altering the eaves or closing the open perimeter truss.
    root.traverse(mesh=>{
      const mat=mesh.material;
      if(!mat || !/航拍主馆金属屋顶|航拍银色弧形屋面|体育馆 · 银灰铝板/.test(mat.name)) return;
      mat.customProgramCacheKey=()=> 'gym-standing-seam';
      mat.onBeforeCompile=shader=>{
        shader.uniforms.day=sky.day;
        shader.vertexShader='varying vec3 roofPoint;\n'+shader.vertexShader.replace(
          '#include <begin_vertex>','#include <begin_vertex>\nroofPoint=position;');
        shader.fragmentShader='varying vec3 roofPoint; uniform float day;\n'+shader.fragmentShader.replace(
          '#include <emissivemap_fragment>',`
            #include <emissivemap_fragment>
            vec3 p=roofPoint-vec3(235.5,0.,435.);
            vec2 local=vec2(dot(p.xz,vec2(.80519,-.59305)),dot(p.xz,vec2(-.59305,-.80519)));
            float axis=local.x< -340. && local.y<777. ? local.y : local.x;
            float u=axis/.68;
            float aa=max(.01,fwidth(u));
            float rib=(1.-smoothstep(.025,.05+aa*.52,abs(fract(u)-.5)))*(1.-smoothstep(.32,1.,aa));
            float panel=fract(sin(floor(u/6.)*25.93)*323.87);
            vec3 shine=vec3(.62,.68,.73)*(.91+.09*panel);
            diffuseColor.rgb=mix(diffuseColor.rgb,shine,.48)*(.99-.38*rib);
            float gloss=pow(max(0.,dot(normal,normalize(vViewPosition+vec3(5.,3.,0.)))),8.);
            totalEmissiveRadiance+=day*(gloss*.12+rib*.036)*vec3(.80,.92,1.);
          `);
      };
    });
  }

  function build(T,scene,root,world,sky) {
    landmarks(T,scene,root,world,sky);
    const clock=clockFace(T,root);
    district(T,scene,sky);
    const updateNets=pitches(T,scene,world,root);
    const seats=stand(T,root,scene);
    return (minutes,camera,quality)=>{
      clock(minutes);
      updateNets(camera);
      if(seats) seats.visible=camera.position.distanceToSquared(seats.boundingSphere.center)<(quality==='low'?150:370)**2;
    };
  }
  window.PixelGrounds={alignClock,prepareStone,planting,westFrames,westEquipment,build};
})();
