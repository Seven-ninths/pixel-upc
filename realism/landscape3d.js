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

  // East, up, south in model space. Winter represents a clear midwinter
  // day at the campus latitude. The life clock supplies local solar time.
  function sunlight(minutes, season) {
    const angle=(minutes-720)*Math.PI/720;
    if (season!=='winter') return {east:-Math.sin(angle),up:Math.cos(angle),south:.47};
    const lat=35.94*Math.PI/180,dec=-21.5*Math.PI/180;
    const meridian=Math.cos(dec)*Math.cos(angle);
    return {east:-Math.cos(dec)*Math.sin(angle),
      up:Math.sin(lat)*Math.sin(dec)+Math.cos(lat)*meridian,
      south:Math.sin(lat)*meridian-Math.cos(lat)*Math.sin(dec)};
  }

  const skyShader = `
    varying vec3 dir;
    uniform vec3 horizon,sunDir;
    uniform float day,dusk,cloudCover,winterSky;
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
      vec3 stars=mix(vec3(.185,.183,.20),vec3(.055,.075,.116),1.-exp(-6.*h));
      stars*=.78+.43*gold;
      float point=fract(sin(dot(floor(d*550.),vec3(35.7,118.3,6.4)))*12423.7);
      stars+=step(.9993,point)*smoothstep(.12,.6,h)*.53;
      // Preserve the original cloud shapes while resolving a softer,
      // cooler zenith and light scattering above the horizon.
      float scatter=pow(1.-h,3.);
      blue=mix(blue,vec3(.67,.81,.92),.18*scatter);
      blue*=mix(vec3(1.,1.01,1.),vec3(.91,.984,1.05),smoothstep(.08,.56,h));
      // A bright, nearly clear sky behind the fine silhouettes of winter branches.
      vec3 cold=mix(vec3(.90,.916,.93),vec3(.255,.59,.94),smoothstep(-.085,.587,h));
      blue=mix(blue,cold+.13*(blue-.5),winterSky*(1.-cloudCover)*.90);
      // The sky opposite the winter sun is deeper blue. Near the sun the
      // same clear air appears milky, particularly low over the buildings.
      float toward=smoothstep(-.56,.96,dot(d,sunDir));
      float winterAir=winterSky*(1.-cloudCover)*smoothstep(.02,.56,h);
      blue*=mix(vec3(1.),mix(vec3(.71,.851,.989),vec3(1.16,1.063,1.),toward),winterAir);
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

  // Top of each planted crown in world space, sampled by nearby windows.
  // Two-metre cells cover the same 2048 m square as the central campus.
  // Project the calibrated GLB roof triangles into a second height channel.
  // Keep inner courts open, respect separate wings and take the upper roof
  // where there are several podium levels. Each texel spans two metres.
  function roofField(T,root,data,n) {
    root.updateMatrixWorld(true);
    const points=[new T.Vector3(),new T.Vector3(),new T.Vector3()];
    root.traverse(node=>{
      if(!node.isMesh || !/^航拍屋顶/.test(node.material?.name)) return;
      const {index,attributes:{position}}=node.geometry;
      for(let i=0;i+2<(index?.count??position.count);i+=3) {
        for(let j=0;j<3;j++) {
          const v=points[j].fromBufferAttribute(position,index?index.getX(i+j):i+j).applyMatrix4(node.matrixWorld);
          v.x=(v.x+n-1)*.5;v.z=(v.z+n-1)*.5;
        }
        const [a,b,c]=points;
        const dx=b.x-a.x,dz=b.z-a.z,ex=c.x-a.x,ez=c.z-a.z;
        const det=dx*ez-dz*ex;
        if(Math.abs(det)<1.e-6 || Math.max(a.y,b.y,c.y)<2) continue;
        const x0=Math.max(0,Math.ceil(Math.min(a.x,b.x,c.x))),x1=Math.min(n-1,Math.max(a.x,b.x,c.x));
        const z0=Math.max(0,Math.ceil(Math.min(a.z,b.z,c.z))),z1=Math.min(n-1,Math.max(a.z,b.z,c.z));
        for(let z=z0;z<=z1;z++) for(let x=x0;x<=x1;x++) {
          const u=((x-a.x)*ez-(z-a.z)*ex)/det,v=((z-a.z)*dx-(x-a.x)*dz)/det;
          if(u<0 || v<0 || u+v>1) continue;
          const k=2*(z*n+x)+1;
          const h=a.y+(b.y-a.y)*u+(c.y-a.y)*v;
          data[k]=Math.max(data[k],Math.min(255,Math.round(h*2)));
        }
      }
    });
  }

  function canopyMap(T,trees,root) {
    const stride=root?2:1,n=1024,data=new Uint8Array(n*n*stride);
    if(root) roofField(T,root,data,n);
    const evergreen=data.slice();
    for(const {x,z,base,length,kind,winterBare} of trees) {
      if(kind==='hedge'||kind==='flowers') continue;
      const r=Math.max(1.4,length*.88),h=Math.min(19,length*2.19);
      const u=Math.floor((x+1024)/2),v=Math.floor((z+1024)/2),k=Math.ceil(r/2);
      for(let i=Math.max(0,u-k);i<=Math.min(n-1,u+k);i++)
        for(let j=Math.max(0,v-k);j<=Math.min(n-1,v+k);j++) {
          const d=((2*i-1023-x)**2+(2*j-1023-z)**2)/(r*r);
          if(d>1) continue;
          const peak=Math.min(255,10*(base+h*(.59+.41*Math.sqrt(1-d))));
          const cell=(i+j*n)*stride;
          data[cell]=Math.max(data[cell],peak);
          if(!winterBare) evergreen[cell]=Math.max(evergreen[cell],peak);
        }
    }
    const map=new T.DataTexture(data,n,n,root?T.RGFormat:T.RedFormat);
    // Keep a single sampler shared by dorms, teaching blocks and shops.
    // Switching seasons only uploads the alternate height field once.
    map.setDormant=winter=>{
      const next=winter?evergreen:data;
      if(map.image.data!==next) {map.image.data=next;map.needsUpdate=true;}
    };
    map.magFilter=map.minFilter=T.LinearFilter;
    map.needsUpdate=true;
    return map;
  }

  // Estimate how much skylight the buildings obscure near street level and
  // on the upper floors. Integrate the highest roof angle on each spoke.
  // Canopy height (R) changes by season, roof height (G) stays fixed.
  function skyObstruction(T,field) {
    const {width,data}=field.image,n=width/2;
    const result=new Uint8Array(2*n*n);
    const steps=[6,12,21,34,52],directions=16,offsets=[];
    for(let i=0;i<directions;i++) for(const metres of steps) {
      const a=(i+.25)*Math.PI*2/directions;
      offsets.push(Math.round(.5*metres*Math.cos(a))+width*Math.round(.5*metres*Math.sin(a)));
    }
    const margin=Math.ceil(steps.at(-1)/4);
    for(let z=margin;z<n-margin;z++) for(let x=margin;x<n-margin;x++) {
      const start=2*(x+z*width),out=2*(x+z*n);
      let low=0,high=0;
      for(let i=0;i<offsets.length;i+=steps.length) {
        let lo=0,hi=0;
        for(let j=0;j<steps.length;j++) {
          const p=2*(start+offsets[i+j])+1;
          const h=(data[p]+data[p+2]+data[p+2*width]+data[p+2*width+2])*.125;
          if(h<=1) continue;
          lo=Math.max(lo,(h-1)/steps[j]);
          hi=Math.max(hi,(h-12)/steps[j]);
        }
        low+=lo*lo/(1+lo*lo);
        high+=hi*hi/(1+hi*hi);
      }
      result[out]=Math.round(255*low/directions);
      result[out+1]=Math.round(255*high/directions);
    }
    const map=new T.DataTexture(result,n,n,T.RGFormat);
    map.minFilter=map.magFilter=T.LinearFilter;
    map.needsUpdate=true;
    return map;
  }

  // Shared by masonry, balcony returns, roads and footpaths. Modulate only
  // the sky contribution, leaving lamps, lit windows and direct sun intact.
  function streetLight(shader,sky,ground=false) {
    if(!sky?.obstruction) return;
    Object.assign(shader.uniforms,{blockedSky:sky.obstruction,solarRay:sky.sunDir,skyDay:sky.day,
      skyCloud:sky.cloudCover,roofHeights:sky.crownsXZ,aggregateMap:sky.aggregate,wetGround:sky.wet,
      windowGlow:sky.windowSpill});
    shader.vertexShader='varying vec3 skySite;\n'+shader.vertexShader.replace('#include <project_vertex>',`
      vec4 loc=vec4(transformed,1.);
      #ifdef USE_INSTANCING
        loc=instanceMatrix*loc;
      #endif
      skySite=(modelMatrix*loc).xyz;
      #include <project_vertex>`);
    shader.fragmentShader=`
      varying vec3 skySite;
      uniform sampler2D blockedSky,roofHeights,aggregateMap,windowGlow;
      uniform vec3 solarRay;
      uniform float skyDay,skyCloud,wetGround;
    `+shader.fragmentShader.replace('#include <aomap_fragment>',`
      #include <aomap_fragment>
      vec2 coverUV=skySite.xz;
      ${ground?'':'coverUV+=normalize(cross(dFdx(skySite),dFdy(skySite))).xz*3.;'}
      vec2 skyMass=texture2D(blockedSky,coverUV/2048.+.5).rg;
      float blocked=mix(skyMass.x,skyMass.y,smoothstep(.8,12.,skySite.y))
        *(1.-smoothstep(12.,34.,skySite.y));
      float exposureLoss=blocked*(.68+.07*skyDay);
      reflectedLight.indirectDiffuse*=1.-vec3(.91,.86,.75)*exposureLoss;
      // On a clear day the blue hemisphere dominates in deep shade.
      // A patch of sunlit paving adds warmer bounce to adjacent walls.
      float clearSun=skyDay*(1.-skyCloud)*smoothstep(.02,.31,solarRay.y);
      reflectedLight.indirectDiffuse*=mix(vec3(1.),vec3(.84,.94,1.12),clearSun);
      ${ground?'':`
        vec3 facadeN=inverseTransformDirection(normal,viewMatrix);
        float bounceWeight=(1.-smoothstep(1.1,9.,skySite.y))*(1.-blocked)*
          (1.-smoothstep(.01,.64,facadeN.y));
        reflectedLight.indirectDiffuse+=diffuseColor.rgb*vec3(.081,.054,.029)*clearSun*bounceWeight;
      `}
      ${ground?`
        if(skyDay<.999) {
          vec2 light=texture2D(windowGlow,skySite.xz/2048.+.5).rg;
          vec3 pools=light.x*vec3(.195,.282,.41)+light.y*vec3(.477,.377,.252);
          reflectedLight.indirectDiffuse+=pools*diffuseColor.rgb*(1.-skyDay)*(1.-smoothstep(.25,2.4,skySite.y));
        }
        // Continue the shade of buildings outside the moving shadow map.
        // Low quality uses the roof field throughout, without a depth pass.
        float farShade=skyDay*(1.-skyCloud)*smoothstep(.03,.15,solarRay.y);
        #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
          vec2 shadowEdge=abs(vDirectionalShadowCoord[0].xy/vDirectionalShadowCoord[0].w-.5);
          farShade*=smoothstep(.45,.5,max(shadowEdge.x,shadowEdge.y));
        #endif
        if(farShade>.001 && blocked>.002) {
          float shade=0.;
          for(int i=0;i<8;i++) {
            float t=3.+float(i)*(4.1+.55*float(i));
            vec3 at=skySite+t*solarRay;
            float roof=textureLod(roofHeights,at.xz/2048.+.5,0.).g*127.5;
            shade=max(shade,smoothstep(1.,5.,roof)*smoothstep(-1.5,2.4,roof-at.y));
          }
          reflectedLight.directDiffuse*=1.-.89*shade*farShade*smoothstep(.002,.039,blocked);
        }
        // Metre-space granite crystals and aggregate. Use the transverse
        // footprint as well as the receding axis so oblique slabs retain
        // their grain. No screen-space noise as the player turns.
        vec3 toEye=cameraPosition-skySite;
        float dist2=dot(toEye,toEye);
        vec2 grainSite=mat2(.813,-.582,.582,.813)*skySite.xz;
        vec2 dx=dFdx(grainSite),dy=dFdy(grainSite);
        if(dist2<625.) {
          vec3 eyeDir=toEye*inversesqrt(max(.001,dist2));
          float falloff=1.-smoothstep(42.,625.,dist2);
          float chips=textureGrad(aggregateMap,grainSite*1.42,dx*1.08,dy*1.08).r;
          float fines=textureGrad(aggregateMap,grainSite*4.39,dx*3.45,dy*3.45).r;
          float grit=clamp((chips-.5)*.49+(fines-.5)*.92,-.41,.51);
          float sunlit=dot(reflectedLight.directDiffuse,vec3(.31,.58,.11));
          float sheen=pow(max(0.,dot(reflect(-eyeDir,vec3(0.,1.,0.)),solarRay)),14.);
          float polish=smoothstep(.036,.13,min(diffuseColor.r,diffuseColor.b));
          float grazing=pow(clamp(1.-eyeDir.y,0.,1.),4.);
          float facet=clamp(1.+grit*2.3,.12,2.);
          reflectedLight.directDiffuse*=1.+grit*falloff;
          reflectedLight.indirectDiffuse*=1.+grit*falloff*.77;
          reflectedLight.directDiffuse+=vec3(1.,.89,.72)*sunlit*sheen*facet*falloff*polish*
            (.27+.65*wetGround)*(1.-skyCloud)*skyDay;
          reflectedLight.indirectDiffuse+=vec3(.013,.022,.037)*grazing*falloff*facet*polish*
            (1.-blocked)*skyDay*(.69+1.7*wetGround);
        }
      `:''}
    `);
  }

  // The campus and the coast contain thousands of stems. Query only
  // intersecting tiles when the camera advances, then apply the exact
  // distance check in each pass. The output list is reused per index.
  function treeTiles(items=[]) {
    const cells=new Map(),out=[];
    const bin=u=>Math.floor(u/64);
    const key=(x,z)=>x*65536+z;
    function push(t) {
      const k=key(bin(t.x),bin(t.z));
      if(!cells.has(k)) cells.set(k,[]);
      cells.get(k).push(t);
    }
    for(const t of items) push(t);
    function near(p,r) {
      const x1=bin(p.x+r),z1=bin(p.z+r);
      out.length=0;
      for(let x=bin(p.x-r);x<=x1;x++) for(let z=bin(p.z-r);z<=z1;z++) {
        const tile=cells.get(key(x,z));
        if(tile) for(const item of tile) out.push(item);
      }
      return out;
    }
    // A diameter spans at most ceil(d / 64) + 1 cells on either axis,
    // including a camera on the seam. Sum the densest possible tiles.
    function capacity(r) {
      const n=(Math.ceil(2*r/64)+1)**2;
      return Array.from(cells.values(),a=>a.length).sort((a,b)=>b-a)
        .slice(0,n).reduce((total,count)=>total+count,0);
    }
    return {near,capacity,push};
  }

  // A single batch of small, irregular sprays follows the existing tree
  // locations. The dense inner crown and shadow silhouette remain in the atlas.
  // One value per tree, shared by the atlas and its individual leaf sprays.
  // Clusters turn at slightly different times, with some green left in autumn.
  function crownPhase(x,z) {
    const patch=.5+.25*Math.sin(x*.149+z*.036)+.25*Math.cos(z*.121-x*.071);
    const hash=Math.sin(x*16.684+z*27.783)*8173.12;
    return .48*patch+.52*(hash-Math.floor(hash));
  }
  const foliageTone=`
    attribute float phaseColor;
    uniform float autumn;
    vec3 canopyTone(bool shrub) {
      float p=phaseColor;
      vec3 gold=mix(vec3(5.45,1.87,.24),vec3(3.78,1.57,.32),smoothstep(.38,.63,p));
      vec3 copper=mix(vec3(4.32,.83,.22),vec3(4.88,.24,.16),smoothstep(.62,.84,p));
      vec3 dye=mix(gold,copper,smoothstep(.47,.67,p));
      float strength=autumn*smoothstep(.20,.33,p)*(shrub?.23:1.);
      return mix(vec3(1.),dye,strength);
    }
  `;
  function leafSprays(T,scene,sky,wind,strength,hue,petals,autumn) {
    let seed=85021;
    const rand=()=> (seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296;
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=512;
    const ctx=canvas.getContext('2d');
    ctx.scale(2,2);
    // Distribute pointed leaflets on twigs. Red holds light, green holds
    // petal membership, blue is the vein highlight, alpha is coverage.
    for(let k=0;k<62;k++){
      const a=k*2.39996,r=(94+12*Math.sin(5*a)+7*Math.sin(a*3.))*Math.sqrt((k+.4)/62);
      const x=128+r*Math.cos(a),y=128+r*.86*Math.sin(a);
      const bloom=rand()>.46;
      for(let j=0;j<14;j++) {
        const t=rand()*6.283,rad=23*Math.sqrt(rand());
        const light=Math.floor(78+rand()*119+.39*r);
        ctx.save();
        ctx.translate(x+Math.cos(t)*rad,y+Math.sin(t)*rad);
        ctx.rotate(t*.54+a*.29+rand()*.8);
        ctx.scale(.48+.36*rand(),.47+.46*rand());
        ctx.beginPath();
        ctx.moveTo(-11,0);
        ctx.quadraticCurveTo(1,-10,12,-1);
        ctx.quadraticCurveTo(2,10,-11,0);
        ctx.fillStyle='rgb('+light+',0,18)';
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(-11,0);ctx.lineTo(10,-1);
        ctx.strokeStyle='rgb('+light+',0,92)';ctx.lineWidth=1.32;ctx.stroke();
        ctx.restore();
      }
      // Store five notched petals in the green channel of the same atlas.
      // Only flowering species read this mask. No extra transparent planes.
      if(bloom) for(let j=0;j<8;j++) {
        const spin=j*2.4+a,reach=6.3*Math.sqrt(j);
        const size=.76+.26*Math.cos(k*14.1+j*3.8);
        ctx.save();
        ctx.translate(x+Math.cos(spin)*reach,y+Math.sin(spin)*reach);
        ctx.rotate(spin);
        ctx.scale(size,size);
        const shade=Math.round(158+33*Math.sin(j*2.1+k));
        ctx.fillStyle='rgb('+shade+',255,20)';
        for(let i=0;i<5;i++) {
          ctx.beginPath();
          ctx.moveTo(0,0);
          ctx.quadraticCurveTo(4,-4.6,6.2,-1.9);
          ctx.quadraticCurveTo(6.9,-.9,5.7,0);
          ctx.quadraticCurveTo(7.2,1.5,5.6,2.2);
          ctx.quadraticCurveTo(3,3.2,0,0);
          ctx.fill();
          ctx.rotate(Math.PI*.4);
        }
        ctx.beginPath();
        ctx.moveTo(-2,0);ctx.lineTo(2,0);
        ctx.strokeStyle='rgb(154,255,255)';ctx.lineWidth=2.7;ctx.stroke();
        ctx.restore();
      }
    }
    const map=new T.CanvasTexture(canvas);
    map.anisotropy=2;
    // The individual sprays are sloped, with the stem inside the crown.
    const g=new T.BufferGeometry(),p=[],uv=[],idx=[];
    for(let i=0;i<3;i++){
      const a=i*2.094,cs=Math.cos(a),sn=Math.sin(a);
      const offset=p.length/3;
      for(const [u,v] of [[0,0],[1,0],[1,1],[0,1]]) {
        const rx=u-.5,rz=(v-.45)*(i===0?.88:.56)+.08;
        // Twist the tip off the stem plane without adding triangles.
        const curl=rx*(v-.24)*(.36-.21*i);
        p.push(rx*cs-(rz+curl)*sn,(v-.5)*(i===0?.43:.83)-curl,rx*sn+(rz+curl)*cs);
        uv.push(u,v);
      }
      idx.push(offset,offset+1,offset+2,offset,offset+2,offset+3);
    }
    g.setAttribute('position',new T.Float32BufferAttribute(p,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    g.setIndex(idx);
    const max=16384;
    const normals=new T.InstancedBufferAttribute(new Float32Array(max*4),4);
    g.setAttribute('bough',normals);
    const phases=new T.InstancedBufferAttribute(new Float32Array(max),1);
    g.setAttribute('phaseColor',phases);
    const range={value:1};
    const material=new T.MeshBasicMaterial({side:T.DoubleSide,map,alphaTest:.41});
    material.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms, {limit:range,clock:wind,breeze:strength,hue,petals,autumn,
        day:sky.day,dusk:sky.dusk,sunDir:sky.sunDir,cover:sky.cloudCover});
      shader.vertexShader=foliageTone+'attribute vec4 bough; varying vec3 tint; varying float flowers,petalLight; uniform vec3 sunDir; uniform float clock,breeze,limit,cover;\n'+shader.vertexShader.replace(
        '#include <begin_vertex>',`
          #include <begin_vertex>
          vec3 center=instanceMatrix[3].xyz;
          float reach=limit*(bough.w>.5?.57:1.);
          float scale=1.-smoothstep(reach*.66,reach,distance(center,cameraPosition));
          transformed*=scale;
          // As the fine detail recedes, sink the outer shoots back into
          // the parent crown before they shrink to individual dots.
          transformed-=.33*(1.-scale)*bough.xyz;
          float motion=sin(clock+center.x*.34+center.z*.21)+.43*sin(2.97*clock+center.x*1.64+center.y);
          transformed.x+=scale*motion*breeze*(.08+.12*uv.y);
          vec3 n=normalize(bough.xyz+.36*mat3(instanceMatrix)*position);
          float diffuse=dot(n,sunDir);
          float sun=(1.-cover*.77)*smoothstep(-.44,.96,diffuse);
          float transmission=pow(max(.0,dot(normalize(center-cameraPosition),sunDir)),3.);
          tint=instanceColor*canopyTone(bough.w>.5)*(.76+.29*uv.y)*(.325+.21*n.y+1.52*sun+.59*transmission);
          petalLight=.32+.17*n.y+.73*sun+.19*transmission;
          flowers=bough.w;`);
      shader.fragmentShader='varying vec3 tint; varying float flowers,petalLight; uniform vec3 hue; uniform float day,dusk,petals;\n'+shader.fragmentShader.replace(
        '#include <map_fragment>',`
          vec4 blade=texture2D(map,vMapUv);
          vec3 skyTint=mix(vec3(.13,.17,.28),mix(vec3(.97,1.,.89),vec3(1.05,.56,.32),dusk),day);
          vec3 albedo=tint*hue*vec3(.86,.86,.99);
          albedo=mix(albedo,vec3(dot(albedo,vec3(.29,.6,.11))),.18);
          float bloom=flowers>1.5?.84:flowers<-.5?petals:0.;
          vec3 petal=flowers>1.5?vec3(.74,.062,.031):vec3(1.,.62,.68);
          float centre=smoothstep(.48,.8,blade.b);
          petal=mix(petal,vec3(.91,.27,.11),centre);
          albedo=mix(albedo,petal*petalLight,bloom*smoothstep(.18,.65,blade.g));
          diffuseColor.rgb=albedo*skyTint*(.185+1.54*blade.r*blade.r+.28*min(blade.b,.46));
          diffuseColor.a=blade.a;
        `).replace('#include <color_fragment>','');
    };
    const mesh=new T.InstancedMesh(g,material,max);
    mesh.name='近景枝叶';
    mesh.setColorAt(0,new T.Color());
    mesh.count=0;mesh.frustumCulled=false;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    scene.add(mesh);
    const prev=new T.Vector3(Infinity,0,Infinity),matrix=new T.Matrix4(),size=new T.Vector3();
    const col=new T.Color(),trunks=treeTiles();
    function push(x,z,base,height,width,color,angle,kind,shrub,bare,phase) {
      trunks.push({x,z,base,height,width,phase,r:color.r,g:color.g,b:color.b,angle,kind,shrub,bare});
    }
    let dormant=false,lastView=-1;
    function update(anchor,quality,aerial,winter,view) {
      if(dormant!==winter) { dormant=winter;range.value=0; }
      const next=quality==='low'?0:quality==='high'?69:48;
      mesh.visible=next>0 && !aerial;
      if(!mesh.visible){range.value=0;return;}
      if(range.value===next && lastView===view.revision && prev.distanceToSquared(anchor)<6*6) return;
      lastView=view.revision;
      range.value=next;
      prev.copy(anchor);
      mesh.count=0;
      for(const tree of trunks.near(anchor,next+13)) {
        if(dormant && tree.bare) continue;
        const {x,z,base,height:h,width:w,angle,shrub,kind}=tree;
        const reach=next*(shrub?.57:1)+13;
        if((x-anchor.x)**2+(z-anchor.z)**2>reach*reach) continue;
        // The sprays do not cast shadows. Include the outermost leaf and
        // retain a margin for camera motion between frustum updates.
        if(!view.intersects(x,base+h*(shrub?.28:.622),z,.57*w+.32*h)) continue;
        seed=(x*233817+z*841.1)>>>0;
        const count=shrub?10:32;
        for(let j=0;j<count && mesh.count<max;j++) {
          const az=angle+j*2.39996+.53*rand();
          const up=(j+.35+rand()*.34)/count*1.89-.94;
          const lobe=shrub?0:Math.sin(3*az+angle+1.4*up)*.16+.086*Math.sin(5*az-up*3);
          // Offset the windward and sheltered sides by different amounts.
          // Use the same tree phase for the atlas and the close sprays.
          const drift=shrub?0:.13*Math.sin(az+2.4*angle)+.065*Math.cos(4*az);
          const spread=Math.sqrt(1-up*up)*Math.min(1.09,.71+.32*rand()+lobe+drift);
          const dx=spread*Math.cos(az),dz=spread*Math.sin(az);
          const y=base+h*(shrub?.28+.216*up:.622+.241*up+lobe*.21+drift*.12);
          const radius=w*(shrub?.32:.209)*(.77+.51*rand());
          const i=mesh.count++;
          matrix.makeRotationY(az+rand()).scale(size.set(radius,radius*(shrub?.72:.94),radius));
          matrix.setPosition(x+dx*w*.245,y,z+dz*w*.245);
          mesh.setMatrixAt(i,matrix);
          mesh.setColorAt(i,col.setRGB(tree.r,tree.g,tree.b).multiplyScalar(.78+.40*rand()));
          phases.setX(i,tree.phase);
          normals.setXYZW(i,dx,up,dz,kind==='flowers'?2:kind==='blossom'?-1:shrub?1:0);
        }
      }
      for(const a of [mesh.instanceMatrix,mesh.instanceColor,normals,phases]) if(a && mesh.count) {
        a.clearUpdateRanges();a.addUpdateRange(0,mesh.count*a.itemSize);a.needsUpdate=true;
      }
    }
    return {push,update,range};
  }

  // A folded blade, a fan-shaped blade and a notched petal. Geometry is
  // shared by the airborne and resting instances, including the midrib.
  function bladeGeometry(T,kind) {
    const rim=kind==='fan' ? [[0,-.53],[.11,-.18],[.39,.02],[.52,.24],[.31,.44],
      [.086,.46],[0,.28],[-.11,.46],[-.34,.41],[-.51,.21],[-.36,.012],[-.1,-.18]] :
      kind==='petal' ? [[0,-.46],[.25,-.19],[.35,.15],[.24,.46],[0,.34],[-.22,.48],[-.36,.2],[-.28,-.18]] :
      [[0,-.55],[.032,-.36],[.23,-.19],[.27,.051],[.19,.25],[0,.55],[-.17,.29],[-.27,.08],[-.21,-.19],[-.028,-.36]];
    const pos=[0,.024,0],rgb=[1.12,1.04,.85],indices=[];
    for(let i=0;i<rim.length;i++) {
      const [x,z]=rim[i];
      pos.push(x,.025+.13*Math.abs(x)+.21*z*z+.019*Math.sin(i*2),z);
      const v=(x>0?.86:.64)+.1*Math.sin(i*2);
      rgb.push(v,v*.95,v*.87);
      indices.push(0,1+(i+1)%rim.length,i+1);
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
    g.setIndex(indices);
    g.computeVertexNormals();
    return g;
  }

  // Sample only trees close to the camera. Positions stay anchored in the
  // world; changing view or walking away and back never reshuffles the ground.
  function litter(T,scene,trees,geo,sky) {
    const clock={value:0},gust={value:0},limit={value:0};
    const mat=new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true});
    mat.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,{leafClock:clock,gust,leafRange:limit,wet:sky.wet});
      shader.vertexShader='attribute vec2 flight;uniform float leafClock,gust,leafRange;\n'+shader.vertexShader.replace(
        '#include <begin_vertex>',`
        #include <begin_vertex>
        vec3 center=instanceMatrix[3].xyz;
        float d=length(center-cameraPosition);
        transformed*=1.-smoothstep(leafRange*.66,leafRange,d);
        if(flight.x>0.){
          float phase=flight.y;
          float t=fract(phase+leafClock*(.115+.069*fract(phase*67.)));
          float spin=phase*31.+leafClock*(3.+phase)+sin(leafClock*2.+phase)*gust;
          float tilt=1.12*sin(spin);
          float c=cos(tilt),s=sin(tilt);
          transformed.xy=mat2(c,s,-s,c)*transformed.xy;
          transformed*=smoothstep(0.,.07,t)*(1.-smoothstep(.94,1.,t));
          vec3 drift=vec3((.47+gust*1.7)*t+.39*sin(spin*.67),
            (1.-t)*flight.x+.064*sin(spin*1.35),.29*cos(spin*.72)+.45*t);
          // Instance scaling only affects the blade, never the flight path.
          transformed+=drift*mat3(instanceMatrix)/dot(instanceMatrix[0].xyz,instanceMatrix[0].xyz);
        }`);
      shader.fragmentShader='uniform float wet;\n'+shader.fragmentShader.replace(
        '#include <color_fragment>','#include <color_fragment>\ndiffuseColor.rgb*=1.-.35*wet;');
    };
    const groups=new Map(),origin=new T.Vector3(Infinity,0,Infinity);
    const color=new T.Color(),matrix=new T.Matrix4(),size=new T.Vector3();
    const stems=treeTiles(trees.filter(t=>t.length>1.25 && t.kind!=='hedge' && t.kind!=='flowers'));
    const make=kind=>{
      const g=bladeGeometry(T,kind);
      const n=kind==='petal'?1280:2048;
      const flight=new T.InstancedBufferAttribute(new Float32Array(n*2),2);
      flight.setUsage(T.DynamicDrawUsage);
      g.setAttribute('flight',flight);
      const layer=new T.InstancedMesh(g,mat,n);
      layer.name='季节落叶与花瓣 · '+kind;
      layer.count=0;layer.receiveShadow=true;layer.frustumCulled=false;
      layer.instanceMatrix.setUsage(T.DynamicDrawUsage);
      layer.setColorAt(0,color);layer.instanceColor.setUsage(T.DynamicDrawUsage);
      scene.add(layer);
      groups.set(kind,layer);
      return layer;
    };
    let mode;
    return (camera,quality,aerial,dt,weather,season)=>{
      const reach=quality==='high'?21:15;
      const key=quality==='low'||aerial||season==='winter'||weather==='snow'?'off':season+reach;
      clock.value+=dt*(weather==='wind'?1.29:1);
      gust.value+=(Number(weather==='wind')-gust.value)*(1-Math.exp(-dt*1.8));
      if(key===mode && (mode==='off'||origin.distanceToSquared(camera.position)<9)) return;
      mode=key;origin.copy(camera.position);
      limit.value=reach;
      for(const layer of groups.values()) {layer.visible=false;layer.count=0;}
      if(key==='off') return;
      for(const tree of stems.near(origin,reach+7)) {
        const {x,z,length:h,base}=tree;
        if((x-origin.x)**2+(z-origin.z)**2>(reach+7)**2) continue;
        const phase=crownPhase(x,z);
        const bloom=tree.kind==='blossom' && season==='spring';
        const fall=season==='autumn' && phase>.225;
        const kind=bloom?'petal':fall && phase<.5?'fan':'leaf';
        const layer=groups.get(kind)||make(kind);
        const flight=layer.geometry.attributes.flight;
        let seed=(Math.imul(Math.round(x*100),49639)^Math.imul(Math.round(z*100),195319))>>>0;
        const rnd=()=>(seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296;
        const heading=rnd()*6.283;
        const moving=bloom?9:fall?3:0;
        const n=bloom?91:fall?59:5;
        const pigment=bloom?0xffc8c6:fall?(phase<.49?0xfabe31:phase<.69?0xd78324:0xb6491c):0x99773b;
        for(let i=0;i<n;i++) {
          const a=heading+(i%4===0?rnd()*6.283:Math.floor(rnd()*3)*2.09+rnd()*.82);
          const r=.55+Math.min(4.5,h*1.16)*rnd()**1.44;
          const u=x+Math.cos(a)*r,v=z+Math.sin(a)*r;
          const scale=(bloom?.048:.119)*(.72+.72*rnd());
          const yaw=rnd()*6.283,brightness=.65+.67*rnd(),phase0=rnd();
          if((origin.x-u)**2+(origin.z-v)**2>(reach+3)**2) continue;
          const y=geo.height(u,v,base);
          if(Math.abs(y-base)>.34 || layer.count>=layer.instanceMatrix.count) continue;
          const j=layer.count++;
          layer.setMatrixAt(j,matrix.makeRotationY(yaw).scale(size.setScalar(scale)).setPosition(u,y+.017,v));
          layer.setColorAt(j,color.set(pigment).multiplyScalar(brightness));
          flight.setXY(j,i<moving?Math.min(h*1.26,5):0,phase0);
        }
      }
      for(const layer of groups.values()) if(layer.count) {
        layer.visible=true;
        for(const a of [layer.instanceMatrix,layer.instanceColor,layer.geometry.attributes.flight]) {
          a.clearUpdateRanges();a.addUpdateRange(0,layer.count*a.itemSize);a.needsUpdate=true;
        }
      }
    };
  }

  // Widen the stem gradually at ground level. Buttress ridges taper back
  // into the existing trunk, so the collision grid and canopy stay aligned.
  function rootFlare(T) {
    // Asymmetric ribs taper toward the stem, and run into the soil
    // at different heights. Bury the skirt even on a shallow slope.
    const points=[],indices=[],sides=32;
    const ribs=[[.27,.67],[1.34,.44],[2.07,.56],[3.42,.85],[4.8,.61],[5.56,.33]];
    const rings=[[-.068,1.16,1.19],[.008,1.12,1.12],[.047,1.09,.72],[.118,1.045,.39],
      [.214,1.012,.21],[.363,.966,.087],[.526,.87,.032],[.69,.68,0]];
    for(const [y,r,relief] of rings) {
      const offset=points.length/3;
      for(let j=0;j<sides;j++) {
        const a=j*Math.PI*2/sides;
        let ridge=0;
        for(const [angle,length] of ribs) {
          const d=a-angle+.16*Math.sin(angle*3.61+y*4.1);
          const affinity=Math.max(0,Math.cos(d));
          ridge+=length*affinity**(22-16*y);
        }
        const radius=r+relief*(ridge+.045*Math.sin(3*a+.5));
        const rise=Math.min(.025,Math.max(0,y*.49))*Math.sin(5*a+1.7*y)*relief;
        points.push(Math.cos(a)*radius,y+rise,Math.sin(a)*radius);
        if(!offset) continue;
        const i=offset+j,k=offset+(j+1)%sides;
        indices.push(i-sides,i,k,k,k-sides,i-sides);
      }
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(points,3));
    g.setIndex(indices);g.computeVertexNormals();
    return g;
  }

  function fork(T) {
    // Each instance is stretched along local Y by the length of a limb.
    // Sweep two thinner offshoots out of the same gently bent centreline.
    const positions=[],indices=[];
    const centre=t=>[Math.sin(t*5.9)*.51,t-.5,Math.sin(t*3.6)*.91];
    function ring([x,y,z],r,sides,connect) {
      const k=positions.length/3;
      for(let i=0;i<sides;i++) {
        const a=2*Math.PI*i/sides;
        positions.push(x+r*Math.sin(a),y,z+r*Math.cos(a));
        if(!connect) continue;
        const p=k+i,q=k+(i+1)%sides;
        indices.push(p-sides,q-sides,p,p,q-sides,q);
      }
    }
    for(let i=0;i<5;i++) ring(centre(i/4),1-.82*i/4,6,i>0);
    for(const [t,a] of [[.31,1.17],[.52,4.34]]) {
      const [x,y,z]=centre(t),dx=Math.sin(a),dz=Math.cos(a);
      ring([x,y,z],.48,4,false);
      ring([x+dx*3.4,y+.21,z+dz*3.4],.32,4,true);
      ring([x+dx*9-dz*1.7,y+.39,z+dz*9+dx*1.7],.056,4,true);
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    g.setIndex(indices);
    g.computeVertexNormals();
    return g;
  }

  // Crossed, slightly inclined branch layers share a real 3D trunk. Their
  // offsets stay fixed in world space, so walking around a tree reveals depth.
  // An evergreen shoot in UV space. Mipmaps average the needle gaps
  // in distant views. A solid centre texel also covers the bare wood.
  function needles(T) {
    const size=256,pixels=new Uint8Array(size*size*4);
    let seed=2591;
    const rand=()=>(seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296;
    function stroke(x,y,dx,dy,value,r) {
      const n=Math.ceil(Math.hypot(dx,dy)*1.6);
      for(let i=0;i<=n;i++) {
        const a=Math.round(x+dx*i/n),b=Math.round(y+dy*i/n);
        for(let u=a-r;u<=a+r;u++) for(let v=b-r;v<=b+r;v++) {
          if(u<0 || v<0 || u>=size || v>=size) continue;
          const k=(v*size+u)*4;
          pixels[k]=pixels[k+1]=pixels[k+2]=value;
          pixels[k+3]=255;
        }
      }
    }
    // Alternate long and short sprays, leaving deep, open notches. The
    // notches need to survive down to a frond only 10-15 pixels across.
    stroke(128,0,0,247,144,2);
    for(let i=0;i<14;i++) {
      const y=5+i*14.9+rand()*6,side=i%2?1:-1;
      const dx=side*(79+rand()*25)*(1-.81*(y/210)**1.84),dy=36+rand()*21-y*.095;
      const curl=8+rand()*10;
      let x0=128,y0=y;
      const tone=102+rand()*73;
      for(let j=1;j<=28;j++) {
        const t=j/28,x=128+dx*t,v=y+dy*t-curl*t*(1-t)*3;
        stroke(x0,y0,x-x0,v-y0,141,j<24?1:0);
        x0=x;y0=v;
        const lean=Math.atan2(dy-curl*(1-2*t)*3,Math.abs(dx));
        for(const wing of [-1,1]) {
          const a=lean+wing*(.69+.78*rand()-.34*t);
          const length=(9+rand()*13)*(.72+.4*t)*(1.-.36*y/210);
          stroke(x,v,side*length*Math.cos(a),length*Math.sin(a),
            tone+43*t+rand()*29,j%5?0:1);
        }
      }
    }
    for(let j=0;j<22;j++) stroke(128,207+1.8*j,(j%2?1:-1)*(6+rand()*12),11,196,0);
    // Colour the transparent texels as well, so alpha-tested mip levels
    // do not acquire a black fringe on sunlit shoots.
    for(let i=0;i<pixels.length;i+=4)
      if(!pixels[i+3]) pixels[i]=pixels[i+1]=pixels[i+2]=153;
    const texture=new T.DataTexture(pixels,size,size);
    texture.generateMipmaps=true;
    texture.magFilter=T.LinearFilter;
    texture.minFilter=T.LinearMipmapLinearFilter;
    texture.needsUpdate=true;
    return texture;
  }

  // One shared mesh per level of detail. The trunk below the first
  // whorl comes from the same survey and collision data as the other trees.
  function coniferCrowns(T,scene,trees) {
    let seed=8162;
    const rand=()=>(seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296;
    const pos=[],rgb=[],uv=[],indices=[],outline=[];
    const wood=new T.Color(0x534339),deep=new T.Color(0x162522),sun=new T.Color(0x839154);
    function vertex(p,c,u=.5,v=.5) {
      uv.push(u,v);
      pos.push(p.x,p.y,p.z);
      rgb.push(c.r,c.g,c.b);
      return pos.length/3-1;
    }
    function branch(a,b,r,s) {
      const along=b.clone().sub(a).normalize();
      const u=new T.Vector3(0,0,1).cross(along).normalize(),v=along.cross(u);
      const k=pos.length/3;
      for(let i=0;i<5;i++) {
        const d=u.clone().multiplyScalar(Math.cos(i*1.257)).addScaledVector(v,Math.sin(i*1.257));
        vertex(a.clone().addScaledVector(d,r),wood);
        vertex(b.clone().addScaledVector(d,s),wood);
        const l=k+i*2,h=k+(i+1)%5*2;
        indices.push(l,h,l+1,l+1,h,h+1);
        if(r>.01) outline.push(l,h,l+1,l+1,h,h+1);
      }
    }
    branch(new T.Vector3(0,.62,0),new T.Vector3(0,2.34,0),.029,.002);
    for(let i=0;i<13;i++) {
      const t=i/13,h=.62+1.67*t+.048*Math.sin(i*4.13),w=.86*(1-.85*t**1.75)*(1+.087*Math.sin(i*2.49));
      const count=8-Math.floor(t*4),spin=rand()*6.28;
      for(let j=0;j<count;j++) {
        // Long lower branches sag in the middle. New growth turns up.
        const a=spin+(j+.39*rand())*6.28/count;
        const out=new T.Vector3(Math.cos(a),0,Math.sin(a)),side=new T.Vector3(-out.z,0,out.x);
        const origin=new T.Vector3(0,h+rand()*.09,0),span=w*(.49+.51*rand()+.14*Math.cos(a*2.33+i));
        const elbow=origin.clone().addScaledVector(out,span*.52);
        elbow.y+=span*(.14*t-.19*rand());
        const end=elbow.clone().addScaledVector(out,span*.48).addScaledVector(side,.14*span*(rand()-.5));
        end.y+=.008+span*(.11*t+.19*rand()-.082);
        branch(origin,elbow,.009-.005*t,.005);
        branch(elbow,end,.005,.001);
        const tone=deep.clone().lerp(sun,.19+.32*rand()+.18*t);
        for(let k=0;k<15;k++) {
          const u=.12+k*.062,sign=k%2?1:-1;
          const root=u<.52?origin.clone().lerp(elbow,u/.52):elbow.clone().lerp(end,(u-.52)/.48);
          const size=(.086+.103*rand())*(1-.38*t);
          const tip=root.clone().addScaledVector(out,size*.94).addScaledVector(side,size*sign*(1.14-u*.8));
          tip.y+=size*(-.68+1.14*rand()+.67*t+.29*Math.sin(a*5)+.22*Math.cos(k*1.9));
          const width=side.clone().multiplyScalar(.3+.19*rand()).addScaledVector(out,-sign*(.40-.26*u));
          width.y=rand()*1.08-.54;
          width.multiplyScalar(size*1.12);
          const color=tone.clone().multiplyScalar(.86+.53*rand());
          const top=color.clone().lerp(sun,.32+.24*Math.cos(a*3.2+k*1.4));
          const middle=root.clone().lerp(tip,.5);
          middle.y+=size*(rand()-.54)*.18;
          const b=pos.length/3;
          for(const v of [-1,1]) {
            const edge=middle.clone().addScaledVector(width,v);
            edge.y+=size*.103;
            vertex(root.clone().addScaledVector(width,.49*v),deep,.5+v*.5,0);
            vertex(edge,color,.5+v*.5,.5);
            vertex(tip.clone().addScaledVector(width,.65*v),top,.5+v*.5,1);
          }
          // Fold around the twig spine rather than presenting a broad,
          // flat strip to the eye. Distant trees keep the four corners.
          const spine=middle.clone().addScaledVector(out,.061*size);
          spine.y-=size*(.14+.12*Math.sin(k*2.63+a));
          const q=vertex(spine,color.clone().lerp(deep,.31),.5,.5);
          for(const [l,r] of [[0,3],[3,4],[4,5],[5,2],[2,1],[1,0]])
            indices.push(b+l,b+r,q);
          outline.push(b,b+3,b+2,b+2,b+3,b+5);
        }
      }
    }
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    geometry.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
    geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const distant=new T.BufferGeometry();
    for(const [name,attr] of Object.entries(geometry.attributes)) distant.setAttribute(name,attr);
    distant.setIndex(outline);
    const mat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,map:needles(T),alphaTest:.325});
    // Very small needles scatter light through both sides. Keep the crown
    // shaded at its base while avoiding black planes at grazing angles.
    mat.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
        vec4 frond=texture2D(map,vMapUv,-.57);
        diffuseColor.rgb*=frond.rgb*(.75+.59*vMapUv.y);
        diffuseColor.a*=frond.a;`).replace('#include <normal_fragment_begin>',`
        #include <normal_fragment_begin>
        normal=normalize(normal+.69*mat3(viewMatrix)*vec3(0.,1.,0.));`);
    };
    const layers=[geometry,distant].map(geo=>{
      const layer=new T.InstancedMesh(geo,mat,trees.length);
      layer.name='主楼步道 · 常绿针叶树';
      layer.castShadow=layer.receiveShadow=true;
      layer.frustumCulled=false;
      layer.visible=false;
      scene.add(layer);
      return layer;
    });
    const matrices=trees.map(({x,z,base,length,leanX=0,leanZ=0})=>{
      const w=length*(.74+rand()*.43);
      const m=new T.Matrix4().makeRotationY(rand()*6.28).scale(new T.Vector3(w,length,w*(1+.18*Math.cos(.87*x+z)))).setPosition(x,base,z);
      m.elements[4]=length*leanX;
      m.elements[6]=length*leanZ;
      return m;
    });
    const last=new Uint8Array(trees.length),bounds=foliageBounds(geometry,matrices);
    return (eye,quality,aerial,reach,view)=>{
      const near=aerial||quality==='low'?0:quality==='high'?52:35;
      let changed=false;
      for(let i=0;i<trees.length;i++) {
        const d=(eye.x-trees[i].x)**2+(eye.z-trees[i].z)**2;
        const level=d>(reach+15)**2 || (view && !view.caster(bounds[i]))?0:d<near*near?1:2;
        if(level!==last[i]) changed=true;
        last[i]=level;
      }
      if(!changed) return;
      for(const layer of layers) layer.count=0;
      for(let i=0;i<trees.length;i++) {
        if(!last[i]) continue;
        const layer=layers[last[i]-1];
        layer.setMatrixAt(layer.count++,matrices[i]);
      }
      for(const layer of layers) {
        layer.visible=layer.count>0;
        if(layer.visible) layer.instanceMatrix.needsUpdate=true;
      }
    };
  }

  // Tree shapes are shared. Transform each bounding sphere once and
  // allow for the slight shear that gives the trunk its inclination.
  function foliageBounds(geometry,matrices) {
    geometry.computeBoundingSphere();
    return matrices.map(m=>{
      const sphere=geometry.boundingSphere.clone().applyMatrix4(m);
      sphere.radius*=1.1;
      return sphere;
    });
  }

  // A conservative view shared by the foliage batches.
  // The margin covers 1.5 m of travel and a 6 degree turn between updates.
  function foliageView(T) {
    const frustum=new T.Frustum(),projection=new T.Matrix4(),matrix=new T.Matrix4();
    const position=new T.Vector3(),orientation=new T.Quaternion(),bounds=new T.Sphere();
    let enabled=false,shadows=false;
    const light=new T.Vector3(),allowance=new Float32Array(6);
    return {
      revision:0,
      update(camera,sun) {
        if(!camera) {
          if(enabled) this.revision++;
          enabled=false;
          return;
        }
        if(enabled && shadows===!!sun && (!sun || light.distanceToSquared(sun)<.000025) &&
          projection.equals(camera.projectionMatrix) &&
          position.distanceToSquared(camera.position)<2.25 &&
          Math.abs(orientation.dot(camera.quaternion))>.99863) return;
        enabled=true;
        camera.updateMatrixWorld();
        orientation.copy(camera.quaternion);
        position.copy(camera.position);
        projection.copy(camera.projectionMatrix);
        frustum.setFromProjectionMatrix(matrix.multiplyMatrices(projection,camera.matrixWorldInverse));
        // Sweep the sphere away from the sun through the full depth of
        // the street shadow camera. The angular margin includes sun motion.
        shadows=!!sun;
        if(sun) {
          light.copy(sun);
          for(let i=0;i<6;i++)
            allowance[i]=240*Math.max(0,.115-frustum.planes[i].normal.dot(light));
        }
        this.revision++;
      },
      caster({center,radius}) {
        if(!enabled) return true;
        const margin=radius+1.7+.11*center.distanceTo(position);
        for(let i=0;i<6;i++) {
          const pad=shadows?allowance[i]:0;
          if(frustum.planes[i].distanceToPoint(center)<-margin-pad) return false;
        }
        return true;
      },
      // A low clipped hedge can only project a short distance across the
      // path. Test the swept volume as well as the foliage itself.
      shrub(x,y,z,height) {
        if(!enabled) return true;
        bounds.center.set(x,y+height*.5,z);
        const margin=1.65+height*.5+1.7+.11*bounds.center.distanceTo(position);
        const reach=shadows?Math.min(44,(height+.6)/Math.max(.045,light.y)):0;
        for(let i=0;i<6;i++) {
          const plane=frustum.planes[i];
          if(plane.distanceToPoint(bounds.center)<-margin-allowance[i]*reach/240) return false;
        }
        return true;
      },
      intersects(x,y,z,radius) {
        if(!enabled) return true;
        bounds.center.set(x,y,z);
        bounds.radius=radius+1.6+.11*bounds.center.distanceTo(position);
        return frustum.intersectsSphere(bounds);
      }
    };
  }

  // Close stems have a fluted base and a slight bend below the first fork.
  // The centre of the top and bottom rings must stay on the planting axis.
  function stemBatches(T,scene,far) {
    const pos=[],idx=[],sides=14;
    const rings=[0,.085,.18,.32,.53,.69,.81,.92,1];
    for(const t of rings) {
      const start=pos.length/3;
      const bulge=.014*Math.sin(t*7.4)*Math.sin(Math.PI*t);
      for(let i=0;i<sides;i++) {
        const a=i*2*Math.PI/sides,flute=Math.cos(4*a+1.3*t);
        const r=(.18-.096*t)*(1.+flute*(.029+.058*(1.-t)**5)
          +.032*Math.sin(3*a-5*t)+.051*Math.cos(7*a+2*t)*Math.sin(Math.PI*t));
        pos.push(r*Math.cos(a)+bulge,t-.5,r*Math.sin(a)+.021*Math.sin(2*Math.PI*t));
        if(start) {
          const j=start+i,k=start+(i+1)%sides;
          idx.push(j-sides,j,k,k,k-sides,j-sides);
        }
      }
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    g.setIndex(idx);
    g.computeVertexNormals();
    // Store the original matrices once. The camera can switch detail levels
    // or turn back without reading last frame's packed instance buffer.
    const sources=[],bounds=new T.Sphere();
    far.geometry.computeBoundingSphere();
    for(let i=0;i<far.count;i++) {
      const m=new T.Matrix4();
      far.getMatrixAt(i,m);
      bounds.copy(far.geometry.boundingSphere).applyMatrix4(m);
      sources.push({matrix:m,center:bounds.center.clone(),radius:bounds.radius+.15});
    }
    const near=new T.InstancedMesh(g,far.material,sources.length);
    near.name='行道树 · 近景树皮';
    scene.add(near);
    for(const layer of [near,far]) {
      layer.castShadow=layer.receiveShadow=true;
      layer.frustumCulled=false;
      layer.instanceMatrix.setUsage(T.DynamicDrawUsage);
    }
    let revision,lastLimit;
    return (eye,quality,aerial,view)=>{
      const limit=aerial?0:quality==='low'?10:quality==='high'?29:21;
      if(revision===view.revision && lastLimit===limit) return;
      revision=view.revision;lastLimit=limit;
      near.count=far.count=0;
      for(const item of sources) {
        const p=item.center,d2=eye.distanceToSquared(p);
        // Nearby trunks can cast into view from behind the observer.
        if(!aerial && !(d2<120*120?view.caster(item):view.intersects(p.x,p.y,p.z,item.radius))) continue;
        const layer=d2<limit*limit?near:far;
        layer.setMatrixAt(layer.count++,item.matrix);
      }
      for(const layer of [near,far]) {
        layer.visible=!!layer.count;
        layer.instanceMatrix.clearUpdateRanges();
        if(layer.visible) {
          layer.instanceMatrix.addUpdateRange(0,layer.count*16);
          layer.instanceMatrix.needsUpdate=true;
        }
      }
    };
  }

  function grove(T, scene, trees, textures, sky, wind, strength, stems) {
    const updateStems=stems && stemBatches(T,scene,stems);
    const view=foliageView(T);
    const evergreens=trees.filter(t=>t.conifer);
    const updatePines=evergreens.length?coniferCrowns(T,scene,evergreens):null;
    const bareTrees=[],clipped=[],shrubs=[],banks=[];
    const cells = new Map();
    const hue = { value: new T.Color() };
    const petals = {value:1};
    const autumn={value:0};
    const sprays=leafSprays(T,scene,sky,wind,strength,hue,petals,autumn);
    const mat = new T.MeshBasicMaterial({
      map:textures.crowns, vertexColors:true, side:T.DoubleSide, alphaTest:.39,
    });
    mat.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, { breeze:strength, clock:wind, hue, petals, autumn, day:sky.day, dusk:sky.dusk,limit:sprays.range,sunDir:sky.sunDir,cover:sky.cloudCover });
      shader.vertexShader = foliageTone+'attribute vec4 crown; varying vec3 tone; varying float sunFace; uniform float clock,breeze,limit,cover; uniform vec3 sunDir;\n' + shader.vertexShader.replace(
        '#include <begin_vertex>', `#include <begin_vertex>
          tone=canopyTone(crown.w<.8);
          float tip=fract(uv.y*2.);
          float reach=max(1.,limit*crown.w);
          float detail=1.-smoothstep(.47*reach,.78*reach,distance(crown.xyz,cameraPosition));
          vec3 outward=position-crown.xyz;
          vec3 normalLeaf=normalize(outward+vec3(.001,.22,0.));
          sunFace=(1.-.35*detail)*(.68+.76*(1.-cover)*smoothstep(-.4,1.,dot(normalLeaf,sunDir)));
          transformed-=detail*outward*vec3(.154,.124,.154);
          transformed.x+=tip*tip*breeze*sin(clock+position.x*.34+position.z*.21);
          transformed.z+=tip*breeze*.46*sin(clock*1.3+position.y*.52+position.x);`);
      shader.fragmentShader = 'varying vec3 tone; varying float sunFace; uniform float day,dusk,petals; uniform vec3 hue;\n' + shader.fragmentShader.replace(
        '#include <map_fragment>', `
          vec4 branch=texture2D(map,vMapUv);
          float leaf=smoothstep(.27,.84,branch.g);
          float y=fract(vMapUv.y*2.);
          float light=(.20+1.58*branch.r*branch.r)*(.58+.75*branch.b)*(.58+.66*y);
          vec3 sun=mix(vec3(.12,.16,.28),mix(vec3(1.02,1.,.92),vec3(1.05,.58,.43),dusk),day);
          vec3 pigment=vColor.rgb;
          if(pigment.r>.72 && pigment.g>.24) pigment=mix(vec3(.18,.32,.065),pigment,petals);
          diffuseColor.rgb=mix(vec3(.12,.067,.034),pigment*tone*hue*vec3(.98,.92,1.04),leaf)*light*sun*sunFace;
          diffuseColor.a=branch.a*leaf*smoothstep(.21,.31,y);
        `).replace('#include <color_fragment>', '');
    };
    // The standard depth pass also projects the obsolete painted trunks
    // in the atlas, producing long stripes across the walks. Match the
    // colour pass's foliage mask and bending for the sun shadow.
    const depth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,
      map:textures.crowns,alphaTest:.49,side:T.DoubleSide});
    depth.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,{clock:wind,breeze:strength});
      shader.vertexShader='uniform float clock,breeze;\n'+shader.vertexShader.replace(
        '#include <begin_vertex>',`#include <begin_vertex>
          float tip=fract(uv.y*2.);
          transformed.x+=tip*tip*breeze*sin(clock+position.x*.34+position.z*.21);
          transformed.z+=tip*breeze*.46*sin(clock*1.3+position.y*.52+position.x);`);
      shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
        vec4 branch=texture2D(map,vMapUv);
        diffuseColor.a*=branch.a*smoothstep(.27,.84,branch.g)*smoothstep(.21,.31,fract(vMapUv.y*2.));`);
    };
    let seed=2149;
    const random=()=>(seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296;
    const evergreen=new T.Color(0x334730);
    const colors=[0x506e36,0x647a3c,0x496641,0x627e43,0x365d40,0x728747];
    // Use tapered wood in the near field. The atlas contains painted trunks
    // which form dark wedge shapes when multiple crown layers intersect.
    const limbs=treeTiles();
    const color=new T.Color();
    for (const tree of trees) {
      const {x,z,base,length} = tree;
      const id = Math.floor(x/84)*4096+Math.floor(z/84)+(tree.winterBare?1e7:0);
      if(tree.conifer) {
        limbs.push({...tree,radius:tree.radius||.18,angle:x*.68-z*.312});
        continue;
      }
      if(tree.winterBare) bareTrees.push(tree);
      if(tree.foundation) {shrubs.push(tree);continue;}
      if(tree.hedgeAngle!==undefined) {clipped.push(tree);continue;}
      if(tree.kind==='hedge') {banks.push(tree);continue;}
      if (!cells.has(id)) cells.set(id,{p:[],uv:[],c:[],idx:[],centers:[],phases:[]});
      const {p,uv,c,idx,centers,phases} = cells.get(id);
      const shrub=tree.kind==='hedge' || tree.kind==='flowers';
      const phase=tree.winterBare||shrub ? crownPhase(x,z) : .12;
      const cx=x+(tree.leanX||0)*length*1.48,cz=z+(tree.leanZ||0)*length*1.48;
      // Vary the ratio of crown width to height without changing the
      // planting positions or the seeded colour sequence of adjacent trees.
      const habit=shrub?0:Math.sin(x*1.73-z*.41)*Math.cos(z*2.33+x*.71);
      const height = Math.min(19, length*(2.12+random()*.51)*(1+.076*habit));
      const width = height*(shrub ? 1.74 : (.81+random()*.55)*(1-.22*habit)*(tree.orchard?.59:1));
      color.set(colors[Math.floor(random()*colors.length)]).multiplyScalar(.87+random()*.27);
      if(!shrub&&!tree.winterBare) color.lerp(evergreen,.43+.13*habit);
      const leafColor=color.clone();
      if (tree.kind==='blossom') color.set(random()<.54 ? 0xe99b96 : 0xffc1b4);
      if (tree.kind==='flowers') color.set(random()<.54 ? 0xa64934 : 0x86452c);
      const angle = random()*Math.PI;
      sprays.push(cx,cz,base,height,width,leafColor,angle,tree.kind,shrub,tree.winterBare,phase);
      if (!shrub) limbs.push({x,z,base,length,angle,radius:tree.radius||.18,bare:tree.winterBare,leanX:tree.leanX,leanZ:tree.leanZ});
      for (let k=0;k<(shrub ? 3 : 6);k++) {
        const twig=k>=3;
        const a = angle+(twig ? (k-3)*Math.PI*2/3+.51 : k*Math.PI/3);
        const dx=Math.cos(a), dz=Math.sin(a);
        const tile=Math.floor(random()*4);
        const start=p.length/3;
        const lean=(random()-.5)*.21;
        const offset=shrub?0:Math.sin(a*3.71+angle*2.4);
        const size=width*(twig ? .49+.071*offset : .884+random()*.139);
        const branchHeight=.11+random()*.14;
        for (const [u,v] of [[0,0],[1,0],[1,1],[0,1]]) {
          const tip=offset*v*(twig?.084:.052);
          const side=(u-.5+tip)*size;
          const across=twig ? (.244-.069*v+.041*offset)*width : lean*(v-.34)*height;
          const slope=(u-.5)*v*Math.sin(a*2.43+angle+habit);
          const elevation=shrub ? (v-.34) : twig ? branchHeight+.089*offset+.675*v+.129*slope :
            v*(.957+.067*offset)+.112*slope;
          p.push(cx+dx*side-dz*across,base+height*elevation,cz+dz*side+dx*across);
          const atlasY=.004+.992*v;
          uv.push(((tile%2)+.004+.992*u)*.5,((tile>>1)+atlasY)*.5);
          c.push(color.r,color.g,color.b);
          phases.push(phase);
          centers.push(cx,base+height*(shrub?.28:.607),cz,shrub?.57:1);
        }
        idx.push(start,start+1,start+2,start,start+2,start+3);
      }
    }
    const groups=[];
    for (const [id,{p,uv,c,idx,centers,phases}] of cells) {
      const g=new T.BufferGeometry();
      for (const [name,values,size] of [['position',p,3],['uv',uv,2],['color',c,3],['crown',centers,4],['phaseColor',phases,1]])
        g.setAttribute(name,new T.Float32BufferAttribute(values,size));
      g.setIndex(idx);
      g.computeBoundingBox();
      const mesh=new T.Mesh(g,mat);
      mesh.castShadow=true;
      mesh.customDepthMaterial=depth;
      mesh.userData.winterBare=id>5e6;
      scene.add(mesh);
      groups.push(mesh);
    }
    const crowns=[];
    // Keep a shorter, spreading fork for the trees in the residence
    // squares. The street trees have a longer trunk below the first limb.
    const habits=[[],[],[],[],[]];
    bareTrees.forEach((tree,i)=>habits[tree.ornamental||tree.orchard?4:tree.yard?3:i%3].push(tree));
    const trace=branchReflection(T,textures,habits);
    for(const [k,set] of habits.entries()) {
      if(!set.length) continue;
      crowns.push(bareBranches(T,scene,set,k,textures,trace));
    }
    const roadside=clipped.filter(t=>!t.inBed&&!t.rust),square=clipped.filter(t=>t.inBed);
    const laboratory=clipped.filter(t=>t.rust);
    const sprigs=textures.sprigs ??= hedgeTexture(T);
    const east=laboratory.length?shrubLayer(T,scene,laboratory,false,sprigs,true):null;
    const hedges=roadside.length?shrubLayer(T,scene,roadside,false,sprigs):null;
    const avenue=square.length?shrubLayer(T,scene,square,false,sprigs):null;
    const beds=shrubs.length?shrubLayer(T,scene,shrubs,true,sprigs):null;
    const borders=banks.length?shrubLayer(T,scene,banks,false,sprigs,false,true):null;
    const wood=new T.InstancedMesh(fork(T),
      new T.MeshLambertMaterial({color:0x554337}),limbs.capacity(90)*3);
    bark(wood.material,textures);
    wood.name='树干分叉';
    wood.frustumCulled=false;
    wood.castShadow=wood.receiveShadow=true;
    wood.count=0;
    const roots=new T.InstancedMesh(rootFlare(T),wood.material,limbs.capacity(40));
    roots.name='近景树根';
    roots.frustumCulled=false;
    roots.receiveShadow=true;
    roots.count=0;
    wood.instanceMatrix.setUsage(T.DynamicDrawUsage);
    roots.instanceMatrix.setUsage(T.DynamicDrawUsage);
    scene.add(wood,roots);
    const near=new T.Vector3(Infinity,0,Infinity);
    const up=new T.Vector3(0,1,0),axis=new T.Vector3(),mid=new T.Vector3();
    const size=new T.Vector3(),m=new T.Matrix4(),rotation=new T.Quaternion();
    let detail,dormant;
    function updateLimbs(anchor,quality,aerial,winter) {
      const reach=aerial ? 0 : quality==='low' ? 51 : 90;
      if (detail===reach && dormant===winter && near.distanceToSquared(anchor)<49) return;
      detail=reach;dormant=winter;near.copy(anchor);
      wood.count=roots.count=0;
      if(reach) for (const {x,z,base,length,angle,radius:foot,bare,leanX=0,leanZ=0,conifer} of limbs.near(anchor,reach)) {
        const d2=(x-anchor.x)**2+(z-anchor.z)**2;
        if (d2>reach*reach) continue;
        if (d2<40**2 && roots.count<roots.instanceMatrix.count) {
          const r=Math.min(.224,foot);
          m.makeRotationY(angle).scale(size.set(r,1,r)).setPosition(x,base,z);
          m.elements[4]=leanX;m.elements[6]=leanZ;
          roots.setMatrixAt(roots.count++,m);
        }
        if(conifer || (winter && bare)) continue;
        for(let k=0;k<3;k++) {
          const a=angle+k*2.094+.261*Math.sin(angle*3+k);
          const radius=Math.min(.088,length*.027);
          const spread=length*(.51+.105*Math.cos(2*a+angle));
          axis.set(spread*Math.cos(a),length*(.59-.062*k),spread*Math.sin(a));
          const h=length*(.52+.113*k);
          mid.set(x+h*leanX,base+h,z+h*leanZ).addScaledVector(axis,.5);
          size.set(radius,axis.length(),radius);
          rotation.setFromUnitVectors(up,axis.normalize());
          wood.setMatrixAt(wood.count++,m.compose(mid,rotation,size));
        }
      }
      for(const layer of [wood,roots]) {
        layer.visible=layer.count>0;
        const matrices=layer.instanceMatrix;
        matrices.clearUpdateRanges();
        if(layer.visible) matrices.addUpdateRange(0,layer.count*16);
        matrices.needsUpdate=true;
      }
    }
    return (anchor,reach,season,quality,aerial,camera) => {
      view.update(aerial?null:camera,quality==='low'?null:sky.sunDir?.value);
      updateStems?.(anchor,quality,aerial,view);
      const winter=season==='winter';
      sky.crownsXZ?.value?.setDormant?.(winter);
      updateLimbs(anchor,quality,aerial,winter);
      updatePines?.(anchor,quality,aerial,reach,view);
      for(const update of crowns) update(anchor,winter,quality,aerial,reach,view);
      hedges?.(anchor,quality,aerial,winter,view);
      avenue?.(anchor,quality,aerial,winter,view);
      east?.(anchor,quality,aerial,winter,view);
      beds?.(anchor,quality,aerial,winter,view);
      borders?.(anchor,quality,aerial,winter,view);

      if(textures.whitewash) textures.whitewash.value=winter?1:0;
      sprays.update(anchor,quality,aerial,winter,view);
      petals.value=season==='spring' ? 1 : 0;
      autumn.value=season==='autumn' ? 1 : 0;
      if (season==='spring') hue.value.setRGB(1.24,1.19,.91);
      else if (season==='winter') hue.value.setRGB(.74,.71,.65);
      else hue.value.setRGB(1,1,1);
      for (const mesh of groups) mesh.visible=!(winter && mesh.userData.winterBare) && mesh.geometry.boundingBox.distanceToPoint(anchor)<reach;
    };
  }

  // Dormant crowns leave the foliage height field in winter. For glazing,
  // keep the nearest trunk in each 4 m cell and project the real branch
  // centre lines into a small filtered atlas once, as the meshes are built.
  function branchReflection(T,textures,habits) {
    const n=512,data=new Uint8Array(n*n*4);
    const nearest=new Float32Array(n*n).fill(Infinity);
    const tile=192,width=4*tile,ink=new Uint8Array(width*tile*2);
    for(const [variant,group] of habits.entries()) {
      for(const {x,z,base,length} of group) {
        if(length<1 || !Number.isFinite(base)) continue;
        const u=Math.floor((x+1024)/4),v=Math.floor((z+1024)/4);
        for(let i=Math.max(u-2,0);i<=Math.min(n-1,u+2);i++) {
          for(let j=Math.max(v-2,0);j<=Math.min(n-1,v+2);j++) {
            const dx=x-(4*i-1022),dz=z-(4*j-1022);
            const d=dx*dx+dz*dz,cell=j*n+i;
            if(d>=nearest[cell] || d>(length+3)**2) continue;
            nearest[cell]=d;
            data[4*cell]=128+Math.round(dx*12);
            data[4*cell+1]=128+Math.round(dz*12);
            data[4*cell+2]=Math.min(255,Math.round(length*24));
            data[4*cell+3]=variant+8*Math.max(0,Math.min(31,Math.round(base*2)+8));
          }
        }
      }
    }
    const field=textures.stemsXZ=new T.DataTexture(data,n,n);
    field.magFilter=field.minFilter=T.NearestFilter;
    field.needsUpdate=true;
    const atlas=textures.reflectedTwigs=new T.DataTexture(ink,width,tile*2,T.RedFormat);
    atlas.generateMipmaps=true;
    atlas.minFilter=T.LinearMipmapLinearFilter;
    atlas.magFilter=T.LinearFilter;
    atlas.needsUpdate=true;
    function line(variant,a,b,r) {
      const ox=tile*(variant%4),oy=tile*Math.floor(variant/4);
      const x=tile*.5+a.x*56,y=4+a.y*56,dx=(b.x-a.x)*56,dy=(b.y-a.y)*56;
      const count=Math.max(1,Math.ceil(Math.hypot(dx,dy)*1.4));
      const radius=Math.min(3,Math.max(.38,r*56));
      for(let i=0;i<=count;i++) {
        const px=x+dx*i/count,py=y+dy*i/count;
        for(let v=Math.floor(py-radius);v<=py+radius+1;v++)
          for(let u=Math.floor(px-radius);u<=px+radius+1;u++) {
            if(u<2 || u>=tile-2 || v<2 || v>=tile-2) continue;
            const coverage=radius+.56-Math.sqrt((u-px)**2+(v-py)**2);
            if(coverage<=0) continue;
            const k=(oy+v)*width+ox+u;
            ink[k]=Math.max(ink[k],Math.min(255,Math.round(255*coverage)));
          }
      }
    }
    for(const [variant,group] of habits.entries()) if(group.length)
      line(variant,{x:0,y:0},{x:0,y:1},.037);
    return (variant,chain,r,end)=>{
      for(let j=1;j<chain.length;j++) line(variant,chain[j-1],chain[j],r+(end-r)*(j-.5)/(chain.length-1));
    };
  }

  // Branch dimensions are relative to the surveyed stem, with the first
  // fork high enough to leave the walk clear. The different tree habits
  // share their geometry across the campus.
  function bareBranches(T,scene,trees,variant,textures,trace) {
    const ornamental=variant===4,spreading=variant===3 || ornamental;
    let seed=3137+variant*2731;
    const rand=()=>(seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296;
    const vertices=[],indices=[],colors=[],backs=[],structure=[],skeleton=[];
    const wood=new T.Color(0x473931),twig=new T.Color(0x332b2c);
    function tube(chain,r,end,sides,col) {
      trace(variant,chain,r,end);
      const u=new T.Vector3(0,0,1),v=new T.Vector3(),axis=new T.Vector3();
      for(let i=0;i<chain.length;i++) {
        const p=chain[i],k=vertices.length/3;
        axis.subVectors(chain[Math.min(i+1,chain.length-1)],chain[Math.max(0,i-1)]).normalize();
        v.crossVectors(axis,u).normalize();u.crossVectors(v,axis);
        const radius=r+(end-r)*i/(chain.length-1);
        const knot=1+(r>.008?.13:.055)*Math.cos(3.2*i+.5);
        const span=2*Math.PI/sides;
        for(let j=0;j<sides;j++) {
          const a=span*j;
          const q=p.clone().addScaledVector(u,Math.cos(a)*radius*knot).addScaledVector(v,Math.sin(a)*radius);
          vertices.push(q.x,q.y,q.z);
          colors.push(col.r,col.g,col.b);
          if(i===0) continue;
          const lo=k+j,hi=k+(j+1)%sides;
          indices.push(lo-sides,hi-sides,lo,lo,hi-sides,hi);
          // Retain all the unions between the scaffold and young wood.
          // Reuse every other ring on the long curved scaffold, and only
          // three facets on the main leader. Keep the lateral twigs.
          const older=sides>=6,edge=older?2:1;
          if(older && (j%2 || j>=6)) continue;
          const other=k+(j+edge)%(older?6:sides);
          if(r>=.0033 || (chain.length===4 && r>=.0027)) {
            const step=chain.length===11?2:1;
            if(i%step===0) {
              const gap=step*sides;
              structure.push(lo-gap,other-gap,lo,lo,other-gap,other);
            }
          }
          const joint=chain.length===11?4:2;
          if(r>=.008 && (i===joint || i===chain.length-1)) {
            const step=(i===joint?joint:i-joint)*sides;
            skeleton.push(lo-step,other-step,lo,lo,other-step,other);
          }
        }
      }
    }
    // A few curled leaves cling to the terminal shoots. Don't change the
    // branch generator seed or grow another set of leaves for distant trees.
    function dryLeaf(p,az,scale) {
      const i=vertices.length/3,c=Math.cos(az),s=Math.sin(az);
      // A dry plane leaf hangs by one corner. Give the lobes uneven
      // silhouettes and a darker crease where the blade has folded.
      const tone=new T.Color(variant===1?0xb87941:0xc58249);
      const curl=Math.sin(az*13),hue=.97+.24*curl;
      const rim=[[0,0,0],[-.36,.26,-.08],[-.68,.69,-.25],[-.29,.63,.016],
        [-.42,1.02,.12],[-.12,.94,.19],[.18,1.33,.26],[.32,.79,.055],
        [.65,.87,-.12],[.46,.39,-.06]];
      for(const [u,v,w] of [[0,.55,.24],...rim]) {
        const fold=w+.34*curl*u*v,tilt=u+.22*v*Math.sin(az*3);
        vertices.push(p.x+scale*(c*tilt-s*fold),p.y-scale*v,p.z+scale*(s*tilt+c*fold));
        const light=hue*(.92+.26*v-.5*w-.11*u);
        colors.push(tone.r*light,tone.g*light,tone.b*light);
      }
      for(let j=0;j<rim.length;j++) {
        const a=i+1+j,b=i+1+(j+1)%rim.length;
        indices.push(i,a,b);backs.push(b,a,i);
      }
    }
    function fork(p,az,len,tilt,r,order) {
      const chain=[p],segments=order===0?3:order===1?3:5;
      const turn=(rand()-.5)*(order===2?1.48:1.54);
      // The street planes spread sideways below their crown. At the ends
      // of limbs, alternate short horizontal spurs with upright new shoots.
      const bow=order===2?.284+.274*Math.sin(3*az+variant):.127+.134*Math.cos(5*az);
      const splay=order===2?(ornamental?.02:.17):.34*Math.sin(7.4*az+len*19.);
      // Successive bends turn upwards. Laterals start at actual knots.
      for(let j=0;j<segments;j++) {
        const t=j/(segments-1);
        const heading=az+turn*t+(rand()-.5)*(order===2?.64:1.32);
        // Elbows splay out above head height, then the tips bend up.
        const lift=spreading && order===2 ? (j===0?-.29:.24*Math.sin(3.5*t)) : 0;
        // Plane tree scaffolds arch outwards and turn up at the end.
        let a=tilt*(1-.56*t)+.57*(rand()-.5)+lift+bow*Math.sin(3.7*t)+splay*(1.-.48*t);
        if(order===2 && j===1) a+=.12;
        // Laterals follow the parent before turning towards the light.
        // A few tips droop back down across the upright shoots.
        if(order<2) a+=.18+.28*Math.sin(5.4*az+24.*len)+.19*Math.sin(t*5.+az);
        if(chain[j].y<(ornamental?.41:.77)) a=Math.min(a,.62);
        a=Math.min(a,order===2?1.67:1.86);
        const dir=new T.Vector3(Math.cos(heading)*Math.sin(a),Math.cos(a),Math.sin(heading)*Math.sin(a));
        chain.push(chain[j].clone().addScaledVector(dir,len/segments*(.77+.46*rand())));
      }
      if(order===2) {
        // Soften angular elbows without separating the offshoots at
        // their base. The mirrored view in the glass uses the same chain.
        for(let j=1;j<segments;j++) chain[j].lerp(chain[j-1].clone().lerp(chain[j+1],.5),.24);
        const soft=[p];
        for(let j=1;j<chain.length;j++) {
          const from=chain[j-1],to=chain[j];
          const mid=from.clone().lerp(to,.5);
          mid.addScaledVector(from,.0625).addScaledVector(to,.0625)
            .addScaledVector(chain[Math.max(0,j-2)],-.0625)
            .addScaledVector(chain[Math.min(segments,j+1)],-.0625);
          soft.push(mid,to);
        }
        tube(soft,r,r*.31,6,wood);
      } else {
        for(let j=1;j<segments;j++) chain[j].lerp(chain[j-1].clone().lerp(chain[j+1],.5),.21);
        tube(chain,r,order===0?.00068:r*.31,3,twig);
      }
      // Short shoots spring off the older wood rather than all growing
      // from the tips. Reuse existing joints in both shadow and colour.
      if(order===2) for(let j=1;j<=4;j++) {
        const a=chain[j],angle=az+j*2.37;
        const scale=len*(.129+.058*Math.sin(3*j+az));
        const b=a.clone().addScaledVector(chain[j+1].clone().sub(a),.22)
          .addScaledVector(new T.Vector3(Math.cos(angle),.24+.51*Math.sin(angle),Math.sin(angle)),scale);
        const c=b.clone().addScaledVector(new T.Vector3(.8*Math.cos(angle+.61),.82,.83*Math.sin(angle+.61)),scale);
        tube([a,b,c],.0041,.0011,3,twig);
        const d=b.clone().addScaledVector(new T.Vector3(.7*Math.cos(angle-.87),.39,.76*Math.sin(angle-.87)),scale);
        tube([b,d],.0022,.00082,3,twig);
      }
      if(!order) {
        // Lateral twigs at the last fork break up the unnaturally straight
        // tips. A shorter shoot bends away from the terminal bud.
        const a=chain[1],h=az+1.2+rand();
        const b=a.clone().add(new T.Vector3(Math.cos(h),.06+rand(),Math.sin(h)).multiplyScalar(len*(.36+.14*Math.sin(az*19.))));
        const elbow=a.clone().lerp(b,.52);
        elbow.y-=len*(.028+.048*Math.cos(17*h));
        tube([a,elbow,b],.00174,.00062,3,twig);
        if(rand()<.64) {
          const tip=chain[2],q=h-2.6;
          const spur=tip.clone().add(new T.Vector3(Math.cos(q),.74+.46*Math.cos(7*h),Math.sin(q)).multiplyScalar(len*.35));
          tube([tip,spur],.00151,.00056,3,twig);
        }
        const bud=Math.sin(az*23+len*171+variant);
        if(bud<-.45) {
          const tip=chain[3],dir=tip.clone().sub(chain[2]);
          dir.applyAxisAngle(new T.Vector3(0,1,0),.75+.49*bud);
          dir.y+=len*.12;
          tube([tip,tip.clone().addScaledVector(dir,.54)],.00122,.00061,3,twig);
        }
        if(bud>(variant===1?.58:.84) && variant!==2 && !ornamental) {
          dryLeaf(a,h,.025+.013*bud);
          if(bud>.86) dryLeaf(b,az,.032);
          if(bud>.966) {
            dryLeaf(a,h-1.3,.028);
            dryLeaf(chain[2],az+.8,.037);
          }
        }
        if(rand()<.21) {
          // Small, persistent seed heads below a few tips.
          const a=chain[1],b=a.clone().add(new T.Vector3(.006,-.033,0));
          tube([a,b],.0009,.0009,3,twig);
          tube([b,b.clone().setY(b.y-.008),b.clone().setY(b.y-.016)],.0051,.0065,4,wood);
        }
        return;
      }
      for(let j=1;j<=segments;j++) {
        const leader=j===segments;
        const direction=az+(leader?.87*(rand()-.5):(j%2?1:-1)*(.54+rand()*1.16));
        const rise=leader?tilt*.75:.19+.88*rand();
        fork(chain[j],direction,len*(leader?.63:.32+rand()*.25),rise,Math.max(.002,r*(leader?.45:.31)),order-1);
      }
    }
    const leader=[new T.Vector3(0,.79,0),new T.Vector3(0,1,0)];
    for(let i=0;i<4;i++) leader.push(leader.at(-1).clone().add(new T.Vector3(.115*(rand()-.4),.168,.13*(rand()-.5))));
    tube(leader,.025,.009,7,wood);
    for(let i=0;i<9;i++){
      const foot=ornamental?.28+.074*i:spreading?.438+.068*i:.594+.056*variant+i*.074+.048*Math.sin(i*4.2);
      const base=i<4?new T.Vector3(0,Math.min(.996,foot),0):leader[i-3];
      const tilt=ornamental?(i<4?.69:.27)+rand()*.42:i<4?(spreading?.86+rand()*.32:.51+rand()*.75):.29+rand()*.69;
      fork(base,i*2.4+rand()*.98,(i<4?.87:.68)+rand()*.52,tilt,(spreading?.029:.023)-.00158*i,2);
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    g.setIndex(indices);g.computeVertexNormals();
    // Compute normals before adding the back of folded leaves.
    if(backs.length) g.setIndex(indices.concat(backs));
    // All three levels share their vertices and branch junctions.
    function reduced(index) {
      const geometry=new T.BufferGeometry();
      for(const [key,attr] of Object.entries(g.attributes)) geometry.setAttribute(key,attr);
      geometry.setIndex(index);
      return geometry;
    }
    const mat=new T.MeshLambertMaterial({vertexColors:true});
    bark(mat,textures,true);
    const near=new T.InstancedMesh(g,mat,trees.length);
    const far=new T.InstancedMesh(reduced(structure),mat,trees.length);
    const outline=new T.InstancedMesh(reduced(skeleton),mat,trees.length);
    near.name='荟萃路 · 冬季落叶树枝'+(variant?' '+(variant+1):'');
    far.name=near.name+' · 远景';
    outline.name=near.name+' · 轮廓';
    const matrices=trees.map(({x,z,base,length,leanX=0,leanZ=0,orchard})=>{
      const w=length*(.89+.51*rand())*(orchard?.68:1)*(ornamental?.97:spreading?1.11:1.12-.074*variant);
      const cross=w*(1.+.185*Math.sin(.89*x+1.73*z));
      const m=new T.Matrix4().makeRotationY(6.28*rand()).scale(new T.Vector3(w,length,cross)).setPosition(x,base,z);
      m.elements[4]=length*leanX;m.elements[6]=length*leanZ;
      return m;
    });
    const roots=trees.map(({x,z},i)=>({x,z,i})),byRoot=treeTiles(roots);
    const bounds=foliageBounds(g,matrices);
    for(const layer of [near,far,outline]) {
      layer.castShadow=layer!==outline;
      layer.receiveShadow=true;
      layer.instanceMatrix.setUsage(T.DynamicDrawUsage);
      layer.frustumCulled=false;
      layer.visible=false;
      scene.add(layer);
    }
    let lastLimit,lastReach,lastView;
    const prev=new T.Vector3(Infinity,0,0);
    return (eye,winter,quality,aerial,reach,view)=>{
      const limit=!winter?-1:aerial?0:quality==='low'?14:quality==='high'?32:24;
      if(lastLimit===limit && lastReach===reach && lastView===view.revision && prev.distanceToSquared(eye)<4) return;
      lastView=view.revision;
      lastLimit=limit;lastReach=reach;prev.copy(eye);
      near.count=far.count=outline.count=0;
      if(winter) for(const {x,z,i} of reach>480?roots:byRoot.near(eye,reach+12)) {
        const distance=(eye.x-x)**2+(eye.z-z)**2;
        if(distance>(reach+12)**2) continue;
        const detailed=distance<limit*limit && (distance<15**2 ||
          view.intersects(x,trees[i].base+trees[i].length*1.35,z,trees[i].length*2.));
        const layer=detailed?near:!aerial && distance<(quality==='low'?43:83)**2?far:outline;
        if(layer===outline) {
          const tree=trees[i];
          if(!view.intersects(x,tree.base+tree.length*1.35,z,tree.length*2.7)) continue;
        } else if(!view.caster(bounds[i])) continue;
        layer.setMatrixAt(layer.count++,matrices[i]);
      }
      for(const layer of [near,far,outline]) {
        layer.visible=layer.count>0;
        if(layer.visible) {
          layer.instanceMatrix.clearUpdateRanges();
          layer.instanceMatrix.addUpdateRange(0,layer.count*16);
          layer.instanceMatrix.needsUpdate=true;
        }
      }
    };
  }

  // Folded leaves and cropped woody shoots are confined to the planted
  // side of the border. Index only the nearby beds in the batch.
  function hedgeFloor(T,scene,sites,rand) {
    const vertices=[],tones=[],faces=[],tint=new T.Color(),ranges=[];
    for(const site of sites) {
      const first=faces.length;
      const angle=site.hedgeAngle??(site.x*7.31+site.z);
      const c=Math.cos(angle),s=Math.sin(angle);
      const raised=site.inBed && !site.rust;
      const soil=site.base+(raised?.164:site.foundation?.032:0);
      const vertex=(u,y,v,l)=>{
        vertices.push(site.x+c*u+s*v,soil+y,site.z-s*u+c*v);
        tones.push(tint.r*l,tint.g*l,tint.b*l);
      };
      for(let j=0;j<64;j++) {
        const a=rand()*6.28,u=(rand()-.5)*.68,v=(raised?.806+rand()*.147:.45+rand()**1.44*.54)*(j%2?1:-1);
        const h=.012+rand()*.015,r=.014+.042*rand(),x=r*Math.cos(a),z=r*Math.sin(a);
        const k=vertices.length/3;
        tint.set([0x886341,0x604a3b,0xab804c,0x805039,0x45322a][Math.floor(5*rand())]);
        vertex(u-x,h,v-z,.58);vertex(u-z*.62,h,v+x*.62,.74);
        vertex(u+x,h+.014,v+z,.96);vertex(u+z*.57,h,v-x*.57,.88);
        vertex(u,h+r*.47,v,1.2);
        faces.push(k,k+1,k+4,k+1,k+2,k+4,k+2,k+3,k+4,k+3,k,k+4);
      }
      for(let j=0;j<45;j++) {
        const k=vertices.length/3,u=(rand()-.5)*.68,v=(raised?.76+.21*rand():.42+.21*rand())*(j%2?1:-1);
        const bend=(rand()-.5)*.16;
        tint.set(j%3?0x44332a:0x715242);
        vertex(u-.011,0,v,.5);vertex(u+.011,0,v,.8);
        vertex(u+bend,.18,v+.025,1);vertex(u+bend*.4,.23,v,1);
        vertex(u+bend*1.4,.29+rand()*.18,v-.016,.93);
        faces.push(k,k+1,k+2,k+1,k+3,k+2,k+3,k+2,k+4);
      }
      ranges.push({site,first,end:faces.length});
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    g.setAttribute('color',new T.Float32BufferAttribute(tones,3));
    g.setIndex(faces);g.computeVertexNormals();
    const mesh=new T.Mesh(g,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}));
    mesh.receiveShadow=true;mesh.name=sites[0].foundation?'公寓 · 篱下落叶与枝茬':sites[0].inBed?'主楼前 · 篱下落叶与枝茬':'南堂方向 · 篱下落叶与枝茬';
    scene.add(mesh);
    const source=g.index.array.slice(),anchor=new T.Vector3(Infinity,0,0);
    g.index.setUsage(T.DynamicDrawUsage);
    mesh.visible=false;
    let lastRadius=0;
    return (eye,radius)=>{
      if(!radius) {mesh.visible=false;lastRadius=0;return;}
      if(radius===lastRadius && anchor.distanceToSquared(eye)<4) return;
      anchor.copy(eye);
      lastRadius=radius;
      let count=0;
      for(const {site,first,end} of ranges) {
        if((site.x-eye.x)**2+(site.z-eye.z)**2>radius*radius) continue;
        g.index.array.set(source.subarray(first,end),count);
        count+=end-first;
      }
      mesh.visible=count>0;
      g.setDrawRange(0,count);
      if(count) {
        g.index.clearUpdateRanges();
        g.index.addUpdateRange(0,count);
        g.index.needsUpdate=true;
      }
    };
  }

  // Closely clipped, continuous hedges on the two sides of Huadong Road.
  // The low-poly core casts a shadow. Only the nearby leaves use extra geometry.
  // Several scales of paired leaves on a twig. Rasterise once in linear
  // light, wrapping every stroke so the texture filters cleanly at a distance.
  function hedgeTexture(T) {
    const width=256,bytes=new Uint8Array(width*width*4);
    let seed=4709;
    const rand=()=>(seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296;
    for(let i=0;i<bytes.length;i+=4) {
      bytes[i]=31+22*rand();bytes[i+1]=110;bytes[i+2]=142;
    }
    function leaf(x,y,a,r,light,warm) {
      const c=Math.cos(a),s=Math.sin(a),w=r*(.39+.25*rand());
      const cx=x+c*r,cy=y+s*r;
      for(let v=Math.floor(cy-r);v<=cy+r;v++) for(let u=Math.floor(cx-r);u<=cx+r;u++) {
        const h=((u-cx)*c+(v-cy)*s)/r;
        const b=((v-cy)*c-(u-cx)*s)/w;
        const edge=h*h+b*b*(1+.44*Math.abs(h));
        if(edge>1) continue;
        const i=((v&255)*width+(u&255))*4;
        const fold=Math.abs(b)<.105?1.18:b<0?.77:1;
        bytes[i]=Math.min(255,light*fold*(.92+.22*h+.14*edge)+16*rand());
        bytes[i+1]=warm;
      }
    }
    for(let i=0;i<590;i++) {
      let x=rand()*width,y=rand()*width;
      const a=rand()*6.283,warm=rand()*185+32,r=2.8+rand()*2.81;
      const light=76+rand()*91;
      for(let j=0;j<3;j++) {
        for(const side of [-1,1]) {
          leaf(x,y,a+side*(.49+.82*rand()),r*(.8+.34*rand()),light+j*16+rand()*27,warm);
        }
        x+=r*Math.cos(a);y+=r*Math.sin(a);
      }
      leaf(x,y,a,r*.86,light+61,warm);
    }
    // RG covers the solid understory. BA holds a second, isolated sprig
    // with open space between its leaves, shared by the raised shoots.
    function blade(x,y,dx,dy,w,tone) {
      const l=Math.hypot(dx,dy),c=dx/l,s=dy/l;
      for(let v=Math.max(0,Math.floor(Math.min(y,y+dy)-w));v<=Math.min(255,Math.max(y,y+dy)+w);v++)
        for(let u=Math.max(0,Math.floor(Math.min(x,x+dx)-w));u<=Math.min(255,Math.max(x,x+dx)+w);u++) {
          const t=((u-x)*c+(v-y)*s)/l,b=((v-y)*c-(u-x)*s)/w;
          if(t<=0 || t>=1) continue;
          const edge=w<6?1:Math.sin(Math.PI*t)**.69*(.74+.45*t);
          if(Math.abs(b)>edge) continue;
          const p=(v*width+u)*4;
          const vein=Math.abs(b)<.049 || Math.sin(49*t-7*Math.abs(b))>.965;
          bytes[p+2]=Math.min(255,tone*(.73+.38*t+(b<0?.135:0)+(vein?.22:0))+rand()*21);
          bytes[p+3]=255;
        }
    }
    blade(128,-1,0,205,4,117);
    for(let i=0;i<4;i++) for(const side of [-1,1]) {
      const v=17+43*i+(side>0?12:0);
      const x=(110-12*i)*side,y=36+27*rand();
      blade(128,v,x,y,19+7*rand(),115+24*i+rand()*14);
    }
    blade(128,156,7,96,22,196);
    const map=new T.DataTexture(bytes,width,width);
    map.wrapS=map.wrapT=T.RepeatWrapping;
    map.generateMipmaps=true;
    map.minFilter=T.LinearMipmapLinearFilter;
    map.magFilter=T.LinearFilter;
    map.needsUpdate=true;
    return map;
  }

  function shrubLayer(T,scene,sites,round,grain=null,rust=false,bank=false) {
    const square=rust || !!sites[0]?.inBed;
    let seed=314156;
    const rand=()=>(seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296;
    const body=bank?new T.BoxGeometry(.724,.49,1.21,4,2,3):round?new T.IcosahedronGeometry(1,3):new T.BoxGeometry(.724,.49,1.21,6,4,9);
    const pos=body.attributes.position;
    const shades=[],leaf=[],rgb=[],idx=[],shootUV=[];
    const color=new T.Color();
    for(let j=0;j<pos.count;j++){
      const x=pos.getX(j),y=pos.getY(j),z=pos.getZ(j);
      const t=round?(y+1)*.5:(y+.245)/.49;
      const n=Math.sin(x*43+z*16+y*22)*.012;
      if(round) {
        const r=.68+.037*Math.sin(x*14+z*10)+n;
        pos.setXYZ(j,x*r,.77+y*r*.91,z*r);
      } else if(bank) {
        const edge=Math.pow(Math.abs(z)/.605,4)+Math.pow(Math.abs(x)/.362,4);
        const bulge=.82+.17*Math.sin(t*2.34)+n;
        pos.setXYZ(j,x*bulge,.31+y-.056*edge*t+.022*Math.sin(14*x+5*z)+n,z*bulge);
      } else if(rust) {
        // Rounded shoulders and gaps at the foot expose the woody interior.
        const edge=Math.pow(Math.abs(z)/.605,4);
        const ripple=.019*Math.sin(17*x+9*z)+.013*Math.sin(27*z-7*x);
        pos.setXYZ(j,x,.29+y*1.09-.061*edge*t+ripple+n,z*(.81+.15*Math.sin(2.71*t)+n));
      } else {
        const tuft=.022*Math.sin(21*x-11*z)+.015*Math.sin(32*z+8*x);
        const taper=square?.829+.143*Math.sin(2.66*t):.69+.266*Math.sin(2.43*t);
        const crown=.334+y*.92-.052*Math.pow(z/.605,6)+n+tuft*t-.015*(x/.362)**6;
        pos.setXYZ(j,x*(.945+.075*Math.sin(2.25*t))+n*.42,crown,z*(taper+n+tuft*.59));
      }
      color.set(round?0x2c421c:0x505e26).multiplyScalar(.079+.82*t*t+.23*rand());
      if(rust) color.set(0x463127).multiplyScalar(.125+.76*t+.36*rand());
      shades.push(color.r,color.g,color.b);
    }
    body.setAttribute('color',new T.Float32BufferAttribute(shades,3));
    body.computeVertexNormals();
    const shadeLeaf=new T.Color(0x364520);
    const count=bank?384:round?1410:rust?780:678;
    for(let j=0;j<count;j++) {
      const side=j%4<2?0:j%4===2?1:-1;
      const cap=j>=(bank?285:square?493:582);
      let x=cap?(j%2?1:-1)*(.36+rand()*.038):(rand()-.5)*.719;
      let z=side&&!cap?side*(.577+rand()*.038):(rand()-.5)*1.16;
      let y=(side||cap?.139+rand()*.452:.606+rand()*.046)-.042*Math.pow(z/.605,6);
      if(round) {
        const az=j*2.39996,h=(j+.5)/count*1.91-.91;
        const r=.686+.098*rand()+.047*Math.sin(az*7+h*3),p=r*Math.sqrt(1-h*h);
        x=p*Math.cos(az);z=p*Math.sin(az);y=.77+h*r*.92;
      }
      if(rust) {
        const edge=Math.pow(Math.abs(z)/.605,4);
        if(!cap && !side) y=.57+.075*rand()-.082*edge+.019*Math.sin(17*x+9*z)+.013*Math.sin(27*z-7*x);
        z*=.89+.08*Math.sin(y*5)+.063*rand();
        if((side||cap)&&y<.22) y+=rand()*.104;
      }
      if(bank) {
        const edge=Math.pow(Math.abs(z)/.605,4)+Math.pow(Math.abs(x)/.362,4);
        const taper=.867+.17*Math.sin(4*y);
        y-=.064+.07*edge*y;
        x*=taper;z*=taper;
      }
      // Anchor each shoot inside the hedge. Grow out through the crown
      // or curve upwards from a flank, leaving glimpses of the dark base.
      const a=rand()*6.283,w=(.022+.021*rand())*(round?1.42:rust?.93:1);
      const u=new T.Vector3(Math.cos(a),.43*(rand()-.5),Math.sin(a)).multiplyScalar(w);
      const v=new T.Vector3(-Math.sin(a),.44+rand(),Math.cos(a)).multiplyScalar(.032+rand()*.027);
      const flank=(side || cap) && !round;
      if(flank) {
        const sign=cap?Math.sign(x):side;
        const depth=cap?'x':'z',run=cap?'z':'x';
        u[run]=Math.sign(u[run])*w;u[depth]*=.34;
        v[depth]=sign*(.031+.026*rand());v[run]*=.74;
        if(cap) x*=.939;
        if(!cap) z*=.973;
      } else if(round) {
        v.multiplyScalar(.9).addScaledVector(new T.Vector3(x,y-.77,z),.105);
        x*=.894;z*=.894;y=.77+(y-.77)*.894;
      } else y-=.075;
      if(square && !rust) {u.z*=.59;v.z*=.59;}
      // Keep the exposed shoots shorter on the tightly clipped planters.
      // Let a few escape, but suppress the bright sawtooth along the rim.
      if(square && !rust) {
        const trim=.81+.13*Math.sin(31*x+12*z);
        v.multiplyScalar(trim);
        u.multiplyScalar(.85);
      }
      const k=leaf.length/3;
      color.set([0x77902f,0x566825,0x92a543,0x96a23a,0x66752e][Math.floor(rand()*5)]).multiplyScalar(.23+1.52*y);
      if(rust) color.set([0x794433,0x604335,0x7e4538,0x464524,0x6b372a,0x55332a,0x34452c][Math.floor(rand()*7)])
        .multiplyScalar((.46+.95*rand())*(.32+1.75*y));
      if(!round && !rust && !bank) {
        // Recessed, cool green leaves, with lighter outer growth.
        if(side||cap) {
          z*=square?.846+.152*Math.sin(5.*y):.692+.289*Math.sin(4.41*y);
          y+=.012*(1.-y/.65);
        }
        if(!side && !cap) y+=.014*Math.sin(21*x-11*z)-.013;
        const level=Math.min(1,Math.max(0,(y-.20)*2.43));
        color.lerp(shadeLeaf,.65*(1-level));
        color.multiplyScalar(.39+.88*level+.23*Math.sin(x*21-z*14));
        if(Math.sin(x*25.+z*14.)>.82) color.lerp(shadeLeaf,.29);
      }
      if(round) color.set(0x596e2a).multiplyScalar((.39+rand()*.93)*(.19+y*.89));
      for(const [s,t] of [[-1,-1],[1,-1],[-1,0],[1,0],[-1,1],[1,1]]) {
        leaf.push(x+s*u.x+t*v.x,y+t*v.y+.011*(1.-t*t),z+s*u.z+t*v.z);
        shootUV.push(.5+.5*s,.5+.5*t);
        const light=(.63+t*.19+s*.087)*(flank?.83:.87);
        rgb.push(color.r*light,color.g*light,color.b*light);
      }
      idx.push(k,k+1,k+2,k+1,k+3,k+2,k+2,k+3,k+4,k+3,k+5,k+4);
    }
    // The trimmed outline is lifted off the soil. Grow a few crossed
    // woody forks in the same instance, with the middle LOD keeping
    // just the stem of each fork. No extra mesh per planting site.
    if(!bank && !rust) {
      function shoot(x,y,z,u,v,w,r) {
        for(const [dx,dz] of [[r,0],[0,r]]) {
          const k=leaf.length/3;
          leaf.push(x-dx,y,z-dz,x+dx,y,z+dz,u+.61*dx,v,w+.61*dz,u-.61*dx,v,w-.61*dz);
          for(const b of [.65,.82,1.21,1.02]) {
            rgb.push(.092*b,.061*b,.042*b);
            shootUV.push(.5,.5);
          }
          idx.push(k,k+1,k+2,k,k+2,k+3);
        }
      }
      if(round) {
        // Several woody fans beneath the clipped surface support the
        // overhang. They reach down through both soil and raised paving.
        for(let i=0;i<7;i++) {
          const a=2.39996*i,u=Math.cos(a),v=Math.sin(a);
          const d=.20+.057*Math.cos(i*3.37);
          shoot(u*d,-.033,v*d,u*.29,.217,v*.29,.024);
          for(const side of [-1,1])
            shoot(u*.29,.217,v*.29,u*.45+side*v*.12,.498,v*.45-side*u*.12,.014);
        }
      } else for(let i=0;i<12;i++) {
        const x=.23*(i%3-1)+.072*Math.sin(i*13.4),z=.29*(Math.floor(i/3)-1.5);
        const a=x+.042*Math.cos(i*3.2),b=z+.052*Math.sin(i*1.8);
        shoot(x,-.018,z,a,.13,b,.014);
        for(const sign of [-1,1]) shoot(a,.13,b,a+.079*sign,.31,b+.105*sign,.009);
      }
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(leaf,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(shootUV,2));
    g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
    g.setIndex(idx);g.computeVertexNormals();
    const core=new T.InstancedMesh(body,new T.MeshLambertMaterial({vertexColors:true}),sites.length);
    if(grain) core.material.onBeforeCompile=shader=>{
      shader.uniforms.sprig={value:grain};
      shader.vertexShader='varying vec3 leafSite;\n'+shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\nleafSite=(instanceMatrix*vec4(position,1.)).xyz;');
      shader.fragmentShader='varying vec3 leafSite; uniform sampler2D sprig;\n'+shader.fragmentShader.replace(
        '#include <color_fragment>',`
          #include <color_fragment>
          // Rotate into the planting grid before projecting the leaf rosettes.
          // Blending by the face normal avoids stretching on slopes and corners.
          vec3 site=leafSite;
          site.xz=mat2(.804,.595,-.595,.804)*site.xz;
          vec3 weights=abs(normalize(cross(dFdx(site),dFdy(site))));
          weights*=weights; weights*=weights;
          weights/=max(.001,weights.x+weights.y+weights.z);
          vec3 uvw=site*vec3(2.54,2.34,2.46);
          // Break up the repeated rosettes over neighbouring hedge blocks.
          uvw+=.043*sin(uvw.zxy*3.1+uvw.yzx*2.35);
          vec2 blade=texture2D(sprig,uvw.zy,-.32).rg*weights.x
                    +texture2D(sprig,uvw.xz,-.32).rg*weights.y
                    +texture2D(sprig,uvw.xy,-.32).rg*weights.z;
          float sun=sin(site.x*3.51+site.z*2.36+site.y*4.7);
          float warmth=blade.g-.5+.22*sun;
          // Clipped tips catch the sun. A smaller second scale of paired
          // leaves breaks up the continuous dark faces between the shoots.
          vec2 fineUV=vec2(uvw.x+.71*uvw.z,uvw.y-.51*uvw.z)*2.13;
          float tips=texture2D(sprig,fineUV).r;
          float light=max(.115,2.8*blade.r-.39)*(.49+1.04*tips);
          diffuseColor.rgb*=light*(1.+vec3(.53,.16,-.21)*warmth);`);
    };
    // Keep the same silhouettes and normals. Stride by three (coprime to
    // the four side groups) to sample the top, flanks and end caps evenly.
    const sparse=new T.BufferGeometry(),subset=[];
    for(const [key,attr] of Object.entries(g.attributes)) sparse.setAttribute(key,attr);
    for(let j=0;j<idx.length;j+=36) for(let k=0;k<12;k++) subset.push(idx[j+k]);
    sparse.setIndex(subset);
    const leaves=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,map:grain,alphaTest:.29});
    leaves.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
        vec2 shoot=texture2D(map,vMapUv,-.45).ba;
        diffuseColor.rgb*=.28+1.06*shoot.x;
        diffuseColor.a*=shoot.y;`);
    };
    const tips=new T.InstancedMesh(g,leaves,sites.length);
    const middle=new T.InstancedMesh(sparse,leaves,sites.length);
    core.name=rust?'南堂方向 · 路侧绿篱':square?'主楼前 · 冬青树池':round?'公寓 · 楼前灌木':'华东路 · 修剪绿篱';
    tips.name=rust?'南堂方向 · 近景叶片':square?'主楼前 · 冬青叶片':round?'公寓 · 灌木叶片':'华东路 · 近景叶片';
    middle.name=tips.name+' · 中景';
    if(bank) {
      core.name='校园 · 成片绿篱';
      tips.name='校园 · 绿篱叶梢';
      middle.name=tips.name+' · 中景';
    }
    core.castShadow=core.receiveShadow=true;
    const borderTiles=treeTiles(),borderSites=[];
    for(const [i,t] of sites.entries()) {
      const size=bank?new T.Vector3(t.bankAngle===undefined?1.29:1.91,.54+1.21*t.length,.77+.27*rand()):rust?new T.Vector3(1,.62+.21*rand(),1.02):square?new T.Vector3(1,.93+.05*rand(),1.82):round?new T.Vector3(1.09,t.length,1):new T.Vector3(1,.96+rand()*.078,1);
      if(!round && !bank) size.y*=1+.032*Math.sin(1.97*t.x+.61*t.z)+.019*Math.cos(3.3*t.z);
      if(round) {
        const phase=Math.sin(t.x*.741+t.z*.93);
        size.set(1.12+.12*phase,t.length*(.94+.17*phase),1.08-.13*phase);
      }
      const m=new T.Matrix4().makeRotationY(bank?t.bankAngle??rand()*6.28:round?rand()*6.28:t.hedgeAngle).scale(size);
      m.setPosition(t.x,t.base+(square&&!rust?.117:0),t.z);
      core.setMatrixAt(i,m);
      if(!bank) {
        // Group neighbouring shoots rather than changing hue per leaf.
        const sun=Math.sin(.92*t.x+.69*t.z)*.54+.46*Math.sin(1.9*t.z-t.x);
        const tint=new T.Color(1+.254*sun,1+.134*sun,1-.087*sun);
        if(round && t.bronze) tint.multiply(new T.Color(1.34,.48,.86));
        core.setColorAt(i,tint);
      } else {
        const tint=new T.Color(t.bronze?0xe49b79:0xbdd7af).multiplyScalar(.82+.38*rand());
        core.setColorAt(i,tint);
      }
      // Preserve source order and tint independently of the active buffers.
      const entry={x:t.x,z:t.z,base:t.base,m,height:size.y*(round?1.55:.69),
        tint:new T.Color().fromArray(core.instanceColor.array,i*3)};
      borderSites.push(entry);borderTiles.push(entry);
    }
    core.computeBoundingBox();
    core.boundingSphere=core.boundingBox.getBoundingSphere(new T.Sphere());
    core.instanceMatrix.setUsage(T.DynamicDrawUsage);
    core.instanceColor.setUsage(T.DynamicDrawUsage);
    const borderCentre=new T.Vector3(Infinity,0,0);
    let borderRadius,borderView;
    for(const layer of [tips,middle]) {
      layer.receiveShadow=true;
      layer.boundingBox=core.boundingBox.clone().expandByScalar(.4);
      layer.boundingSphere=layer.boundingBox.getBoundingSphere(new T.Sphere());
      layer.instanceMatrix.setUsage(T.DynamicDrawUsage);
    }
    const previous=new T.Vector3(Infinity,0,0);
    let lastReach;
    const litter=(square||round)?hedgeFloor(T,scene,sites,rand):null;
    scene.add(core,tips,middle);
    let lastView;
    return (eye,quality,aerial,winter,view)=>{
      const d=core.boundingBox.distanceToPoint(eye);
      // Thousands of short hedges share a single draw. Compact the local
      // instances in chunks, keeping stable transforms as detail changes.
      const radius=aerial?Infinity:quality==='low'?112:bank?184:236;
      if(borderRadius!==radius || borderView!==view.revision || borderCentre.distanceToSquared(eye)>6**2) {
        borderCentre.copy(eye);borderRadius=radius;borderView=view.revision;core.count=0;
        if(d<radius) for(const t of aerial?borderSites:borderTiles.near(eye,radius)) {
          if((t.x-eye.x)**2+(t.z-eye.z)**2>radius*radius || !view.shrub(t.x,t.base,t.z,t.height)) continue;
          core.setColorAt(core.count,t.tint);
          core.setMatrixAt(core.count++,t.m);
        }
        if(core.count) for(const attr of [core.instanceMatrix,core.instanceColor]) {
          attr.clearUpdateRanges();
          attr.addUpdateRange(0,attr.itemSize*core.count);
          attr.needsUpdate=true;
        }
      }
      core.visible=core.count>0;
      litter?.(eye,winter && !aerial && quality!=='low' && d<42 ? (quality==='high'?36:24) : 0);
      core.material.color.set(winter?(rust?0xffebe0:square?0xffe8bc:0xffebcc):rust?0x80ff86:0xffffff);
      if(winter) core.material.color.multiplyScalar(rust?1.49:square?1.18:1.08);
      const reach=quality==='high'?33:21;
      if(aerial || quality==='low' || d>=reach) {
        tips.visible=middle.visible=false;
        return;
      }
      leaves.color.set(winter?(rust?0xffffff:square?0xffdf9f:0xffebcb):rust?0x80ff86:0xffffff);
      if(winter && rust) leaves.color.multiplyScalar(1.29);
      if(lastReach!==reach || lastView!==view.revision || previous.distanceToSquared(eye)>=2.25) {
        lastView=view.revision;
        previous.copy(eye);lastReach=reach;
        tips.count=middle.count=0;
        const near2=(quality==='high'?13:8)**2;
        const active=borderTiles.near(eye,reach+2);
        for(let i=0;i<active.length;i++) {
          const t=active[i],d2=(t.x-eye.x)**2+(t.z-eye.z)**2;
          if(d2>(reach+1.5)**2 || !view.intersects(t.x,t.base+.42,t.z,1.6)) continue;
          const layer=d2<near2?tips:middle;
          layer.setColorAt(layer.count,t.tint);
          layer.setMatrixAt(layer.count++,t.m);
        }
        for(const layer of [tips,middle]) if(layer.count) {
          for(const attr of [layer.instanceMatrix,layer.instanceColor]) {
            attr.clearUpdateRanges();
            attr.addUpdateRange(0,attr.itemSize*layer.count);
            attr.needsUpdate=true;
          }
        }
      }
      tips.visible=tips.count>0;
      middle.visible=middle.count>0;
    };
  }

  function bark(mat,textures,branches=false) {
    textures.whitewash ??= {value:0};
    mat.customProgramCacheKey=()=>branches?'branches':'bark';
    mat.onBeforeCompile=shader=>{
      shader.uniforms.whitewash=textures.whitewash;
      shader.uniforms.woodGrain={value:textures.stone};
      shader.vertexShader='varying vec3 barkSite;\n'+shader.vertexShader.replace(
        '#include <begin_vertex>',`
        #include <begin_vertex>
        #ifdef USE_INSTANCING
          barkSite=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;
          ${branches?`
          // Keep subpixel woody shoots continuous against the bright sky.
          // Only compensate in perspective, never widen leaves or shadows.
          float range=length(cameraPosition-barkSite);
          float scale=max(.35,length(instanceMatrix[1].xyz));
          float radius=min(.014,max(0.,range-4.)*.00021);
          transformed+=normal*radius/scale*step(color.r,.24)*step(.5,-projectionMatrix[2][3]);
          `:''}
        #else
          barkSite=(modelMatrix*vec4(position,1.)).xyz;
        #endif
        `);
      shader.fragmentShader='varying vec3 barkSite; uniform sampler2D woodGrain; uniform float whitewash;\n'+shader.fragmentShader.replace(
        '#include <color_fragment>',`
        #include <color_fragment>
        float bend=sin(barkSite.y*4.+barkSite.x)*.009;
        vec2 section=vec2(dot(barkSite.xz,vec2(-.61,.79)),barkSite.y);
        float splits=texture2D(woodGrain,section*vec2(5.3,.453)).r;
        vec2 st=vec2(dot(barkSite.xz,vec2(.79,.61))+bend,barkSite.y);
        float fleck=texture2D(woodGrain,st*vec2(1.76,.61)).r;
        float ridges=texture2D(woodGrain,st*vec2(5.3,.42)+fleck*.021).r;
        float fissures=texture2D(woodGrain,st*vec2(12.3,.76)+.12*fleck).r;
        float shade=.14+.86*ridges+.63*fleck+.31*splits-.35*(1.-smoothstep(.32,.52,fissures));
        shade*=.69+.38*smoothstep(.27,.54,splits+.13*fleck);
        // Preserve warm ochre on the curled leaves that share this batch.
        float autumn=step(.264,diffuseColor.r)*step(diffuseColor.b*3.4,diffuseColor.r);
        vec3 ochre=diffuseColor.rgb*(.71+.67*fleck);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.107,.094,.08),.53)*max(.08,shade);
        // Irregular pale bark scales show above the rough lime line.
        float patchValue=texture2D(woodGrain,st*vec2(.74,.39)+.09*fleck).r;
        float peel=smoothstep(.453,.635,patchValue+.29*(fleck-.48)+.21*(splits-.5));
        float nearBark=1.-smoothstep(5.,22.,length(cameraPosition-barkSite));
        float barkDust=texture2D(woodGrain,(st+section*.32)*vec2(4.9,2.63)).r;
        float scaly=peel*(.64+.23*barkDust);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.346,.313,.252)*(.33+fleck),scaly);
        diffuseColor.rgb*=1.+nearBark*(.61*(barkDust-.5)+.41*(fissures-.5));
        diffuseColor.rgb=mix(diffuseColor.rgb,ochre,autumn);
        float lime=whitewash*(1.-smoothstep(1.108,1.13,barkSite.y+.117*(fleck-.5)+.035*(fissures-.5)+.066*sin(barkSite.x+barkSite.z)));
        float chips=smoothstep(.309,.518,.73*ridges+.27*splits+.52*(fissures-.48));
        // Powder builds up along the brush stroke but leaves the creases
        // exposed near the roots. Soil splashes darken only the bottom band.
        float height=barkSite.y+.155*(fleck-.5)+.075*(splits-.5);
        float soil=1.-smoothstep(.017,.19,height);
        float lip=1.-smoothstep(.038,.132,abs(height-1.115));
        float deposit=lime*(.23+.77*chips)*(1.-.89*soil-.13*lip);
        vec3 paint=vec3(.844,.831,.781)*(.53+.51*fleck+.21*ridges+.105*barkDust);
        diffuseColor.rgb=mix(diffuseColor.rgb,paint,deposit);
        diffuseColor.rgb*=mix(vec3(.42,.31,.24),vec3(1.),smoothstep(.008,.34,height));
        `);
    };
  }

  // A stone block has separate top, riser and return faces. Cut the joints
  // in local metres so they align across each lip, including at oblique angles.
  function stoneFinish(mat,sky,textures) {
    const yifu=mat.name==='逸夫楼混凝土阶梯'||mat.name==='荟萃苑混凝土阶梯';
    const plaza=mat.name==='创造太阳 · 广场花岗岩阶';
    const support=mat.name==='创造太阳 · 深色基脚';
    mat.flatShading=true;
    mat.customProgramCacheKey=()=>'cut-stone-'+mat.name;
    mat.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,{rock:{value:textures.stone},chips:{value:textures.road},
        wet:sky.wet,day:sky.day,skyTone:sky.horizon});
      shader.vertexShader='attribute vec4 stoneUV; attribute vec2 stoneLevel; varying vec4 cut; varying vec3 level;\n'+
        shader.vertexShader.replace('#include <begin_vertex>',`
          #include <begin_vertex>
          cut=stoneUV;
          level=vec3(stoneLevel,position.y);
        `);
      shader.fragmentShader='varying vec4 cut; varying vec3 level; uniform sampler2D rock,chips; uniform float wet,day; uniform vec3 skyTone;\n'+
        shader.fragmentShader.replace('#include <color_fragment>',`
          #include <color_fragment>
          vec3 faceN=normalize(cross(dFdx(vec3(cut.xy,level.z)),dFdy(vec3(cut.xy,level.z))));
          bool top=abs(faceN.z)>.7;
          vec2 st=abs(faceN.x)>.7 ? cut.yx : cut.xy;
          float repeatM=${yifu?'1.18':plaza?'1.14':'1.72'};
          float along=st.x/repeatM;
          float height=level.z+level.y;
          vec2 uv=vec2(st.x,top ? st.y : level.z)+vec2(.72,1.81)*height;
          float fleck=texture2D(rock,uv*.91).r;
          float grit=texture2D(chips,uv*1.7).r;
          float veins=texture2D(rock,uv*vec2(.14,.29)+grit*.007).r;
          float line=abs(fract(along)-.5);
          float px=clamp(fwidth(along),.001,.08);
          float joint=(1.-smoothstep(.002,.004+.6*px,line))*min(1.,.012/px);
          float slab=fract(sin(floor(along+.5)*28.47+floor(height*13.)*12.51)*1789.5);
          float noiseGain=.58+.46*fleck+.27*grit+.13*veins;
          float lip=top ? min(cut.z-abs(cut.x),cut.w-abs(cut.y)) : level.y;
          float rim=(1.-smoothstep(.002,.021,lip))*(1.-smoothstep(.007,.037,px));
          float foot=top ? 1. : smoothstep(0.,.13,level.x);
          ${yifu?`
          // Contact at the next riser, both parapets and the centre divider.
          float side=min(abs(cut.x),cut.z-abs(cut.x));
          foot*=.64+.36*smoothstep(.12,.41,side);
          if(top && height<4.36) foot*=.64+.36*smoothstep(.0,.15,cut.w-cut.y);
          `:plaza?`
          vec2 toStep=cut.zw-abs(cut.xy);
          vec2 inset=height<.51 ? vec2(.39,.36) : vec2(1.11,2.24);
          if(top) foot*=.61+.39*smoothstep(.0,.16,max(inset.x-toStep.x,inset.y-toStep.y));
          `:''}
          float stain=1.-smoothstep(.0,.42,level.z);
          float finish=(.94+.12*slab)*noiseGain*(.94+.06*veins);
          diffuseColor.rgb*=finish*(.64+.36*foot)*(1.-.54*joint+.23*rim);
          diffuseColor.rgb*=mix(vec3(1.),vec3(.81,.76,.71),stain);
          diffuseColor.rgb*=1.-wet*(top ? .24 : .11);
        `).replace('#include <opaque_fragment>',`
          float fresnel=pow(1.-clamp(abs(dot(normal,normalize(vViewPosition))),0.,1.),4.);
          float polish=${support?'.085':'.025'}+wet*(top ? .28 : .09);
          outgoingLight=mix(outgoingLight,skyTone,polish*fresnel*foot*(1.-joint)*day);
          #include <opaque_fragment>
        `);
    };
  }

  // Reflect the same sky as the surrounding windows. Leave the original
  // photographic faces, inscription and front of the sphere untouched.
  function stainless(mat,sky) {
    mat.customProgramCacheKey=()=>'sun-steel';
    mat.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,{day:sky.day,sunset:sky.dusk,skyTone:sky.horizon,
        sunDir:sky.sunDir,overcast:sky.cloudCover,blueSky:sky.clearSky,warmSky:sky.eveningSky});
      shader.fragmentShader='uniform float day,sunset,overcast; uniform vec3 skyTone,sunDir; uniform sampler2D blueSky,warmSky;\n'+
        shader.fragmentShader.replace('#include <opaque_fragment>',`
          vec3 sight=normalize(vViewPosition);
          vec3 ray=inverseTransformDirection(reflect(-sight,normal),viewMatrix);
          vec2 texel=vec2(.42-atan(-ray.z,ray.x)*.15915494,asin(clamp(ray.y,0.,1.))*.63662);
          vec3 cloud=mix(texture2D(blueSky,texel).rgb,texture2D(warmSky,texel+vec2(.26,0.)).rgb,sunset);
          vec3 above=mix(.65*cloud*cloud,skyTone,overcast);
          vec3 below=mix(vec3(.25,.23,.205),vec3(.052,.072,.058),smoothstep(-.32,.02,ray.y));
          vec3 reflection=mix(below,above,smoothstep(.01,.20,ray.y));
          float spec=pow(max(0.,dot(ray,sunDir)),62.)*(1.-overcast);
          outgoingLight=mix(outgoingLight,reflection*(.12+.88*day),.58)+day*spec*vec3(1.,.87,.67);
          #include <opaque_fragment>
        `);
    };
  }

  function facade(mat, sky, textures) {
    if(mat.name==='荟萃苑混凝土阶梯' || mat.name==='逸夫楼混凝土阶梯' || /^创造太阳 · (广场花岗岩阶|深色基脚|灰色台座石板)$/.test(mat.name))
      return stoneFinish(mat,sky,textures);
    if(/^创造太阳 · (太阳及管道不锈钢|接头)$/.test(mat.name)) return stainless(mat,sky);
    if(mat.name==='创造太阳 · 石背面褐色') {
      mat.customProgramCacheKey=()=>'sculpture-back';
      mat.onBeforeCompile=shader=>{
        shader.uniforms.rock={value:textures.stone};
        shader.vertexShader='varying vec3 pointOnRock;\n'+shader.vertexShader.replace(
          '#include <begin_vertex>','#include <begin_vertex>\npointOnRock=position;');
        shader.fragmentShader='varying vec3 pointOnRock;uniform sampler2D rock;\n'+shader.fragmentShader.replace(
          '#include <color_fragment>',`
            #include <color_fragment>
            vec2 st=vec2(dot(pointOnRock.xz,vec2(.63,-.95)),pointOnRock.y);
            float veins=texture2D(rock,st*vec2(.31,.7)).r;
            float detail=texture2D(rock,st*1.95+veins*.011).r;
            diffuseColor.rgb*=(.59+.58*veins+.21*detail)*vec3(1.03,.96,.91);
          `);
      };
      return;
    }
    if(mat.name.includes('树干')) return bark(mat,textures);
    const glass=/玻璃|glass/.test(mat.name);
    const photo=/实景入口/.test(mat.name);
    if (!glass && !photo && !/^(brick|stone|concrete|cream|white|frame)$/.test(mat.name)) return;
    mat.customProgramCacheKey=()=>glass?'pane':photo?'photo':'mineral';
    mat.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,{day:sky.day,dusk:sky.dusk,wall:{value:textures.stone},
        reflectedDay:sky.clearSky,reflectedDusk:sky.eveningSky,clouds:sky.cloudCover});
      shader.vertexShader='varying vec3 site;\n'+shader.vertexShader.replace('#include <project_vertex>',
        'site=(modelMatrix*vec4(transformed,1.)).xyz;\n#include <project_vertex>');
      shader.fragmentShader='varying vec3 site; uniform float day,dusk,clouds; uniform sampler2D wall,reflectedDay,reflectedDusk;\n'+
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
          vec3 face=normalize(cross(dFdx(site),dFdy(site)));
          vec3 viewDir=normalize(cameraPosition-site);
          vec3 ray=reflect(-viewDir,face);
          float glancing=pow(1.-clamp(abs(dot(face,viewDir)),0.,1.),3.);
          vec2 skyPoint=vec2(.42-atan(-ray.z,ray.x)*.15915494,asin(clamp(ray.y,0.,1.))*.63662);
          vec3 skyColor=mix(texture2D(reflectedDay,skyPoint).rgb,texture2D(reflectedDusk,skyPoint+vec2(.26,0.)).rgb,dusk);
          vec3 bounce=mix(vec3(.039,.065,.064),skyColor*skyColor*vec3(.46,.55,.66),smoothstep(-.05,.33,ray.y));
          totalEmissiveRadiance+=pane*bounce*day*(.46+.52*glancing)*(1.-clouds*.4)*(.78+.22*frame);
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
  window.PixelLandscape={ load,sunlight,skyShader,treeTiles,coniferCrowns,grove,litter,facade,waterfront,bayLayout,canopyMap,skyObstruction,streetLight,bark };
})();
