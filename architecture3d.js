// Metric surface grids for the campus model. The four vertices of each wall
// are ordered lower left, lower right, upper right, upper left. Preserve
// footprint corners, measured storey counts and the original entrance panels.
(() => {
  'use strict';
  const walls=/^(实景立面|学生公寓实景)/;
  const roofs=/^航拍屋顶/;
  function prepare(T,scene,root) {
    const chunks=new Map(), close=new Map(), fronts=[];
    // Keep small trim separate from the skyline. Dorm floors are split into
    // one quad per bay, while the ground floor runs the length of each wing.
    function detail(x,y,z,w,h,d,yaw,color) {
      const key=Math.floor(x/68)+','+Math.floor(z/68);
      if (!close.has(key)) close.set(key,[]);
      close.get(key).push([x,y,z,w,h,d,yaw,color]);
    }
    function box(x,y,z,w,h,d,yaw,color) {
      const key=Math.floor(x/165)+','+Math.floor(z/165);
      if (!chunks.has(key)) chunks.set(key,[]);
      chunks.get(key).push([x,y,z,w,h,d,yaw,color]);
    }
    root.traverse(node=>{
      if (!node.isMesh) return;
      const name=node.material.name;
      const g=node.geometry;
      const p=g.attributes.position;
      if (roofs.test(name) && !name.includes('central-canopy')) {
        // Place low ventilation housings well inside large roof triangles.
        const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3();
        let count=0;
        for(let i=0;i<(g.index?.count ?? p.count)-2 && count<4;i+=3) {
          [a,b,c].forEach((v,k)=>v.fromBufferAttribute(p,g.index?g.index.getX(i+k):i+k));
          if (a.y<11 || Math.abs(a.y-b.y)+Math.abs(a.y-c.y)>.02) continue;
          const t=new T.Triangle(a,b,c);
          if(t.getArea()<155) continue;
          const mid=t.getMidpoint(new T.Vector3());
          if ([[a,b],[b,c],[c,a]].some(([v,u])=>new T.Line3(v,u)
            .closestPointToPoint(mid,true,new T.Vector3()).distanceTo(mid)<3.4)) continue;
          const {x,y,z}=mid, angle=Math.atan2(a.z-b.z,b.x-a.x);
          box(x,y+.63,z,4.2,1.26,2.2,angle,0x969b9c);
          box(x,y+1.3,z,4.45,.14,2.45,angle,0xc7cdca);
          for (const j of [-1,1]) box(x+Math.cos(angle)*j,y+1.4,z-Math.sin(angle)*j,1.32,.09,1.38,angle,0x5a6367);
          count++;
        }
      }
      if (/实景入口/.test(name) && p.count===4) {
        const dx=p.getX(1)-p.getX(0), dz=p.getZ(1)-p.getZ(0);
        const x=(p.getX(0)+p.getX(1))*.5, z=(p.getZ(0)+p.getZ(1))*.5;
        const w=Math.hypot(dx,dz), h=Math.min(p.getY(2)-.22,4.2);
        const yaw=Math.atan2(-dz,dx);
        const nx=g.attributes.normal.getX(0),nz=g.attributes.normal.getZ(0);
        box(x+nx*1.08,h,z+nz*1.08,w+.58,.29,2.65,yaw,0xd5d6d3);
        box(x+nx*2.38,h-.105,z+nz*2.38,w+.56,.088,.105,yaw,0x252f37);
        for (const sign of [-1,1]) {
          box(x+dx*sign*.497,h*.51,z+dz*sign*.497,.26,h,.29,yaw,0xa0a3a0);
        }
      }
      if (!walls.test(name) || !g.attributes.uv || p.count%4) return;
      const uv=g.attributes.uv;
      const attr=new T.BufferAttribute(new Float32Array(p.count*3),3);
      const booth=/gatehouse/.test(name);
      const ribbon=/wenli|yifu$/.test(name) || booth;
      const hall=/lecture/.test(name) && node.parent?.name==='讲堂群';
      const curtain=/mainlibrary|admin/.test(name);
      const dorm=/公寓|dorm|grad/.test(name);
      for (let i=0;i<(node.userData.baseVertices ?? p.count);i+=4) {
        const x=p.getX(i),z=p.getZ(i),bottom=p.getY(i),top=p.getY(i+2);
        const dx=p.getX(i+1)-x,dz=p.getZ(i+1)-z;
        const width=Math.hypot(dx,dz);
        const floors=Math.max(1,Math.round(Math.abs(uv.getY(i)-uv.getY(i+2))));
        const bays=Math.max(1,Math.round(width/(curtain?6.35:dorm?3.64:3.85)));
        const key=width<1.65 ? 300 : (Math.round(x*3)+Math.round(z*7)*37)%197;
        for (let k=0;k<4;k++) attr.setXYZ(i+k,k===1||k===2?bays:0,k<2?0:floors,key);
        if (width<3 || top-bottom<2.65) continue;
        const yaw=Math.atan2(-dz,dx);
        const nx=g.attributes.normal.getX(i),nz=g.attributes.normal.getZ(i);
        const band=(y,w,h,d,along,out,color)=>box(x+dx*along+nx*out,y,z+dz*along+nz*out,w,h,d,yaw,color);
        const trim=(y,w,h,d,along,out,tint)=>detail(x+dx*along+nx*out,y,z+dz*along+nz*out,w,h,d,yaw,tint);
        const level=(top-bottom)/floors;
        const span=width/bays;
        const lintel=0xbbb8ae, steel=0x36414a, edge=0xd2cdc1;
        const core=/公寓实景 · core/.test(name);
        const south=nx*.593+nz*.805>.72;
        const terrace=dorm && south && !core && floors>=3 && !/grad/.test(name);
        if (dorm && floors>=3) {
          // Fixed camera bounds include balcony returns and window ledges.
          // The player and navigation still use the original ground footprint.
          fronts.push({x,z,nx,nz,ux:dx/width,uz:dz/width,
            bounds:new T.Box3(new T.Vector3(-.24,bottom-.24,-.22),
              new T.Vector3(width+.24,top+.86,(terrace?1.46:core?1.12:.54)+.85))});
          // Stair bays project above the eaves. Leave the original glass
          // uncovered between the side piers and the over-door canopy.
          if (core) {
            for (const side of [.028,.972]) band((top+bottom)/2+.39,.22,top-bottom+.85,.77,side,.31,edge);
            band(top+.86,width+.08,.95,.84,.5,.33,lintel);
            band(top+1.4,width+.21,.13,1.06,.5,.39,edge);
            band(bottom+.11,width,.26,2.42,.5,1.15,0x797c7d);
            trim(bottom-.021,width-.21,.045,.14,.5,2.22,0xffdb97);
          } else {
            band(top+.55,width+.015,.35,.25,.5,-.015,0xa9a49c);
            band(top+.76,width+.06,.105,.43,.5,.028,edge);
            if (terrace) band((top+bottom)*.5,.22,top-bottom,.36,0,.12,lintel);
          }
        }
        if (ribbon) {
          // The gatehouses have a dark continuous glazed frontage. Along
          // Wenli and Yifu the pale bands continue past the window jambs.
          const pale=booth?0x89989e:0xd9e0e1;
          band(top+.19,width+.18,.49,.65,.5,.106,pale);
          band(top-.13,width+.1,.11,.47,.5,.134,0x39444f);
          for(let row=0;row<floors;row++) {
            const y=bottom+level*row;
            band(y+level*.195,width+.045,.25,.42,.5,.143,pale);
            band(y+level*.843,width+.045,.19,.47,.5,.16,pale);
            band(y+level*.801,width,.075,.27,.5,.096,0x4b595e);
            for(let j=0;j<bays;j++){
              const middle=(j+.5)/bays;
              trim(y+.503*level,.064,.575*level,.129,middle,.044,0x9faeaf);
              trim(y+.63*level,span*.96,.059,.105,middle,.039,0x465155);
            }
          }
          // Wider end walls frame the two strips separated by the stair
          // tower on the street elevation of the humanities building.
          for(const side of [0,1]) band((top+bottom)/2,.55,top-bottom,.58,side,.18,pale);
          if(!booth && south && /wenli/.test(name) && width>35) {
            for(let j=0;j<bays;j+=2) {
              band(bottom+level*.5,.48,level,.83,(j+.5)/bays,.41,pale);
            }
            band(bottom+level,width+.27,.43,1.55,.5,.64,0xbcc7cc);
            const side=width>60 ? 1:0;
            band((bottom+top)/2,3.28,top-bottom,1.1,side,.5,0x394d5a);
            band((bottom+top)/2,.32,top-bottom,1.17,side,.61,0xb7c7ce);
            band(top+1.11,3.49,2.38,2.4,side,-.57,0xb2c1ca);
          }
          continue;
        }
        if (hall && width>6) {
          // Each chord of the lecture crescent carries its own fins and
          // horizontal screens, including the returns around the courtyards.
          const rhythm=Math.max(1,Math.round(width/8.5));
          for(let j=0;j<=rhythm;j++) {
            band((top+bottom)/2,.43,top-bottom,.81,j/rhythm,.24,0xc9d2d2);
          }
          for(let j=1;j<floors;j++) {
            band(bottom+level*j,width+.1,.34,.88,.5,.31,0xc9d1d0);
          }
          band(top+.12,width+.12,.48,1.26,.5,.42,0xdbdeda);
        }
        if (!curtain && span>1.75 && level>2.25) {
          // Individual sills, jambs, drip edges and expansion joints. Use
          // the same window bounds as the fragment shader.
          const masonry=/salmon|ochre|grad|dorm/.test(name);
          const opening=span*(masonry ? .636:.728);
          const sill=level*(masonry ? .234:.222);
          const head=level*(masonry ? .816:.828);
          for(let row=0;row<floors;row++) {
            const floor=bottom+row*level;
            for(let j=0;j<bays;j++) {
              const centre=(j+.5)/bays;
              trim(floor+sill-.04,opening+.23,.11,.38,centre,.151,lintel);
              trim(floor+head+.052,opening+.15,.112,.21,centre,.082,masonry?0x8e7769:edge);
              for (const sign of [-1,1]) {
                trim(floor+(head+sill)*.5,.074,head-sill,.145,
                  centre+sign*(opening-.052)*.5/width,.059,steel);
              }
            }
            if (terrace) {
              band(floor+.03,width+.012,.159,1.44,.5,.665,lintel);
              band(floor+.205,width+.012,.273,.135,.5,1.335,edge);
              // Powder-coated steel rails and vertical posts; returns close
              // the ends and separate neighbouring flats.
              for(const rise of [.52,1.09]) {
                trim(floor+rise,width+.012,.052,.057,.5,1.33,steel);
                trim(floor+rise,.05,.052,1.35,.004,.674,steel);
                trim(floor+rise,.05,.052,1.35,.996,.674,steel);
              }
              const bars=Math.max(2,Math.round(width/.58));
              for(let j=0;j<=bars;j++) trim(floor+.69,.046,.81,.046,j/bars,1.337,steel);
            } else if (dorm && floors>2 && !core && span>3 && row>0 && (Math.abs(key)+row)%3===0) {
              // Compressor cabinets on the service elevation.
              const y=floor+.42;
              trim(y,.78,.52,.36,.82,.27,0xb4b5aa);
              trim(y,.45,.413,.032,.82-.081/width,.465,0x616969);
              for(let k=-2;k<=2;k++) trim(y+k*.078,.43,.022,.033,.82-.081/width,.488,0xadb0a6);
              trim(y-.3,.87,.066,.54,.82,.245,steel);
            }
          }
        }
        // Continuous shadow gaps, a coping and projecting fins. The GLB
        // already supplies most slab edges and the main library's uprights.
        band(top+.27,width+.16,.22,.63,.5,.075,0xdadcd7);
        band(top-.15,width,.1,.24,.5,.075,0x50575b);
        if (curtain || dorm) {
          for(let row=1;row<floors;row++) {
            band(bottom+(top-bottom)*row/floors,width,.122,curtain ? .39:.23,.5,.089,curtain?0xbcc5c9:0xb1a99e);
          }
        }
        if (width>7 && !curtain && !hall && (!dorm || /core/.test(name))) {
          for (let j=0;j<=bays;j+=dorm?2:3) {
            band((bottom+top)*.5,.29,top-bottom,.37,j/bays,.1,0xd5d4cb);
          }
        }
      }
      g.setAttribute('bayGrid',attr);
    });
    const shape=new T.BoxGeometry(),paint=new T.MeshLambertMaterial();
    const matrix=new T.Matrix4(),color=new T.Color();
    const nearby=[];
    for (const groups of [chunks,close]) for (const items of groups.values()) {
      const mesh=new T.InstancedMesh(shape,paint,items.length);
      mesh.name=groups===close ? '近景窗套、栏杆与空调' : '窗檐、压顶与屋面设备';
      mesh.castShadow=mesh.receiveShadow=true;
      items.forEach(([x,y,z,w,h,d,yaw,tint],i)=>{
        mesh.setMatrixAt(i,matrix.makeRotationY(yaw).scale(new T.Vector3(w,h,d)).setPosition(x,y,z));
        mesh.setColorAt(i,color.set(tint));
      });
      if (groups===close) {
        mesh.computeBoundingSphere();
        nearby.push(mesh);
      }
      scene.add(mesh);
    }
    const probe=new T.Ray(),hit=new T.Vector3();
    function shotLimit(origin,direction,range) {
      for(const {x,z,nx,nz,ux,uz,bounds} of fronts) {
        const dx=origin.x-x,dz=origin.z-z;
        if (dx*dx+dz*dz>(range+bounds.max.x+4)**2) continue;
        probe.origin.set(dx*ux+dz*uz,origin.y,dx*nx+dz*nz);
        probe.direction.set(direction.x*ux+direction.z*uz,direction.y,direction.x*nx+direction.z*nz);
        if (!bounds.containsPoint(probe.origin) && probe.intersectBox(bounds,hit)) {
          range=Math.min(range,Math.max(.3,hit.distanceTo(probe.origin)-.38));
        }
      }
      return range;
    }
    function updateTrim(camera,quality) {
      const reach=quality==='low' ? 64 : quality==='high' ? 235 : 148;
      for (const mesh of nearby) {
        const bounds=mesh.boundingSphere;
        mesh.visible=bounds.center.distanceToSquared(camera.position)<(bounds.radius+reach+(mesh.visible?10:0))**2;
      }
    }
    return {updateTrim,shotLimit};
  }

  // The reference flight places the flag on the central axis in front
  // of the library. Keep the hoist fixed and preserve the free edge length.
  function plaza(T,scene,geo,world,wind,strength) {
    const gate=geo.toMap(235.5,435);
    // Offset into the paving west of the drive to keep the through route open.
    const unit=world.geo.unitsPerMeter;
    const anchor=geo.to3D({x:gate.x-18*unit,y:gate.y-437*unit});
    const base=new T.Group();
    base.position.copy(anchor);
    base.rotation.y=world.northAngle;
    scene.add(base);
    const steel=new T.MeshLambertMaterial({color:0xc3c8c8});
    const stone=new T.MeshLambertMaterial({color:0xa49e94});
    for (const [radius,top,h,y,material] of [[1.72,1.72,.19,.095,stone],[1.29,1.29,.19,.285,stone],
      [.85,.85,.19,.475,stone],[.144,.078,28.45,14.775,steel]]) {
      const mesh=new T.Mesh(new T.CylinderGeometry(top,radius,h,16),material);
      mesh.position.y=y;
      mesh.castShadow=mesh.receiveShadow=true;
      base.add(mesh);
    }
    const cloth=document.createElement('canvas');
    cloth.width=768;cloth.height=512;
    const ctx=cloth.getContext('2d');
    ctx.scale(25.6,25.6);
    ctx.fillStyle='#dc1822';
    ctx.fillRect(0,0,30,20);
    ctx.fillStyle='#ffdb44';
    for (const [x,y,r] of [[5,5,3],[10,2,1],[12,4,1],[12,7,1],[10,9,1]]) {
      const angle=r===3 ? -Math.PI/2 : Math.atan2(5-y,5-x);
      ctx.beginPath();
      for(let i=0;i<10;i++) {
        const a=angle+i*Math.PI/5,length=r*(i%2 ? .382 : 1);
        ctx.lineTo(x+length*Math.cos(a),y+length*Math.sin(a));
      }
      ctx.closePath();
      ctx.fill();
    }
    const texture=new T.CanvasTexture(cloth);
    texture.colorSpace=T.SRGBColorSpace;
    const fabric=new T.PlaneGeometry(6,4,36,14);
    const flag=new T.Mesh(fabric,new T.MeshLambertMaterial({map:texture,side:T.DoubleSide,color:0xf0eded}));
    flag.material.onBeforeCompile=shader=>{
      shader.vertexShader='varying float fold;\n'+shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\nfold=normal.x;');
      shader.fragmentShader='varying float fold;\n'+shader.fragmentShader.replace('#include <map_fragment>',
        '#include <map_fragment>\ndiffuseColor.rgb*=.86+.29*fold;');
    };
    flag.position.set(.08,26.75,0);
    flag.castShadow=true;
    flag.frustumCulled=false;
    base.add(flag);
    const p=fabric.attributes.position;
    function update(camera) {
      const distance=camera.position.distanceTo(anchor);
      base.visible=distance<850;
      if (!base.visible) return;
      const t=wind.value*2.5;
      for(let j=0;j<=14;j++) {
        let x=0,z=0;
        for(let i=0;i<=36;i++) {
          const u=i/36, v=j/14, phase=u*7.8-t+v*.52;
          if (i) {
            const a=.58*Math.sin(phase)+.26*Math.sin(2.4*phase+t*.37)+.24*Math.sin(t*.43+u);
            x+=Math.cos(a)/6;
            z+=Math.sin(a)/6;
          }
          p.setXYZ(j*37+i,x,2-4*v+u*(.14*Math.sin(phase+v)-.42+strength.value*.56),z);
        }
      }
      p.needsUpdate=true;
      fabric.computeVertexNormals();
      fabric.computeBoundingSphere();
    }
    return {anchor,update};
  }

  // Adapted from the original Tangdaowan flight renderer. Intersect a
  // shallow room in window-local space only for sufficiently large panes.
  const roomCode=`
    float panel(vec2 st,vec2 lo,vec2 hi,float feather){
     vec2 q=min(st-lo,hi-st);
     return smoothstep(-feather,feather,min(q.x,q.y));
    }
    // Local room space. The ray intersects the four walls, ceiling and floor
    // behind the glazing. Furniture and curtains have independent depth planes.
    vec3 roomLight(vec2 uvRoom, vec2 ray, float seed,float g,float mood){
     vec2 hitStep=(step(vec2(.0),ray)-uvRoom)/(ray+vec2(.000001));
     float depth=min(min(hitStep.x,hitStep.y),1.21);
     vec2 pt=uvRoom+ray*depth;
     bool side=hitStep.x<=depth+.0001;
     bool floorHit=hitStep.y<=depth+.0001 && ray.y<0.;
     bool ceiling=hitStep.y<=depth+.0001 && ray.y>0.;
     float h=clamp(pt.y,.0,1.);
     float direct=1.-min(1.,abs(pt.x-.5)*1.57);
     float lum=(.42+.37*h+.095*direct)*(.96-.175*depth);
     if(side)lum*=.84+.21*depth;
     if(floorHit)lum=.22+.13*direct;
     if(ceiling)lum=.78+.15*direct;
     vec3 warm=mix(vec3(1.,.52,.255),vec3(.992,.748,.494),seed);
     warm=mix(warm,vec3(.709,.844,1.),smoothstep(.78,.96,g));
     vec3 col=warm*lum;
     // Ceiling strips and pendants
     if(ceiling){
        float d=abs(pt.x-.5);
        float strip=(1.-smoothstep(.021,.045,abs(depth-.53)))*(1.-smoothstep(.18,.245,d));
        col+=strip*vec3(1.0,.93,.76);
     }
     if(depth>=1.2){
        vec2 st=pt;
        float door=panel(st,vec2(.07,.0),vec2(.32,.74),.017);
        float shelf=panel(st,vec2(.62,.14),vec2(.95,.76),.012);
        float gaps=smoothstep(.065,.12,fract(st.y*6.));
        col*=1.-.46*door-.38*shelf*(.75+.25*gaps);
     }
     // Cabinet, desktop, monitor, chair and study lamp
     vec2 shelf=uvRoom+ray*.59;
     if(depth>.59){
        if(seed>.42){
            col*=1.-.61*panel(shelf,vec2(.73,.0),vec2(1.,.78),.013);
            col*=1.-.28*panel(shelf,vec2(.86,.0),vec2(.885,.78),.009);
        }else{
            col*=1.-.53*panel(shelf,vec2(.0,.045),vec2(.45,.35),.018);
            col*=1.-.34*panel(shelf,vec2(.0,.33),vec2(.44,.385),.009);
        }
     }
     vec2 desk=uvRoom+ray*.235;
     if(depth>.235){
       float x=mix(.32,.63,g);
       float furniture=panel(desk,vec2(.04,.218),vec2(.915,.263),.017);
       furniture=max(furniture,panel(desk,vec2(x-.094,.27),vec2(x+.094,.449),.012));
       furniture=max(furniture,panel(desk,vec2(x+.092,.024),vec2(x+.245,.43),.021));
       col*=1.-.81*furniture;
       col+=vec3(.12,.23,.37)*panel(desk,vec2(x-.083,.30),vec2(x+.083,.439),.012)*step(.52,seed);
       float spot=exp(-length((desk-vec2(.73-.48*step(.53,g),.395))*vec2(9.,8.)));
       col+=spot*warm*(.13+.64*smoothstep(.46,.67,seed));
     }
     vec2 shade=uvRoom+ray*.056;
     float edge=min(shade.x,1.-shade.x);
     float width=.046+seed*.12+.23*smoothstep(.81,.988,seed);
     float pleat=.62+.12*cos(70.*shade.x)+.045*sin(103.*shade.x);
     float curtain=1.-smoothstep(width-.008,width+.008,edge);
     col=mix(col,warm*pleat*.77,curtain);
     float blind=smoothstep(.74,.75,g)*smoothstep(.85-.38*seed,.86-.38*seed,shade.y);
     col=mix(col,warm*(.57+.062*cos(108.*shade.y)),blind);
     return col*mood;
    }
  `;
  const wallCode=`
    // Centre the pane inside each structural bay. Filtering the masks by
    // pixel footprint avoids shimmering mullions when viewed from across campus.
    vec2 grid=archCell.xy;
    vec2 f=fract(grid);
    vec2 aa=clamp(fwidth(grid)*.57,.0006,.28);
    vec2 id=floor(grid)+vec2(archCell.z,0.);
    float room=roomHash(id);
    float highDetail=1.-smoothstep(.09,.44,max(aa.x,aa.y));
    vec2 halfPane=vec2(mix(.364,.465,curtain),mix(.303,.428,curtain));
    halfPane-=vec2(.046,.012)*brick;
    halfPane=mix(halfPane,vec2(.503,.299),ribbon);
    halfPane=mix(halfPane,vec2(.492,.385),booth);
    if (archCell.z>299.) halfPane.x=.0;
    vec2 rel=f-vec2(.5,.525);
    vec2 edge=abs(rel)-halfPane;
    vec2 mask=1.-smoothstep(-aa,aa,edge);
    float opening=mask.x*mask.y;
    vec2 reveal=1.-smoothstep(-aa-.022,aa-.022,edge);
    float pane=reveal.x*reveal.y;
    vec2 facadeUV=vec2(dot(site.xz,normalize(vec2(n.z,-n.x))),site.y);
    float grain=texture2D(stoneMap,facadeUV*.191).r;
    vec3 cladding=mix(vec3(.65,.636,.583),vec3(.59,.62,.628),curtain);
    cladding=mix(cladding,vec3(.727,.761,.774),ribbon);
    cladding=mix(cladding,vec3(.28,.33,.365),booth);
    vec2 brickUV=facadeUV*vec2(3.75,12.);
    brickUV.x+=mod(floor(brickUV.y),2.)*.5;
    vec2 joint=abs(fract(brickUV)-.5);
    float mortar=smoothstep(.427,.489,max(joint.x,joint.y))*(1.-smoothstep(.2,.78,fwidth(brickUV.y)));
    float variation=mix(roomHash(floor(brickUV)),.5,smoothstep(.24,1.05,fwidth(brickUV.y)));
    vec3 masonry=mix(vec3(.196,.057,.036),vec3(.413,.157,.082),variation*.45+grain*.55);
    cladding=mix(cladding,mix(masonry,vec3(.48,.365,.29),mortar*.51),brick);
    vec2 tiles=abs(fract(facadeUV*vec2(.79,1.62))-.5);
    float lines=smoothstep(.484,.5,max(tiles.x,tiles.y))*(1.-smoothstep(.022,.19,fwidth(facadeUV.y)));
    float age=texture2D(stoneMap,facadeUV*.031).r;
    float panelNoise=roomHash(floor(facadeUV*vec2(.79,1.62)));
    cladding*=.76+.195*grain+.12*age+.088*panelNoise-.24*lines;
    cladding*=1.-.16*smoothstep(.85,1.,f.y)-.075*(1.-smoothstep(.0,.09,f.y));
    cladding*=mix(vec3(1.),vec3(.78,.84,.94),curtain);
    cladding*=mix(.57,1.,smoothstep(.25,2.35,site.y));
    // Shadows from lintels and projecting masonry, still present on low settings.
    cladding*=1.-.26*smoothstep(.82,.99,f.y)*highDetail;
    cladding*=1.-.24*(1.-smoothstep(.0,.064,abs(edge.y)))*mask.x*highDetail;
    float jamb=1.-smoothstep(.006,.024+aa.x,abs(edge.x));
    cladding*=1.-.12*jamb*mask.y*highDetail;
    vec3 stone=mix(cladding,diffuseColor.rgb,.085);
    vec3 eye=normalize(cameraPosition-site);
    vec3 ray=reflect(-eye,n);
    vec2 slope=vec2(dot(eye.xz,vec2(n.z,-n.x)),eye.y)/max(.24,dot(n,eye));
    vec2 uv=rel-.038*slope;
    float variant=roomHash(id+vec2(123.,11.));
    float skyHeight=smoothstep(-.24,.48,ray.y+.045*(room-.5));
    float fresnel=pow(1.-clamp(dot(n,eye),0.,1.),3.);
    float az=atan(-ray.z,ray.x)*.15915494;
    vec2 skyUV=vec2(.42-az,asin(clamp(ray.y+.012*(room-.5),0.,1.))*.63662);
    vec3 reflection=mix(texture2D(dayMap,skyUV).rgb,texture2D(eveMap,skyUV+vec2(.26,0.)).rgb,dusk);
    reflection=reflection*reflection*vec3(.36,.51,.77);
    float skyline=.018+.118*roomHash(vec2(floor(az*174.),1.));
    vec3 silhouette=vec3(.015,.029,.054)*(.68+.55*roomHash(floor(vec2(az*660.,ray.y*66.))));
    vec3 reflected=mix(silhouette,reflection,smoothstep(skyline-.025,skyline+.038,ray.y));
    reflected+=vec3(.021,.045,.085)*skyHeight;
    float topShade=1.-.5*smoothstep(.61,.97,f.y);
    float sideShade=smoothstep(.0,.142,min(f.x,1.-f.x));
    float surround=topShade*(.55+.45*sideShade);
    reflected*=mix(.77+variant*.2,surround,curtain);
    float shade=smoothstep(.25,.28,abs(uv.x)+.11*room);
    float blind=step(.62,variant)*smoothstep(.31,.32,uv.y+.29*room);
    float on=smoothstep(.37,.49,room)*(1.-day+.57*dusk*day);
    vec3 indoors=mix(vec3(1.,.63,.32),vec3(.62,.79,1.),smoothstep(.73,.94,variant))*.43;
    if (on>.006 && pane>.01 && highDetail>.08) {
      vec2 windowPoint=.5+.5*uv/max(halfPane,vec2(.04));
      vec2 rayRoom=-slope*vec2(.89,1.09);
      vec3 lit=roomLight(windowPoint,rayRoom,room,variant,.64+.66*variant);
      indoors=mix(indoors,lit,highDetail);
    }
    indoors*=1.-.62*curtain;
    vec2 windowUV=abs(uv);
    float mullion=1.-smoothstep(.005-aa.x,.008+aa.x,windowUV.x);
    float transom=1.-smoothstep(.004-aa.y,.009+aa.y,abs(uv.y-.153));
    float post=1.-smoothstep(.003-aa.x,.006+aa.x,abs(windowUV.x-.228));
    float metal=max(max(mullion,transom),post*curtain)*highDetail;
    float recess=mix(.44,1.,smoothstep(-.03,.034,min(halfPane.x-windowUV.x,halfPane.y-windowUV.y)));
    vec3 glass=vec3(.014,.026,.048)*(.52+room*.71)+.021*shade+vec3(.032,.04,.046)*blind;
    glass*=mix(1.,.76*surround,curtain);
    glass=mix(glass,vec3(.036,.098,.117),booth*.86);
    glass+=vec3(.008,.019,.033)*curtain*surround*(1.-abs(uv.y));
    vec3 metalTone=mix(vec3(.046,.055,.060),vec3(.136,.161,.19),curtain);
    diffuseColor.rgb=mix(stone,metalTone,opening);
    diffuseColor.rgb=mix(diffuseColor.rgb,mix(glass,metalTone,metal),pane);
    float paneShade=roomHash(floor(vec2(grid.x*4.,grid.y))+archCell.z);
    vec3 light=reflected*(.32+paneShade*.113+fresnel*.37)*day+indoors*on;
    light*=mix(1.,.85+.15*surround,curtain);
    light+=vec3(.037,.078,.097)*booth*day;
    light+=vec3(.022,.037,.051)*curtain*day*surround;
    light+=vec3(.022,.03,.043)*curtain*day*surround*step(.76,paneShade);
    totalEmissiveRadiance+=light*pane*(1.-.9*metal)*recess;
  `;
  function apply(mat,sky,textures) {
    const name=mat.name;
    const roof=roofs.test(name);
    if (!roof && !walls.test(name)) return false;
    const curtain=/mainlibrary|admin/.test(name);
    const brick=/salmon|ochre|grad|dorm/.test(name);
    mat.customProgramCacheKey=()=>roof?'roofTiles':'bayWindows';
    mat.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,{day:sky.day,dusk:sky.dusk,dayMap:sky.clearSky,eveMap:sky.eveningSky,
        ribbon:{value:Number(/wenli|yifu$|gatehouse/.test(name))},booth:{value:Number(/gatehouse/.test(name))},
        stoneMap:{value:textures.stone},curtain:{value:Number(curtain)},brick:{value:Number(brick)}});
      shader.vertexShader='varying vec3 site; '+(roof?'':'attribute vec3 bayGrid; varying vec3 archCell;')+'\n'+
        shader.vertexShader.replace('#include <project_vertex>',
          'site=(modelMatrix*vec4(transformed,1.)).xyz;'+(roof?'':'archCell=bayGrid;')+'\n#include <project_vertex>');
      shader.fragmentShader=`
        varying vec3 site;
        uniform sampler2D stoneMap;
        uniform float day,dusk,curtain,brick,ribbon,booth;
        uniform sampler2D dayMap,eveMap;
        float roomHash(vec2 p) {
          vec3 a=fract(p.xyx*vec3(.1031,.1030,.0973));
          a+=dot(a,a.yzx+33.33);
          return fract((a.x+a.y)*a.z);
        }
      `+(roof?'':'varying vec3 archCell;'+roomCode)+'\n'+shader.fragmentShader.replace('#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\n'+(roof?`
          vec2 uvRoof=mat2(.805,.593,-.593,.805)*site.xz;
          float rough=texture2D(stoneMap,uvRoof*.153).r;
          vec2 seam=abs(fract(uvRoof*vec2(.33,.17))-.5);
          float gap=smoothstep(.476,.5,max(seam.x,seam.y));
          diffuseColor.rgb=mix(vec3(.352,.363,.358)*(.87+.22*rough-.088*gap),diffuseColor.rgb,.135);
        `:'vec3 n=normalize(cross(dFdx(site),dFdy(site)));\n'+wallCode));
    };
    return true;
  }
  window.PixelArchitecture={prepare,apply,plaza};
})();
