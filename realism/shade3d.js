(() => {
  'use strict';

  const clamp = x => Math.min(1, Math.max(0, x));

  // Procedural masks keep the offline build independent of external images.
  function mask(T, opacity) {
    const n = 128;
    const pixels = new Uint8Array(n * n * 4).fill(255);
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const dx = (2 * x + 1) / n - 1, dy = (2 * y + 1) / n - 1;
        pixels[(x + n * y) * 4 + 3] = Math.round(255 * clamp(opacity(dx, dy, Math.hypot(dx, dy))));
      }
    }
    const tex = new T.DataTexture(pixels, n, n);
    tex.magFilter = T.LinearFilter;
    tex.minFilter = T.LinearMipmapLinearFilter;
    tex.generateMipmaps = tex.needsUpdate = true;
    return tex;
  }

  function create(T, scene, root, geo, world, layout) {
    const trees = [], lamps = [];
    const v = new T.Vector3();
    root.updateMatrixWorld(true);
    const boleFaces=[];
    root.traverse(mesh => {
      if (!mesh.isMesh) return;
      const pos = mesh.geometry.attributes.position;
      const material = mesh.material.name;
      if (material.includes('树干')) {
        // The campus GLB packs each pentagonal trunk into five quads.
        for (let start = 0; start + 19 < pos.count; start += 20) {
          let x = 0, z = 0;
          for (let i = 0; i < 20; i += 4) {
            v.fromBufferAttribute(pos, start + i).applyMatrix4(mesh.matrixWorld);
            x += v.x * 0.2;
            z += v.z * 0.2;
          }
          const base = v.y, radius = Math.hypot(v.x-x, v.z-z);
          v.fromBufferAttribute(pos, start + 2).applyMatrix4(mesh.matrixWorld);
          const length = v.y - base;
          if (length > 0) {
            const tree={x,z,base,length,radius};
            trees.push(tree);
            boleFaces.push({tree,pos,start});
          }
        }
      } else if (material === 'white' && /双臂路灯/.test(mesh.parent.name + mesh.name)) {
        // Each luminaire is a separate octagonal tube within the same mesh.
        for (let start = 0; start + 31 < pos.count; start += 32) {
          const center = new T.Vector3();
          for (let i = 0; i < 32; i++) {
            center.add(v.fromBufferAttribute(pos, start + i).applyMatrix4(mesh.matrixWorld));
          }
          center.divideScalar(32);
          center.y -= 0.14;
          lamps.push(center);
        }
      }
    });

    // Coastal planting lies outside the walkable map.
    const shore=trees.length;
    for (const {at,length} of layout.segments) {
      for(let i=2;i<length;i+=3.25) {
        for(let j=0;j<3;j++) {
          const seed=(shore+trees.length)*7.312+i;
          const [x,z]=at(i+Math.cos(seed)*1.4,11+6*j+2*Math.sin(seed));
          if (Math.hypot(x-layout.center.x,z-layout.center.z)<37 || z>1025) continue;
          trees.push({x,z,base:0,length:3.1+1.2*Math.sin(seed*1.57)});
        }
      }
    }
    for (let i=0;i<95;i++) {
      const x=-183-(i*12.327)%126,z=1003+(i*43.713)%48;
      if (z>1040+(x+185)*(-.405) || Math.abs(x+191)<6) continue;
      trees.push({x,z,base:0,length:2.9+1.23*Math.sin(i*5.11)});
    }
    const extra=window.PixelAvenue.planting(T,world,trees).concat(window.PixelGrounds.planting(T,world));
    const courts=window.PixelAvenue.precincts(T,world,geo,trees,extra);
    // Shear the upper rings after the collision grid has indexed the roots.
    for(const {tree,pos,start} of boleFaces) if(tree.leanX!==undefined) {
      for(let j=start;j<start+20;j++) {
        const h=pos.getY(j)-tree.base;
        pos.setX(j,pos.getX(j)+tree.leanX*h);
        pos.setZ(j,pos.getZ(j)+tree.leanZ*h);
      }
      pos.needsUpdate=true;
    }
    trees.push(...courts.plants);
    const illuminate=window.PixelAvenue.paths(T,world,scene,lamps,courts.forecourtBeds);
    lamps.push(...window.PixelFrontages.lights(T,world));
    const stems=new T.InstancedMesh(new T.CylinderGeometry(.084,.18,1,7,1,true),
      new T.MeshLambertMaterial({color:0x50382a}),trees.length-shore);
    const stem=new T.Matrix4();
    stems.count=0;
    for (let i=shore;i<trees.length;i++) {
      const {x,z,length,kind}=trees[i];
      if (kind==='hedge' || kind==='flowers') continue;
      const dx=(trees[i].leanX||0)*length,dz=(trees[i].leanZ||0)*length;
      const diameterScale=(trees[i].radius||.18)/.18;
      stem.makeScale(diameterScale,length,diameterScale).setPosition(x+dx*.5,length*.5,z+dz*.5);
      stem.elements[4]=dx;stem.elements[6]=dz;
      stems.setMatrixAt(stems.count++,stem);
    }
    stems.material.name='树干';
    stems.castShadow=stems.receiveShadow=true;
    scene.add(stems);
    const hash=(x,y)=>{
      const k=Math.imul(x,374761393)+Math.imul(y,668265263);
      return (Math.imul(k^(k>>>13),1274126177)>>>0)/4294967296;
    };
    const noise=(x,y)=>{
      const i=Math.floor(x),j=Math.floor(y),u=x-i,v=y-j;
      return ((1-u)*hash(i,j)+u*hash(i+1,j))*(1-v)+((1-u)*hash(i,j+1)+u*hash(i+1,j+1))*v;
    };
    const canopy = mask(T, (x, y, r) => {
      const angle = Math.atan2(y, x);
      const edge = 0.86 + 0.055 * Math.sin(5 * angle) + 0.043 * Math.sin(9 * angle + 1);
      const clump=.53*noise(8*x,8*y)+.32*noise(21*x,21*y)+.15*noise(47*x,47*y);
      const broken=clamp((clump-.285)*3.8);
      return clamp((edge-r+.24*(clump-.5))/.27)*(.15+.85*broken);
    });
    const pool = mask(T, (_x, _y, r) => clamp(1 - r * r) ** 3);
    const glow = mask(T, (_x, _y, r) => 0.48 * Math.exp(-6 * r) + Math.exp(-250 * r * r) + 0.75 * Math.exp(-900 * r * r));
    const plane = new T.PlaneGeometry(2, 2);
    const projected = (color, map, count, blending) => {
      const mat = new T.MeshBasicMaterial({
        map, color, blending, depthWrite: false, transparent: true, toneMapped: false,
      });
      const mesh = new T.InstancedMesh(plane, mat, Math.max(1, count));
      mesh.count = 0;
      mesh.visible = false;
      mesh.frustumCulled = false;
      scene.add(mesh);
      return mesh;
    };
    const nearby=window.PixelLandscape.treeTiles(trees);
    const soil=mask(T,(_x,_y,r)=>Math.max(0,1-r)**2);
    const contacts=projected(0x10171a,soil,nearby.capacity(76),T.NormalBlending);
    contacts.name='树下环境阴影';
    contacts.material.opacity=.76;
    contacts.instanceMatrix.setUsage(T.DynamicDrawUsage);
    const shadows = projected(0x101a29, canopy, nearby.capacity(145)+nearby.capacity(45), T.NormalBlending);
    shadows.instanceMatrix.setUsage(T.DynamicDrawUsage);
    const wind={value:0},sway={value:0};
    shadows.material.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,{wind,sway});
      // The long, narrow stamps under the trunk stay still. Offset only
      // canopy samples, keeping the centre of each projected crown fixed.
      shader.vertexShader='uniform float wind,sway;\n'+shader.vertexShader.replace(
        '#include <uv_vertex>',`#include <uv_vertex>
        float width=length(instanceMatrix[0].xyz);
        float phase=wind+dot(instanceMatrix[3].xz,vec2(.34,.21));
        vMapUv+=sway*smoothstep(.3,.98,width)*vec2(sin(phase+uv.y*3.),.46*cos(phase+uv.x*4.));`);
    };
    const pools = projected(0xffd59c, pool, lamps.length, T.AdditiveBlending);
    const halos = new T.Points(new T.BufferGeometry().setFromPoints(lamps), new T.PointsMaterial({
      color: 0xffecd2, map: glow, size: 7.3, transparent: true,
      depthWrite: false, blending: T.AdditiveBlending, toneMapped: false, fog: false,
    }));
    halos.visible = false;
    scene.add(halos);
    const m = new T.Matrix4();
    for (const lamp of lamps) {
      m.makeRotationX(-Math.PI / 2).scale(v.set(9.6, 9.6, 1));
      m.setPosition(lamp.x, geo.height(lamp.x, lamp.z) + 0.08, lamp.z);
      pools.setMatrixAt(pools.count++, m);
    }
    pools.instanceMatrix.needsUpdate = true;

    // Keep the number of real lights independent of campus size. Distant
    // lamps use only the shared batched pools. Cross-fade as the eye moves.
    const sources=lamps.map(p=>({p,color:0xffd49e,intensity:p.y>6?95:42,range:17}));
    // The low hood lights illuminate the immediate hedge and wall.
    // Share the existing two-light budget with the taller street lamps.
    for(const [x,n,r] of window.PixelFrontages.junctionPosts) if(r===.072)
      sources.push({p:window.PixelAvenue.point(T,world,x,2.5,n-.306),
        color:0xffddab,intensity:8.4,range:5.9});
    const hall=world.shops.find(t=>t.shop.id===932310170)?.shop;
    if(hall) sources.push({p:window.PixelAvenue.point(T,world,hall.east,2.38,hall.north+1.52),
      color:0x75caff,intensity:17,range:7});
    sources.push({p:window.PixelAvenue.point(T,world,-105.86,1.91,383.95),
      color:0xb3dcff,intensity:6,range:7});
    // Cool light from the corridor fades towards the street and the courtyard.
    sources.push({p:window.PixelAvenue.point(T,world,-131.83,4.67,331.54),
      color:0xffbc72,intensity:27,range:12});
    for(const n of [321.2,306.5]) sources.push({
      p:window.PixelAvenue.point(T,world,-129.42+(n-326.76)*.05,1.91,n),
      color:0x7bd8ff,intensity:10,range:10});
    // Reuse the nearest-light budget as the player crosses the dining
    // apron and the residences. Keep warm signage below the cool canopy.
    sources.push({p:window.PixelAvenue.point(T,world,-246.07,3.65,375.95),
      color:0xffd1a2,intensity:22,range:10});
    const lights=[new T.PointLight(),new T.PointLight()];
    for(const light of lights) {
      light.intensity=0;
      scene.add(light);
    }
    function nearbyLights(eye,night) {
      let first,second,third=32*32;
      if(night>0) for(const site of sources) {
        const d=site.d=site.p.distanceToSquared(eye);
        if(d>=third) continue;
        if(!first || d<first.d) {
          if(second) third=second.d;
          second=first; first=site;
        } else if(!second || d<second.d) {
          if(second) third=second.d;
          second=site;
        } else third=d;
      }
      for(let i=0;i<2;i++) {
        const light=lights[i],site=i?second:first;
        if(!site) { light.intensity=0; continue; }
        light.position.copy(site.p);
        light.distance=site.range;
        light.color.set(site.color);
        light.intensity=site.intensity*night*clamp((third-site.d)/115);
      }
    }

    // Fit each shadow to the local terrain tangent, using the trunk's height
    // as the sampling level so trees underneath the walkway stay underneath.
    function stamp(x, z, base, ux, uz, width, length,layer=shadows) {
      const y = geo.height(x, z, base);
      const sx = (geo.height(x + 1, z, y) - geo.height(x - 1, z, y)) / 2;
      const sz = (geo.height(x, z + 1, y) - geo.height(x, z - 1, y)) / 2;
      m.set(
        -uz * width, ux * length, 0, x,
        (ux * sz - uz * sx) * width, (ux * sx + uz * sz) * length, 1, y + 0.075,
        ux * width, uz * length, 0, z,
        0, 0, 0, 1,
      );
      layer.setMatrixAt(layer.count++, m);
    }

    const previous = new T.Vector3(Infinity, 0, Infinity);
    const contactCenter=previous.clone();
    let lastSun = -Infinity, lastQuality, lastSeason;
    function update(anchor, minutes, weather, quality,dt=0,season,eye=anchor) {
      wind.value+=dt*(weather==='wind'?3.1:1.5);
      sway.value=weather==='wind'?.045:weather==='rain'?.021:.008;
      const {east,south,up:altitude}=window.PixelLandscape.sunlight(minutes,season);
      const cloud = weather === 'rain' || weather === 'snow' || weather === 'fog';
      const night = clamp((0.24 - altitude) / 0.21);
      illuminate(night);
      nearbyLights(eye,night);
      pools.visible = halos.visible = lamps.length > 0 && night > 0;
      pools.material.opacity = 0.24 * night;
      halos.material.opacity = (cloud ? 1 : 0.88) * night;
      const direct = clamp((altitude + 0.04) / 0.19) * (cloud ? 0.42 : 1);
      shadows.visible = direct > 0 && trees.length > 0;
      shadows.material.opacity = direct * (quality === 'low' ? 0.47 : 0.25);
      if (anchor.distanceToSquared(contactCenter)>64) {
        contactCenter.copy(anchor);
        contacts.count=0;
        for(const tree of nearby.near(anchor,76)){
          const d2=(tree.x-anchor.x)**2+(tree.z-anchor.z)**2;
          if(d2>=76*76) continue;
          const shrub=tree.kind==='hedge'||tree.kind==='flowers';
          const radius=(shrub?tree.length*2.47:Math.min(1.36,.53+tree.length*.142))*clamp((1-d2/5776)*3);
          stamp(tree.x,tree.z,tree.base,0,1,radius,radius,contacts);
        }
        contacts.visible=contacts.count>0;
        contacts.instanceMatrix.clearUpdateRanges();
        if(contacts.visible) contacts.instanceMatrix.addUpdateRange(0,contacts.count*16);
        contacts.instanceMatrix.needsUpdate=true;
      }
      if (!shadows.visible) return;
      if (previous.distanceToSquared(anchor) < 144 && Math.abs(minutes - lastSun) < 3 && quality === lastQuality && season===lastSeason) return;
      previous.copy(anchor);
      lastSun = minutes;
      lastQuality = quality;
      lastSeason=season;
      const reach = quality === 'low' ? 74 : 145;
      const horizontal=Math.hypot(east,south);
      const ux = -east / horizontal, uz = -south / horizontal;
      const slope = Math.min(2.25, horizontal / Math.max(0.075, altitude));
      shadows.count = 0;
      for (const tree of nearby.near(anchor,reach)) {
        const distanceSq = (tree.x - anchor.x) ** 2 + (tree.z - anchor.z) ** 2;
        if (distanceSq > reach * reach) continue;
        // On low quality the shadow map is off. Project just the oblique
        // trunk of leafless trees, within the existing two-stamp budget.
        if (tree.winterBare && season==='winter') {
          if(quality==='low') {
            const dx=(ux*slope+(tree.leanX||0))*tree.length,dz=(uz*slope+(tree.leanZ||0))*tree.length;
            const l=Math.hypot(dx,dz);
            if(l>.12) stamp(tree.x+dx*.5,tree.z+dz*.5,tree.base,dx/l,dz/l,.18,l*.71);
          }
          continue;
        }
        const width = Math.min(4.6, tree.length * 0.72) * clamp((1 - distanceSq / (reach * reach)) * 2);
        const offset = tree.length * 1.27 * slope;
        stamp(tree.x + ux * offset, tree.z + uz * offset, tree.base, ux, uz, width, width * Math.hypot(1, slope));
        if (distanceSq < 45 * 45) {
          stamp(tree.x + ux * offset / 2, tree.z + uz * offset / 2, tree.base, ux, uz, 0.23, offset * 0.73);
        }
      }
      shadows.instanceMatrix.clearUpdateRanges();
      if(shadows.count) shadows.instanceMatrix.addUpdateRange(0,shadows.count*16);
      shadows.instanceMatrix.needsUpdate = true;
    }

    function dispose() {
      scene.remove(shadows, pools, halos, contacts,...lights);
      contacts.dispose();
      shadows.dispose();
      pools.dispose();
      for (const item of [soil, contacts.material, canopy, pool, glow, plane, halos.geometry, shadows.material, pools.material, halos.material]) {
        item.dispose();
      }
    }
    return { update, dispose, trees, stems, courts };
  }

  window.PixelShade3D = { create };
})();
