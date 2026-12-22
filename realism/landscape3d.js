// Outdoor materials for the Tangdaowan walk. All texture inputs work offline.
(() => {
  'use strict';
  async function load(T) {
    const loader = new T.TextureLoader();
    const textures = {};
    await Promise.all(Object.entries(window.CampusTextures).map(async ([key, url]) => {
      const map = await loader.loadAsync(url);
      map.wrapS = T.RepeatWrapping;
      if (key !== 'day' && key !== 'sunset') map.wrapT = T.RepeatWrapping;
      if (key === 'crowns') map.flipY = false; // atlas rows run from trunk to crown
      map.anisotropy = key === 'road' || key === 'turf' ? 4 : 1;
      textures[key] = map;
    }));
    return textures;
  }

  const skyShader = `
    varying vec3 dir;
    uniform vec3 horizon,sunDir;
    uniform float day,dusk,cloudCover;
    uniform sampler2D clearSky,eveningSky;
    float randomCell(vec2 p) {return fract(sin(dot(p,vec2(27.87,17.91)))*4536.51);}
    // A distant, atmospheric backdrop outside the playable campus. Leave the
    // view down the bay open and fade the skyline into the hills in mist.
    vec3 skyline(vec3 color,float az,float y,float row,float bay) {
      float x=az*row+row*.137;
      float key=mod(floor(x),row);
      float seed=randomCell(vec2(key,row));
      // Vary block heights by neighbourhood. A few towers rise above a
      // much lower urban edge instead of forming a continuous high wall.
      float cluster=.5+.28*sin(key*1.12)+.22*cos(key*.43+row);
      float core=smoothstep(.22,.79,cluster);
      float height=-.024+.018*seed+core*(.014+.052*seed*seed);
      float width=.45+.48*randomCell(vec2(row,key));
      float u=fract(x);
      height+=.003*step(.25*width,u)*step(u,.7*width);
      if (u>width || y>height || y<-.15 || seed<.19) return color;
      float face=step(u,width*.28);
      vec2 panes=vec2(u*14.,(height-y)*312.);
      vec2 edge=abs(fract(panes)-.5);
      float glass=1.-smoothstep(.23,.42,max(edge.x,edge.y));
      vec3 base=horizon*(.55+.10*seed+.16*face-.13*glass);
      float lights=step(.75,randomCell(floor(panes)+key))*glass;
      base+=vec3(1.,.6,.27)*lights*(1.-day)*.18;
      float density=(1.-bay)*(1.-cloudCover)*smoothstep(-.115,-.017,y);
      return mix(color,base,density*(row>200.?.46:.71));
    }
    void main() {
      vec3 d=normalize(dir);
      float angle=atan(-d.z,d.x);
      float az=angle*.15915494;
      float h=clamp(d.y,0.,1.);
      float y=asin(h)*.63661977;
      vec3 blue=textureLod(clearSky,vec2(.42-az,y),0.).rgb;
      vec3 gold=textureLod(eveningSky,vec2(.68-az,y),0.).rgb;
      vec3 stars=mix(vec3(.45,.25,.35),vec3(.038,.076,.19),1.-exp(-6.*h));
      stars*=.68+.74*gold;
      float point=fract(sin(dot(floor(d*550.),vec3(35.7,118.3,6.4)))*12423.7);
      stars+=step(.9993,point)*smoothstep(.12,.6,h)*.53;
      vec3 sky=mix(stars,mix(blue,gold,dusk),day);
      // After sunset, keep illuminated clouds above a cool violet horizon.
      float twilight=4.*day*(1.-day)*dusk;
      vec3 afterglow=mix(vec3(.95,.52,.4),vec3(.28,.24,.43),smoothstep(.0,.255,h));
      afterglow*=.59+.77*gold;
      sky=mix(sky,afterglow,.63*twilight);
      sky=mix(sky,vec3(dot(sky,vec3(.26,.58,.16)))*vec3(.85,.94,1.),cloudCover);
      vec3 col=mix(horizon,pow(sky,vec3(2.2)),smoothstep(-.018,.185,d.y));
      // Integer harmonics keep both the height and slope continuous at ±π.
      float ridge=.033+.016*sin(angle*7.)+.009*sin(angle*15.)+.003*sin(angle*51.)+.0014*sin(angle*132.);
      float foothills=.01+.009*cos(angle*9.)+.006*cos(angle*26.)+.002*sin(angle*84.);
      col=mix(horizon*vec3(.73,.78,.86),col,smoothstep(ridge-.002,ridge+.002,d.y));
      col=mix(horizon*vec3(.48,.56,.69),col,smoothstep(foothills-.002,foothills+.002,d.y));
      col=mix(col,horizon,smoothstep(.0,.065,-d.y));
      if (d.y<.11) {
        float bay=smoothstep(.38,.75,dot(d.xz,vec2(.593,.805)));
        col=skyline(col,az,d.y,218.,bay);
        col=skyline(col,az,d.y,143.,bay);
        // Low roofs and a broken tree line connect the skyline with the
        // campus. The bay stays open towards the sea.
        float roof=-.039+.021*randomCell(vec2(mod(floor(az*445.),445.),6.));
        float edge=-.044+.006*sin(angle*25.)+.0035*cos(angle*125.)+.0015*sin(angle*529.);
        float band=(1.-bay)*(1.-cloudCover)*smoothstep(-.146,-.043,d.y);
        col=mix(col,horizon*.71,band*(1.-smoothstep(roof-.0008,roof+.0008,d.y))*.65);
        col=mix(col,horizon*vec3(.48,.59,.55),band*(1.-smoothstep(edge-.001,edge+.001,d.y))*.53);
      }
      // At drone height the mapped town replaces the distant silhouettes.
      col=mix(col,horizon,(1.-smoothstep(-.085,.006,d.y))*smoothstep(25.,135.,cameraPosition.y));
      // The far clipping plane hides the lower part of the sky sphere.
      // Match the fog colour at this moving horizon instead of cutting off
      // the silhouettes along a floating ruler-straight edge in aerial views.
      float limit=-max(0.,cameraPosition.y)/1950.;
      col=mix(horizon,col,smoothstep(limit-.006,limit+.035,d.y));
      float mu=max(0.,dot(d,sunDir));
      col+=mix(vec3(1.,.94,.84),vec3(1.,.43,.16),dusk)*day*(1.-cloudCover)*
        ((.09+.30*dusk)*pow(mu,14.)+(.28+.45*dusk)*pow(mu,220.)+2.3*pow(mu,3500.)*smoothstep(.55,.84,day));
      gl_FragColor=vec4(col,1.);
      #include <colorspace_fragment>
    }`;

  // Crossed, slightly inclined branch layers share a real 3D trunk. Their
  // offsets stay fixed in world space, so walking around a tree reveals depth.
  function grove(T, scene, trees, textures, sky, wind, strength) {
    const cells = new Map();
    const hue = { value: new T.Color() };
    const petals = {value:1};
    const mat = new T.MeshBasicMaterial({
      map:textures.crowns, vertexColors:true, side:T.DoubleSide, alphaTest:.39,
    });
    mat.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, { breeze:strength, clock:wind, hue, petals, day:sky.day, dusk:sky.dusk });
      shader.vertexShader = 'uniform float clock,breeze;\n' + shader.vertexShader.replace(
        '#include <begin_vertex>', `#include <begin_vertex>
          float tip=fract(uv.y*2.);
          transformed.x+=tip*tip*breeze*sin(clock+position.x*.34+position.z*.21);
          transformed.z+=tip*breeze*.46*sin(clock*1.3+position.y*.52+position.x);`);
      shader.fragmentShader = 'uniform float day,dusk,petals; uniform vec3 hue;\n' + shader.fragmentShader.replace(
        '#include <map_fragment>', `
          vec4 branch=texture2D(map,vMapUv);
          float leaf=smoothstep(.27,.84,branch.g);
          float y=fract(vMapUv.y*2.);
          float light=(.20+1.58*branch.r*branch.r)*(.58+.75*branch.b)*(.58+.66*y);
          vec3 sun=mix(vec3(.12,.16,.28),mix(vec3(1.02,1.,.92),vec3(1.05,.58,.43),dusk),day);
          vec3 pigment=vColor.rgb;
          if(pigment.r>.72 && pigment.g>.24) pigment=mix(vec3(.18,.32,.065),pigment,petals);
          diffuseColor.rgb=mix(vec3(.12,.067,.034),pigment*hue,leaf)*light*sun;
          diffuseColor.a=branch.a*leaf*smoothstep(.21,.31,y);
        `).replace('#include <color_fragment>', '');
    };
    let seed=2149;
    const random=()=>(seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296;
    const colors=[0x537f3e,0x789444,0x507c4c,0x6e943f,0x396f4d,0x82984b];
    // Use tapered wood in the near field. The atlas contains painted trunks
    // which form dark wedge shapes when multiple crown layers intersect.
    const limbs=[];
    const color=new T.Color();
    for (const tree of trees) {
      const {x,z,base,length} = tree;
      const id = Math.floor(x/84)*4096+Math.floor(z/84);
      if (!cells.has(id)) cells.set(id,{p:[],uv:[],c:[],idx:[]});
      const {p,uv,c,idx} = cells.get(id);
      const shrub=tree.kind==='hedge' || tree.kind==='flowers';
      const height = Math.min(19, length*(2.22+random()*.31));
      const width = height*(shrub ? 1.74 : 1.04+random()*.34);
      color.set(colors[Math.floor(random()*colors.length)]).multiplyScalar(.87+random()*.27);
      if (tree.kind==='blossom') color.set(random()<.54 ? 0xe99b96 : 0xffc1b4);
      if (tree.kind==='flowers') color.set(random()<.54 ? 0xda4830 : 0xdd3428);
      const angle = random()*Math.PI;
      if (!shrub) limbs.push({x,z,base,length,angle});
      for (let k=0;k<(shrub ? 3 : 6);k++) {
        const twig=k>=3;
        const a = angle+(twig ? (k-3)*Math.PI*2/3+.51 : k*Math.PI/3);
        const dx=Math.cos(a), dz=Math.sin(a);
        const tile=Math.floor(random()*4);
        const start=p.length/3;
        const lean=(random()-.5)*.21;
        const size=width*(twig ? .51 : .9+random()*.16);
        const branchHeight=.11+random()*.14;
        for (const [u,v] of [[0,0],[1,0],[1,1],[0,1]]) {
          const side=(u-.5)*size;
          const across=twig ? (.22-.095*v)*width : lean*(v-.34)*height;
          const elevation=shrub ? (v-.34) : twig ? branchHeight+.67*v : v;
          p.push(x+dx*side-dz*across,base+height*elevation,z+dz*side+dx*across);
          const atlasY=.004+.992*v;
          uv.push(((tile%2)+.004+.992*u)*.5,((tile>>1)+atlasY)*.5);
          c.push(color.r,color.g,color.b);
        }
        idx.push(start,start+1,start+2,start,start+2,start+3);
      }
    }
    const groups=[];
    for (const {p,uv,c,idx} of cells.values()) {
      const g=new T.BufferGeometry();
      for (const [name,values,size] of [['position',p,3],['uv',uv,2],['color',c,3]])
        g.setAttribute(name,new T.Float32BufferAttribute(values,size));
      g.setIndex(idx);
      g.computeBoundingBox();
      const mesh=new T.Mesh(g,mat);
      mesh.castShadow=true;
      scene.add(mesh);
      groups.push(mesh);
    }
    const wood=new T.InstancedMesh(new T.CylinderGeometry(.23,1,1,6,1,true),
      new T.MeshLambertMaterial({color:0x554337}),limbs.length*3);
    wood.name='树干分叉';
    wood.frustumCulled=false;
    wood.castShadow=wood.receiveShadow=true;
    wood.count=0;
    scene.add(wood);
    const near=new T.Vector3(Infinity,0,Infinity);
    const up=new T.Vector3(0,1,0),axis=new T.Vector3(),mid=new T.Vector3();
    const size=new T.Vector3(),m=new T.Matrix4(),rotation=new T.Quaternion();
    function updateLimbs(anchor) {
      if (near.distanceToSquared(anchor)<100) return;
      near.copy(anchor);
      wood.count=0;
      for (const {x,z,base,length,angle} of limbs) {
        if ((x-anchor.x)**2+(z-anchor.z)**2>112**2) continue;
        for(let k=0;k<3;k++) {
          const a=angle+k*2.094;
          const radius=Math.min(.088,length*.027);
          const spread=length*(.44+.08*Math.cos(3*a+angle));
          axis.set(spread*Math.cos(a),length*(.59-.062*k),spread*Math.sin(a));
          mid.set(x,base+length*(.52+.113*k),z).addScaledVector(axis,.5);
          size.set(radius,axis.length(),radius);
          rotation.setFromUnitVectors(up,axis.normalize());
          wood.setMatrixAt(wood.count++,m.compose(mid,rotation,size));
        }
      }
      wood.instanceMatrix.clearUpdateRanges();
      if (wood.count) wood.instanceMatrix.addUpdateRange(0,wood.count*16);
      wood.instanceMatrix.needsUpdate=true;
      wood.visible=wood.count>0;
    }
    return (anchor,reach,season) => {
      updateLimbs(anchor);
      petals.value=season==='spring' ? 1 : season==='summer' ? .69 : 0;
      if (season==='autumn') hue.value.setRGB(2.95,.69,.29);
      else if (season==='spring') hue.value.setRGB(1.24,1.19,.91);
      else if (season==='winter') hue.value.setRGB(1.98,1.48,2.7);
      else hue.value.setRGB(1,1,1);
      for (const mesh of groups) mesh.visible=mesh.geometry.boundingBox.distanceToPoint(anchor)<reach;
    };
  }

  function facade(mat, sky, textures) {
    const glass=/玻璃|glass/.test(mat.name);
    const photo=/实景入口/.test(mat.name);
    if (!glass && !photo && !/^(brick|stone|concrete|cream|white|frame)$/.test(mat.name)) return;
    mat.customProgramCacheKey=()=>glass?'pane':photo?'photo':'mineral';
    mat.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,{day:sky.day,dusk:sky.dusk,wall:{value:textures.stone}});
      shader.vertexShader='varying vec3 site;\n'+shader.vertexShader.replace('#include <project_vertex>',
        'site=(modelMatrix*vec4(transformed,1.)).xyz;\n#include <project_vertex>');
      shader.fragmentShader='varying vec3 site; uniform float day,dusk; uniform sampler2D wall;\n'+
        shader.fragmentShader.replace('#include <emissivemap_fragment>',`
          #include <emissivemap_fragment>
          vec2 plane=vec2(site.x*.804-site.z*.593+site.x*.593+site.z*.804,site.y);
          float grain=texture2D(wall,plane*.22).r;
          diffuseColor.rgb*=(.86+.26*grain)*mix(.62,1.,smoothstep(.0,2.8,site.y));
          ${glass||photo?`
          vec2 cell=plane/vec2(3.18,3.45);
          vec2 inside=abs(fract(cell)-.5);
          float pane=${glass?'1.':'(1.-smoothstep(.09,.32,diffuseColor.g))*smoothstep(-.015,.04,diffuseColor.b-diffuseColor.r)'};
          float room=fract(sin(dot(floor(cell),vec2(12.73,25.97)))*3752.);
          float frame=1.-smoothstep(.393,.452,max(inside.x,inside.y));
          float lit=pane*frame*smoothstep(.52,.57,room)*smoothstep(1.5,3.6,site.y);
          vec3 warmth=mix(vec3(1.,.51,.21),vec3(.91,.83,.67),smoothstep(.83,.99,room));
          totalEmissiveRadiance+=lit*warmth*(1.-day*.99+dusk*.3)*(.45+room*.5);
          totalEmissiveRadiance+=pane*vec3(.028,.062,.11)*day*(.35+.65*smoothstep(2.,22.,site.y));
          `:''}
        `);
    };
  }
  // WGS84, OSM node 8629536331. The original 2D water polygon was
  // closed across the bottom of the minimap, north of the wheel.
  const wheelLonLat = [120.1692199,35.9336639];
  function bayLayout(geo,world) {
    const sea=world.areas.find(a=>a.coastline);
    const line=sea.points.slice(0,-2).map(([x,y])=>geo.to3D({x,y}));
    const outline=line.map(p=>[p.x,p.z]);
    outline.push([1800,-280],[1800,3000],[-1107,3000]);
    const segments=[];
    for (let i=1;i<line.length;i++) {
      const a=line[i-1], b=line[i];
      if (a.z>1430 || a.x>714 || (a.z>890 && a.z<982)) continue;
      const length=Math.hypot(b.x-a.x,b.z-a.z);
      if (length<.1) continue;
      const dx=(b.x-a.x)/length,dz=(b.z-a.z)/length;
      const at=(along,inland)=>[a.x+dx*along+dz*inland,a.z+dz*along-dx*inland];
      segments.push({at,length});
    }
    return {center:geo.fromLonLat(...wheelLonLat),sea,outline,segments};
  }

  function waterfront(T,scene,layout,sky,textures) {
    const wheel=new T.Group(), rotor=new T.Group();
    wheel.position.copy(layout.center);
    wheel.position.y=35.5;
    // 65 m overall wheel diameter and 68 m to the highest cabin.
    wheel.scale.setScalar(32.5/39.3);
    wheel.rotation.y=1.08;
    scene.add(wheel);
    wheel.add(rotor);
    const steel=new T.MeshLambertMaterial({color:0xa6a8a5});
    const rim=new T.MeshLambertMaterial({color:0xfbf1dc});
    const pod=new T.MeshLambertMaterial({color:0x263c52});
    const trim=new T.MeshLambertMaterial({color:0xbcb3a1});
    const cables=new T.MeshLambertMaterial({color:0xbab4ae});
    const plinth=new T.Mesh(new T.CylinderGeometry(20,23,5,36),steel);
    plinth.position.y=-39.7;
    wheel.add(plinth);
    const deck=new T.Mesh(new T.CylinderGeometry(21.5,21.5,.55,48),trim);
    deck.position.y=-37.4;
    wheel.add(deck);
    for (const y of [-41,-39.75,-38.4]) {
      const band=new T.Mesh(new T.TorusGeometry(20+(-37-y)*.6,.17,6,64),trim);
      band.position.y=y;
      band.rotation.x=Math.PI/2;
      wheel.add(band);
    }
    for (const z of [-1.65,1.65]) {
      const ring=new T.Mesh(new T.TorusGeometry(37,.42,6,120),rim);
      ring.position.z=z;
      rotor.add(ring);
    }
    const vec=(x,y,z)=>new T.Vector3(x,y,z);
    function bars(parent,pairs,material) {
      const mesh=new T.InstancedMesh(new T.CylinderGeometry(1,1,1,6),material,pairs.length);
      const pose=new T.Object3D(),up=vec(0,1,0);
      pairs.forEach(([a,b,r],i)=>{
        pose.position.lerpVectors(a,b,.5);
        pose.scale.set(r,a.distanceTo(b),r);
        pose.quaternion.setFromUnitVectors(up,b.clone().sub(a).normalize());
        pose.updateMatrix();
        mesh.setMatrixAt(i,pose.matrix);
      });
      parent.add(mesh);
    }
    const supports=[],spokes=[];
    for (const s of [-1,1]) for (const t of [-1,1])
      supports.push([vec(0,0,s*4),vec(16*t,-38,s*9),.96]);
    bars(wheel,supports,steel);
    const hub=new T.Mesh(new T.CylinderGeometry(3,3,10,24),rim);
    hub.rotation.x=Math.PI/2;
    wheel.add(hub);
    const cabins=new T.InstancedMesh(new T.CylinderGeometry(1.36,1.28,1.75,10),pod,36);
    const caps=new T.InstancedMesh(new T.CylinderGeometry(1.35,1.47,.43,10),trim,72);
    const struts=new T.InstancedMesh(new T.BoxGeometry(.105,2.1,.105),trim,144);
    wheel.add(cabins,caps,struts);
    for (let i=0;i<36;i++) {
      const color=new T.Color([0xe1493c,0xf7b930,0x619ebc,0xe7809a,0x65b28e][i%5]);
      for (let j=0;j<2;j++) caps.setColorAt(i*2+j,color);
    }
    const circle=(angle,r,z)=>vec(r*Math.cos(angle),r*Math.sin(angle),z);
    for (let i=0;i<72;i++) {
      const a=i*Math.PI/36;
      spokes.push([circle(a,37,-1.65),circle(a,37,1.65),.21]);
      if (i%2===0) for (const side of [-1,1])
        spokes.push([circle(a,37,1.65*side),circle(a+.3*side,2,side*4),.106]);
    }
    bars(rotor,spokes,cables);
    const transform=new T.Matrix4();
    const clock={value:0};
    const water=new T.ShaderMaterial({
      side:T.DoubleSide, uniforms:{...sky,clock,waves:{value:textures.turf},wheelPos:{value:wheel.position}},
      vertexShader:`
        varying vec3 place;
        void main(){
          place=(modelMatrix*vec4(position,1.)).xyz;
          gl_Position=projectionMatrix*viewMatrix*vec4(place,1.);
        }`,
      fragmentShader:`
        uniform sampler2D clearSky,eveningSky,waves;
        uniform vec3 horizon,sunDir,wheelPos;
        uniform float clock,day,dusk;
        varying vec3 place;
        void main(){
          vec3 view=normalize(cameraPosition-place);
          vec2 uv=place.xz*vec2(.009,.045);
          float noise=texture2D(waves,uv+clock*.009).r+texture2D(waves,uv.yx*.63-clock*.012).r-1.;
          vec3 ref=reflect(-view,normalize(vec3(.065*noise,1.,.17*noise)));
          float az=atan(-ref.z,ref.x)*.15915494;
          float h=asin(clamp(ref.y,0.,1.))*.63662;
          vec3 skies=mix(texture2D(clearSky,vec2(.42-az,h)).rgb,
                         texture2D(eveningSky,vec2(.68-az,h)).rgb,dusk);
          vec3 tint=mix(vec3(.084,.05,.12),skies*skies,day);
          vec3 col=mix(vec3(.022,.12,.16)*(.25+.75*day),tint,.22+.58*pow(1.-view.y,3.));
          vec3 toWheel=wheelPos-place;
          float along=dot(toWheel,ref);
          float radial=length(toWheel-along*ref);
          col+=vec3(1.,.72,.36)*exp(-abs(radial-31.)*.32)*step(0.,along)*(1.-day+.14*dusk);
          col+=vec3(1.,.74,.53)*pow(max(0.,dot(ref,sunDir)),185.)*day;
          gl_FragColor=vec4(mix(col*(1.+noise*.42),horizon,smoothstep(320.,920.,distance(place,cameraPosition))),1.);
          #include <colorspace_fragment>
        }`,
    });
    const coast = new T.Group();
    scene.add(coast);
    const lights=[],poles=[],paving=[],stations=[];
    let nextLamp=0;
    for (const {at,length} of layout.segments) {
      const a=at(-.9,1), b=at(length+.9,1), c=at(length+.9,7.5), d=at(-.9,7.5);
      for (const [x,z] of [a,b,c,c,d,a]) paving.push(x,.08,z);
      for (;nextLamp<length;nextLamp+=21) {
        const [x,z]=at(nextLamp,2.1);
        poles.push([vec(x,0,z),vec(x,4.6,z),.084]);
        lights.push(vec(x,4.6,z));
        stations.push(at(nextLamp,4.5));
      }
      nextLamp-=length;
    }
    // The river separates the campus park from the shopping plaza.
    // Follow the south bank to the bridge, then join the plaza entrance.
    for (const [[x,z],[u,v]] of [[[-107,974],[-123,965]],[[-123,965],[-139,961]],
      [[-139,961],[-187,962]],[[-187,962],[-194,994]],[[-194,994],[-298,977]],
      [[-185,905],[-185,968]],[[-186,994],[-163,1005]],[[-185,994],[-192,1049]]]) {
      const d=Math.hypot(u-x,v-z), dx=(u-x)/d, dz=(v-z)/d;
      const at=(t,w)=>[x+dx*t-dz*w,z+dz*t+dx*w];
      const a=at(-.6,0),b=at(d+.6,0),c=at(d+.6,6),e=at(-.6,6);
      for(const [px,pz] of [a,b,c,c,e,a]) paving.push(px,.185,pz);
      for(let i=6;i<d;i+=17) {
        const [px,pz]=at(i,.7);
        poles.push([vec(px,0,pz),vec(px,4.2,pz),.079]);
        lights.push(vec(px,4.2,pz));
        stations.push(at(i,3));
      }
    }
    for(let i=0;i<18;i++) {
      const a=i*Math.PI/9;
      const x=layout.center.x+Math.cos(a)*31, z=layout.center.z+Math.sin(a)*31;
      if (z>1030 && x< -142) continue;
      poles.push([vec(x,.25,z),vec(x,2.65,z),.075]);
      lights.push(vec(x,2.65,z));
      stations.push([x,z]);
    }
    const promenade=new T.BufferGeometry();
    promenade.setAttribute('position',new T.Float32BufferAttribute(paving,3));
    promenade.computeVertexNormals();
    const path=new T.Mesh(promenade,new T.MeshLambertMaterial({color:0xc0b8a6,side:T.DoubleSide}));
    path.receiveShadow=true;
    coast.add(path);
    // Waterfront plaza and neighbouring mall, following the bend of the bay.
    const plaza=new T.Mesh(new T.CylinderGeometry(34,35,.5,64),steel);
    plaza.position.copy(layout.center);
    coast.add(plaza);
    const roof=new T.MeshLambertMaterial({color:0xdbd8cd});
    const wall=new T.MeshLambertMaterial({color:0xb18971});
    const commercial=new T.MeshLambertMaterial({color:0x36505d});
    const shops=[[[ -264,1103],[-277,1139],[-253,1158],[-207,1123],[-200,1134],[-159,1103],[-161,1098],[-153,1093],[-160,1083],[-152,1071],[-151,1057],[-143,1051],[-142,1046],[-147,1036],[-154,1033],[-164,1040],[-165,1047],[-181,1048],[-191,1060],[-192,1072],[-200,1071],[-220,1087],[-226,1080]],
      [[-328,1180],[-299,1228],[-233,1195],[-255,1167]]];
    for (const footprint of shops) {
      const plan=new T.Shape(footprint.map(([x,z])=>new T.Vector2(x,-z)));
      for (const [y,h,mat] of [[0,4,wall],[4,3,commercial],[7,.45,roof],[7.45,4,wall],[11.45,3,commercial],[14.45,.7,roof]]) {
        const part=new T.Mesh(new T.ExtrudeGeometry(plan,{depth:h,bevelEnabled:false}),mat);
        part.rotation.x=-Math.PI/2;
        part.position.y=y;
        part.castShadow=part.receiveShadow=true;
        coast.add(part);
      }
    }
    const fins=[];
    for (const outline of shops) {
      outline.forEach(([x,z],i)=>{
        const [u,v]=outline[(i+1)%outline.length];
        const len=Math.hypot(u-x,v-z);
        const n=Math.ceil(len/2.35);
        for (let j=0;j<n;j++) {
          fins.push([x+(u-x)*j/n,z+(v-z)*j/n,Math.atan2(z-v,u-x),j%4===0]);
        }
      });
    }
    const mullions=new T.InstancedMesh(new T.BoxGeometry(),roof,fins.length);
    fins.forEach(([x,z,angle,wide],i)=>{
      const size=wide ? .43 : .12;
      mullions.setMatrixAt(i,transform.makeRotationY(angle).scale(vec(size,15.1,size)).setPosition(x,7.55,z));
    });
    coast.add(mullions);
    const stonework=new T.MeshLambertMaterial({color:0xdcd5c9,map:textures.stone.clone()});
    stonework.map.repeat.set(5,5);
    stonework.map.needsUpdate=true;
    plaza.material=stonework;
    for (const r of [20.5,26,32.8]) {
      const ring=new T.Mesh(new T.RingGeometry(r,r+.29,96),roof);
      ring.position.copy(layout.center);
      ring.position.y=.277;
      ring.rotation.x=-Math.PI/2;
      coast.add(ring);
    }
    const kiosks=[[-211,1101],[-173,1077],[-250,1123],[-288,1194]];
    for (const [x,z] of kiosks) {
      const unit=new T.Mesh(new T.BoxGeometry(11,1.36,4),steel);
      unit.position.set(x,15.8,z);
      unit.rotation.y=.57;
      coast.add(unit);
    }
    bars(coast,poles,steel);
    const dots=document.createElement('canvas');
    dots.width=dots.height=64;
    const ctx=dots.getContext('2d');
    const grad=ctx.createRadialGradient(32,32,0,32,32,32);
    for (const [r,a] of [[0,1],[.09,.92],[.18,.4],[.44,.115],[1,0]]) grad.addColorStop(r,'rgba(255,255,255,'+a+')');
    ctx.fillStyle=grad;
    ctx.fillRect(0,0,64,64);
    const halo=new T.CanvasTexture(dots);
    const glow=new T.Points(new T.BufferGeometry().setFromPoints(lights),
      new T.PointsMaterial({color:0xffbf63,map:halo,size:15,transparent:true,depthWrite:false,blending:T.AdditiveBlending}));
    coast.add(glow);
    const pools=new T.InstancedMesh(new T.PlaneGeometry(19,13),
      new T.MeshBasicMaterial({color:0xff9d45,map:halo,transparent:true,depthWrite:false,blending:T.AdditiveBlending}),lights.length);
    stations.forEach(([x,z],i)=>pools.setMatrixAt(i,transform.makeRotationX(-Math.PI/2).setPosition(x,.32,z)));
    coast.add(pools);
    const bulbs=new T.Points(new T.BufferGeometry().setFromPoints(
      Array.from({length:108},(_,i)=>circle(i*Math.PI/54,37,-1.69))),
      new T.PointsMaterial({color:0xffca79,map:halo,size:4.5,transparent:true,depthWrite:false,blending:T.AdditiveBlending}));
    rotor.add(bulbs);
    function update(anchor,dt,weather) {
      clock.value+=dt*(weather==='wind'?2:1);
      wheel.visible=wheel.position.distanceToSquared(anchor)<850*850;
      const light=(1-sky.day.value)+.16*sky.dusk.value;
      glow.material.opacity=pools.material.opacity=light;
      commercial.emissive.set(0xffc38a).multiplyScalar(light*.3);
      if (!wheel.visible) return;
      bulbs.material.opacity=light*.7;
      rim.emissive.set(0xffcc86).multiplyScalar(light*1.48);
      cables.emissive.set(0xe5bc93).multiplyScalar(light*.36);
      trim.emissive.set(0xffbc70).multiplyScalar(light*.43);
      pod.emissive.set(0x365378).multiplyScalar(light*.67);
      rotor.rotation.z=clock.value*(2*Math.PI/794);
      for (let i=0;i<36;i++) {
        const a=i*Math.PI/18+rotor.rotation.z;
        const x=38.6*Math.cos(a), y=38.6*Math.sin(a)-.52;
        cabins.setMatrixAt(i,transform.makeTranslation(x,y,0));
        caps.setMatrixAt(i*2,transform.makeTranslation(x,y+1,0));
        caps.setMatrixAt(i*2+1,transform.makeTranslation(x,y-1,0));
        for (let j=0;j<4;j++) {
          struts.setMatrixAt(i*4+j,transform.makeTranslation(x+((j&1) ? .92 : -.92),y,(j&2) ? .92 : -.92));
        }
      }
      for (const part of [cabins,caps,struts]) part.instanceMatrix.needsUpdate=true;
    }
    return {water,update,focus:wheel.position};
  }
  window.PixelLandscape={ load,skyShader,grove,facade,waterfront,bayLayout };
})();
