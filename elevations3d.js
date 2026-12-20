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
  ];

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
      const [key,expected,target,base]=match;
      const meshes=group.children.filter(m=>m.isMesh);
      let highest=-Infinity;
      for(const {geometry} of meshes) {
        geometry.computeBoundingBox();
        highest=Math.max(highest,geometry.boundingBox.max.y);
      }
      if(Math.abs(highest-expected)>.03) continue;
      const ratio=(target-base)/(highest-base);
      for(const {geometry:g} of meshes) {
        const p=g.attributes.position;
        if(g.boundingBox.max.y<=base) continue;
        for(let i=0;i<p.count;i++) {
          const y=p.getY(i);
          if(y>base) p.setY(i,base+(y-base)*ratio);
        }
        p.needsUpdate=true;
        g.computeVertexNormals();
        g.computeBoundingBox();
        g.computeBoundingSphere();
      }
      group.userData.heightProfile=key;
    }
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
    function finish() {
      if(!parts.length) return;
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
    arenaGlass(root,sky);
    southGate(T,scene,root,world);
    training(T,scene,root,sky);
  }
  window.PixelElevations={calibrate,dress};
})();
