// Reproject road surfaces from the playable map onto the model, in metres.
// Use shared geometry and repeating materials to keep close-ups sharp.
(() => {
  'use strict';

  function build(T, scene, root, geo, world, textures, trees=[],sky) {
    const scale = world.geo.unitsPerMeter;
    const c = Math.cos(world.northAngle), s = Math.sin(world.northAngle);
    const cos = (x,z) => x*c-z*s;
    const sin = (x,z) => x*s+z*c;
    const styles = {};
    let seed = 2378;
    const rnd = () => (seed = Math.imul(seed,1664525)+1013904223>>>0)/4294967296;
    function tiles() {
      const size = 512;
      const pixels = new Uint8Array(size * size * 4);
      for (let i=0; i<size*size; i++) {
        const row = Math.floor(i/size);
        const x = i%size, y = row%32;
        const seam = y===0 || (x+(row&32))%64===0;
        const value = Math.round(seam ? 161+rnd()*15 : 211 + 42*rnd());
        pixels.set([value,value,value,255],i*4);
      }
      const map = new T.DataTexture(pixels,size,size);
      map.wrapS = map.wrapT = T.RepeatWrapping;
      map.magFilter = T.LinearFilter;
      map.minFilter = T.LinearMipMapLinearFilter;
      map.generateMipmaps = true;
      map.anisotropy = 4;
      map.needsUpdate = true;
      return map;
    }
    const asphalt=textures.road, brick=tiles();
    // Ground contact around building footprints persists outside the moving
    // shadow camera. Bake in map coordinates once, independent of time of day.
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=1536;
    const ctx=canvas.getContext('2d');
    ctx.fillStyle='white';
    ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.scale(canvas.width/world.width,canvas.height/world.height);
    ctx.lineJoin='round';
    for (const b of world.buildings) {
      if (b.kind==='gate' || b.walkable) continue;
      ctx.beginPath();
      for (const [x,y] of b.points) ctx.lineTo(x,y);
      ctx.closePath();
      ctx.strokeStyle='rgba(0,0,0,.103)';
      for (const w of [14,10,7,4,2,1]) {
        ctx.lineWidth=w*scale;
        ctx.stroke();
      }
    }
    // Static contact under planted areas remains visible at dusk and beyond
    // the moving directional light's shadow map.
    const stamp=document.createElement('canvas');
    stamp.width=stamp.height=64;
    const ink=stamp.getContext('2d');
    const fade=ink.createRadialGradient(32,32,0,32,32,32);
    fade.addColorStop(0,'rgba(0,0,0,.47)');
    fade.addColorStop(.5,'rgba(0,0,0,.22)');
    fade.addColorStop(1,'rgba(0,0,0,0)');
    ink.fillStyle=fade;
    ink.fillRect(0,0,64,64);
    for (const tree of trees) {
      const pos=geo.toMap(tree.x,tree.z);
      if (pos.x<0 || pos.y<0 || pos.x>world.width || pos.y>world.height) continue;
      const r=scale*Math.max(1.52,tree.length*1.32);
      const contact=scale*Math.min(1.42,.48+tree.length*.31);
      ctx.drawImage(stamp,pos.x-contact,pos.y-contact,contact*2,contact*2);
      ctx.drawImage(stamp,pos.x-r,pos.y-r,r*2,r*2);
    }
    const ao=textures.footprints=new T.CanvasTexture(canvas);
    ao.flipY=false;
    const origin=geo.toMap(0,0),east=geo.toMap(1,0),south=geo.toMap(0,1);
    const mapUV=new T.Matrix3().set(
      (east.x-origin.x)/world.width,(south.x-origin.x)/world.width,origin.x/world.width,
      (east.y-origin.y)/world.height,(south.y-origin.y)/world.height,origin.y/world.height,
      0,0,1);
    const gate=geo.toMap(235.5,435);
    // Add small-scale detail to the original baked ground, including the
    // courtyards, without replacing its route markings and field lines.
    root.traverse(mesh => {
      if (!mesh.isMesh || !mesh.material.name.includes('校内道路')) return;
      const mat=mesh.material;
      mat.onBeforeCompile=shader=>{
        shader.uniforms.gateXZ={value:new T.Vector2(cos(235.5,435),sin(235.5,435))};
        shader.uniforms.grain={value:textures.turf};
        shader.uniforms.tiles={value:brick};
        shader.uniforms.contact={value:ao};
        shader.uniforms.mapUV={value:mapUV};
        shader.vertexShader = 'uniform mat3 mapUV; varying vec2 groundUV, contactUV;\n'+shader.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\ncontactUV=(mapUV*vec3(position.xz,1.)).xy; groundUV = mat2('+[c,s,-s,c].join(',')+') * position.xz;');
        shader.fragmentShader = 'varying vec2 groundUV, contactUV; uniform sampler2D grain,tiles,contact; uniform vec2 gateXZ;\n'+shader.fragmentShader.replace(
          '#include <map_fragment>',`
          #include <map_fragment>
          vec3 rgb=diffuseColor.rgb;
          float grass=smoothstep(.01,.10,rgb.g-max(rgb.r,rgb.b));
          float noiseValue=texture2D(grain,groundUV*.20).r;
          float lawn=texture2D(grain,groundUV*.043).r;
          float stone=texture2D(tiles,groundUV*.16).r;
          float contactAO=texture2D(contact,contactUV).r;
          diffuseColor.rgb*=contactAO;
          diffuseColor.rgb*=mix(.93+(stone-.90)*.92,.71+(noiseValue-.5)*1.1+(lawn-.5)*.42,grass);
          diffuseColor.rgb*=mix(vec3(1.),vec3(.78,1.01,.68),grass);
          // Local coordinates aligned to the map's two carriageways.
          vec2 uv=vec2(groundUV.x-gateXZ.x,gateXZ.y-groundUV.y);
          vec2 fw=max(fwidth(uv),vec2(.002));
          vec2 plazaUV=uv-vec2(-18.,437.);
          float radius=length(plazaUV);
          float block=fract(sin(dot(floor(uv/vec2(1.25,.78)),vec2(117.03,16.38)))*1741.);
          vec2 joints=abs(fract(uv/vec2(1.25,.78))-.5);
          float grout=smoothstep(.476,.5,max(joints.x,joints.y))*(1.-smoothstep(.016,.14,max(fw.x,fw.y)));
          float mottling=texture2D(grain,groundUV*.058).r;
          vec3 limestone=vec3(.457,.445,.406)*(.76+.175*block+.185*noiseValue+.097*mottling-.36*grout);
          limestone*=.87+.128*stone;
          vec3 lawnColor=mix(vec3(.084,.192,.041),vec3(.205,.284,.083),smoothstep(.16,.73,mottling));
          lawnColor*=.42+.53*lawn+.54*noiseValue;
          float green=smoothstep(.014,.082,rgb.g-max(rgb.r,rgb.b));
          vec3 land=mix(limestone,lawnColor,green);
          float square=(1.-smoothstep(48.,49.,abs(uv.x+1.)))*smoothstep(397.,407.,uv.y)*(1.-smoothstep(568.,579.,uv.y));
          float rings=abs(fract((radius-2.)/4.)-.5)*4.;
          float line=(1.-smoothstep(.095,.19+fwidth(radius),rings))*(1.-smoothstep(20.4,20.7,radius));
          vec3 tiles=mix(limestone,vec3(.19,.134,.094),line);
          tiles*=mix(.72,1.,smoothstep(1.65,3.,radius));
          // The median ends in a planted oval. Two recessed lawns frame
          // the paved approach to the entrance north of the flag.
          float oval=length((uv-vec2(-1.9,476.2))*vec2(1.,1.26))-9.57;
          vec2 court=abs(vec2(abs(uv.x+1.5)-28.,uv.y-519.))-vec2(7.8,21.);
          float border=min(oval,length(max(court,0.))+min(max(court.x,court.y),0.)-1.1);
          tiles=mix(tiles,limestone*.63,1.-smoothstep(.33,.46,border));
          tiles=mix(tiles,lawnColor*(.76+.24*smoothstep(0.,1.,-border)),1.-smoothstep(-.06,.06,border));
          // Rounded ends from OSM 924354545 and 924354544. The forecourt
          // of the sculpture and the east-west crossing stay paved.
          vec2 southStrip=vec2(uv.x-mix(3.3,2.45,smoothstep(56.,138.,uv.y)),
            uv.y-clamp(uv.y,56.3,136.35));
          vec2 northStrip=vec2(uv.x-mix(1.,.62,smoothstep(235.,323.,uv.y)),
            uv.y-clamp(uv.y,235.25,322.36));
          float verge=min(length(southStrip)-8.23,length(northStrip)-8.11);
          float field=1.-smoothstep(-.05,.05,verge);
          float kerb=1.-smoothstep(.17,.26,abs(verge-.13));
          float axis=(1.-smoothstep(47.,51.,abs(uv.x-1.7)))*smoothstep(3.,7.,uv.y)*(1.-smoothstep(392.,401.,uv.y));
          vec3 avenue=mix(land,lawnColor,field);
          avenue=mix(avenue,limestone*.85,kerb);
          float walkX=abs(uv.x>0. ? uv.x-22.1 : uv.x+17.56);
          float footpath=(1.-smoothstep(1.04,1.11,walkX))*smoothstep(31.,32.,uv.y)*(1.-smoothstep(316.,317.,uv.y));
          avenue=mix(avenue,limestone,footpath);
          float band=abs(abs(uv.x-1.7)-22.15);
          float hedge=1.-smoothstep(.4,1.8,band);
          avenue*=1.-.41*hedge;
          float steps=step(563.,uv.y)*step(uv.y,577.)*(1.-step(38.,abs(uv.x)));
          float lip=1.-smoothstep(.06,.1+fw.y,fract(uv.y/.73));
          tiles*=1.-steps*(.12+.28*lip);
          // Courtyard paving and planted strips follow the actual footpaths.
          float offset1=abs(uv.y-(542.-(uv.x+152.)*3./83.));
          float offset2=abs(uv.y-(464.+(uv.x+151.)*3./78.));
          float offset3=abs(uv.y-(342.-(uv.x+139.)/78.));
          float offset=min(min(offset1,offset2),offset3);
          float garden=(1.-smoothstep(7.2,8.3,offset))*(1.-smoothstep(35.,37.,abs(uv.x+(offset3<8.?178.:192.))));
          vec3 path=mix(limestone*.75,lawnColor*.8,smoothstep(2.85,3.,offset));
          path*=mix(.71,1.,smoothstep(0.,1.7,abs(offset-5.4)));
          float softness=max(axis,square);
          diffuseColor.rgb=mix(diffuseColor.rgb,mix(avenue,tiles,square)*contactAO,softness);
          diffuseColor.rgb=mix(diffuseColor.rgb,path*contactAO,garden);
`);
      };
    });
    function layer(key,tint,texture,rise) {
      styles[key]={tint,texture,rise,vertices:[],uv:[]};
    }
    layer('walk','#dfd0b5',brick,.015);
    layer('edge','#d7d6c8',brick,.021);
    layer('service','#b5b7ae',brick,.028);
    layer('street','#666c77',asphalt,.037);
    layer('paint','#faf8eb',null,.058);
    function vertex(style,x,z,y) {
      style.vertices.push(x,y+style.rise,z);
      const repeat = style.texture===brick ? .18 : .14;
      style.uv.push(cos(x,z)*repeat,sin(x,z)*repeat);
    }
    function strip(key,a,b,width) {
      const style=styles[key], distance=Math.hypot(b.x-a.x,b.z-a.z);
      if (distance<.001) return;
      const x=(b.z-a.z)*width/distance,z=(a.x-b.x)*width/distance;
      for (const [p,side] of [[a,1],[a,-1],[b,1],[a,-1],[b,-1],[b,1]])
        vertex(style,p.x+x*side,p.z+z*side,p.y);
    }
    function cap(key,p,r) {
      const style=styles[key];
      for (let i=0;i<14;i++) {
        const a=i*Math.PI/7, b=(i+1)*Math.PI/7;
        vertex(style,p.x,p.z,p.y);
        vertex(style,p.x+Math.cos(b)*r,p.z+Math.sin(b)*r,p.y);
        vertex(style,p.x+Math.cos(a)*r,p.z+Math.sin(a)*r,p.y);
      }
    }
    const inCourt=point=>{
      const north=sin(235.5,435)-sin(point.x,point.z);
      return north>487 && north<579 && Math.abs(cos(point.x,point.z)-cos(235.5,435))<43;
    };
    for (const road of world.roads) {
      if (road.bridge || road.tunnel || road.layer<0 || road.layer>0 ||
        /primary|secondary|motorway|trunk/.test(road.highway) || road.vehicleRamp) continue;
      // Keep the pedestrian square continuous across the mapped centreline.
      // Navigation still follows the original graph underneath.
      if (road.points.every(([x,y])=>Math.abs(x-gate.x)<24*scale && (gate.y-y)>342*scale && (gate.y-y)<482*scale)) continue;
      const type = road.kind==='road' ? 'street' : road.kind==='service' ? 'service' : 'walk';
      const width = road.width / (2*scale);
      const points = road.points.map(([x,y])=>geo.to3D({x,y}));
      if (points.length<2 || width<=0) continue;
      const hasLine = type==='street' && road.width>=3.1 && !road.highway?.includes('link');
      for (let i=0; i<points.length; i++) {
        const a = points[i], b = points[i+1];
        if (a.y>.15 || a.y<-.1) continue;
        if (inCourt(a) && (!b || inCourt(b))) continue;
        if (type==='street') cap('edge',a,width+.22);
        cap(type,a,width);
        if (!b || b.y>.15 || b.y<-.1) continue;
        const length=a.distanceTo(b);
        if (length<.03) continue;
        if (type==='street') strip('edge',a,b,width+.22);
        strip(type,a,b,width);
        if (hasLine) {
          for (let d=5;d<length-5;d+=8) {
            strip('paint',a.clone().lerp(b,d/length),a.clone().lerp(b,Math.min(d+3.6,length-3)/length),.08);
          }
        }
      }
    }
    // Keep openings around existing trunks where the courtyard is paved.
    // All inset borders and grates share a single draw call.
    const wells=[];
    for (const tree of trees) {
      if (tree.kind) continue;
      const {x,y}=geo.toMap(tree.x,tree.z);
      const u=(x-gate.x)/scale,v=(gate.y-y)/scale;
      if (Math.abs(u+1)>47 || v<408 || v>563) continue;
      if (Math.hypot(u+1.9,(v-476.2)*1.26)<10 ||
          (Math.abs(Math.abs(u+1.5)-28)<9 && Math.abs(v-519)<23)) continue;
      // The exported trunks extend 12 cm below grade. Seat the edging
      // on the walkable surface, not at the bottom of the trunk.
      const base=geo.height(tree.x,tree.z,tree.base);
      if (Math.abs(base)<.15) wells.push({x:tree.x,z:tree.z,base});
    }
    if (wells.length) {
      const mesh=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshLambertMaterial(),wells.length*7);
      mesh.name='广场树池';
      const m=new T.Matrix4(),color=new T.Color();
      let index=0;
      for (const {x,z,base} of wells) {
        function inset(dx,dz,w,d,h,tint) {
          m.makeRotationY(world.northAngle).scale(new T.Vector3(w,h,d));
          m.setPosition(x+c*dx+s*dz,base+h/2,z-s*dx+c*dz);
          mesh.setMatrixAt(index,m);
          mesh.setColorAt(index++,color.set(tint));
        }
        inset(0,0,1.87,1.87,.065,0x534e3f);
        for (const side of [-1,1]) {
          inset(0,side*.96,2.07,.15,.115,0xaaa696);
          inset(side*.96,0,.15,1.77,.115,0xaaa696);
          inset(side*.46,0,.72,1.71,.079,0x555f43);
        }
      }
      mesh.receiveShadow=true;
      scene.add(mesh);
    }
    // Paint crosswalks inside the two long avenue carriageways only.
    for (const road of world.roads) {
      if (road.name!=='光华大道' || road.width<4.8) continue;
      const points=road.points.map(([x,y])=>geo.to3D({x,y}));
      for (let i=1;i<points.length;i++) {
        const a=points[i-1], b=points[i];
        const length=Math.hypot(b.x-a.x,b.z-a.z);
        if (length<42) continue;
        const nx=(b.z-a.z)/length, nz=(a.x-b.x)/length;
        for (const end of (i===1 ? [8,length-8] : [length-8])) {
          for (let mark=-4;mark<=4;mark++) {
            const at=d=>{
              const p=a.clone().lerp(b,d/length);
              p.x+=nx*mark; p.z+=nz*mark;
              return p;
            };
            strip('paint',at(end-1.8),at(end+1.8),.245);
          }
        }
      }
    }
    for (const style of Object.values(styles)) {
      if (!style.vertices.length) continue;
      const shape = new T.BufferGeometry();
      shape.setAttribute('position',new T.Float32BufferAttribute(style.vertices,3));
      shape.setAttribute('uv',new T.Float32BufferAttribute(style.uv,2));
      shape.computeVertexNormals();
      const surface = new T.Mesh(shape,new T.MeshLambertMaterial({
        color:style.tint,map:style.texture,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-.6,
      }));
      if(style===styles.street || style===styles.paint) {
        const isPaint=style===styles.paint;
        surface.material.customProgramCacheKey=()=>isPaint?'road-paint':'asphalt';
        surface.material.onBeforeCompile=shader=>{
          Object.assign(shader.uniforms,{gravel:{value:asphalt},mineral:{value:textures.stone},contact:{value:ao},
            mapUV:{value:mapUV},wet:sky.wet,rainTime:sky.rainTime,skyTone:sky.horizon,sunDir:sky.sunDir,day:sky.day});
          shader.vertexShader='uniform mat3 mapUV; varying vec3 streetPos; varying vec2 roadUV,contactUV;\n'+
            shader.vertexShader.replace('#include <begin_vertex>',`
              #include <begin_vertex>
              streetPos=position; roadUV=uv*7.142857;
              contactUV=(mapUV*vec3(position.xz,1.)).xy;
            `);
          shader.fragmentShader='varying vec3 streetPos; varying vec2 roadUV,contactUV; uniform sampler2D gravel,mineral,contact; uniform vec3 skyTone,sunDir; uniform float wet,day,rainTime;\n'+shader.fragmentShader.replace(
            '#include <map_fragment>',`
              vec2 st=roadUV;
              vec2 grainUV=mat2(.88,-.475,.475,.88)*st;
              float fines=texture2D(mineral,grainUV*.94).r;
              float chips=texture2D(gravel,st*.51).r;
              float stone=texture2D(gravel,st*.132+vec2(.11,.29)).r;
              float wide=texture2D(mineral,grainUV*.047).r;
              float aggregate=texture2D(gravel,st*.031+wide*.02).r;
              float pores=smoothstep(.19,.63,fines*.62+chips*.38);
              float contactAO=texture2D(contact,contactUV).r;
              ${isPaint?`
              float loss=smoothstep(.24,.56,.34*wide+.36*chips+.30*fines);
              diffuseColor.rgb*=.26+.36*pores+.30*loss+.12*stone;
              diffuseColor.rgb*=mix(vec3(.76,.75,.69),vec3(.99,.99,.97),loss);
              `:`
              float lift=.81+.72*(stone-.5)+.25*(aggregate-.5)+.20*(wide-.5)+.21*(chips-.5)+.18*(fines-.5);
              diffuseColor.rgb*=max(.16,lift)*(.89+.15*pores);
              diffuseColor.rgb*=mix(vec3(.95,.97,1.016),vec3(1.086,1.03,.93),smoothstep(.27,.69,wide));
              `}
              diffuseColor.rgb*=mix(.38,1.,contactAO);
              diffuseColor.rgb*=1.-.39*wet;
            `).replace('#include <opaque_fragment>',`
              // Fine aggregate reflects the sky at shallow angles. Rain
              // reveals a stronger, broken reflection on the same surface.
              vec3 eye=normalize(cameraPosition-streetPos);
              float edge=pow(1.-clamp(eye.y,0.,1.),5.);
              float film=wet*smoothstep(.32,.59,aggregate*.61+wide*.39);
              float sheen=edge*(.028*day+film*.39)*contactAO;
              // Let small ripples catch the sky only on nearby patches of water.
              // Road paint and asphalt use the same metre coordinates and time.
              float reach=length(cameraPosition-streetPos);
              float footprint=length(fwidth(st));
              if (rainTime>=0. && reach<13. && film>.01) {
                vec2 cells=grainUV*1.8;
                vec2 cell=floor(cells);
                float seed=fract(52.982*fract(dot(cell,vec2(.06711,.00584))));
                float t=rainTime*(1.16+.59*seed)+seed*81.;
                vec3 hash=fract(vec3(cell,floor(t))*vec3(.1031,.11369,.13787));
                hash+=dot(hash,hash.yzx+19.19);
                vec2 centre=.26+.48*fract((hash.xx+hash.yz)*hash.zy);
                float age=fract(t);
                float radius=length(fract(cells)-centre);
                float band=.012+min(.048,footprint*.49);
                float wave=1.-smoothstep(0.,band,abs(radius-.014-.29*age));
                float pulse=(1.-smoothstep(.05,.63,age))*(1.-smoothstep(7.,13.,reach));
                sheen+=film*contactAO*pulse*wave*(.16+.25*edge);
              }
              vec3 reflected=reflect(-eye,vec3(0.,1.,0.));
              float glint=pow(max(0.,dot(reflected,sunDir)),32.);
              outgoingLight=mix(outgoingLight,skyTone,sheen);
              outgoingLight+=vec3(.94,.77,.58)*glint*(.028+.21*film)*day*pores;
              #include <opaque_fragment>
            `);
        };
      }
      if (style.texture===brick) {
        surface.material.customProgramCacheKey=()=>'stoneWalk';
        surface.material.onBeforeCompile=shader=>{
          Object.assign(shader.uniforms,{contact:{value:ao},mapUV:{value:mapUV},wet:sky.wet,stone:{value:textures.stone}});
          shader.vertexShader='uniform mat3 mapUV; varying vec2 contactUV;\n'+shader.vertexShader.replace(
            '#include <begin_vertex>', '#include <begin_vertex>\ncontactUV=(mapUV*vec3(position.xz,1.)).xy;');
          shader.fragmentShader='varying vec2 contactUV; uniform float wet; uniform sampler2D contact,stone;\n'+shader.fragmentShader.replace(
            '#include <map_fragment>', `
            #include <map_fragment>
            float grain=texture2D(stone,vMapUv*1.92).r;
            float weathering=texture2D(stone,vMapUv*.21).r;
            float occlusion=texture2D(contact,contactUV).r;
            diffuseColor.rgb*=occlusion*(.54+.29*grain+.275*weathering)*(1.-.23*wet);
            `);
        };
      }
      surface.receiveShadow = true;
      scene.add(surface);
    }
  }
  window.PixelPaving3D = {build};
})();
