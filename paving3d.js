// Reproject road surfaces from the playable map onto the model, in metres.
// Use shared geometry and repeating materials to keep close-ups sharp.
(() => {
  'use strict';

  function build(T, scene, root, geo, world, textures) {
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
    const ao=textures.footprints=new T.CanvasTexture(canvas);
    ao.flipY=false;
    const origin=geo.toMap(0,0);
    // Add small-scale detail to the original baked ground, including the
    // courtyards, without replacing its route markings and field lines.
    root.traverse(mesh => {
      if (!mesh.isMesh || !mesh.material.name.includes('校内道路')) return;
      const mat=mesh.material;
      mat.onBeforeCompile=shader=>{
        shader.uniforms.grain={value:textures.turf};
        shader.uniforms.tiles={value:brick};
        shader.uniforms.contact={value:ao};
        shader.uniforms.mapScale={value:new T.Vector4(origin.x/scale,origin.y/scale,scale/world.width,scale/world.height)};
        shader.vertexShader = 'varying vec2 groundUV;\n'+shader.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\ngroundUV = mat2('+[c,s,-s,c].join(',')+') * position.xz;');
        shader.fragmentShader = 'varying vec2 groundUV; uniform sampler2D grain,tiles,contact; uniform vec4 mapScale;\n'+shader.fragmentShader.replace(
          '#include <map_fragment>',`
          #include <map_fragment>
          vec3 rgb=diffuseColor.rgb;
          float grass=smoothstep(.01,.10,rgb.g-max(rgb.r,rgb.b));
          float noiseValue=texture2D(grain,groundUV*.20).r;
          float lawn=texture2D(grain,groundUV*.043).r;
          float stone=texture2D(tiles,groundUV*.16).r;
          diffuseColor.rgb*=texture2D(contact,(mapScale.xy+groundUV)*mapScale.zw).r;
          diffuseColor.rgb*=mix(.93+(stone-.90)*.92,.71+(noiseValue-.5)*1.1+(lawn-.5)*.42,grass);
          diffuseColor.rgb*=mix(vec3(1.),vec3(.78,1.01,.68),grass);`);
      };
    });
    function layer(key,tint,texture,rise) {
      styles[key]={tint,texture,rise,vertices:[],uv:[]};
    }
    layer('walk','#dfd0b5',brick,.015);
    layer('edge','#d7d6c8',brick,.021);
    layer('service','#b5b7ae',brick,.028);
    layer('street','#828b99',asphalt,.037);
    layer('paint','#fef6ce',null,.058);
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
    for (const road of world.roads) {
      if (road.bridge || road.tunnel || road.layer<0 || road.layer>0 ||
        /primary|secondary|motorway|trunk/.test(road.highway) || road.vehicleRamp) continue;
      const type = road.kind==='road' ? 'street' : road.kind==='service' ? 'service' : 'walk';
      const width = road.width / (2*scale);
      const points = road.points.map(([x,y])=>geo.to3D({x,y}));
      if (points.length<2 || width<=0) continue;
      const hasLine = type==='street' && road.width>=3.1 && !road.highway?.includes('link');
      for (let i=0; i<points.length; i++) {
        const a = points[i], b = points[i+1];
        if (a.y>.15 || a.y<-.1) continue;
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
      if (style.texture === asphalt) {
        surface.material.onBeforeCompile = shader => {
          shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>',
            'diffuseColor.rgb*=.31+.54*texture2D(map,vMapUv).r+.24*texture2D(map,vMapUv*.32).r;');
        };
      }
      surface.receiveShadow = true;
      scene.add(surface);
    }
  }
  window.PixelPaving3D = {build};
})();
