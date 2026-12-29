// Reproject road surfaces from the playable map onto the model, in metres.
// Use shared geometry and repeating materials to keep close-ups sharp.
(() => {
  'use strict';

  // Rounded strips on Guanghua Avenue. Shared by the ground shader,
  // kerb profiles and grass placement. All dimensions are in metres.
  const medians=[
    {from:56.3,to:136.35,r:8.23,a:3.3,b:2.45,start:56,end:138},
    {from:235.25,to:322.36,r:8.11,a:1,b:.62,start:235,end:323},
  ];
  function centerAt(m,n) {
    const t=Math.min(1,Math.max(0,(n-m.start)/(m.end-m.start)));
    return m.a+(m.b-m.a)*t*t*(3-2*t);
  }
  function vergeAt(m,x,n) {
    return Math.hypot(x-centerAt(m,n),n-Math.max(m.from,Math.min(m.to,n)))-m.r;
  }
  function vergeShader(m) {
    const f=v=>v.toFixed(3);
    return `length(vec2(uv.x-mix(${f(m.a)},${f(m.b)},smoothstep(${f(m.start)},${f(m.end)},uv.y)),
      uv.y-clamp(uv.y,${f(m.from)},${f(m.to)})))-${f(m.r)}`;
  }

  function avenueDetail(T,scene,world,sky,textures,courts) {
    let seed=721;
    const rnd=()=>(seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296;
    const at=(x,y,n)=>window.PixelAvenue.point(T,world,x,y,n);
    const points=[],colors=[],indices=[];
    const patches=new Map();
    for(const m of medians) {
      const side=m.to-m.from,arc=Math.PI*m.r,perimeter=2*(side+arc);
      // Sample both semicircles and both long sides with the same parameter.
      function rim(s,offset,height) {
        let x,y;
        const r=m.r+offset;
        if(s<side) { x=r; y=m.from+s; }
        else if(s<side+arc) {
          const a=(s-side)/m.r;
          x=r*Math.cos(a); y=m.to+r*Math.sin(a);
        } else if(s<2*side+arc) {x=-r; y=m.to-(s-side-arc);}
        else {
          const a=(s-2*side-arc)/m.r;
          x=-r*Math.cos(a); y=m.from-r*Math.sin(a);
        }
        return at(x+centerAt(m,y),height,y);
      }
      const blocks=Math.round(perimeter/.96);
      const profile=[[-.02,-.01,.54],[-.02,.079,.85],[-.003,.094,1.06],
        [.179,.094,1],[.198,.075,.94],[.198,.028,.64],[.198,-.008,.43]];
      for(let i=0;i<blocks;i++) {
        const start=points.length/3,tone=.84+.16*rnd();
        for(const t of [i,i+.019,i+.5,i+.981,i+1]) {
          const bevel=t===i || t===i+1;
          for(const [radius,height,shade] of profile) {
            const p=rim(perimeter*t/blocks,radius,height-(bevel ? .009 : 0));
            points.push(p.x,p.y,p.z);
            const c=tone*shade*(bevel ? .55 : 1);
            colors.push(c,c*.975,c*.915);
          }
        }
        for(let j=0;j<4;j++) for(let k=0;k<profile.length-1;k++) {
          const a=start+j*profile.length+k,b=a+profile.length;
          indices.push(a,a+1,b,b,a+1,b+1);
        }
      }
      // Clip every tuft to its existing lawn. Use small spatial batches to
      // cull offscreen grass without rebuilding buffers when the player moves.
      for(let n=m.from-m.r;n<m.to+m.r;n+=.23) for(let x=-8;x<12;x+=.23) {
        const u=x+.23*rnd(),v=n+.23*rnd();
        if(vergeAt(m,u,v)>-.21) continue;
        const key=Math.floor(u/9)+':'+Math.floor(v/9);
        if(!patches.has(key)) patches.set(key,[]);
        const vigor=.74+.14*Math.sin(u*2+v)+.12*Math.sin(v*3.3-u*.6);
        patches.get(key).push({p:at(u,-.009,v),angle:rnd()*6.283,
          size:(.68+.66*rnd())*vigor,tone:.71+.41*rnd()});
      }
    }
    const border=new T.BufferGeometry();
    border.setAttribute('position',new T.Float32BufferAttribute(points,3));
    border.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    border.setIndex(indices);
    border.computeVertexNormals();
    const stone=new T.MeshLambertMaterial({vertexColors:true,color:0xbdbcb5,side:T.DoubleSide});
    stone.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,{stoneMap:{value:textures.stone},wet:sky.wet});
      shader.vertexShader='varying vec3 site;\n'+shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\nsite=position;');
      shader.fragmentShader='varying vec3 site;uniform sampler2D stoneMap;uniform float wet;\n'+
        shader.fragmentShader.replace('#include <color_fragment>',`
          #include <color_fragment>
          float grain=texture2D(stoneMap,site.xz*.93+site.y).r;
          diffuseColor.rgb*=(.76+.46*grain)*(1.-.26*wet);
        `);
    };
    const kerb=new T.Mesh(border,stone);
    kerb.name='光华大道 · 绿化带边缘';
    kerb.receiveShadow=true;
    scene.add(kerb);

    const blades=[],tints=[];
    for(let i=0;i<6;i++) {
      const a=2.4*i,c=Math.cos(a),s=Math.sin(a);
      const y=.058+.066*rnd(),lean=.036+.05*rnd();
      const x=.029*c,z=.029*s;
      blades.push(x-.012*s,0,z+.012*c,x+.012*s,0,z-.012*c,x+c*lean,y,z+s*lean);
      tints.push(.32,.42,.23,.41,.47,.25,.97,1,.58);
    }
    const tuft=new T.BufferGeometry();
    tuft.setAttribute('position',new T.Float32BufferAttribute(blades,3));
    tuft.setAttribute('color',new T.Float32BufferAttribute(tints,3));
    tuft.setAttribute('normal',new T.Float32BufferAttribute(blades.map((_,i)=>i%3===1?1:0),3));
    const breeze={value:0},range={value:0};
    const leaf=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
    leaf.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,{grassTime:breeze,grassLimit:range,wet:sky.wet});
      shader.vertexShader='uniform float grassTime,grassLimit;\n'+shader.vertexShader.replace(
        '#include <begin_vertex>',`
          #include <begin_vertex>
          vec3 ground=instanceMatrix[3].xyz;
          float weight=1.-smoothstep(grassLimit*.62,grassLimit,distance(cameraPosition,ground));
          transformed.y*=weight;
          transformed.x+=transformed.y*.22*sin(grassTime+ground.x*1.92+ground.z*.49);
        `);
      shader.fragmentShader='uniform float wet;\n'+shader.fragmentShader.replace(
        '#include <color_fragment>','#include <color_fragment>\ndiffuseColor.rgb*=1.-.18*wet;').replace(
        '#include <normal_fragment_begin>','#include <normal_fragment_begin>\nnormal=normalize(mat3(viewMatrix)*vec3(0.,1.,0.));');
    };
    const groups=[],matrix=new T.Matrix4(),size=new T.Vector3(),color=new T.Color();
    for(const patch of patches.values()) {
      const grass=new T.InstancedMesh(tuft,leaf,patch.length);
      patch.forEach(({p,angle,size:h,tone},i)=>{
        grass.setMatrixAt(i,matrix.makeRotationY(angle).scale(size.set(h,h,h)).setPosition(p));
        grass.setColorAt(i,color.setRGB(.19*tone,.32*tone,.083*tone));
      });
      grass.name='校园绿地 · 近景草叶';
      grass.receiveShadow=true;
      grass.computeBoundingSphere();
      scene.add(grass);
      groups.push(grass);
    }
    // The extra 3 m of coverage keeps the update boundary beyond the
    // shader's fade-out. Stable per-tile seeds prevent jitter on re-entry.
    let garden,anchorX,anchorZ,previousReach;
    function refreshGarden({x,z},reach) {
      if(!courts?.grass.size) return;
      if(!reach) {
        if(garden) garden.visible=false;
        previousReach=0;
        return;
      }
      if(previousReach===reach && (x-anchorX)**2+(z-anchorZ)**2<9) return;
      anchorX=x;anchorZ=z;previousReach=reach;
      const radius=reach+3;
      let count=0;
      for(const [key,{center,xz}] of courts.grass) {
        if((x-center.x)**2+(z-center.z)**2>(radius+11)**2) continue;
        for(let i=0;i<xz.length;i+=2) {
          const u=xz[i],v=xz[i+1];
          if((x-u)**2+(z-v)**2>radius**2) continue;
          if(!garden) {
            garden=new T.InstancedMesh(tuft,leaf,6144);
            garden.name='楼间绿地 · 近景草叶';
            garden.frustumCulled=false;
            garden.receiveShadow=true;
            garden.instanceMatrix.setUsage(T.DynamicDrawUsage);
            garden.setColorAt(0,color);
            garden.instanceColor.setUsage(T.DynamicDrawUsage);
            scene.add(garden);
          }
          if(count>=garden.instanceMatrix.count) break;
          seed=(Math.imul(key,73856093)^Math.imul(i+1,19349663))>>>0;
          const h=.75+.55*rnd(),tone=.74+.39*rnd();
          garden.setMatrixAt(count,matrix.makeRotationY(rnd()*6.283).scale(size.set(h,h,h)).setPosition(u,-.007,v));
          garden.setColorAt(count++,color.setRGB(.19*tone,.32*tone,.083*tone));
        }
      }
      if(!garden) return;
      garden.count=count;
      garden.visible=count>0;
      if(count) for(const a of [garden.instanceMatrix,garden.instanceColor]) {
        a.clearUpdateRanges();
        a.addUpdateRange(0,count*a.itemSize);
        a.needsUpdate=true;
      }
    }
    return (camera,quality,aerial,dt,weather,season)=>{
      breeze.value+=dt*(weather==='wind'?5:2);
      const reach=range.value=aerial || quality==='low' ? 0 : quality==='high' ? 19 : 12;
      leaf.color.set(season==='autumn'?0xffcb8e:season==='winter'?0xc9af94:0xffffff);
      refreshGarden(camera.position,reach);
      for(const patch of groups)
        patch.visible=reach>0 && patch.boundingSphere.distanceToPoint(camera.position)<reach;
    };
  }

  // Use the same projected polygons as the planting pass. Blue/green channels
  // in the baked campus image cannot resolve the narrow walks between halls.
  function gardenMask(T,courts) {
    const canvas=document.createElement('canvas');
    canvas.width=2048; canvas.height=1536;
    const ctx=canvas.getContext('2d',{alpha:false});
    ctx.setTransform(2,0,0,-2,1024,1480);
    ctx.lineJoin=ctx.lineCap='round';
    function trace(ring) {
      ctx.beginPath();
      for(const [x,n] of ring) ctx.lineTo(x,n);
    }
    // Preserve the paving in a thin strip outside the garden. G encodes
    // the extent of the correction, R the part to be covered with grass.
    ctx.strokeStyle='#00ff00';ctx.lineWidth=3.2;
    for(const zone of courts.zones) {trace(zone.ring);ctx.stroke();}
    ctx.fillStyle='#ffff00';
    for(const zone of courts.zones) {trace(zone.ring);ctx.fill();}
    if(courts.pitch) {
      trace(courts.pitch.ring);
      ctx.strokeStyle='#00ff00';ctx.lineWidth=1.35;ctx.stroke();
      ctx.fillStyle='#0000ff';ctx.fill();
    }
    ctx.save();
    // Clear turf and court coverage where paths or walls interrupt a plot.
    ctx.globalCompositeOperation='darken';
    ctx.fillStyle=ctx.strokeStyle='#00ff00';
    for(const path of courts.roads) {
      ctx.lineWidth=2*path.radius+.48;
      trace(path.ring);ctx.stroke();
    }
    ctx.lineWidth=2.4;
    for(const wall of courts.walls) {trace(wall.ring);ctx.fill();ctx.stroke();}
    for(const bike of courts.cycles) {
      ctx.beginPath();ctx.arc(bike.x,bike.n,1.22,0,Math.PI*2);ctx.fill();
    }
    ctx.restore();
    const tex=new T.CanvasTexture(canvas);
    tex.flipY=false;
    return tex;
  }

  // A complete well per instance. The four bevelled sides and the soil
  // share one mesh, with the same outer dimensions as the original insets.
  function treeWells(T,wells,angle,textures,sky) {
    const vertices=[],colors=[],indices=[],surface=[];
    const profile=[[.885,.049,.39],[.885,.103,.71],[.897,.115,.99],
      [1.023,.115,1],[1.035,.103,.89],[1.035,.012,.59],[1.035,-.006,.39]];
    const stone=new T.Color(0xbab5a8),earth=new T.Color(0x726045);
    function quad(corners,tint,soil) {
      const i=vertices.length/3;
      for(const [x,y,z,light] of corners) {
        vertices.push(x,y,z);
        colors.push(light*tint.r,light*tint.g,light*tint.b);
        surface.push(soil);
      }
      indices.push(i,i+1,i+2,i,i+2,i+3);
    }
    const r=.885;
    quad([[-r,.066,-r,1],[-r,.066,r,1],[r,.066,r,1],[r,.066,-r,1]],earth,1);
    for(const [c,s] of [[1,0],[0,1],[-1,0],[0,-1]]) {
      function corner(index,side) {
        const [radius,y,light]=profile[index];
        return [(side*c+s)*radius,y,(c-side*s)*radius,light];
      }
      for(let j=0;j+1<profile.length;j++)
        quad([corner(j,-1),corner(j+1,-1),corner(j+1,1),corner(j,1)],stone,0);
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    g.setAttribute('earth',new T.Float32BufferAttribute(surface,1));
    g.setIndex(indices);
    g.computeVertexNormals();
    const mat=new T.MeshLambertMaterial({vertexColors:true});
    mat.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,{stoneMap:{value:textures.stone},soilMap:{value:textures.turf},wet:sky.wet});
      shader.vertexShader='attribute float earth;varying vec3 bed;varying vec2 site;\n'+shader.vertexShader.replace(
        '#include <begin_vertex>',`#include <begin_vertex>
        bed=vec3(position.xz,earth);
        site=(instanceMatrix*vec4(position,1.)).xz+position.y*.81;`);
      shader.fragmentShader='varying vec3 bed;varying vec2 site;uniform sampler2D stoneMap,soilMap;uniform float wet;\n'+
        shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        vec2 q=abs(bed.xy);
        float edge=max(q.x,q.y),along=min(q.x,q.y);
        float grain=texture2D(stoneMap,site*1.14).r;
        float chips=texture2D(soilMap,site*.73).g;
        float seam=min(edge-along,abs(along-.34));
        float width=max(.001,fwidth(seam));
        float joint=1.-smoothstep(.002,.006+width,seam);
        float rim=(.72+.57*grain)*(1.-.53*joint*(1.-smoothstep(.01,.06,width)));
        float contact=.53+.47*smoothstep(.19,.71,length(q));
        float earthTone=(.35+.65*grain+.85*chips)*contact*(1.-.43*smoothstep(.71,.885,edge));
        diffuseColor.rgb*=mix(rim,earthTone,bed.z)*(1.-wet*mix(.22,.42,bed.z));
        `);
    };
    const mesh=new T.InstancedMesh(g,mat,wells.length);
    mesh.name='广场和公寓步道树池';
    const m=new T.Matrix4(),scale=new T.Vector3();
    wells.forEach(({x,z,base,row},i)=>{
      const side=row ? .64 : 1;
      m.makeRotationY(angle).scale(scale.set(side,1,side)).setPosition(x,base,z);
      mesh.setMatrixAt(i,m);
    });
    mesh.receiveShadow=true;
    return mesh;
  }

  function build(T, scene, root, geo, world, textures, trees=[],sky,courts) {
    const gardenMap=textures.gardens=gardenMask(T,courts);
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
        shader.uniforms.winterSky=sky.winterSky;
        shader.uniforms.paverGrain={value:textures.stone};
        shader.uniforms.gardenMap={value:gardenMap};
        shader.uniforms.gateXZ={value:new T.Vector2(cos(235.5,435),sin(235.5,435))};
        shader.uniforms.grain={value:textures.turf};
        shader.uniforms.tiles={value:brick};
        shader.uniforms.contact={value:ao};
        shader.uniforms.mapUV={value:mapUV};
        shader.vertexShader = 'uniform mat3 mapUV; varying vec2 groundUV, contactUV;\n'+shader.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\ncontactUV=(mapUV*vec3(position.xz,1.)).xy; groundUV = mat2('+[c,s,-s,c].join(',')+') * position.xz;');
        shader.fragmentShader = 'varying vec2 groundUV, contactUV; uniform sampler2D grain,tiles,contact,gardenMap,paverGrain; uniform vec2 gateXZ; uniform float winterSky;\n'+shader.fragmentShader.replace(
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
          float verge=min(${vergeShader(medians[0])},${vergeShader(medians[1])});
          float field=1.-smoothstep(-.05,.05,verge);
          float kerb=1.-smoothstep(.17,.26,abs(verge-.13));
          float axis=(1.-smoothstep(47.,51.,abs(uv.x-1.7)))*smoothstep(3.,7.,uv.y)*(1.-smoothstep(392.,401.,uv.y));
          // The baked lawn colour extends beyond the curved kerb at the ends.
          float margin=(1.-smoothstep(6.,7.,verge))*(1.-smoothstep(11.6,12.8,abs(uv.x-1.7)));
          vec3 avenue=mix(mix(land,limestone,margin),lawnColor,field);
          avenue=mix(avenue,limestone*.85,kerb);
          avenue*=.65+.35*smoothstep(.0,.135,abs(verge-.105)-.084);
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
          vec3 plot=texture2D(gardenMap,clamp((vec2(512.,740.)+uv*vec2(1.,-1.))/vec2(1024.,768.),0.,1.)).rgb;
          // An irregular line of exposed soil softens the lawn edge at eye level.
          float turf=smoothstep(.39,.61,plot.r+.095*(noiseValue-.5));
          float edge=1.-smoothstep(.05,.4,abs(plot.r-.5));
          vec3 yard=mix(limestone*.87,lawnColor*(.93+.14*noiseValue),turf);
          yard=mix(yard,vec3(.115,.083,.045)*(.66+.62*noiseValue),edge*.56);
          diffuseColor.rgb=mix(diffuseColor.rgb,yard*contactAO*(1.-.19*edge),smoothstep(.05,.96,plot.g));
          // Unmarked resilient surface between the graduate residences and
          // Xueyuan. No unverified lines, equipment, signs or colliders.
          vec3 track=vec3(.295,.134,.084)*(.76+.32*noiseValue+.15*lawn);
          diffuseColor.rgb=mix(diffuseColor.rgb,track*contactAO,smoothstep(.35,.65,plot.b));
          // Granite walks on Huadong and Huicui roads. Use the tangent of
          // each mapped path, so the joints line up with the tactile strip.
          vec2 pathEN=uv-vec2(-205.85,353.92);
          vec2 walkA=mat2(.99906,-.04326,.04326,.99906)*pathEN;
          vec2 pathNS=uv-vec2(-224.6,321.);
          vec2 walkB=mat2(.043,-.999,.999,.043)*pathNS;
          vec2 q=abs(walkA.y)<2. ? walkA : walkB;
          float a=step(abs(walkA.y),1.975)*step(abs(walkA.x),20.59);
          float b=step(abs(walkB.y),2.)*step(abs(walkB.x),18.);
          vec2 tile=q/vec2(.625,.49);
          vec2 edges=.5-abs(fract(tile)-.5);
          vec2 stamp=max(vec2(.001),fwidth(tile));
          vec2 seam=(1.-smoothstep(vec2(.001),.56*stamp+.007,edges))*min(vec2(1.),.036/stamp);
          float stoneSeed=fract(52.982*fract(dot(floor(tile),vec2(.06711056,.00583715))));
          float fleck=texture2D(paverGrain,q*1.67).r;
          vec3 slab=mix(vec3(.292,.282,.265),vec3(.451,.439,.409),stoneSeed*.65+.35*lawn);
          slab*=.57+fleck*.52+stone*.25+.28*(mottling-.5);
          slab*=1.-.62*max(seam.x,seam.y);
          vec3 straw=vec3(.253,.18,.107)*(.53+1.04*noiseValue+.69*(lawn-.5));
          float district=(1.-smoothstep(55.,87.,abs(uv.x+230.)))*(1.-smoothstep(62.,84.,abs(uv.y-354.)));
          diffuseColor.rgb=mix(diffuseColor.rgb,straw*contactAO,winterSky*green*district*.81);
          diffuseColor.rgb=mix(diffuseColor.rgb,slab*contactAO,max(a,b)*.93);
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
    // Replace blurry baked parking stripes using the same stone and paint
    // batches as the adjoining walks. Leave access aisles free of markings.
    for(const {ring,bays} of courts?.lots || []) {
      const corners=ring.map(([e,n])=>window.PixelAvenue.point(T,world,e,0,n));
      for(const face of T.ShapeUtils.triangulateShape(corners.map(p=>new T.Vector2(p.x,-p.z)),[]))
        for(const k of face) vertex(styles.service,corners[k].x,corners[k].z,0);
      let lastEdge;
      for(const [a,b,c,d] of bays) {
        strip('paint',a,b,.055);
        if(!lastEdge || a.distanceToSquared(lastEdge)>1e-6) strip('paint',a,d,.048);
        lastEdge=b;
        strip('paint',b,c,.048);
        strip('paint',d,d.clone().lerp(c,.17),.048);
        strip('paint',c,c.clone().lerp(d,.17),.048);
      }
    }
    const localPoint=(x,n)=>window.PixelAvenue.point(T,world,x,0,n);
    const junction=localPoint(-231.4,343.22);
    // Huicui Road at Huadong Road. Project each crossing separately to
    // retain the kink between the two halves of the mapped carriageway.
    for(const [x,n] of [[-229.49,299.17],[-230.43,383.4],[-265.39,343.72],[-181.51,345.38]]) {
      const axis=localPoint(x,n).sub(junction).normalize();
      const across=new T.Vector3(axis.z,0,-axis.x);
      const at=(d,k)=>junction.clone().addScaledVector(axis,d).addScaledVector(across,k);
      for(let i=-4;i<=4;i++) strip('paint',at(5.68,i*.802),at(8.72,i*.802),.193);
      strip('paint',at(10.4,.08),at(10.4,3.47),.102);
      for(const k of [-3.51,3.51]) strip('paint',at(5,k),at(26,k),.052);
      if(n<300) {
        strip('paint',at(16.82,1.79),at(13.56,1.79),.126);
        const a=at(12.41,1.79),b=at(14.13,1.29),c=at(14.13,2.29);
        for(const p of [a,b,c]) vertex(styles.paint,p.x,p.z,0);
      }
      if(n<300 || (x>-200 && n<350)) {
        const side=n<300?1:-1,len=n<300?41:46.9;
        strip('service',at(4.28,side*5.64),at(len,side*5.64),2.03);
        strip('edge',at(4.26,side*7.8),at(len,side*7.8),.18);
      }
    }
    strip('service',localPoint(-241,347.8),localPoint(-241,358),5.93);
    const path=(e,k=0)=>localPoint(e,352.81+(e+231.4)*.0433+k);
    strip('service',path(-226.7),path(-185),1.91);
    strip('service',localPoint(-207.7,353),localPoint(-207.7,358.62),2.4);
    for(const k of [-2.02,2.02]) strip('edge',path(-226.7,k),path(-185,k),.12);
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
            const start=a.clone().lerp(b,d/length),end=a.clone().lerp(b,Math.min(d+3.6,length-3)/length);
            if(start.distanceToSquared(junction)>9**2 && end.distanceToSquared(junction)>9**2)
              strip('paint',start,end,.08);
          }
        }
      }
    }
    // Keep openings around existing trunks where the courtyard is paved.
    const wells=[];
    for (const tree of trees) {
      if (tree.row) {
        wells.push({x:tree.x,z:tree.z,base:geo.height(tree.x,tree.z,0),row:true});
        continue;
      }
      if (tree.kind==='blossom') {
        // Only the paved gap between the two rounded medians. A tree in
        // a grass island, lawn or kerb transition needs no stone surround.
        const u=c*(tree.x-235.5)-s*(tree.z-435);
        const n=-s*(tree.x-235.5)-c*(tree.z-435);
        if(Math.abs(u)<9 && n>140 && n<235 && medians.every(m=>vergeAt(m,u,n)>1.65))
          wells.push({x:tree.x,z:tree.z,base:geo.height(tree.x,tree.z,0),row:true});
        continue;
      }
      if (tree.kind) continue;
      const {x,y}=geo.toMap(tree.x,tree.z);
      const u=(x-gate.x)/scale,v=(gate.y-y)/scale;
      // Trunks already in the GLB extend past the beds outside engineering E.
      // Inset the bases on the paved gaps only, never in the lawn itself.
      if (v>80 && v<87 &&
          ((u>240 && u<258.5) || (u>303 && u<340.5))) {
        const base=geo.height(tree.x,tree.z,tree.base);
        if(Math.abs(base)<.09) wells.push({x:tree.x,z:tree.z,base,row:true});
        continue;
      }
      if (Math.abs(u+1)>47 || v<408 || v>563) continue;
      if (Math.hypot(u+1.9,(v-476.2)*1.26)<10 ||
          (Math.abs(Math.abs(u+1.5)-28)<9 && Math.abs(v-519)<23)) continue;
      // The exported trunks extend 12 cm below grade. Seat the edging
      // on the walkable surface, not at the bottom of the trunk.
      const base=geo.height(tree.x,tree.z,tree.base);
      if (Math.abs(base)<.15) wells.push({x:tree.x,z:tree.z,base});
    }
    if (wells.length) scene.add(treeWells(T,wells,world.northAngle,textures,sky));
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
    return avenueDetail(T,scene,world,sky,textures,courts);
  }
  window.PixelPaving3D = {build,avenueDetail,treeWells,medians,vergeAt};
})();
