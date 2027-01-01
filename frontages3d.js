// Street-level architecture along Huicui Road and the southern campus axis.
// Coordinates follow PixelAvenue: metres east and north of the south gate.
(() => {
  'use strict';

  // Split the two roofs along the neck of the mapped building. Reuse the
  // exported wall vertices so all exterior edges stay fixed on the map.
  // South edge of way 924350765, measured on the original model. Positive
  // out faces Huadong Road. The widths and rise come from the street views.
  const dining=[-256.29,357.04,.99525,.09716];
  const junctionPosts=[[-235.98,336.77,.21,2.48],[-236.41,325.04,.12,7.6],[-246.6,347.89,.12,7.6],
    [-216.96,349,.12,7.6],[-100.12,382.35,.12,7.6],[-222.8,338.18,.29,.59],
    [-211.46,356.55,.072,2.73],[-194.96,357.01,.072,2.73]];
  // The collision proxy is the pole. The luminaire projects out over the road.
  function arm(x,n) {
    return (x<-235 && n<345) || x>-110 ? [1,0] : [0,-1];
  }
  function lights(T,world) {
    return junctionPosts.filter(p=>p[2]===.12).map(([x,n])=>{
      const [e,v]=arm(x,n);
      return window.PixelAvenue.point(T,world,x+1.62*e,7.265,n+1.62*v);
    });
  }
  function approach(T,world,s,out,y=0) {
    const [e,n,u,v]=dining;
    return window.PixelAvenue.point(T,world,e+u*s+v*out,y,n+v*s-u*out);
  }
  function huicuiStairs(T,root,world) {
    const hall=root.children.find(t=>t.name==='荟萃苑餐厅');
    if(!hall || hall.userData.southSteps) return;
    const vertices=[],faces=[],cuts=[],levels=[];
    for(let i=0;i<=25;i++) {
      const lo=8.57-i*.29,hi=i===25?-.04:lo-.29,h=.158*Math.min(25,i+1);
      const k=vertices.length/3;
      for(const y of [0,h]) for(const [s,d] of [[-7,lo],[7,lo],[7,hi],[-7,hi]]) {
        const p=approach(T,world,s,d,y);
        vertices.push(p.x,y,p.z);
        cuts.push(s,d-(lo+hi)*.5,7,(lo-hi)*.5);
        levels.push(y,h-y);
      }
      faces.push(k+4,k+5,k+6,k+4,k+6,k+7);
      for(const side of [0,1,3]) {
        const a=k+side,b=k+(side+1)%4;
        faces.push(a,b,b+4,a,b+4,a+4);
      }
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    g.setAttribute('stoneUV',new T.Float32BufferAttribute(cuts,4));
    g.setAttribute('stoneLevel',new T.Float32BufferAttribute(levels,2));
    g.setIndex(faces);g.computeVertexNormals();
    const stair=new T.Mesh(g,new T.MeshLambertMaterial({name:'荟萃苑混凝土阶梯',color:0x898c8b,side:T.DoubleSide}));
    stair.name='荟萃苑 · 南侧大台阶';
    hall.add(stair);
    // A procedural GLB tree stood on the fourth stair. Move that trunk
    // before the canopy, map obstacles and shadows are derived from it.
    const old=window.PixelAvenue.point(T,world,-259.34,0,350.51);
    const shift=window.PixelAvenue.point(T,world,-269.4,0,350.88).sub(old);
    root.traverse(t=>{
      if(!t.material?.name.includes('树干')) return;
      const p=t.geometry.attributes.position;
      for(let k=0;k+19<p.count;k+=20) {
        if(Math.hypot(p.getX(k)-old.x,p.getZ(k)-old.z)>.45) continue;
        for(let i=k;i<k+20;i++) p.setXYZ(i,p.getX(i)+shift.x,p.getY(i),p.getZ(i)+shift.z);
        p.needsUpdate=true;
        t.geometry.computeBoundingBox();t.geometry.computeBoundingSphere();
      }
    });
    hall.userData.southSteps=true;
  }
  // The roof and upper rooms are continuous. Split only the two street-level
  // strips (foundation and first storey), before building the collision grid.
  const gate=[-129.42,326.76,-.99875,.0501];
  const bollards=[-2.22,-.74,.74,2.22].map(dx=>[gate[0]+dx+.07,gate[1]+1.37-.05*dx,.104,.67]);
  function openPassage(T,root,world) {
    const hall=root.children.find(t=>t.name==='18号学生公寓');
    if(!hall || !world.passage18 || hall.userData.passage) return;
    const {northDoor,southDoor,half}=world.passage18;
    for(const mesh of hall.children) {
      if(!['stone','学生公寓实景 · base'].includes(mesh.material.name)) continue;
      const g=mesh.geometry,spans=[];
      for(let i=0;i<g.attributes.position.count;i+=4) {
        // The GLB starts at the southeast corner, the map at the northeast.
        const cut=[northDoor,southDoor].find(t=>t.edge+1===i/4);
        if(cut) spans.push([i,0,cut.lo],[i,cut.hi,1]);
        else spans.push([i,0,1]);
      }
      const split=new T.BufferGeometry(),faces=[];
      for(const [key,attr] of Object.entries(g.attributes)) {
        const a=[],stride=attr.itemSize;
        for(const [i,lo,hi] of spans) {
          for(const [j,k,t] of [[0,1,lo],[0,1,hi],[3,2,hi],[3,2,lo]]) {
            for(let d=0;d<stride;d++) {
              const start=attr.array[(i+j)*stride+d];
              a.push(start+(attr.array[(i+k)*stride+d]-start)*t);
            }
          }
        }
        split.setAttribute(key,new T.Float32BufferAttribute(a,stride));
      }
      for(let k=0;k<spans.length*4;k+=4) faces.push(k,k+1,k+2,k,k+2,k+3);
      split.setIndex(faces);
      mesh.geometry=split;
    }
    const lining=new T.MeshLambertMaterial({color:0xbaad99,name:'通道石材'});
    function slab(x,y,w,h) {
      const g=new T.BoxGeometry(w,h,23.24);
      const p=window.PixelAvenue.point(T,world,-130,0,315.18);
      g.translate(x,y,0).rotateY(world.northAngle-.0501).translate(p.x,0,p.z);
      const mesh=new T.Mesh(g,lining);
      mesh.name='十八号公寓 · 架空通道';
      hall.add(mesh);
    }
    for(const side of [-1,1]) slab(side*(half+.09),1.65,.18,3.38);
    slab(0,3.34,half*2+.4,.18);
    hall.userData.passage=true;
  }
  function refit(T,root,world) {
    openPassage(T,root,world);
    huicuiStairs(T,root,world);
    const group=root.children.find(g=>g.children.some(m=>m.material?.name==='航拍屋顶 · way-924350814'));
    if(!group || group.userData.yifu) return;
    const original=group.children.find(m=>m.material.name==='实景立面 · yifu');
    const p=original?.geometry.attributes.position;
    if(p?.count!==136 || Math.abs(p.getY(2)-19)>.01) return;
    const points=Array.from({length:34},(_,i)=>new T.Vector2(p.getX(i*4),-p.getZ(i*4)));
    const local=(u,n)=>{
      const v=window.PixelAvenue.point(T,world,u,0,n);
      return new T.Vector2(v.x,-v.z);
    };
    const interpolate=(a,b,t)=>points[a].clone().lerp(points[b],t);
    const corner=interpolate(15,16,.83),pier=interpolate(17,18,.17);
    const high=points.slice(4,21);
    const low=[points[4],...points.slice(20),...points.slice(0,4)];
    // The dark quadrangle and the glass lantern are both visible in the
    // orthorectified roof image. The courtyard is open to the sky.
    const court=[local(-159,64),local(-159,77.5),local(-136.5,77.5),local(-136.5,64)];
    const walls=[],uv=[],indices=[],caps=[],faces=[];
    function wall(a,b,bottom,top,rows) {
      const k=walls.length/3,bays=Math.max(1,Math.round(a.distanceTo(b)/3.85));
      walls.push(a.x,bottom,-a.y,b.x,bottom,-b.y,b.x,top,-b.y,a.x,top,-a.y);
      uv.push(0,rows,bays,rows,bays,0,0,0);
      indices.push(k,k+1,k+2,k,k+2,k+3);
    }
    function lid(outline,y,holes=[],down=false) {
      const start=caps.length/3;
      const tris=T.ShapeUtils.triangulateShape(outline,holes);
      for(const v of outline.concat(...holes)) caps.push(v.x,y,-v.y);
      for(const tri of tris) for(const i of down?tri.reverse():tri) faces.push(i+start);
    }
    lid(high,19,[court]);
    lid(low,9.5);
    for(let i=0;i<4;i++) wall(court[i],court[(i+1)%4],0,19,5);
    for(let i=0;i<34;i++) {
      const a=points[i],b=points[(i+1)%34];
      if(i===15 || i===17) {
        // Three upper storeys spanning the garden at the laboratory end.
        const left=i===15?a:pier,right=i===15?corner:b;
        wall(left,right,7.6,19,3);
        wall(i===15?corner:a,i===15?b:pier,0,19,5);
      } else {
        const lab=i>=4 && i<20;
        wall(a,b,0,lab?19:9.5,lab?5:2);
      }
    }
    wall(points[20],points[4],9.5,19,2);
    wall(pier,corner,0,7.6,2);
    wall(points[15],points[18],0,7.6,2);
    lid([points[15],corner,pier,points[18]],7.6,[],true);
    function mesh(name,vertices,idx,mat,tex) {
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
      if(tex) g.setAttribute('uv',new T.Float32BufferAttribute(tex,2));
      g.setIndex(idx);
      g.computeVertexNormals();
      g.computeBoundingBox();
      g.computeBoundingSphere();
      const m=new T.Mesh(g,mat);
      m.name=name;
      group.add(m);
    }
    const door=group.children.find(m=>m.material.name==='实景入口 · yifu_entry');
    group.clear();
    mesh('逸夫实验楼与会议中心 · 分层外墙',walls,indices,original.material,uv);
    mesh('逸夫实验楼与会议中心 · 屋面',caps,faces,
      new T.MeshLambertMaterial({name:'航拍屋顶 · way-924350814',color:0xb2b8b8}));
    if(door) {
      const v=door.geometry.attributes.position;
      for(let j=0;j<v.count;j++) if(v.getY(j)>1) v.setY(j,7.3);
      v.needsUpdate=true;
      door.geometry.computeBoundingBox();
      door.geometry.computeBoundingSphere();
      group.add(door);
    }
    // Solid walkable treads on the courtyard side of the lab. Keep these
    // in the indexed model so the camera and player use the same heights.
    const steps=[],stepFaces=[];
    const stair=(s,h,out)=>{
      const p=window.PixelAvenue.point(T,world,-101-.022*s+out,h,63+s+.022*out);
      steps.push(p.x,p.y,p.z);
    };
    for(let j=0;j<=31;j++) {
      const distance=15.86-j*.42,far=j===31?-.17:distance-.42;
      const height=Math.min(31,j+1)*.141;
      const k=steps.length/3;
      for(const h of [0,height]) for(const [s,d] of [[2.5,distance],[19.1,distance],[19.1,far],[2.5,far]]) stair(s,h,d);
      stepFaces.push(k+4,k+5,k+6,k+4,k+6,k+7);
      for(const side of [0,1,3]) {
        const i=k+side,r=k+(side+1)%4;
        stepFaces.push(i,r,r+4,i,r+4,i+4);
      }
    }
    mesh('逸夫实验楼 · 前庭台阶',steps,stepFaces,
      new T.MeshLambertMaterial({name:'逸夫楼混凝土阶梯',color:0x89959a,side:T.DoubleSide}));
    group.userData.yifu=true;
  }

  // Batch the frames and signs across all sites. One atlas includes both
  // the long shop boards and the upright stone inscriptions.
  // Keep a single instanced batch for masonry, metal and glazing. The
  // courses stay aligned in metres, including across separate window bays.
  function streetFinish(T,sky,textures) {
    const mat=new T.MeshLambertMaterial();
    mat.customProgramCacheKey=()=>'huicui-street';
    mat.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,{grainMap:{value:textures.stone},gritMap:{value:textures.road},
        sunDir:sky.sunDir,day:sky.day,wet:sky.wet,overcast:sky.cloudCover,dusk:sky.dusk,
        dayMap:sky.clearSky,eveningMap:sky.eveningSky,canopy:sky.crownsXZ});
      const shared='varying vec3 wallSite,wallNormal,wallLocal,wallSize; varying vec4 facadeUV;\n';
      shader.vertexShader=shared+'attribute float finish;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        vec4 p=instanceMatrix*vec4(position,1.);
        wallSite=(modelMatrix*p).xyz;
        wallNormal=normalize(mat3(modelMatrix)*mat3(instanceMatrix)*normal);
        wallLocal=position;
        wallSize=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
        vec2 across=normalize(instanceMatrix[0].xz+vec2(.000001,0.));
        if(abs(normal.x)>.5) across=vec2(-across.y,across.x);
        facadeUV=vec4(dot(p.xz,across),p.y,finish,dot(instanceMatrix[3].xz,vec2(.57,.91)));
      `);
      shader.fragmentShader=shared+`
        uniform float day,wet,overcast,dusk;
        uniform sampler2D grainMap,gritMap,dayMap,eveningMap,canopy;
        uniform vec3 sunDir;
        float hashTile(vec2 a){return fract(52.982*fract(dot(a,vec2(.06711056,.00583715))));}
      `+shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        float kind=facadeUV.z;
        vec2 st=facadeUV.xy;
        vec3 inset=(.5-abs(wallLocal))*wallSize;
        float trimEdge=min(max(inset.x,inset.y),min(max(inset.y,inset.z),max(inset.z,inset.x)));
        float pixels=clamp(fwidth(trimEdge),.0001,.12);
        float rim=(1.-smoothstep(.001,.008+pixels*.53,trimEdge))*min(1.,.014/pixels);
        float coarse=texture2D(grainMap,st*vec2(.32,.21)).r;
        float grain=texture2D(gritMap,st*1.31).r;
        float streak=texture2D(grainMap,st*vec2(1.36,.093)).r;
        float edgeAO=.66+.34*smoothstep(.02,.34,wallSite.y);
        float lip=.5-wallLocal.y;
        float runoff=(1.-smoothstep(.012,.36,lip*wallSize.y))*(.05+.47*max(0.,.63-streak));
        vec2 cell=st*vec2(4.35,14.83);
        vec2 px=max(fwidth(cell),vec2(.0001));
        if(kind< -2.5) {
          totalEmissiveRadiance+=vec3(1.,.79,.46)*(1.-day)*2.42;
        } else if(kind<-.5 && kind> -1.5) {
          // Round condenser under a stamped faceplate. Filter the grille
          // by its projected spacing so it fades to grey across the street.
          vec2 p=wallLocal.xy*wallSize.xy;
          float radius=length(p);
          float aa=max(.0004,fwidth(radius));
          float disk=1.-smoothstep(.223-aa,.231+aa,radius);
          float ribs=abs(fract(radius*63.)-.5);
          float grille=(1.-smoothstep(.023,.142+aa*26.,ribs))*min(1.,.0053/aa);
          float hub=1.-smoothstep(.042,.047+aa,radius);
          float spokes=min(min(abs(p.x),abs(p.y)),.707*abs(abs(p.x)-abs(p.y)));
          float strut=(1.-smoothstep(.0017,.0034+.59*aa,spokes))*min(1.,.006/aa);
          float angle=atan(p.y,abs(p.x)<.00001?.00001:p.x);
          float blade=smoothstep(-.18,.19,sin(3.*angle+radius*8.));
          float rotor=.135+.107*blade+.046*grain;
          float fade=smoothstep(.004,.017,aa);
          float guard=mix(rotor,.71,max(grille,strut));
          guard=mix(mix(guard,.475,hub),.323,fade);
          diffuseColor.rgb*=mix(1.,guard,disk);
        } else if(kind< -1.5 && kind> -2.5) {
          // Daylight transmitted through the green glazing of the roof.
          float through=.46-.35*overcast;
          totalEmissiveRadiance+=vec3(.039,.24,.205)*day*through*(.83+.37*grain);
          diffuseColor.rgb*=.73+.36*coarse+.18*rim;
        } else if(kind>.5 && kind<1.5) {
          vec2 dist=.5-abs(fract(cell)-.5);
          vec2 grout=(1.-smoothstep(vec2(0.),vec2(.018,.048)+.61*px,dist))*min(vec2(1.),vec2(.074,.17)/px);
          float joint=max(grout.x,grout.y);
          float tone=hashTile(floor(cell));
          float brick=.88+.22*tone+.47*(coarse-.5)+.39*(grain-.5);
          diffuseColor.rgb=mix(diffuseColor.rgb*brick,vec3(.218,.118,.072),.74*joint);
          diffuseColor.rgb*=vec3(.93,.98,1.04)*(1.-runoff+.19*rim);
        } else if(kind>1.5 && kind<2.5) {
          float dirt=smoothstep(.31,.67,coarse)*(.045+.115*(1.-streak));
          diffuseColor.rgb*=(.91+.34*(coarse-.5)+.29*(grain-.5)-runoff-dirt+.24*rim);
        } else if(kind>6.5) {
          diffuseColor.rgb*=.28+.59*smoothstep(.09,.71,trimEdge);
        } else {
          diffuseColor.rgb*=.97+.26*(grain-.5)+.26*rim;
        }
        if(kind>7.5) {
          // The passage is open at both ends. Concrete darkens towards
          // the midpoint and where the soffit meets the two side walls.
          float depth=inset.z;
          float edge=wallSize.y>1.?inset.y:inset.x;
          float bounce=.46+.54*exp(-depth*.246);
          float corner=.45+.55*smoothstep(.0,.6,edge);
          float stain=.75+.32*coarse+.28*grain+.21*(streak-.5);
          diffuseColor.rgb*=bounce*corner*stain;
          float endLight=.13+.87*smoothstep(.22,.98,abs(wallLocal.z)*2.);
          float lamp=exp(-.082*pow(abs(depth-5.4),2.));
          totalEmissiveRadiance+=(1.-day)*vec3(.013,.123,.188)*(.48*endLight+lamp)
            *corner*stain*(.46+.54*smoothstep(.04,2.17,wallSite.y));
        }
        diffuseColor.rgb*=edgeAO*(1.-.13*wet);
      `).replace('#include <opaque_fragment>',`
        vec3 N=normalize(wallNormal);
        vec3 viewRay=normalize(cameraPosition-wallSite);
        vec3 ray=reflect(-viewRay,N);
        float facing=max(0.,dot(viewRay,N));
        float fresnel=pow(1.-facing,3.);
        float glint=max(0.,dot(ray,sunDir));
        if(kind>2.5 && kind<4.5) {
          // Reflections use the sky and the same tree-height map as the main campus.
          float seed=hashTile(vec2(floor(facadeUV.w*7.),floor((wallSite.y-wallLocal.y*wallSize.y)/3.1)));
          vec2 skyUV=vec2(.42-atan(-ray.z,ray.x)*.159155,asin(clamp(ray.y+.025*(seed-.5),0.,1.))*.63662);
          vec3 clouds=mix(texture2D(dayMap,skyUV).rgb,texture2D(eveningMap,skyUV+vec2(.26,0.)).rgb,dusk);
          vec3 mirror=mix(vec3(.13,.225,.333),clouds*clouds,.57);
          // Interpolate the low horizon in direction space. Quantising the
          // viewing ray produced triangular steps on nearby wide windows.
          vec2 coord=ray.xz*13.,cellId=floor(coord);
          vec2 weight=smoothstep(vec2(0.),vec2(1.),fract(coord));
          float skyline=.122+.098*mix(
            mix(hashTile(cellId),hashTile(cellId+vec2(1.,0.)),weight.x),
            mix(hashTile(cellId+vec2(0.,1.)),hashTile(cellId+vec2(1.)),weight.x),weight.y);
          float foliage=0.,opposite=0.,bands=0.;
          for(int i=1;i<5;i++){
            vec3 sampleSite=wallSite+ray*(float(i)*5.8);
            vec2 heights=textureLod(canopy,.5+sampleSite.xz/2048.,0.).rg*vec2(25.5,127.5);
            float top=heights.x;
            float hit=smoothstep(1.6,3.2,facing*float(i)*5.8)*smoothstep(.15,1.6,sampleSite.y)*
              smoothstep(-.7,1.,heights.y-sampleSite.y)*smoothstep(1.,4.,heights.y);
            bands+=hit*(1.-opposite)*smoothstep(.16,.28,abs(fract(sampleSite.y/3.35)-.5));
            opposite+=hit*(1.-opposite);
            foliage=max(foliage,smoothstep(.05,1.3,top-sampleSite.y)*step(.1,top));
          }
          mirror=mix(vec3(.035,.067,.085)*(.79+.45*seed),mirror,smoothstep(skyline-.09,skyline+.11,ray.y));
          mirror=mix(mirror,vec3(.051,.063,.074)+vec3(.067,.058,.047)*bands,.87*opposite);
          mirror=mix(mirror,vec3(.026,.048,.039)*(grain+.58),foliage*.77);
          float parallax=dot(viewRay.xz,vec2(N.z,-N.x))*.12/max(.27,facing);
          float curtains=smoothstep(.32,.38,abs(wallLocal.x+parallax)) * step(.41,seed);
          float fold=.65+.26*cos((wallLocal.x+parallax)*65.);
          float shade=smoothstep(.045,.29,trimEdge)*(.68+.29*lip);
          if(abs(wallLocal.z)>.49) {
            float sideSun=dot(sunDir.xz,vec2(N.z,-N.x));
            vec2 offset=vec2(sideSun,sunDir.y)*.156/max(.3,dot(N,sunDir));
            vec2 aperture=wallSize.xy*.5-abs(wallLocal.xy*wallSize.xy+offset);
            float shadeBand=1.-smoothstep(-.026,.024,min(aperture.x,aperture.y));
            shade*=1.-.54*shadeBand*day*(1.-overcast)*smoothstep(.01,.32,dot(N,sunDir));
          }
          vec3 room=outgoingLight*(.33+.64*seed)+curtains*fold*vec3(.118,.11,.09)*day;
          // The window centre, not the fragment height, selects occupancy.
          // Recessed glass stays behind the actual balcony rails and laundry.
          if(day<1. && kind<3.5 && wallSize.y>1. && wallSize.z<.16 && abs(wallLocal.z)>.49) {
            float residence=1.-step(2.15,wallSize.y);
            float lit=smoothstep(.29,.39,seed);
            if(kind>3.4) lit=0.;
            float hue=hashTile(vec2(seed,floor(facadeUV.w*7.)));
            vec3 cool=mix(vec3(.20,.41,.86),vec3(.78,1.,1.),hue);
            vec3 light=mix(mix(vec3(.98,.68,.4),cool,.54),cool,residence);
            if(hue<.11) light=vec3(1.,.44,.14);
            if(kind>3.2 && kind<3.4) {
              lit=1.; hue=.76;
              float q=wallLocal.x+parallax;
              float frame=1.-smoothstep(.013,.035,abs(q-seed+.36));
              float interior=smoothstep(-.38,.23,wallLocal.y);
              float depth=mix(.095,.79,seed)*(.32+.68*interior);
              float tube=1.-smoothstep(.009,.03,abs(wallLocal.y-.26+.06*parallax));
              float streak=.23+.09*cos(23.*q+seed*7.);
              light=vec3(.115,.525,.91)*(depth*(1.-.86*frame)+streak)+
                vec3(.34,.55,.66)*tube*step(.4,seed);
            }
            float edge=abs(wallLocal.x+parallax);
            float blind=kind>3.2 && kind<3.4?0.:smoothstep(.17+.18*hue,.202+.18*hue,edge);
            float roomDepth=.51+.59*smoothstep(-.46,.23,wallLocal.y);
            float ceiling=smoothstep(.21,.26,wallLocal.y)*(1.-smoothstep(.26,.33,wallLocal.y));
            room+=light*lit*(1.-day)*(.35+1.35*hue)*roomDepth*
              (1.-blind*(.92-.30*fold))*(1.+.56*ceiling)*(.67+.33*facing);
          }
          // Glass entrance leaves sit in the shadow of the canopy.
          // A second frame behind the door moves in parallax. Cool hall
          // light is strongest high in the door, above the darker kickplate.
          bool door=kind>3.66 && kind<3.8;
          if(door) {
            float h=clamp(wallSite.y/2.96,0.,1.);
            float reveal=abs(fract((wallLocal.x+parallax*2.)*wallSize.x*.96+.54)-.5);
            float jamb=smoothstep(.012,.056,reveal);
            float soffit=1.-smoothstep(.012,.037,abs(h-.799+.14*viewRay.y));
            vec3 light=mix(vec3(.037,.069,.106),vec3(.39,.578,.62),h*h);
            room=outgoingLight*.27+light*(.22+.65*jamb)*(.084+.92*(1.-day));
            room+=vec3(.65,.73,.79)*soffit*jamb*(1.-day);
          }
          float clarity=(door?.54:kind>3.5?.33:.22)+.52*fresnel;
          outgoingLight=(room+mirror*clarity*(.09+.91*day))*(.43+.57*shade);
          outgoingLight+=vec3(1.,.89,.74)*pow(glint,126.)*(1.-overcast)*(1.-opposite)*day*.59;
          outgoingLight+=day*rim*vec3(.056,.068,.077);
        } else if(kind>4.5 && kind<6.5) {
          outgoingLight+=vec3(.073,.086,.101)*day*(.13+.74*fresnel+.46*rim);
          outgoingLight+=vec3(.62,.46,.32)*pow(glint,44.)*(1.-overcast)*day;
        }
        #include <opaque_fragment>
      `);
    };
    return mat;
  }

  function build(T,scene,world,root,textures,sky,entranceGlass=[]) {
    const frame=new T.Group();
    frame.name='南部门厅与校园店铺';
    frame.position.copy(window.PixelAvenue.point(T,world,0,0,0));
    frame.rotation.y=world.northAngle;
    scene.add(frame);
    const parts=[],labels=[],uv=[],indices=[];
    frame.updateMatrix();
    const inverse=frame.matrix.clone().invert();
    for(const [m,tint,finish] of entranceGlass)
      parts.push([new T.Matrix4().multiplyMatrices(inverse,m),tint,finish]);
    const sheet=document.createElement('canvas');
    sheet.width=1024; sheet.height=2048;
    const ink=sheet.getContext('2d');
    ink.textAlign='center'; ink.textBaseline='middle';
    const white=0xe2e3dc,steel=0x657681,pane=0x2d515a,deep=0x20363a;
    // The unused strip beside the three inscriptions holds a backlit
    // window, two menu boards and the display case. All panels share one
    // texture and a single draw call. Keep a gutter for the mip levels.
    function display() {
      ink.save();
      ink.translate(752,1168);
      function rect(x,y,w,h,c) { ink.fillStyle=c; ink.fillRect(x,y,w,h); }
      function oval(x,y,rx,ry,c) {
        ink.fillStyle=c; ink.beginPath(); ink.ellipse(x,y,rx,ry,0,0,Math.PI*2); ink.fill();
      }
      const sky=ink.createLinearGradient(0,0,0,500);
      sky.addColorStop(0,'#54738a'); sky.addColorStop(.32,'#8babbc');
      sky.addColorStop(.51,'#40616b');sky.addColorStop(.98,'#203b45');
      rect(0,0,264,514,sky);
      // Branches and light scattered through the leaves.
      for(let j=0;j<3;j++) {
        rect(38+95*j,178,5,168,'#394e51');
        for(let k=0;k<100;k++) {
          const a=k*2.4+j,r=Math.sqrt(k)*6;
          oval(38+j*95+Math.sin(a)*r,179-j*21+Math.cos(a)*r,11,14,
            ['#394f49','#526451','#596f60','#71835f'][(j+k)%4]);
        }
      }
      // Perspective of the interior seen through the glazing.
      ink.globalAlpha=.68;
      rect(0,0,264,498,'#142b35');
      rect(0,122,264,191,'#a7784f');
      for(let j=0;j<28;j++)rect(j*10,122,4,189,'#624b37');
      for(let j=0;j<3;j++){
        rect(j*85+10,141,76,61,'#3c3430');
        rect(j*85+13,144,70,55,'#fff5cd');
        oval(j*85+36,171,16,14,'#cf703a');
        for(let k=0;k<4;k++)rect(j*85+57,155+k*9,19,3,'#9b543f');
        rect(j*85+23,80,51,5,'#fff5c1');
      }
      rect(0,255,264,68,'#55392a');
      rect(0,252,264,8,'#ffdc97');
      rect(0,263,264,3,'#da8748');
      rect(0,323,264,184,'#344046');
      for(let i=0;i<5;i++)rect(0,329+i*i*8,264,2,'#494e50');
      ink.globalAlpha=1;
      for(let i=0;i<2;i++) {
        const x=70+i*124;
        rect(x,0,3,112,'#312826');
        const halo=ink.createRadialGradient(x,114,0,x,114,62);
        halo.addColorStop(0,'rgba(255,203,111,.66)');
        halo.addColorStop(1,'rgba(252,183,76,0)');
        rect(x-62,52,124,124,halo);
        oval(x,114,17,6,'#ffe9ac');
        oval(x,109,22,8,'#d99a53');
        rect(x-18,113,36,3,'#fff3d5');
      }
      for(const x of [44,170,192]) {
        ink.fillStyle='rgba(192,222,228,.094)';
        ink.beginPath(); ink.moveTo(x,0); ink.lineTo(x+17,0);
        ink.lineTo(x-63,503); ink.lineTo(x-80,503); ink.fill();
      }
      for(let i=0;i<2;i++){
        const x=134*i;
        rect(x,532,130,213,'#fff0cf');
        rect(x+6,538,118,122,i?'#a91e25':'#db5925');
        ink.fillStyle='#fff9f1';ink.font='bold 17px "Microsoft YaHei",sans-serif';
        rect(x+31,554,68,4,'#fff9f1');
        if(i) {
          for(let j=0;j<9;j++)rect(x+32+j*7,575+9*Math.sin(j*13),6,48,j%2?'#ffd261':'#ffb53f');
          rect(x+31,606,69,43,'#ffefe0');
          for(let j=0;j<5;j++)rect(x+33+j*14,606,9,43,'#d73329');
        } else {
          oval(x+65,628,43,14,'#efb154');
          oval(x+65,618,47,10,'#803922');
          oval(x+65,608,49,7,'#82a13c');
          oval(x+65,598,44,17,'#ffc770');
        }
        for(let j=0;j<3;j++)rect(x+19,678+15*j,92-j*12,5,'#9c6a4a');
      }
      rect(0,764,264,96,'#ffe6b5');
      ink.restore();
    }
    display();
    // Separate strip above the retail interiors. All panes sample the same
    // reflection so the canopy continues across the two leaves of each door.
    ink.save();
    ink.translate(0,904);
    const glass=ink.createLinearGradient(0,0,0,252);
    for(const [at,tint] of [[0,'#829ea8'],[.36,'#516e76'],[.7,'#304449'],[1,'#657479']])
      glass.addColorStop(at,tint);
    ink.fillStyle=glass;
    ink.fillRect(0,0,1024,252);
    for(let x=23;x<1024;x+=140) {
      ink.fillStyle='#d8e7dc';
      ink.fillRect(x,47,87,4);
      ink.fillStyle='#253b425c';
      ink.fillRect(x-12,59,6,103);
      ink.fillRect(x+32,117,49,25);
    }
    ink.fillStyle='#a5a294';
    ink.fillRect(0,141,1024,6);
    ink.fillStyle='#706f66';
    ink.fillRect(0,147,1024,40);
    for(let i=0;i<52;i++) {
      const x=10+19*i, y=94+Math.sin(i*.27)*27+9*Math.sin(i*3);
      ink.fillStyle='rgba(34,59,45,.18)';
      ink.beginPath(); ink.ellipse(x,y,33,31+9*Math.cos(i*2),0,0,Math.PI*2); ink.fill();
    }
    ink.fillStyle='rgba(191,223,238,.105)';
    for(let x=60;x<1040;x+=183) {
      ink.beginPath(); ink.moveTo(x,0); ink.lineTo(x+32,0);
      ink.lineTo(x-40,252); ink.lineTo(x-72,252); ink.fill();
    }
    ink.restore();
    function facade(east,north,u,v) {
      const angle=Math.atan2(v,u);
      const point=(s,y,out)=>[east+u*s+v*out,y,-north-v*s+u*out];
      function box(s,y,out,w,h,d,color) {
        const m=new T.Matrix4().makeRotationY(angle);
        m.scale(new T.Vector3(w,h,d)).setPosition(...point(s,y,out));
        parts.push([m,color]);
      }
      function panel(s,y,out,w,h,x0,y0,x1,y1) {
        const k=labels.length/3;
        for(const [a,b] of [[-1,-1],[1,-1],[1,1],[-1,1]]) {
          labels.push(...point(s+a*w/2,y+b*h/2,out));
          uv.push((a<0?x0:x1)/1024,1-(b<0?y1:y0)/2048);
        }
        indices.push(k,k+1,k+2,k,k+2,k+3);
      }
      const at=(...args)=>new T.Vector3(...point(...args));
      return {box,panel,at};
    }
    // Photographed junction. Keep all fine trim together so it can leave
    // the draw list outside the residence district.
    function beam(a,b,r,tint) {
      const delta=b.clone().sub(a),mid=a.clone().lerp(b,.5);
      const q=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),delta.clone().normalize());
      parts.push([new T.Matrix4().compose(mid,q,new T.Vector3(r,delta.length(),r)),tint]);
    }
    const hall=facade(...dining);
    const smoked=0x284152, bronzeGlass=0x324653;
    const chalk=0xecece8,rail=0x919c9f,bronze=0x865d42;
    const stepPoint=(s,d,y)=>new T.Vector3(dining[0]+dining[2]*s+dining[3]*d,y,
      -dining[1]-dining[3]*s+dining[2]*d);
    for(let i=0;i<25;i++) {
      const d=8.57-i*.29,y=(i+1)*.158;
      hall.box(0,y-.024,d,14,.043,.04,0xbabbb5);
      if(i%3===1) for(const side of [-1,1]) hall.box(side*3.47,y-.061,d+.025,.34,.069,.022,0xcab458);
    }
    for(const s of [-6.86,0,6.86]) {
      for(let j=0;j<=24;j+=3) hall.box(s,(j+1)*.158+.45,8.45-.29*j,.058,.91,.058,rail);
      for(const h of [.47,1.05])
        beam(stepPoint(s,8.45,h),stepPoint(s,1.49,h+24*.158),.06,rail);
    }
    for(let j=0;j<8;j++) {
      const d=1.1+j*1.035;
      hall.box(0,10.92,d,15.16,.44,.215,chalk);
      for(const sign of [-1,1]) {
        hall.box(7.39*sign,5.46,d,.34,10.92,.24,chalk);
        if(!j) hall.box(7.39*sign,10.98,4.65,.33,.32,7.88,chalk);
      }
    }
    // Dark recess, glazed vestibule and set-back upper gallery behind the portal.
    hall.box(0,7.81,.286,15.07,7.68,.22,0x1b2930);
    for(let j=-5;j<=5;j++) {
      const x=j*1.328;
      hall.box(x,9.64,.43,1.297,3.52,.061,smoked);
      hall.box(x+.653,9.64,.48,.051,3.57,.081,rail);
      hall.box(x,10.43,.485,1.312,.049,.067,steel);
      hall.box(x,8.24,.884,1.278,.863,.052,bronzeGlass);
      hall.box(x+.65,8.24,.91,.051,1,.067,steel);
    }
    hall.box(0,8.714,.9,14.73,.068,.071,rail);
    hall.box(0,7.78,.77,15,.43,1.14,0x45535d);
    hall.box(0,7.54,1.247,15.02,.067,.18,steel);
    hall.box(0,5.61,.49,12.1,3.48,.49,0x203437);
    for(const sign of [-1,1]) {
      hall.box(sign*6.49,5.68,.69,.36,3.49,.48,chalk);
      hall.box(sign*6.94,5.68,.45,.54,3.57,.082,smoked);
      hall.box(sign*7.387,10.62,4.71,.19,.3,7.57,0xbfc7ca);
    }
    for(let j=-4;j<=4;j++) {
      hall.box(j*1.29,5.53,.77,1.245,2.96,.087,0x27404d);
      hall.box(j*1.29+.623,5.53,.83,.058,2.97,.072,rail);
      hall.box(j*1.29,6.42,.838,1.27,.065,.068,steel);
      hall.box(j*1.29,4.06,.824,1.27,.149,.061,steel);
      if(Math.abs(j)<4) hall.box(j*1.29+(j%2?.47:-.47),5.08,.881,.038,.56,.046,rail);
    }
    hall.box(0,7.41,.68,12.49,.185,1.3,0x76828c);
    // Louvres follow the actual curved wall segments, not a new footprint.
    const arc=[[-308.51,374.48],[-305.15,367.94],[-299.76,362.78],[-293.57,360.54],[-284.73,359.81],
      [-278.46,361.37],[-274.01,363.67],[-269.92,367.85],[-266.56,373.28]];
    for(let j=1;j<arc.length;j++) {
      const [a,b]=arc[j-1],[x,n]=arc[j],w=Math.hypot(x-a,n-b);
      const wing=facade((a+x)/2,(b+n)/2,(x-a)/w,(n-b)/w);
      for(let l=0;l<3;l++) {
        const y=2.077+l*4;
        wing.box(0,y,.269,w-.08,3.8,.106,smoked);
        for(let j=-1;j<=1;j++) wing.box(j*(w-2.38)*.25,y,.381,.057,3.89,.083,steel);
        for(const edge of [-1,1]) wing.box(edge*(w/2-1.21),y,.413,.066,3.89,.14,rail);
        wing.box(0,y+.73,.402,w-.19,.083,.092,steel);
        wing.box(0,y-1.54,.39,w-.13,.48,.093,0x4c6065);
      }
      wing.box(0,12.33,.294,w+.22,.32,.47,0x82919a);
      for(const y of [4.04,8.06,12.11]) wing.box(0,y,.44,w+.19,.168,.43,0xd7d9d3);
      for(const side of [-1,1]) {
        const at=side*(w/2-.56);
        for(let l=0;l<3;l++) {
          wing.box(at,2.1+4*l,.46,1.18,3.66,.113,0x5d4536);
          for(let r=0;r<15;r++) wing.box(at,.45+r*.233+4*l,.597,1.2,.097,.196,bronze);
        }
      }
      for(const s of [-w*.29,0,w*.29]) wing.box(s,12.63,.05,.045,.83,.045,steel);
      for(const y of [12.77,13.04]) wing.box(0,y,.05,w+.04,.037,.04,steel);
    }
    // Continue the same louvres over the short return just west of the steps.
    const back=facade(-265.2,356.17,.07924,-.99685);
    for(let j=0;j<4;j++) {
      const x=-2.1-j*4.24;
      for(let level=0;level<3;level++) {
        const y=.36+level*4;
        back.box(x,y+1.855,.33,4.17,3.73,.11,smoked);
        back.box(x,y+3.747,.411,4.235,.16,.39,chalk);
        back.box(x-.52,y+1.82,.436,.056,3.64,.113,rail);
        for(let r=0;r<15;r++) back.box(x+1.38,y+.19+r*.235,.482,1.37,.115,.21,bronze);
      }
    }
    // Fine details recorded along the walk from no. 18 to no. 9.
    const plain=facade(0,0,1,0);
    const solid=(x,n,y,w,d,h,color)=>plain.box(x,y,-n,w,h,d,color);
    const walk=facade(-205.85,353.92,.99906,.04326);
    walk.box(0,.041,-1.08,41.26,.021,.34,0xd3ac61);
    for(let i=-2;i<=2;i++) walk.box(0,.055,-1.08+i*.057,41.22,.013,.025,0xf0c77d);
    for(let i=-66;i<=66;i++) walk.box(i*.31,.056,-1.08,.012,.017,.34,0xab884d);
    // Low edging and square soil openings around the actual pavement trees.
    for(const [x,n] of [[-224.01,332.5],[-224.76,308],[-225.13,316.25],[-225.68,324.4]]) {
      solid(x,n,.041,1.16,1.16,.031,0x584939);
      for(const sign of [-1,1]) {
        solid(x+.59*sign,n,.063,.089,1.26,.061,0xaca99f);
        solid(x,n+.59*sign,.063,1.16,.089,.061,0xaca99f);
      }
    }
    const circles=[];
    const round=(x,n,y,w,h,d,color)=>{
      const matrix=new T.Matrix4().makeScale(w,h,d).setPosition(x,y,-n);
      circles.push([matrix,color]);
    };
    for(const [x,n,r] of junctionPosts) {
      if(r===.29) {
        solid(x,n,.113,.45,.45,.153,0xbcb9ae);
        round(x,n,.36,.27,.27,.27,0xd5cec1);
      } else if(r===.072) {
        // Shallow bronze hoods on square posts at the garden edge.
        const bronze=0x443834;
        solid(x,n,1.33,.096,.096,2.64,bronze);
        solid(x,n,.126,.206,.206,.19,0x584c42);
        solid(x,n-.21,2.646,.196,.598,.093,bronze);
        solid(x,n-.306,2.593,.174,.362,.046,0xf7e5ba);
        beam(new T.Vector3(x,2.304,-n),new T.Vector3(x,2.598,.235-n),.044,bronze);
      } else if(r===.12) {
        const [east,north]=arm(x,n);
        const at=(out,y)=>new T.Vector3(x+out*east,y,-n-out*north);
        solid(x,n,3.54,.112,.112,7.04,0xc3cbce);
        solid(x,n,.134,.33,.33,.192,steel);
        for(let j=0;j<3;j++) solid(x,n,5.68+j*.12,.166,.166,.048,steel);
        beam(at(0,6.64),at(1.51,7.39),.078,0xc4ced1);
        let prev=at(0,5.94);
        for(let j=1;j<=6;j++) {
          const t=j/6,next=at(1.31*t*t,5.94+1.35*t);
          beam(prev,next,.041,rail);prev=next;
        }
        round(x+1.62*east,n+1.62*north,7.39,east?.49:.165,.095,east?.165:.49,0x838d94);
        round(x+1.62*east,n+1.62*north,7.345,east?.413:.14,.063,east?.14:.413,0xe4e3cb);
      }
    }
    for(const [x,n] of [[-225.27,326.4],[-218.32,337.88],[-211,352.15],[-237.66,336.75]]) {
      round(x,n,.054,.36,.018,.36,0x82795e);
      round(x,n,.063,.323,.017,.323,0x3e4242);
      for(let j=-3;j<=3;j++) solid(x+j*.068,n,.083,.018,.43-.037*Math.abs(j),.006,0x6e7473);
    }
    const drain=facade(-227.21,323.1,-.043,.999);
    drain.box(0,.048,0,.88,.021,.41,0xae9154);
    drain.box(0,.061,0,.835,.014,.38,0x323b42);
    for(let j=-5;j<=5;j++) drain.box(j*.073,.072,0,.031,.015,.38,0x6a7074);
    const stops=[];
    for(const [x,n,r] of bollards) {
      for(const [y,h,w,col] of [[.07,.08,.142,rail],[.36,.58,r,0x868d90],[.532,.048,.106,0xe8af46],[.635,.04,.112,0xd5d7cf]]) {
        stops.push([new T.Matrix4().makeScale(w,h,w).setPosition(x,y,-n),col]);
      }
      round(x,n,.659,r,.024,r,0xbfc4c8);
    }
    const posts=new T.InstancedMesh(new T.CylinderGeometry(1,1,1,16),
      new T.MeshPhongMaterial({specular:0xeaecef,shininess:56}),stops.length);
    stops.forEach(([m,col],i)=>{posts.setMatrixAt(i,m);posts.setColorAt(i,new T.Color(col));});
    // Narrow reflected highlights on brushed steel remain legible in shade.
    posts.material.onBeforeCompile=shader=>{
      shader.uniforms.day=sky.day;
      shader.fragmentShader='uniform float day;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
        float spec=pow(abs(normal.x),32.);
        float line=pow(abs(dot(normal,normalize(vec3(.76,.0,.65)))),81.);
        outgoingLight*=.63+.65*smoothstep(-.29,.72,normal.x);
        outgoingLight+=line*mix(vec3(.93,.62,.22),vec3(.71,.84,.93),day);
        float stripe=pow(max(0.,dot(normal,normalize(vec3(-.44,0.,.9)))),185.);
        outgoingLight+=vec3(.24,.36,.43)*spec+vec3(.91,.68,.39)*stripe*(1.-.42*day);
        #include <opaque_fragment>`);
    };
    posts.name='十八号楼 · 不锈钢挡车柱';
    posts.castShadow=posts.receiveShadow=true;frame.add(posts);
    const orb=new T.InstancedMesh(new T.SphereGeometry(1,16,10),new T.MeshLambertMaterial(),circles.length);
    circles.forEach(([m,col],i)=>{orb.setMatrixAt(i,m);orb.setColorAt(i,new T.Color(col));});
    orb.castShadow=orb.receiveShadow=true;frame.add(orb);
    // Vector lettering and small items behind balcony rails. No photo
    // pixels, licence plates or room numbers go into the game.
    const photo=document.createElement('canvas');
    photo.width=1024; photo.height=1560;
    const pen=photo.getContext('2d');
    pen.textAlign='center';pen.textBaseline='middle';
    const rect=(x,y,w,h,tint)=>{pen.fillStyle=tint;pen.fillRect(x,y,w,h);};
    const words=(text,x,y,size,tint)=>{
      pen.fillStyle=tint;
      pen.font='bold '+size+'px "Microsoft YaHei",sans-serif';
      pen.fillText(text,x,y);
    };
    rect(0,0,252,940,'#1d5685');
    rect(0,730,252,210,'#3886a8');
    words('荟萃路',126,97,63,'#f4f2e4');
    words('Huicui Rd',126,163,31,'#e3eade');
    rect(22,196,208,3,'#cfdfda');
    for(let j=0;j<5;j++) rect(35,358+j*53,134+(j%3)*16,5,'#6393ad');
    const streetSign=facade(-235.98,336.77,.88,.475);
    streetSign.box(0,1.25,0,.623,2.46,.208,0x1c4469);
    streetSign.panel(0,1.25,.108,.61,2.44,3,6,248,932);
    rect(260,0,760,148,'#202c32');words('荟 萃 苑',640,74,93,'#eed9a1');
    hall.panel(0,6.85,.866,4.35,.74,265,4,1014,144);
    rect(261,154,171,790,'#e4dfce');
    for(const [i,char] of Array.from('中国银行').entries()) words(char,346,278+i*164,105,'#35282a');
    rect(443,157,350,425,'#efe8d9');rect(443,529,350,53,'#c9aa45');
    words('中国银行',618,257,66,'#444444');words('请走北门',618,349,61,'#3b4343');
    words('→',618,452,98,'#50595c');
    const bank=facade(-219.46,303.39,1,.0025);
    bank.box(.16,4.67,1.91,.67,3.38,.159,0x412825);
    bank.panel(.16,4.67,1.998,.58,3.26,265,160,428,939);
    for(const y of [3.35,5.95]) bank.box(.16,y,1.29,.1,.11,1.36,steel);
    bank.box(.24,1.66,.984,.52,3.32,.48,0xb35b3c);
    bank.box(.99,1.66,1.05,.87,1.19,.037,0xbab9ae);
    bank.panel(.99,1.66,1.075,.83,1.15,449,164,787,575);
    bank.box(2.39,1.39,.445,2.02,2.76,.077,0xd8d6cb);
    bank.box(2.39,1.44,.49,.037,2.55,.055,steel);
    for(const j of [-1,1]) {
      bank.box(2.39+j*.124,1.19,.572,.049,.408,.089,steel);
      bank.box(2.39+j*1.022,1.51,.536,.085,2.94,.108,0xe4d9c5);
    }
    bank.box(2.39,2.93,.525,2.13,.15,.14,0xe4d9c5);
    bank.box(2.39,2.49,.506,2,.04,.054,0x928f87);
    for(let j=0;j<3;j++) bank.box(2.55,.07+j*.105,.985-j*.22,3.27,.119,.26,0x848583);
    // Mix dark, light and warm textiles, leaving a few empty hangers.
    const cloth=['#474847','#cac4bb','#394452','#a58173','#dcd4be','#5d6163','#526d71'];
    for(let j=0;j<8;j++) {
      const x=452+(j%4)*140,y=610+Math.floor(j/4)*199;
      rect(x,y,136,195,'#1a2022');
      const tint=cloth[j%cloth.length];
      pen.strokeStyle='#c3bfae';pen.lineWidth=2;
      pen.beginPath();pen.moveTo(x+68,y+4);pen.lineTo(x+68,y+24);pen.lineTo(x+23,y+45);
      pen.lineTo(x+113,y+45);pen.lineTo(x+68,y+24);pen.stroke();
      if(j===7) continue;
      const folds=pen.createLinearGradient(x+20,y,x+114,y+5);
      for(const [pos,col] of [[0,'#535254'],[.09,tint],[.32,tint],[.36,'#5a5754'],[.48,tint],[.7,tint],[.81,'#514d4a'],[1,tint]]) folds.addColorStop(pos,col);
      pen.fillStyle=folds;pen.beginPath();
      for(const [dx,dy] of [[5,51],[46,31],[68,42],[94,30],[134,52],[122,95],[108,88],[112,166+j*3],[26,167],[29,86],[11,98]])
        pen.lineTo(x+dx,y+dy);
      pen.closePath();pen.fill();
      for(let k=0;k<5;k++) rect(x+32+k*15,y+52+k*3,4,108-k*3,'rgba(16,25,35,.16)');
    }
    const clay=0xb35b3c,porcelain=0xe4d9c5,slate=0x304957,trim=0x294143;
    const renderBlue=0x799b9d,acFace=0xd7d4c9,sunGlass=0x27645d;
    // Recessed openings and the condenser grilles visible behind the guardrails.
    function cooler(box,s,y,out) {
      box(s,y,out,.84,.568,.338,0xc8c5b8);
      box(s-.102,y,out+.178,.533,.522,.023,acFace);
      box(s+.183,y,out+.174,.014,.527,.016,0x9a978c);
      box(s+.29,y+.18,out+.177,.151,.048,.014,0x677882);
      for(const sign of [-1,1]) {
        box(s+sign*.298,y-.319,out,.086,.068,.438,steel);
        if(y<1.) box(s+sign*.298,.056,out,.115,.1,.423,0x686963);
      }
    }
    for(const [e,n,u,v,count,storeys,spacing] of [
      [-219.46,303.39,1,.0025,4,7,3.642],[-224.09,358.77,.99993,-.0116,5,5,3.762]]) {
      const {box,panel,at}=facade(e,n,u,v),south=storeys===7;
      const span=count*spacing;
      box(span/2,1.718,.358,span,3.436,.13,south?0x536463:renderBlue);
      if(!south) box(span/2,.133,.438,span,.26,.087,0x505d5f);
      for(let j=0;j<count;j++) {
        const mid=(j+.5)*spacing;
        box(j*spacing+.19,1.68,.643,.387,3.36,.558,south?(j===0?clay:porcelain):renderBlue);
        if(!south) {
          // The ground floor on the collection-station side has wide
          // lights between narrow sashes and a continuous high transom.
          const centre=mid+.17;
          box(centre,1.782,.458,2.78,1.833,.057,smoked);
          for(const sign of [-1,1]) {
            box(centre+sign*1.381,1.78,.529,.073,1.91,.119,trim);
            box(centre+sign*.79,1.78,.514,.046,1.81,.069,trim);
            box(centre,1.78+sign*.918,.528,2.81,.074,.115,trim);
            box(centre+sign*1.083,1.464,.548,.547,1.18,.025,bronzeGlass);
            box(centre+sign*1.083,2.067,.56,.562,.034,.047,trim);
          }
          box(centre,2.254,.515,2.746,.052,.097,trim);
          box(centre,.799,.555,2.955,.081,.327,0x8f928c);
          if(j===0 || j===3) for(const sign of [-1,1]) cooler(box,centre+sign*.464,.437,.69);
        } else if(j) {
          box(mid,1.63,.45,2.23,1.87,.063,deep);
          for(let k=-4;k<5;k++) box(mid+k*.24,1.63,.51,.029,1.85,.057,steel);
          for(const sign of [-1,1]) {
            box(mid+sign*1.11,1.63,.515,.091,1.98,.16,trim);
            box(mid,1.63+sign*.957,.546,2.31,.094,.197,rail);
            box(mid,1.63+sign*.305,.534,2.22,.021,.039,steel);
          }
          box(mid,.612,.55,2.53,.082,.3,0x948e81);
        }
        for(let l=0;l<storeys;l++) {
          const y=3.4+l*3.1;
          const open=south || j>1 || l===storeys-1;
          const glassWidth=open?2.62:1.75;
          const edge=l===storeys-1?porcelain:(!south && j===1)?porcelain:clay;
          box(mid,y+1.55,.414,spacing,3.1,.14,open?0x273039:edge);
          box(mid,y+1.65,.51,glassWidth,2.01,.063,slate);
          for(const sign of [-1,1]) {
            box(mid+sign*(glassWidth*.5+.034),y+1.65,.546,.091,2.15,.116,trim);
            box(mid,y+1.65+sign*1.04,.55,glassWidth+.16,.085,.117,trim);
          }
          if(!open) box(mid,y+.574,.609,glassWidth+.19,.086,.27,0x82786a);
          if(open && (j+l)%3===0) box(mid-.72,y+1.64,.571,.05,2,.041,steel);
          box(mid,y+1.65,.556,.058,2.03,.044,trim);
          box(mid,y+2.18,.559,open?2.62:1.76,.059,.043,trim);
          box(mid,y+2.843,.72,spacing,.52,.92,edge);
          box(mid-spacing*.5+.208,y+1.29,.733,.42,2.583,.94,edge);
          if(!open) {
            // Set the sill behind the solid brick parapet.
            box(mid,y+.466,.855,spacing,.854,.672,edge);
            box(mid,y+.91,.87,spacing,.058,.701,0x93604a);
            continue;
          }
          const lip=south ? (j===0 && l%2===0?.51:0) : (j===2 || l===storeys-1?.53:.22);
          const out=1.09+lip;
          // Continue the slab to the rear wall so no strip of sky
          // shows between the exposed soffit and the rendered plinth.
          box(mid,y+.04,.82+lip*.5,spacing,.185,.856+lip,porcelain);
          box(mid,y+1.04,out,spacing-.32,.07,.064,trim);
          for(const h of [.319,.555,.798]) box(mid,y+h,out,spacing-.42,.025,.034,trim);
          box(mid,y-.056,1.23+lip,spacing-.07,.038,.064,0x827b6c);
          if(!south) {
            // Separate balcony doors and returns behind the rail.
            box(mid-.89,y+.408,.522,.771,.56,.066,slate);
            for(const dx of [-1.286,-.475]) box(mid+dx,y+1.26,.578,.045,2.26,.048,trim);
            box(mid-.534,y+1.099,.617,.029,.209,.056,rail);
            for(const d of [.836,1.046]) {
              box(mid+.14,y+2.31,d,3.047,.031,.031,steel);
              for(const dx of [-1.24,1.49]) box(mid+dx,y+2.46,d,.023,.318,.022,rail);
            }
            if((2*l+j)%5===0) {
              const left=454+((j+l)%4)*140;
              panel(mid+.26,y+1.82,1.045,.423,.975,left,612,left+131,801);
            }
          }
          for(let k=-2;k<=2;k++) box(mid+k*.73,y+.55,out,.036,1,.046,trim);
          if((south && l<4 && (j+l)%3===0) || (!south && (j*7+l)%4!==1))
            cooler(box,mid+1.048,y+.487,.813);
          for(const sign of [-1,1]) {
            box(mid+sign*(spacing*.5-.198),y+1.041,(out+.581)*.5,.053,.078,out-.581,trim);
            if(lip>.3) box(mid+sign*(spacing*.5-.198),y+.534,out-.08,.057,1,.059,trim);
          }
          if(south) {
            box(mid,y+.55,out-.046,spacing-.45,.86,.045,0x394f5a);
            box(mid,y+2.17,.895,3.28,.035,.035,rail);
            if((j+2*l)%5!==4) for(let k=0;k<7;k++) {
              const pick=(l*5+j*3+k*3)%8;
              const left=452+(pick%4)*140,top=610+Math.floor(pick/4)*199;
              const fit=Math.sin((k+8*l+41*j)*34.6);
              panel(mid+(k-3)*.389+.049*fit,y+1.59+.096*fit,.873+.072*fit,.427,1.154-.193*fit,left+2,top+2,left+133,top+191);
            }
          }
        }
      }
      const roof=3.4+storeys*3.1;
      // Segment the translucent eaves and put the steel on the underside.
      // Diagonals terminate at the uprights, clear of the glass doors.
      for(let j=0;j<count;j++) {
        const left=j*spacing;
        box(left+spacing*.5,roof-.18,1.23,spacing-.014,.058,1.76,sunGlass);
        for(let k=0;k<4;k++) box(left+k*spacing/4,roof-.238,1.245,.045,.06,1.782,trim);
        if(j===count-1) box(span,roof-.238,1.245,.045,.06,1.782,trim);
        for(const depth of [.482,1.23,2.11]) box(left+spacing*.5,roof-.249,depth,spacing,.084,.054,trim);
        const x=left+.21;
        beam(at(x,roof-.97,1.194),at(x,roof-.262,1.946),.051,trim);
        box(x,roof-.636,1.208,.082,.755,.077,trim);
        if(j>0 && j!==2) {
          // Return the pipe towards the recessed pier below the slab.
          const pipe=x+.112;
          box(pipe,roof*.5+1.359,1.241,.089,roof-3.822,.097,0xbab5a8);
          beam(at(pipe,3.294,1.241),at(pipe,3.008,1.002),.092,0xbab5a8);
          box(pipe,1.578,1.002,.091,2.905,.095,0xbab5a8);
          for(const y of [.359,2.378]) box(pipe,y,.973,.125,.053,.174,steel);
          beam(at(pipe,.163,1.002),at(pipe,.088,1.152),.098,0x85857c);
          for(let l=0;l<storeys;l++) box(x+.112,3.8+3.1*l,1.241,.122,.047,.139,steel);
        }
      }
      if(!south) {
        // Stacked double-height terracotta surrounds, projecting independently
        // of the cream return and the narrow metal balcony slabs.
        for(const [start,end] of [[.22,7.734],[11.494,18.61]]) {
          for(const x of [start,end]) box(x,8.223,1.448,.402,9.71,.571,clay);
          box((start+end)/2,12.55,1.448,end-start+.404,1.05,.571,clay);
          box((start+end)/2,11.988,1.5,end-start,.074,.398,0x713c31);
        }
        box(10.19,15.72,1.49,4.94,.116,1.69,trim);
        box(10.19,15.586,1.49,4.93,.159,1.47,0x794134);
        const westEnd=facade(-224.09,358.77,-.054,-.9985);
        westEnd.box(-.83,11.34,.286,1.592,15.88,.34,porcelain);
        westEnd.box(-1.865,18.71,.675,3.78,.225,1.95,porcelain);
        for(let k=0;k<4;k++) {
          const y=4.986+k*3.1;
          westEnd.box(-.941,y,.494,.85,2.235,.095,trim);
          westEnd.box(-.941,y,.559,.682,2.066,.057,smoked);
          westEnd.box(-.941,y+.28,.601,.79,.058,.048,steel);
        }
        for(let j=0;j<3;j++) {
          const west=facade(-224.09,358.77,-.054,-.9985);
          west.box(-3,9.47+j*3.1,.78,4.37,.2,1.95,porcelain);
          for(let l=1;l<=4;l++) west.box(-3,9.47+j*3.1+l*.22,1.69,4.35,.035,.047,trim);
          for(let k=0;k<4;k++) west.box(-5.15+k*1.43,9.91+j*3.1,1.69,.05,.93,.049,trim);
        }
      }
    }
    // Match the existing pier spacing on Fenghua Road. Both boards are
    // on the same side of the street; the bright entry is beside the dark one.
    const lobbyGlass=0x28536d,unlitGlass=0x1d3438;
    const lobby=world.shops.find(t=>t.shop.id===932310170).shop;
    const overDoor=facade(lobby.east,lobby.north,lobby.u,lobby.v);
    // Sheltered balcony and drying rack immediately above the high fascia.
    overDoor.box(0,6.38,.93,9.75,.217,1.29,porcelain);
    overDoor.box(0,3.643,.944,9.72,.135,1.11,porcelain);
    for(const x of [-4.67,-1.56,1.56,4.67]) overDoor.box(x,5,1.15,.27,2.76,.69,porcelain);
    for(const x of [-3.1,0,3.1]) {
      overDoor.box(x,4.16,1.36,2.95,.914,.047,0x394f5a);
      overDoor.box(x,4.65,1.4,3.03,.065,.088,trim);
      overDoor.box(x,5.839,1.172,3.08,.032,.039,rail);
      for(let j=-2;j<=2;j++) {
        const k=(j+2+Math.round(x+4))%8;
        const left=452+(k%4)*140,top=610+Math.floor(k/4)*199;
        if(k===7) continue;
        overDoor.panel(x+j*.385,5.243+.076*Math.sin(k),1.161+j*.029,
          .424,1.164,left+2,top+2,left+133,top+191);
      }
    }
    const station=world.shops.find(t=>t.shop.id===924350829).shop;
    const police=facade(station.east,station.north,station.u,station.v);
    for(const [j,caption] of ['中国石油大学警务室','留学服务中心'].entries()) {
      const top=1024+j*128,centre=j?5.64:0,width=j?3.76:7.52;
      const tint=j?'#254367':'#172b51';
      rect(0,top,1024,128,tint);
      for(const y of [6,119]) rect(0,top+y,1024,3,'#cbbd97');
      words(caption,512,top+65,j?91:74,'#fff2cf');
      police.box(centre,2.934,1.015,width,.858,.185,j?0x254367:station.color);
      police.panel(centre,2.934,1.12,width-.022,.824,3,top+2,1021,top+126);
    }
    for(let i=-1;i<=1;i++) {
      const x=(i+.5)*3.76;
      police.box(x,1.32,.231,3.55,2.62,.26,i===1?0x37615b:0xd7d9d3);
      police.box(x,1.246,.438,2.17,2.52,.152,0x1b2a33);
      police.box(x,.098,.694,3.45,.177,.69,0x89877f);
      for(const sign of [-1,1]) {
        police.box(x+sign*.51,1.3,.517,.963,2.175,.056,i===1?unlitGlass:lobbyGlass);
        police.box(x+sign*.09,1.14,.614,.038,.54,.091,steel);
        if(i!==1) {
          police.box(x+sign*1.386,.441,.394,.674,.551,.105,0x1b2e54);
          police.box(x+sign*1.386,.802,.394,.674,.064,.105,0x1b2e54);
        }
      }
      for(const y of [1.044,2.1]) police.box(x,y,.567,2.06,.065,.054,trim);
    }
    police.box(0,1.98,1.19,.177,.832,.552,0x223351);
    police.box(0,2.1,1.196,.203,.467,.559,0xcbbf87);
    // The photographed grey sign sits above the existing east door,
    // separate from the name over the stair on the southern return.
    const entry=facade(-247.77,375.96,-.01894,.99982);
    rect(0,1284,1024,176,'#5e6871');
    words('荟 萃 餐 厅',512,1344,91,'#f7f5eb');
    words('HUICUI  DINING  HALL',512,1418,28,'#ebe9e4');
    entry.box(0,5.48,.91,10.18,1.94,.37,0x505963);
    entry.box(0,6.49,.928,10.31,.095,.484,steel);
    entry.box(-6.6,5.48,.91,3.03,1.94,.37,0x505963);
    entry.panel(-4.61,5.47,1.102,6.49,1.48,5,1288,1019,1456);
    rect(0,1462,1024,98,'#211c21');
    words('荟 萃 餐 厅 欢 迎 您',512,1512,72,'#ff5531');
    entry.box(0,3.895,.957,8.15,.723,.245,0x1a1c1f);
    entry.panel(0,3.895,1.091,8.03,.68,6,1465,1018,1558);
    // Individual glazed strips, central brass handles and the shutter
    // blades either side of the rain cover sit in front of the original door.
    for(let j=-4;j<=4;j++) {
      entry.box(j*.93,1.81,.63,.065,2.73,.128,0x55716f);
      if(j===4) continue;
      entry.box((j+.5)*.93,1.67,.638,.907,.062,.142,0x937353);
      entry.box((j+.5)*.93,.514,.628,.899,.148,.116,0x4a5855);
    }
    for(const side of [-1,1]) {
      for(const y of [1.34,1.95]) entry.box(.17*side,y,.736,.043,.052,.227,steel);
      entry.box(.17*side,1.65,.857,.05,.65,.046,0xbebfb8);
      entry.box(side*4.46,1.96,.62,.572,3.36,.847,0xbfc3bf);
      entry.box(side*6.88,4.07,.56,3.513,.712,.19,0x263337);
      for(let j=0;j<8;j++) entry.box(side*6.88,3.78+j*.084,.692,3.41,.035,.133,0x9da39e);
    }
    for(const side of [-1,1]) {
      entry.box(4.95*side,4.36,1.16,.15,.31,2.28,rail);
      entry.box(4.95*side,4.59,1.16,.137,.065,2.28,steel);
    }
    for(let j=-3;j<=3;j++) entry.box(j*1.48,4.52,1.28,.146,.195,2.23,chalk);
    entry.box(0,4.635,1.28,10.14,.043,2.31,0x709b93);
    entry.box(0,4.5,2.387,10.13,.118,.081,rail);
    const decal=new T.BufferGeometry();
    decal.setAttribute('position',new T.Float32BufferAttribute(labels,3));
    // The shop panel helper measures y in a 2048px atlas.
    decal.setAttribute('uv',new T.Float32BufferAttribute(uv.map((v,i)=>i%2?1-(1-v)*2048/photo.height:v),2));
    decal.setIndex(indices.slice());decal.computeVertexNormals();
    labels.length=uv.length=indices.length=0;
    const paint=new T.CanvasTexture(photo);
    paint.colorSpace=T.SRGBColorSpace;paint.anisotropy=4;
    const plates=new T.Mesh(decal,new T.MeshLambertMaterial({map:paint,emissiveMap:paint,emissive:0x464646}));
    plates.name='荟萃路 · 路牌、门牌与晾衣';
    frame.add(plates);
    const wall18=facade(-219.46,303.39,-.0184,-.99983);
    for(let i=1;i<=7;i++) {
      const y=1.85+i*3.1;
      wall18.box(-2.4,y-.026,.523,4.81,3.074,.116,porcelain);
      wall18.box(-2.69,y,.593,.841,2.21,.15,trim);
      wall18.box(-2.69,y,.668,.679,2.02,.064,smoked);
      wall18.box(-2.69,y-1.132,.673,.951,.056,.19,steel);
      for(const d of [-.52,.59]) wall18.box(-2.69,y+d,.717,.75,.045,.034,trim);
      wall18.box(-2.39,y-1.54,.571,4.78,.03,.044,0x958f83);
    }
    // North side of residence 18. Keep the sign high above the recessed
    // doors, with solid piers extending from the sill to the balcony.
    {
      const {east,north,u,v,width:w}=lobby;
      const {box}=facade(east,north,u,v);
      box(0,1.52,.325,w,3.04,.52,0x263035);
      box(0,.10,.814,w,.2,.843,0x817b74);
      box(0,.186,.78,w,.087,.72,0xada398);
      for(const side of [-1,1]) {
        box(side*.67,1.52,.62,1.285,2.49,.071,lobbyGlass);
        box(side*.136,1.26,.724,.037,.78,.082,steel);
        box(side*.67,2.32,.68,1.34,.076,.084,trim);
        box(side*3.09,1.51,.61,3.26,2.72,.12,porcelain);
        for(const x of [2.34,3.91]) {
          box(side*x,1.76,.711,1.29,1.56,.111,rail);
          box(side*x,1.76,.78,1.19,1.43,.064,lobbyGlass);
          box(side*x,2.11,.84,1.19,.048,.057,trim);
          box(side*x,.964,.816,1.47,.092,.27,steel);
        }
        for(const x of [1.51,3.12,w/2-.149]) {
          box(side*x,1.47,.953,.303,2.94,.774,0xd7d9d3);
          box(side*x,.16,.96,.321,.321,.787,0x76756c);
        }
      }
      box(0,1.52,.686,.052,2.56,.062,rail);
      box(0,3.18,1.031,w,.99,.698,lobby.color);
      for(const y of [2.679,3.681]) box(0,y,1.338,w,.035,.119,0xbfa56c);
    }
    const pass=facade(...gate),passStart=parts.length;
    // Break up the two uniform walls with formwork seams, aggregate and
    // soft occlusion near the ceiling. These surfaces share the street batch.
    for(const side of [-1,1]) {
      pass.box(side*3.058,1.62,-11.56,.051,3.23,23.1,0xd7d9d3);
      for(const y of [1.04,2.19]) pass.box(side*3.03,y,-11.56,.017,.015,23.1,0x918c83);
    }
    pass.box(0,3.21,-11.56,6.13,.085,23.1,0xd7d9d3);
    for(let i=0;i<6;i++) pass.box(0,3.142,-1.7-i*3.5,6.13,.08,.26,0xb3ada4);
    // Glazed bridge, soffit, paving, shadowed plinths and drain pipes.
    pass.box(0,3.446,.37,6.52,.48,1.19,porcelain);
    pass.box(0,4.977,.492,6.48,2.62,.96,0x253643);
    for(let i=-3;i<=3;i++) {
      pass.box(i*.872,4.955,1.016,.832,2.29,.095,lobbyGlass);
      for(const y of [5.546,4.526]) pass.box(i*.872,y,1.081,.87,.047,.052,trim);
    }
    pass.box(0,6.305,.624,6.59,.39,1.26,porcelain);
    pass.box(0,.036,-11.52,6.13,.046,23.35,0x908f89);
    for(let i=0;i<23;i++) pass.box(0,.061,-.6-i,6,.003,.015,0x696861);
    for(const side of [-1,1]) {
      pass.box(side*3.282,3.24,.39,.494,6.51,1.497,porcelain);
      pass.box(side*3.021,.162,-11.51,.087,.26,23.31,0x5d5b54);
      pass.box(side*2.978,1.62,-.33,.076,3.27,.082,steel);
      for(let i=0;i<6;i++) pass.box(side*3.027,1.64,-1.7-i*3.5,.067,3.25,.049,0x8d8577);
    }
    // Identify the long lining and floor planes by their length. Keep
    // trims, the lintel and glazed upper storey in their usual finishes.
    for(let i=passStart;i<parts.length;i++) {
      const e=parts[i][0].elements;
      if(Math.hypot(e[8],e[10])>22) parts[i][2]=8;
    }
    const streetParts=parts.splice(0);
    for(const [i,store] of world.shops.entries()) {
      if(store.shop.id===924350829) continue; // shares the photo atlas with the street signs
      const {east,north,u,v,width:w,color,kind}=store.shop;
      const {box,panel}=facade(east,north,u,v);
      const meal=kind==='meal',service=kind==='service',dark=0x26383d;
      if(store.shop===lobby) {
        const top=i*128;
        ink.fillStyle='#453349';
        ink.fillRect(0,top,1024,128);
        ink.fillStyle=ink.strokeStyle='#ecd495';
        ink.font='600 81px "Microsoft YaHei",sans-serif';
        ink.fillText('后 勤 服 务 大 厅',536,top+66,627);
        ink.lineWidth=3;
        for(const r of [36,41]) {
          ink.beginPath();ink.arc(141,top+64,r,0,Math.PI*2);ink.stroke();
        }
        ink.font='700 22px Georgia,serif';ink.fillText('UPC',141,top+66);
        panel(0,3.18,1.391,w-.038,.976,2,top+2,1022,top+126);
        continue;
      }
      const h=meal?3.85:3.29,head=h-.96,mid=head/2;
      box(0,mid,.31,w,head,.63,dark);
      box(0,.095,.74,w,.19,.61,0x949c9d);
      box(0,h-.48,.55,w,.96,.79,color);
      box(0,h+.014,.7,w+.09,.092,.74,0xc4c6c2);
      box(0,head-.034,.75,w,.075,.72,0xf1e4cc);
      const y=i*128;
      ink.fillStyle='#'+color.toString(16).padStart(6,'0');
      ink.fillRect(0,y,1024,128);
      ink.fillStyle='#fffaf0';
      const title=store.name.split('（')[0];
      if(meal) {
        for(const x of [26,65,104,898,937,976]) ink.fillRect(x,y,19,128);
        ink.font='italic 900 100px Georgia,serif';
        ink.fillText('KFC',345,y+70,310);
        ink.font='900 87px "Microsoft YaHei",sans-serif';
        ink.fillText('肯 德 基',655,y+66,320);
      } else {
        ink.font=service?'700 76px "Microsoft YaHei",sans-serif':'700 82px "Microsoft YaHei",sans-serif';
        ink.fillText(title,512,y+67,service?3830/w:820);
        for(const x of [38,903]) ink.fillRect(x,y+62,83,5);
      }
      const bw=service?w-.06:Math.min(w-.06,meal?9.6:7.05);
      panel(0,h-.48,.957,bw,.92,3,y+2,1021,y+126);
      const margin=(w-2.08)/2,count=Math.ceil(margin/1.42),bay=margin/count;
      for(const side of [-1,1]) {
        // Central double doors, display panes, transoms and pull handles.
        box(side*.51,mid,.65,.94,head-.16,.075,0x31575c);
        const half=side<0?756:884;
        if(service) {
          const left=side<0?384:512;
          panel(side*.51,mid,.696,.932,head-.17,left+1,906,left+127,1154);
        } else panel(side*.51,mid,.696,.932,head-.17,half,1171,half+126,1666);
        box(side*.115,1.26,.755,.04,.71,.08,white);
        box(side*.51,head-.44,.729,1,.061,.066,steel);
        box(side*(w/2-.076),mid,.7,.155,head,.28,meal?color:white);
        for(let j=0;j<count;j++) {
          const x=side*(1.04+(j+.5)*bay);
          box(x,mid,.637,bay-.074,head-.21,.042,j%2?0x43636a:0x365860);
          if(service) {
            const left=side<0?(2-j)*128:(5+j)*128;
            panel(x,mid,.663,bay-.077,head-.215,left+1,906,left+127,1154);
          } else if(kind==='market') {
            panel(x,mid+.635,.663,bay-.077,head-1.485,757,1172,1010,1277);
          } else {
            const start=(side<0?j%2:1-j%2)?884:757;
            panel(x,mid,.663,bay-.077,head-.215,start,1172,start+126,1668);
          }
          box(x,head-.415,.682,bay,.059,.081,dark);
          box(x,.81,.695,bay,.075,.055,0xb3c8be);
          if(service) {
            // Frosted privacy band and lower kick plate on the service windows.
            box(x,.93,.696,bay-.09,.32,.034,0x9baeb2);
            box(x,.186,.697,bay-.09,.19,.035,steel);
            if(j===0 && side>0) {
              box(x,1.53,.698,bay*.39,.47,.035,0xe6e4d9);
              box(x,1.69,.72,bay*.32,.067,.012,color);
              for(let l=0;l<3;l++) box(x,1.59-l*.064,.72,bay*(.27-.032*l),.018,.012,steel);
            }
          } else if(j===0 && (side===1 || meal)) {
            box(x,1.49,.72,bay*.64,1.1,.049,0xf2e4c8);
            if(meal) {
              const left=752+(side>0?134:0);
              panel(x,1.49,.758,bay*.62,1.07,left+2,1702,left+128,1910);
            } else {
              box(x,1.79,.751,bay*.52,.36,.033,color);
              for(let l=0;l<3;l++) box(x,1.46-l*.106,.75,bay*(.45-.08*l),.041,.037,steel);
            }
          } else if(kind==='market') {
            for(let l=0;l<3;l++) box(x,.42+l*.41,.7,bay-.08,.083,.043,0x8f9e95);
          }
        }
      }
      // Slender lighting strip under the canopy. The tinted upper panes
      // catch sky highlights while the warm shelves sit below the transom.
      panel(0,head-.127,.848,w-.28,.045,765,1945,1001,2014);
      for(const side of [-1,1]) {
        for(let j=0;j<count;j++) {
          const x=side*(1.04+(j+.5)*bay);
          box(x,head-.23,.687,bay-.101,.26,.022,0x657d7d);
          if(kind==='market' && !(j===0 && side===1)) {
            const tins=[0x936e3b,0x8c4334,0x607348,0xc29759,0x6b8786];
            for(let r=0;r<3;r++) for(let t=-3;t<=3;t++) {
              const hue=tins[(t+3+j*3+r*2)%tins.length];
              box(x+t*bay*.123,.57+.41*r,.687,.097,.238+.035*(t%2),.028,hue);
            }
          }
          if(meal && side>0 && j>0) {
            box(x,1.73,.679,bay-.1,.058,.04,0x987b54);
            for(const t of [-1,1]) {
              box(x+t*.28,1.22,.678,.363,.26,.036,0x87563e);
              box(x+t*.28,1.06,.68,.043,.33,.043,deep);
              box(x+t*.28,1.3,.705,.366,.026,.034,0xd0925e);
            }
          }
        }
      }
      if(meal) {
        for(let j=0;j<13;j++) box(-w/2+.19+j*.179,mid,.795,.072,head,.196,0x9e5b35);
        box(w*.32,2.73,1.03,2.96,.146,1.15,color);
      }
    }

    function inscription(i,name,e,n,u,v,width,height,english) {
      const {box,panel}=facade(e,n,u,v);
      const left=i*248,top=1168;
      const h=height*.54;
      box(0,height/2,.48,width,height,1.14,0xd4d5cb);
      ink.fillStyle='#e5e6dc';ink.fillRect(left,top,240,870);
      ink.fillStyle='#175457';
      ink.font='bold 128px KaiTi,"Microsoft YaHei",sans-serif';
      const chars=Array.from(name);
      chars.forEach((c,j)=>ink.fillText(c,left+92,top+52+700*(j+.5)/chars.length,148));
      if(english) {
        ink.save();
        ink.translate(left+193,top+418);ink.rotate(Math.PI*.5);
        ink.font='bold 43px Arial,sans-serif';ink.fillText(english,0,0,745);
        ink.restore();
      }
      panel(0,height-.9-h*.5,1.064,Math.min(width-.2,h*.286),h,left+2,top+2,left+238,top+868);
    }
    // South Teaching Building, west frontage and the vertical glazed stair
    // with a visible diagonal stringer to the left of the building name.
    inscription(0,'南教楼',41.47,254,-.009,-1,5.41,24.8,'South Teaching Building');
    inscription(1,'文理楼',46.55,54,-.062,-.998,8.1,20.5,'Arts & Science Building');
    const west=facade(41.4,259.5,-.009,-1);
    west.box(0,12,.58,5.75,24,.9,pane);
    for(let j=0;j<5;j++) {
      west.box(0,.51+j*4.7,1.07,5.8,.15,.13,steel);
      for(let k=0;k<12;k++) west.box((k-5.5)*.41,1.1+j*4.7+k*.31,1.09,.425,.166,.098,0x8da8a3);
    }
    for(let j=0;j<=5;j++) west.box((j-2.5)*1.12,12,1.16,.079,23.94,.142,steel);
    // Deep white frames around three runs of classroom windows.
    const south=facade(61,234.3,.9997,.025);
    for(const [x,w] of [[14,23.5],[43,28],[75,22]]) {
      for(const side of [-1,1]) south.box(x+w*.5*side,11.8,1,.91,14.5,1.73,white);
      for(const y of [4.58,18.93]) south.box(x,y,1,w+.9,.94,1.74,white);
    }
    const humanities=facade(56.3,41.6,1,-.001);
    for(const h of [4.45,8.61,12.75,16.86,21.02]) {
      humanities.box(36,h,.88,71.65,.45,1.74,white);
      humanities.box(36,h+.68,1.69,71.6,.084,.119,steel);
      for(let j=0;j<33;j++) humanities.box(1+j*2.18,h+.33,1.69,.053,.68,.073,steel);
    }
    for(let i=0;i<=11;i++) humanities.box(1+6.4*i,12.68,1,.48,16.8,1.49,white);

    if(root.children.some(g=>g.userData.yifu)) {
      inscription(2,'逸夫实验楼',-80.46,44.2,-.024,1,4.8,19.55,'');
      // The glass drum follows vertices 21–29 of the surveyed hall. A
      // sloping skylight with a rim and parallel glazing bars closes it.
      const arc=[[-59.1,115.7],[-58.3,112.5],[-55.8,109.4],[-52.9,107.8],
        [-49.5,107.6],[-46.2,109.1],[-43.9,111.9],[-42.3,114.7],[-42.1,117]];
      for(let j=1;j<arc.length;j++) {
        const [x,y]=arc[j-1],[a,b]=arc[j],w=Math.hypot(a-x,b-y);
        const {box}=facade((x+a)/2,(y+b)/2,(a-x)/w,(b-y)/w);
        const h=10.75+(x+a+101.2)*.078;
        box(0,h/2,.37,w+.05,h,.56,0x488280);
        for(const f of [-.5,0,.5]) box(f*w,h/2,.72,.117,h,.16,white);
        for(const level of [1,2.75,4.65,6.22,8.35]) box(0,level,.68,w+.28,.093,.155,steel);
        for(const level of [4.41,9.21]) box(0,level,.71,w+.31,.4,.58,white);
        box(0,h,.686,w+.29,.47,.54,white);
      }
      const glass=new T.Mesh(new T.CylinderGeometry(8.78,8.78,.37,64),
        new T.MeshPhongMaterial({color:0x8dc9bf,shininess:52,specular:0xddecf3}));
      glass.name='逸夫会议中心 · 斜面玻璃顶';
      glass.rotation.z=.155;
      glass.position.set(-50.6,10.76,-116.1);
      const rim=new T.Mesh(new T.TorusGeometry(8.75,.23,8,64),new T.MeshLambertMaterial({color:white}));
      rim.rotation.x=Math.PI/2;
      glass.add(rim);
      frame.add(glass);
      const front=facade(-50.6,116.1,1,0);
      for(let j=-7;j<=7;j++) {
        const s=j*1.12;
        front.box(s,11+s*.156,0,.069,.06,Math.sqrt(8.58**2-s*s)*2,0x6a9a9f);
      }
      for(const x of [-56,-51,-46]) front.box(x+50.6,10, -5.5,.23,1.9,.28,white);
      const lab=facade(-101,63,-.022,1);
      for(let j=0;j<31;j++) {
        // Treads rise from the courtyard to the first raised landing.
        const rise=(j+1)*.141;
        lab.box(10.8,rise,15.79-.42*j,16.6,.044,.096,0xd6d6cd);
        for(const s of [2.4,10.8,19.2]) lab.box(s,rise+.31,15.65-.42*j,.27,.66,.44,white);
      }
      for(const x of [-98,-88]) for(const n of [43.4,60.95]) front.box(x+50.6,3.8,116.1-n,.63,7.6,.63,white);
      // Continuous sunshades on the high portion only.
      const diag=facade(-101.1,87.5,.692,.722);
      for(let j=1;j<5;j++) {
        const y=j*3.8;
        diag.box(19.3,y,1.1,38.6,.47,2.27,white);
        diag.box(19.3,y+.68,2.09,38.6,.064,.105,steel);
        lab.box(12.1,y,1.05,24.4,.48,2.25,white);
        for(let k=0;k<23;k++) diag.box(1+k*1.66,y+.34,2.09,.066,.72,.08,steel);
      }
      // Rectangular roof lantern between the light well and the staircase.
      front.box(-73.4,19.41,49,5.9,.94,17.6,0x567982);
      for(let j=0;j<=12;j++) front.box(-73.4,19.9,40.3+j*1.45,6.02,.12,.095,white);
      const auditorium=facade(-33.5,127.1,0,1);
      for(let j=0;j<3;j++) auditorium.box(6.6,3.12+1.51*j,.52,6.74,.72,.49,deep);
    }

    // The lower end of the tower has a narrow vertical strip of windows,
    // not a second clock. Follow the same four surveyed edges as alignClock.
    const tower=[[-64.918,157.992],[-59.62,157.562],[-59.386,162.627],[-64.552,162.931]];
    for(let j=0;j<4;j++) {
      const [x,y]=tower[j],[a,b]=tower[(j+1)%4],w=Math.hypot(a-x,b-y);
      const {box}=facade((x+a)*.5,(y+b)*.5,(a-x)/w,(b-y)/w);
      box(0,17.17,.034,w-.08,34.28,.15,0xc5c9c3);
      for(let k=0;k<10;k++) box(0,1.19+k*3.42,.128,w-.09,.027,.047,0x959fa3);
      if(j%2===0) {
        box(-.4,18.2,.126,1.56,30.87,.17,0x456573);
        for(let k=0;k<10;k++) box(-.4,2.85+k*3.41,.239,1.68,.166,.162,0xc1c8c7);
        box(-.41,18.17,.231,.071,30.83,.083,steel);
      }
      for(const y of [34.37,40.13]) box(0,y,.08,w+.16,.22,.24,white);
    }

    // One clear sidewalk in front of the west elevation of Yulan. The
    // opposite kerb and junction to Beiyou Road are left untouched.
    const street=facade(-232.3,669.25,-.02033,-.99979);
    street.box(0,.027,1.69,29.46,.112,3.26,0xb3aea1);
    street.box(0,.071,3.34,29.5,.103,.18,0xd6d2c3);
    for(let i=0;i<24;i++) street.box(-14.39+i*1.25,.089,1.71,.018,.009,3.19,0x797c76);
    for(let j=0;j<3;j++) street.box(0,.089,1.04+j*.78,29.41,.009,.017,0x80847f);
    for(const s of [-11.8,2.66,13.63]) {
      for(const x of [-.36,.36]) street.box(s+x,.434,2.81,.058,.67,.058,steel);
      street.box(s,.772,2.81,.775,.065,.068,steel);
    }

    const mesh=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshLambertMaterial(),parts.length);
    parts.forEach(([m,color],i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,new T.Color(color));});
    // Use the size of each instance to give long pillars and narrow stair
    // nosings the same millimetre-scale highlights, in one draw call.
    mesh.material.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,{stoneGrain:{value:textures.stone},wet:sky.wet});
      shader.vertexShader='varying vec3 frameSite,frameSize,frameLocal;\n'+
        shader.vertexShader.replace('#include <begin_vertex>',`
          #include <begin_vertex>
          frameSize=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
          frameLocal=position;
          frameSite=(instanceMatrix*vec4(position,1.)).xyz;
        `);
      shader.fragmentShader='varying vec3 frameSite,frameSize,frameLocal; uniform sampler2D stoneGrain; uniform float wet;\n'+
        shader.fragmentShader.replace('#include <color_fragment>',`
          #include <color_fragment>
          vec3 d=(.5-abs(frameLocal))*frameSize;
          float edge=min(max(d.x,d.y),min(max(d.y,d.z),max(d.x,d.z)));
          float aa=clamp(fwidth(edge),.001,.05);
          float rim=(1.-smoothstep(.001,.007+aa,edge))*min(1.,.009/aa);
          vec2 st=vec2(frameSite.x+frameSite.z,frameSite.y-.47*frameSite.z);
          float grains=texture2D(stoneGrain,st*1.41).r;
          float low=texture2D(stoneGrain,st*.36).r;
          float exposure=smoothstep(-.5,-.08,frameLocal.y);
          float toe=smoothstep(.02,.52,frameSite.y);
          float mineral=smoothstep(.17,.48,diffuseColor.r);
          diffuseColor.rgb*=1.+mineral*((grains-.5)*.29+(low-.5)*.20-.12*(1.-exposure));
          diffuseColor.rgb*=(.73+.27*toe)*(1.+rim*.18)*(1.-wet*.16);
        `);
    };
    mesh.name='门厅、廊柱和街边店面';
    mesh.castShadow=mesh.receiveShadow=true;
    frame.add(mesh);
    const finishes=new Map([
      [0xf7e5ba,-3],[acFace,-1],[sunGlass,-2],[renderBlue,2],[clay,1],[porcelain,2],[chalk,2],[0xd7d9d3,2],[0x908f89,2],[0x536463,2],[0xd8d6cb,2],
      [unlitGlass,3.47],[lobbyGlass,3.3],[slate,3],[deep,3],[smoked,3],[0x27404d,3],[bronzeGlass,4],[0x394f5a,4],
      [steel,5],[rail,5],[trim,5],[0xc3cbce,5],[bronze,6],[0x273039,7],
    ]);
    const trimGeo=mesh.geometry.clone();
    trimGeo.setAttribute('finish',new T.InstancedBufferAttribute(
      Float32Array.from(streetParts,([,tint,override])=>override??finishes.get(tint)??0),1));
    const detail=new T.InstancedMesh(trimGeo,streetFinish(T,sky,textures),streetParts.length);
    streetParts.forEach(([m,color],i)=>{detail.setMatrixAt(i,m);detail.setColorAt(i,new T.Color(color));});
    detail.name='荟萃路口 · 餐厅廊架与公寓阳台';
    detail.castShadow=detail.receiveShadow=true;
    frame.add(detail);
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(labels,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    g.setIndex(indices);g.computeVertexNormals();
    const map=new T.CanvasTexture(sheet);
    map.colorSpace=T.SRGBColorSpace;
    map.anisotropy=4;
    const mat=new T.MeshLambertMaterial({map,emissiveMap:map,emissive:0x878787});
    const signs=new T.Mesh(g,mat);
    signs.name='店招与楼名';
    frame.add(signs);
    // Let the shop lights pick up as daylight fades.
    return {setDaylight(day) { mat.emissiveIntensity=3.5-2.68*day; }};
  }

  window.PixelFrontages={refit,build,approach,junctionPosts,bollards,lights};
})();
