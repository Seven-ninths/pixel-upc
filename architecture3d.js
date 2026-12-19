// Metric surface grids for the campus model. The four vertices of each wall
// are ordered lower left, lower right, upper right, upper left. Preserve
// footprint corners, measured storey counts and the original entrance panels.
(() => {
  'use strict';
  const walls=/^(实景立面|学生公寓实景)/;
  const roofs=/^航拍屋顶/;
  function prepare(T,scene,root) {
    const chunks=new Map();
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
        // Continuous shadow gaps, a coping and projecting fins. The GLB
        // already supplies most slab edges and the main library's uprights.
        band(top+.27,width+.16,.22,.63,.5,.075,0xdadcd7);
        band(top-.15,width,.1,.24,.5,.075,0x50575b);
        if (curtain || dorm) {
          for(let row=1;row<floors;row++) {
            band(bottom+(top-bottom)*row/floors,width,.122,curtain ? .39:.23,.5,.089,curtain?0xbcc5c9:0xb1a99e);
          }
        }
        if (width>7 && !curtain && (!dorm || /core/.test(name))) {
          for (let j=0;j<=bays;j+=dorm?2:3) {
            band((bottom+top)*.5,.29,top-bottom,.37,j/bays,.1,0xd5d4cb);
          }
        }
      }
      g.setAttribute('bayGrid',attr);
    });
    const shape=new T.BoxGeometry(),paint=new T.MeshLambertMaterial();
    const matrix=new T.Matrix4(),color=new T.Color();
    for (const items of chunks.values()) {
      const mesh=new T.InstancedMesh(shape,paint,items.length);
      mesh.name='窗檐、压顶与屋面设备';
      mesh.castShadow=mesh.receiveShadow=true;
      items.forEach(([x,y,z,w,h,d,yaw,tint],i)=>{
        mesh.setMatrixAt(i,matrix.makeRotationY(yaw).scale(new T.Vector3(w,h,d)).setPosition(x,y,z));
        mesh.setColorAt(i,color.set(tint));
      });
      scene.add(mesh);
    }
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
    vec2 brickUV=facadeUV*vec2(3.75,12.);
    brickUV.x+=mod(floor(brickUV.y),2.)*.5;
    vec2 joint=abs(fract(brickUV)-.5);
    float mortar=smoothstep(.427,.489,max(joint.x,joint.y))*(1.-smoothstep(.2,.78,fwidth(brickUV.y)));
    float variation=roomHash(floor(brickUV));
    vec3 masonry=mix(vec3(.34,.106,.065),vec3(.54,.234,.132),variation*.45+grain*.55);
    cladding=mix(cladding,mix(masonry,vec3(.48,.365,.29),mortar*.51),brick);
    vec2 tiles=abs(fract(facadeUV*vec2(.79,1.62))-.5);
    float lines=smoothstep(.484,.5,max(tiles.x,tiles.y))*(1.-smoothstep(.022,.19,fwidth(facadeUV.y)));
    cladding*=.91+.155*grain-.18*lines;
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
    vec2 uv=rel-.034*slope;
    vec2 interior=uv-.13*slope;
    float skyHeight=smoothstep(-.24,.48,ray.y+.045*(room-.5));
    float fresnel=pow(1.-clamp(dot(n,eye),0.,1.),3.);
    float az=atan(-ray.z,ray.x)*.15915494;
    vec2 skyUV=vec2(.42-az,asin(clamp(ray.y,.0,1.))*.63662);
    vec3 reflection=mix(texture2D(dayMap,skyUV).rgb,texture2D(eveMap,skyUV+vec2(.26,0.)).rgb,dusk);
    reflection=reflection*reflection*vec3(.45,.55,.7);
    float skyline=.06+.12*roomHash(vec2(floor(az*94.),1.));
    vec3 reflected=mix(vec3(.022,.042,.076),reflection,smoothstep(skyline-.06,skyline+.04,ray.y));
    reflected+=vec3(.04,.067,.1)*skyHeight;
    float shade=smoothstep(.32,.36,abs(interior.x)+.13*room);
    float blind=step(.63,room)*smoothstep(.23,.235,interior.y+.21*room);
    float curtainFold=.69+.31*cos(interior.x*66.+room*11.);
    float trim=1.-smoothstep(.27,.30,abs(interior.y));
    float desk=1.-.68*(1.-smoothstep(-.16,-.138,interior.y))*step(.31,roomHash(id+21.));
    float glow=1.-smoothstep(.025,.43,length((interior-vec2(.04,.12))*vec2(.92,1.1)));
    vec3 roomTint=mix(vec3(1.,.55,.26),vec3(1.,.88,.70),room);
    if (room>.91) roomTint=vec3(.62,.76,1.);
    float on=smoothstep(.49,.62,room)*(1.-day+.47*dusk*day);
    float lamp=exp(-length((interior-vec2(.1,.09))*vec2(9.,11.)));
    float curtainShadow=mix(.7,1.,roomHash(id-3.));
    float shelfX=mix(-.155,.155,roomHash(id+76.));
    float cabinet=(1.-smoothstep(.067,.074,abs(interior.x-shelfX)))*(1.-smoothstep(-.055,-.042,interior.y));
    float screen=step(.35,roomHash(id+31.))*(1.-smoothstep(.046,.054,abs(interior.x+shelfX)))*
      (1.-smoothstep(.032,.038,abs(interior.y+.075)));
    float chair=(1.-smoothstep(.055,.067,length((interior-vec2(-shelfX,-.19))*vec2(1.,.56))));
    desk*=1.-highDetail*chair*.7;
    float rail=1.-smoothstep(.003,.011,abs(interior.y+.17));
    desk*=1.-highDetail*max(cabinet*.57,rail*.46);

    vec3 indoors=roomTint*(.26+.41*glow+.16*trim+lamp*.9)*desk*curtainShadow;
    indoors=mix(indoors,vec3(.14,.21,.34),highDetail*screen);
    float slats=.91+.09*cos(uv.y*144.)*highDetail;
    indoors=mix(indoors,roomTint*(.23+.22*curtainFold)*slats,max(blind,shade));
    indoors*=1.-.52*curtain;
    vec2 windowUV=abs(uv);
    float mullion=1.-smoothstep(.005-aa.x,.008+aa.x,windowUV.x);
    float transom=1.-smoothstep(.004-aa.y,.009+aa.y,abs(uv.y-.153));
    float post=1.-smoothstep(.003-aa.x,.006+aa.x,abs(windowUV.x-.228));
    float metal=max(max(mullion,transom),post*curtain)*highDetail;
    float recess=mix(.44,1.,smoothstep(-.03,.034,min(halfPane.x-windowUV.x,halfPane.y-windowUV.y)));
    vec3 glass=vec3(.014,.026,.048)*(.52+room*.71)+.021*shade+vec3(.032,.04,.046)*blind;
    glass*=1.-.27*curtain;
    reflected*=1.-.27*curtain;
    vec3 metalTone=mix(vec3(.046,.055,.060),vec3(.136,.161,.19),curtain);
    diffuseColor.rgb=mix(stone,metalTone,opening);
    diffuseColor.rgb=mix(diffuseColor.rgb,mix(glass,metalTone,metal),pane);
    vec3 light=reflected*(.43+room*.135+fresnel*.48)*day+indoors*on;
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
        stoneMap:{value:textures.stone},curtain:{value:Number(curtain)},brick:{value:Number(brick)}});
      shader.vertexShader='varying vec3 site; '+(roof?'':'attribute vec3 bayGrid; varying vec3 archCell;')+'\n'+
        shader.vertexShader.replace('#include <project_vertex>',
          'site=(modelMatrix*vec4(transformed,1.)).xyz;'+(roof?'':'archCell=bayGrid;')+'\n#include <project_vertex>');
      shader.fragmentShader=`
        varying vec3 site;
        uniform sampler2D stoneMap;
        uniform float day,dusk,curtain,brick;
        uniform sampler2D dayMap,eveMap;
        float roomHash(vec2 p) {
          vec3 a=fract(p.xyx*vec3(.1031,.1030,.0973));
          a+=dot(a,a.yzx+33.33);
          return fract((a.x+a.y)*a.z);
        }
      `+(roof?'':'varying vec3 archCell;')+'\n'+shader.fragmentShader.replace('#include <emissivemap_fragment>',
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
