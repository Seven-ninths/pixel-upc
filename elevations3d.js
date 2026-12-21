// The GLB stores vertex positions in campus metres with Y up. Calibrate
// before indexing shadows, navigation and the camera, never by scaling a parent.
(() => {
  'use strict';
  const profiles=[
    // Match a unique submesh and the top of the original envelope. A newer
    // export with different dimensions must not silently receive a second lift.
    ['体育馆 · 航拍主馆金属屋顶',30.996,31.4,5.43],
    ['训练馆 · 航拍银色弧形屋面',16.473,23.8,3.2],
    ['航拍屋顶 · way-924350798',13.47,15.3,.48],
    ['航拍屋顶 · way-924350799',20.42,25.2,.48],
    // Uphill glazing starts at 3.10 m. Approximate the design height from
    // this local datum. Keep the pedestrian link and its landing untouched.
    ['东馆第3台地 · 实拍花园与铺装',29.482,3.10+22.43,12.1],
    // Floor + upper rows. Keep the entrance at 3.40 m and the coping
    // at 0.42 m. Only the storey count is documented for these halls.
    ...Array.from({length:8},(_,i)=>['航拍屋顶 · way-'+(924350815+i),19.32,22.42,3.4,6]),
    ['航拍屋顶 · way-932310170',19.32,25.52,3.4,7],
    ['航拍屋顶 · way-856247223',28.42,25.52,3.4,7],
    // Graduate residences: count the ground level separately in the
    // exterior photos. No. 1 uses the neighbouring No. 2 as an estimate.
    ['航拍屋顶 · way-924350843',19.92,29.58,3.4,8],
    ['航拍屋顶 · way-924350844',19.92,23.14,3.4,6],
    ['航拍屋顶 · way-924350845',19.92,23.14,3.4,6],
    ['航拍屋顶 · way-581429222',19.42,21.5,.48,5],
    // Foundation labs: plinth, 6 m high bay, five 4.2 m floors, coping.
    ...[26.42,19.42].map((h,i)=>['航拍屋顶 · way-'+(924350836+i),h,.48+6+5*4.2+.42,.48,6]),
  ];

  // The export bakes rails and slab strips into separate meshes. When
  // a floor is added or removed, stretching these would leave bars across
  // windows. Retain the roof parapet, then rebuild rails from the new grid.
  function alignRows(mesh,rows,roof) {
    const {geometry:g,material:{name}}=mesh;
    const {position:p,uv}=g.attributes;
    if (/^(学生公寓实景|实景立面)/.test(name)) {
      for(let i=0;i<p.count;i+=4) {
        if(p.getY(i+2)-p.getY(i)<5) continue; // separate ground floor
        for(let j=0;j<4;j++) {
          uv.setY(i+j,j<2?rows:0);
        }
      }
      uv.needsUpdate=true;
    } else if (/^(metal|brick|concrete|white)$/.test(name) && g.index) {
      const keep=[];
      for(let i=0;i<g.index.count;i+=3) {
        const a=g.index.getX(i),b=g.index.getX(i+1),c=g.index.getX(i+2);
        if(Math.min(p.getY(a),p.getY(b),p.getY(c))>=roof-.01) keep.push(a,b,c);
      }
      g.setIndex(keep);
    }
  }

  function calibrate(root) {
    for(const group of root.children) {
      // These two booths share a material with the lecture theatres.
      if(group.children.some(m=>/^航拍屋顶 · way-92435090[78]$/.test(m.material?.name))) {
        const wall=group.children.find(m=>m.material?.name==='实景立面 · lecture');
        if(wall) {
          wall.material=wall.material.clone();
          wall.material.name='实景立面 · gatehouse';
        }
      }
      if(group.userData.heightProfile) continue;
      const match=profiles.find(([key])=>group.children.some(m=>m.material?.name===key));
      if(!match) continue;
      const [key,expected,target,base,rows]=match;
      const meshes=group.children.filter(m=>m.isMesh);
      let highest=-Infinity;
      for(const {geometry} of meshes) {
        geometry.computeBoundingBox();
        highest=Math.max(highest,geometry.boundingBox.max.y);
      }
      if(Math.abs(highest-expected)>.03) continue;
      const cap=rows ? .42 : 0;
      const ratio=(target-base-cap)/(highest-base-cap);
      for(const mesh of meshes) {
        const g=mesh.geometry;
        if(rows) alignRows(mesh,rows,highest-cap);
        const p=g.attributes.position;
        if(g.boundingBox.max.y<=base) continue;
        for(let i=0;i<p.count;i++) {
          const y=p.getY(i);
          if(y>base) p.setY(i,y>=highest-cap-.001 ? y+target-highest : base+(y-base)*ratio);
        }
        p.needsUpdate=true;
        g.computeVertexNormals();
        g.computeBoundingBox();
        g.computeBoundingSphere();
      }
      group.userData.heightProfile=key;
    }
  }

  // Separate the high-bay lab from the regular floors. The repeated window
  // texture, room-light shader and gallery rails all use the same quads.
  function labStoreys(T,mesh) {
    const old=mesh.geometry,{position:p,uv}=old.attributes;
    const vertices=[],tex=[],indices=[];
    for(let i=0;i<p.count;i+=4) {
      const bottom=p.getY(i),sill=bottom+6;
      for(const [a,b,count] of [[bottom,sill,1],[sill,p.getY(i+2),5]]) {
        const k=vertices.length/3;
        for(let j=0;j<4;j++) {
          vertices.push(p.getX(i+j),j<2?a:b,p.getZ(i+j));
          tex.push(uv.getX(i+j),j<2?count:0);
        }
        indices.push(k,k+1,k+2,k,k+2,k+3);
      }
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(tex,2));
    g.setIndex(indices);
    g.computeVertexNormals();
    g.computeBoundingBox();
    g.computeBoundingSphere();
    mesh.geometry=g;
  }

  // Use the ground-storey frontage and the actual roof perimeter of each
  // connector. Do not retain apartment windows above the street gallery.
  function lowArcade(group) {
    if(!group || group.userData.arcade) return;
    const roof=group.children.find(m=>m.material.name.startsWith('航拍屋顶'));
    const base=group.children.find(m=>m.material.name==='学生公寓实景 · base');
    if(!roof || !base) return;
    const g=roof.geometry,p=g.attributes.position;
    if(Math.abs(p.getY(0)-18.9)>.01) return;
    for(const m of [...group.children]) {
      if(m!==roof && m!==base && m.material.name!=='stone') group.remove(m);
    }
    for(let i=0;i<p.count;i++) p.setY(i,3.4);
    p.needsUpdate=true;
    g.computeBoundingBox();
    g.computeBoundingSphere();
    group.userData.arcade=true;
  }

  // Preserve original entrances, steps, plinths and door canopies.
  function academic(T,root,world) {
    const point=(u,y,v)=>window.PixelAvenue.point(T,world,u,y,v);
    const byWay=id=>root.children.find(n=>n.children.some(m=>m.material?.name==='航拍屋顶 · way-'+id));
    for(const id of [924350832,924350833]) lowArcade(byWay(id));
    for(const id of [924350836,924350837]) {
      const g=byWay(id);
      if(!g?.userData.heightProfile || g.userData.academic) continue;
      const wall=g.children.find(m=>m.material.name==='实景立面 · foundation');
      if(!wall) continue;
      labStoreys(T,wall);
      g.userData.academic={rows:6,roof:27.48};
    }
    function shell(way,oldTop,rows,roof,kind) {
      const key='航拍屋顶 · way-'+way;
      const g=byWay(way);
      if(!g || g.userData.academic || !g.children.some(m=>m.material.name==='实景立面 · '+kind)) return;
      const lid=g.children.find(m=>m.material.name===key);
      lid.geometry.computeBoundingBox();
      if(Math.abs(lid.geometry.boundingBox.max.y-oldTop)>.01) return;
      for(const mesh of g.children) {
        const geom=mesh.geometry,{position:p,uv}=geom.attributes;
        if(mesh.material.name==='实景立面 · '+kind) {
          for(let i=0;i<p.count;i++) uv.setY(i,i%4<2?rows:0);
          uv.needsUpdate=true;
        }
        for(let i=0;i<p.count;i++) {
          const y=p.getY(i);
          if(y>oldTop-.01) p.setY(i,roof+(y-oldTop));
        }
        p.needsUpdate=true;
        geom.computeBoundingBox();
        geom.computeBoundingSphere();
      }
      g.userData.academic={rows,roof};
      return g;
    }
    shell(924350774,42,15,52.75-.42,'training');
    for(const [id,h] of [[924350849,29.5],[924350850,29],[924350851,28.5],[924350852,30]]) {
      shell(id,h,7,28.5,'eng_abc');
    }
    engineeringLinks(T,byWay,point);
    shell(924350834,17.4,4,17.4,'lab');
    shell(924350835,21.2,5,21.2,'lab');
    const g=shell(924350773,19,3,13.08,'eng_e');
    if(!g) return;
    // The roof image shows a narrow screened block along the eastern
    // part of the large base. Its dimensions follow the image UVs rather
    // than extruding the entire 7,234 m² footprint through 21 floors.
    const edge=[[229,20],[299,20],[299,44],[229,44]];
    const low=g.userData.academic.roof,high=low+18*3.8;
    podiumCourt(T,g,point,low);
    const vertices=[],indices=[],uvs=[];
    for(let j=0;j<4;j++) {
      const [x,n]=edge[j],[r,s]=edge[(j+1)%4],i=j*4;
      for(const p of [point(x,low,n),point(r,low,s),point(r,high,s),point(x,high,n)]) {
        vertices.push(p.x,p.y,p.z);
      }
      indices.push(i,i+1,i+2,i,i+2,i+3);
      uvs.push(0,18,1,18,1,0,0,0);
    }
    const walls=new T.BufferGeometry();
    walls.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    walls.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));
    walls.setIndex(indices);
    walls.computeVertexNormals();
    const mat=g.children.find(m=>m.material.name==='实景立面 · eng_e').material;
    const upper=new T.Mesh(walls,mat);
    upper.name='工科楼E座 · 第4至21层';
    upper.userData.upperBlock=true;
    g.add(upper);
    // Solid roof and screened equipment. Bake world coordinates for
    // the collision grid and the static scene renderer.
    const lid=new T.BoxGeometry(70.25,.42,24.25);
    const centre=point(264,high+.21,32);
    lid.rotateY(world.northAngle).translate(centre.x,centre.y,centre.z);
    const cap=new T.Mesh(lid,new T.MeshLambertMaterial({color:0xbac1c3}));
    cap.name='工科楼E座 · 塔楼顶板';
    g.add(cap);
    g.userData.crown=high;
  }

  // The long recessed strip north of the tower and its wider west end
  // follow the E-block aerial texture. Cut through the podium roof and
  // continue the window grid around the inside of the courtyard.
  function podiumCourt(T,group,point,y) {
    const roof=group.children.find(m=>m.material.name==='航拍屋顶 · way-924350773');
    const facade=group.children.find(m=>m.material.name==='实景立面 · eng_e');
    const {position:p,uv}=roof.geometry.attributes;
    const wall=facade.geometry.attributes.position;
    if(p.count!==7 || wall.count!==28) return;
    const contour=[],vertices=[],tex=[];
    for(let i=0;i<wall.count;i+=4) {
      const x=wall.getX(i),z=wall.getZ(i);
      // The wall follows the perimeter. The roof vertices are unordered.
      let j=0;
      while(j<p.count && Math.hypot(p.getX(j)-x,p.getZ(j)-z)>.03) j++;
      if(j===p.count) return;
      contour.push(new T.Vector2(x,-z));
      vertices.push(x,y,z);
      tex.push(uv.getX(j),uv.getY(j));
    }
    const court=[[213,39],[213,50],[279,53],[279,45],[229,44],[229,39]]
      .map(([u,n])=>point(u,y,n));
    const hole=[],walls=[],windows=[],indices=[];
    // Interpolate texture coordinates from a wide triangle in the original
    // planar projection. Use X,-Z for upward-facing roof triangles.
    const tri=[1,3,5];
    const basis=new T.Triangle(...tri.map(i=>new T.Vector3(vertices[3*i],y,vertices[3*i+2])));
    for(let i=0;i<court.length;i++) {
      const a=court[i],b=court[(i+1)%court.length],k=4*i;
      hole.push(new T.Vector2(a.x,-a.z));
      const w=basis.getBarycoord(a,new T.Vector3());
      for(const j of [0,1]) tex.push(w.x*tex[2+j]+w.y*tex[6+j]+w.z*tex[10+j]);
      vertices.push(a.x,y,a.z);
      walls.push(a.x,0,a.z,b.x,0,b.z,b.x,y,b.z,a.x,y,a.z);
      const bays=Math.max(1,Math.round(a.distanceTo(b)/3.95));
      windows.push(0,3,bays,3,bays,0,0,0);
      indices.push(k,k+1,k+2,k,k+2,k+3);
    }
    function surface(coords,uvs,faces) {
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(coords,3));
      g.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));
      g.setIndex(faces);
      g.computeVertexNormals();
      g.computeBoundingBox();
      g.computeBoundingSphere();
      return g;
    }
    roof.geometry=surface(vertices,tex,T.ShapeUtils.triangulateShape(contour,[hole]).flat());
    const inside=new T.Mesh(surface(walls,windows,indices),facade.material);
    inside.name='工科楼E座 · 内庭院';
    group.add(inside);
  }

  // Surveyed edges of the three low wings, from west to east. Leave the
  // street level open. The top glazed truss is shorter than the galleries.
  function engineeringLinks(T,byWay,point) {
    const pale=0xd7deda,grey=0xa2b1b8,trim=0x526875;
    const spans=[
      [924350849,-453.6,-409.5,52.3,52],
      [924350850,-365.2,-321.1,52.8,53.6],
      [924350851,-277.6,-233.9,54.9,56.2],
    ];
    for(const [id,x1,x2,n1,n2] of spans) {
      const link=byWay(id+'-link');
      if(!link || !byWay(id)?.userData.academic || !byWay(id+1)?.userData.academic) continue;
      const {span,finish}=sections(T,link,'工科楼 · 多层架空走廊');
      const at=(t,y,z)=>point(x1+(x2-x1)*t,y,n1+(n2-n1)*t+z);
      const beam=(y,h,z,d,c)=>span(at(-.013,y,z),at(1.013,y,z),h,d,c);
      for(const y of [4.48,8.48,12.48]) {
        beam(y-.25,.5,5.4,8.3,grey);
        for(const z of [1.3,9.5]) {
          beam(y+.14,1.25,z,.39,pale);
          beam(y+.98,.095,z,.12,trim);
          for(let i=1;i<20;i++) {
            const t=i/20;
            span(at(t-.001,.83+y,z),at(t+.001,.83+y,z),.32,.083,trim);
          }
        }
      }
      for(const t of [.29,.68]) {
        for(const z of [1.85,8.94]) span(at(t-.012,6.15,z),at(t+.012,6.15,z),12.7,1.1,pale);
      }
      link.clear();
      link.userData.gallery=id;
      finish(true);
    }
    // The same high opening occurs on the western end of D. Tie each
    // truss back to its own building and support its free end on a pier.
    for(const [id,x,n] of [[924350849,-493.8,52.7],...spans.map(([i,,u,,v])=>[i+1,u,v])]) {
      const group=byWay(id);
      if(!group?.userData.academic || group.userData.truss) continue;
      const {span,finish}=sections(T,group,'工科楼 · 南立面桁架');
      const p=(dx,y,d)=>point(x+dx,y,n+d);
      span(p(-28.5,14.37,5.2),p(-26.4,14.37,5.2),29.1,8.4,pale);
      span(p(-27,26.55,5.2),p(.8,26.55,5.2),3.8,6.6,0x74919a);
      for(const d of [1.26,9.14]) {
        for(const y of [24.49,28.5]) span(p(-27,y,d),p(.8,y,d),.84,1.03,pale);
        for(let j=0;j<8;j++) {
          const b=-26.4+j*3.3;
          span(p(b,26.52,d),p(b+.14,26.52,d),3.61,.17,grey);
          span(p(b,j%2?28.29:24.76,d),p(b+3.3,j%2?24.76:28.29,d),.27,.33,pale);
        }
      }
      group.userData.truss=true;
      finish(true);
    }
    const a=byWay(924350852);
    if(a?.userData.academic && !a.userData.lookout && byWay(924350814)) {
      const {span,finish}=sections(T,a,'工科楼A座 · 二层观海平台');
      const beam=(h,w,d,c)=>span(point(-191.7,h,d),point(-168,h,d),w,11.2,c);
      beam(4.17,.61,65.8,grey);
      for(const d of [60.2,71.4]) {
        span(point(-191.7,4.7,d),point(-168,4.7,d),1.25,.39,pale);
        span(point(-191.7,5.51,d),point(-168,5.51,d),.11,.18,trim);
      }
      a.userData.lookout=true;
      finish(true);
    }
  }

  // Four roof lights from the two rectified laboratory roof photographs.
  // Dimensions and colours are approximate. Keep their centres clear of
  // the eaves and the road between the buildings.
  function labLights(T,scene,root,world) {
    const {span,finish}=sections(T,scene,'特种实验楼 · 采光格栅');
    for(const [way,u,v,w,d] of [[924350834,-274,190,10,32],[924350834,-236,189,11,32],
      [924350835,-166,190,12,30],[924350835,-137,190,9,23]]) {
      const g=root.children.find(b=>b.children.some(m=>m.material.name==='航拍屋顶 · way-'+way));
      if(!g?.userData.academic) continue;
      const y=g.userData.academic.roof;
      const p=(x,h,z)=>window.PixelAvenue.point(T,world,u+x,y+h,v+z);
      span(p(0,.19,-d/2),p(0,.19,d/2),.39,w,0x596c75);
      span(p(0,.415,-d/2),p(0,.415,d/2),.09,w-.16,0x3d677c);
      for(let i=0;i<=4;i++) {
        const x=w*(i/4-.5);
        span(p(x,.51,-d/2),p(x,.51,d/2),.14,.118,0xb5c9ca);
      }
      for(let i=0;i<=12;i++) {
        const z=d*(i/12-.5);
        span(p(-w/2,.51,z),p(w/2,.51,z),.13,.104,0xb5c9ca);
      }
      for(const sign of [-1,1]) {
        span(p(-3,.94,sign*(d/2+2.4)),p(3,.94,sign*(d/2+2.4)),1.88,3.3,0x98a3ac);
        span(p(-3.14,1.94,sign*(d/2+2.4)),p(3.14,1.94,sign*(d/2+2.4)),.15,3.58,0xcbd2d5);
      }
    }
    finish();
  }

  function crown(T,scene,root,world) {
    const high=root.children.find(g=>g.userData.crown)?.userData.crown;
    if(!high) return;
    const point=(u,y,v)=>window.PixelAvenue.point(T,world,u,y,v);
    const parts=sections(T,scene,'工科楼E座 · 屋顶格栅');
    const bar=(a,b,y,h,w,tint)=>parts.span(point(a[0],y,a[1]),point(b[0],y,b[1]),h,w,tint);
    for(let i=0;i<=18;i++) {
      const u=229+70*i/18;
      bar([u,20],[u,44],high+1.95,.34,.28,0xd6d6cb);
      for(const v of [20,32,44]) bar([u-.125,v],[u+.125,v],high+1.13,1.58,.29,0xbcbfbf);
    }
    for(let v=20;v<=44;v+=6) bar([229,v],[299,v],high+1.92,.32,.27,0xe1e1de);
    for(const u of [241,264,287]) bar([u-5,32],[u+5,32],high+.97,1.25,7.6,0x737e81);
    parts.finish();
  }

  // Compact batches of metal sections and cladding, one draw call per site.
  function sections(T,scene,name) {
    const parts=[],frame=new T.Object3D();
    const axis=new T.Vector3(1,0,0),delta=new T.Vector3();
    function span(a,b,height,depth,color) {
      delta.subVectors(b,a);
      if(delta.lengthSq()<1e-8) return;
      frame.position.lerpVectors(a,b,.5);
      frame.scale.set(delta.length()+.012,height,depth);
      frame.quaternion.setFromUnitVectors(axis,delta.normalize());
      frame.updateMatrix();
      parts.push([frame.matrix.clone(),color]);
    }
    function finish(bake=false) {
      if(!parts.length) return;
      // Collision and camera rays need world-space triangles. Bake these
      // few load-bearing spans into one coloured mesh per assembly.
      if(bake) {
        const cube=new T.BoxGeometry(),p=cube.attributes.position;
        const vertices=[],colors=[],indices=[],v=new T.Vector3(),tint=new T.Color();
        for(const [matrix,color] of parts) {
          const offset=vertices.length/3;
          tint.setHex(color);
          for(let j=0;j<p.count;j++) {
            v.fromBufferAttribute(p,j).applyMatrix4(matrix);
            vertices.push(v.x,v.y,v.z);
            colors.push(tint.r,tint.g,tint.b);
          }
          for(const index of cube.index.array) indices.push(offset+index);
        }
        const g=new T.BufferGeometry();
        g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
        g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
        g.setIndex(indices);
        g.computeVertexNormals();
        const mesh=new T.Mesh(g,new T.MeshLambertMaterial({name,vertexColors:true}));
        mesh.name=name;
        scene.add(mesh);
        return;
      }
      const mesh=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshLambertMaterial(),parts.length);
      const tint=new T.Color();
      parts.forEach(([m,c],i)=>{
        mesh.setMatrixAt(i,m);
        mesh.setColorAt(i,tint.setHex(c));
      });
      mesh.name=name;
      mesh.castShadow=mesh.receiveShadow=true;
      scene.add(mesh);
    }
    return {span,finish};
  }
  function southGate(T,scene,root,world) {
    const gate=root.children.find(g=>g.children.some(m=>m.material?.name==='南门 · 蓝绿色夹胶玻璃'));
    if(!gate) return;
    const panel=gate.children.find(m=>m.material?.name==='南门 · 蓝绿色夹胶玻璃');
    const p=panel.geometry.attributes.position;
    if(p.count!==128) return;
    const {span,finish}=sections(T,scene,'南门 · 双翼桁架与门厅');
    const up=(v,y)=>v.clone().addScaledVector(T.Object3D.DEFAULT_UP,y);
    const vertex=i=>new T.Vector3().fromBufferAttribute(p,i);
    const steel=0x455660,edge=0x82949b,silver=0xb3c0c1;
    panel.material.color.setHex(0x64adb8);
    panel.material.opacity=.55;
    // Avoid the default room-light shader on the translucent canopy.
    panel.material.onBeforeCompile=()=>{};
    panel.material.customProgramCacheKey=()=> 'entrance-glass';
    const plaque=gate.children.find(m=>m.material?.name.startsWith('南门校名'));
    if(plaque) {
      // The lettering sits just millimetres in front of the stone face.
      const mat=plaque.material;
      mat.polygonOffset=true;
      mat.polygonOffsetUnits=-3;
      mat.polygonOffsetFactor=-1;
      mat.emissiveMap=mat.map;
      mat.emissive.setHex(0x565656);
    }
    // Four independent laminated leaves. Take their curved profiles from
    // the edges of the glazing, including the offset between the two booths.
    for(let k=0;k<128;k+=32) {
      for(const side of [0,1]) {
        const row=Array.from({length:9},(_,i)=>vertex(k+(i===8?31-side:4*i+side)));
        const heel=row[0],tip=row[8];
        const opposite=vertex(k+(1-side));
        const outward=heel.clone().sub(opposite).normalize();
        const bottom=row.map((v,i)=>up(v,-.56-1.14*Math.sin(i*Math.PI/8)));
        for(let i=0;i<=8;i++) {
          const a=row[i],b=bottom[i],top=up(a,.18);
          span(top,b,.13,.13,steel);
          if(i<8) {
            span(top,up(row[i+1],.18),.18,.18,edge);
            span(b,bottom[i+1],.19,.19,steel);
            span(i%2?a:b,i%2?bottom[i+1]:row[i+1],.105,.105,edge);
          }
          if(i%2===0) {
            const node=up(a,.14).addScaledVector(outward,.08);
            span(up(node,-.13),up(node,.14),.25,.25,silver);
          }
        }
        const foot=up(heel,-1.22).lerp(up(new T.Vector3(tip.x,0,tip.z),3.78),.44);
        span(foot,row[2],.31,.31,steel);
        span(foot,bottom[6],.23,.23,edge);
        span(foot,up(heel,-.4),.23,.23,edge);
      }
    }
    // Translucent guardhouse front, continuous roof fascia and the roof
    // supports visible between the crossing trusses in the entrance shot.
    for(const [x1,x2,n] of [[-42.6,-17.3,-9.55],[18.8,49,-11.38]]) {
      const at=(x,y,d)=>window.PixelAvenue.point(T,world,x,y,n+d);
      const bar=(a,b,y,d,h,w,c)=>span(at(a,y,d),at(b,y,d),h,w,c);
      bar(x1-.5,x2+.5,3.91,5,.35,12.35,0x939da1);
      bar(x1-.54,x2+.54,3.78,-1.19,.12,.13,steel);
      bar(x1-.56,x2+.56,4.14,-1.14,.1,.15,silver);
      for(const x of [x1+.55,x2-.55]) {
        span(at(x,.07,-.68),at(x,3.82,-.68),.35,.35,silver);
      }
      for(const x of [x1*.58+x2*.42,x1*.42+x2*.58]) {
        for(const d of [2.6,9.6]) span(at(x,3.78,d),at(x,5.03,d),.27,.27,steel);
      }
    }
    finish();
  }

  function training(T,scene,root,sky) {
    const group=root.children.find(g=>g.userData.heightProfile==='训练馆 · 航拍银色弧形屋面');
    const glass=group?.children.find(m=>m.material?.name==='体育馆 · 灰蓝玻璃');
    if(!glass) return;
    const {span,finish}=sections(T,scene,'训练馆 · 三层窗带与端部竖框');
    const p=glass.geometry.attributes.position;
    const v=i=>new T.Vector3().fromBufferAttribute(p,i);
    for(let i=0;i<p.count;i+=4) {
      const a=v(i),b=v(i+1),c=v(i+2),d=v(i+3);
      span(a,d,.116,.116,0xaabdc4);
      span(c,d,.25,.31,0xccd5d3);
      for(const y of [5.9,10.6]) {
        if(Math.min(c.y,d.y)<=y) continue;
        span(a.clone().setY(y),b.clone().setY(y),.41,.31,0xc6d0d2);
        span(a.clone().setY(y-.29),b.clone().setY(y-.29),.12,.22,0x35454d);
      }
      const m=a.clone().lerp(b,.5);
      span(m,c.clone().lerp(d,.5),.055,.08,0x445662);
    }
    finish();
    glass.material=glass.material.clone();
    glass.material.color.setHex(0x41647a);
    glass.material.customProgramCacheKey=()=> 'vault-glazing';
    glass.material.onBeforeCompile=shader=>{
      shader.uniforms.day=sky.day;
      shader.vertexShader='varying vec3 glazing;\n'+shader.vertexShader.replace(
        '#include <begin_vertex>','#include <begin_vertex>\nglazing=position;');
      shader.fragmentShader='varying vec3 glazing; uniform float day;\n'+shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',`
          #include <emissivemap_fragment>
          vec3 N=inverseTransformDirection(normal,viewMatrix);
          vec3 r=reflect(normalize(glazing-cameraPosition),N);
          float facing=smoothstep(-.17,.26,r.y);
          float strip=abs(fract((glazing.y-1.26)/2.34)-.5);
          float frame=1.-smoothstep(.46,.5,strip);
          vec3 reflectance=mix(vec3(.029,.065,.06),vec3(.37,.53,.68),facing);
          diffuseColor.rgb*=.42+.53*frame;
          totalEmissiveRadiance+=frame*(day*reflectance*.61
            +(1.-day)*vec3(.34,.245,.146)*(.75+.21*cos(glazing.x+glazing.z)));
        `);
    };
  }

  function arenaGlass(root,sky) {
    // The warped roof is one continuous hall. Address its curtain wall by
    // distance along the original glass panels and actual height above grade.
    const arena=root.children.find(g=>g.userData.heightProfile==='体育馆 · 航拍主馆金属屋顶');
    const glass=arena?.children.find(m=>m.material?.name==='体育馆 · 实景玻璃幕墙模数');
    if(!glass?.geometry.attributes.uv) return;
    const mat=glass.material;
    mat.customProgramCacheKey=()=> 'arena-clerestory';
    mat.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,{day:sky.day,dusk:sky.dusk,clearSky:sky.clearSky,eveningSky:sky.eveningSky});
      shader.vertexShader='varying vec3 wallPos; varying float arc;\n'+shader.vertexShader.replace(
        '#include <begin_vertex>','#include <begin_vertex>\nwallPos=position; arc=uv.x*8.3;');
      shader.fragmentShader=`
        varying vec3 wallPos;
        varying float arc;
        uniform float day,dusk;
        uniform sampler2D clearSky,eveningSky;
      `+shader.fragmentShader.replace('#include <emissivemap_fragment>',`
        #include <emissivemap_fragment>
        float rise=wallPos.y-5.43;
        vec2 unit=vec2(arc/1.53,rise/2.65);
        vec2 aa=clamp(fwidth(unit),.0005,.36);
        vec2 seam=abs(fract(unit)-.5);
        vec2 bar=smoothstep(vec2(.462)-aa*.4,vec2(.479)+aa*.4,seam);
        float frame=max(bar.x,bar.y);
        vec3 N=inverseTransformDirection(normal,viewMatrix);
        vec3 view=normalize(wallPos-cameraPosition);
        vec3 r=reflect(view,N);
        vec2 coord=vec2(.42-atan(-r.z,r.x)*.159155,asin(clamp(r.y,.0,1.))*.63662);
        vec3 reflection=mix(texture2D(clearSky,coord).rgb,texture2D(eveningSky,coord).rgb,dusk);
        float skyMix=smoothstep(-.17,.17,r.y);
        reflection=mix(vec3(.045,.084,.079),reflection*reflection,skyMix);
        float rib=.86+.12*cos(arc*2.05);
        float fresnel=pow(1.-clamp(-dot(view,N),.0,1.),3.);
        diffuseColor.rgb=mix(diffuseColor.rgb*.36*vec3(.68,.79,.87),vec3(.135,.178,.183),frame);
        vec3 reflected=reflection*(.35+.32*fresnel)*rib;
        float lobby=1.-smoothstep(4.8,6.,rise);
        float ambient=.68+.19*cos(arc*.245)+.12*cos(arc*.81);
        float gallery=exp(-abs(rise-5.52)*3.);
        vec3 light=mix(vec3(.18,.20,.23),vec3(.49,.342,.193),lobby)*ambient;
        light+=vec3(.61,.47,.31)*gallery;
        totalEmissiveRadiance+=(reflected*day+light*(1.-day))*(1.-frame*.84);
      `);
    };
  }

  function dress(T,scene,root,world,sky) {
    crown(T,scene,root,world);
    labLights(T,scene,root,world);
    arenaGlass(root,sky);
    southGate(T,scene,root,world);
    training(T,scene,root,sky);
  }
  window.PixelElevations={calibrate,academic,dress};
})();
