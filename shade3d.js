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
          const base = v.y;
          v.fromBufferAttribute(pos, start + 2).applyMatrix4(mesh.matrixWorld);
          const length = v.y - base;
          if (length > 0) trees.push({ x, z, base, length });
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
    trees.push(...window.PixelAvenue.planting(T,world,trees),...window.PixelGrounds.planting(T,world));
    const courts=window.PixelAvenue.precincts(T,world,geo,trees);
    trees.push(...courts.plants);
    const illuminate=window.PixelAvenue.paths(T,world,scene,lamps);
    const stems=new T.InstancedMesh(new T.CylinderGeometry(.08,.18,1,5),
      new T.MeshLambertMaterial({color:0x50382a}),trees.length-shore);
    const stem=new T.Matrix4();
    stems.count=0;
    for (let i=shore;i<trees.length;i++) {
      const {x,z,length,kind}=trees[i];
      if (kind==='hedge' || kind==='flowers') continue;
      stems.setMatrixAt(stems.count++,stem.makeScale(1,length,1).setPosition(x,length*.5,z));
    }
    stems.material.name='树干';
    scene.add(stems);
    const canopy = mask(T, (x, y, r) => {
      const angle = Math.atan2(y, x);
      const edge = 0.86 + 0.055 * Math.sin(5 * angle) + 0.043 * Math.sin(9 * angle + 1);
      const dapple = Math.sin(21*x+7*y)*Math.sin(16*y-11*x)+Math.cos(37*x-12*y)
        +.8*Math.sin(73*x+62*y)*Math.cos(56*y-89*x);
      return clamp((edge - r + 0.03 * dapple) / 0.32) * (0.79 + 0.22 * dapple);
    });
    const pool = mask(T, (_x, _y, r) => clamp(1 - r * r) ** 3);
    const glow = mask(T, (_x, _y, r) => Math.exp(-7 * r) + Math.exp(-150 * r * r) + 0.75 * Math.exp(-900 * r * r));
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
    const soil=mask(T,(_x,_y,r)=>Math.max(0,1-r)**2);
    const contacts=projected(0x10171a,soil,Math.max(1,trees.length),T.NormalBlending);
    contacts.name='树下环境阴影';
    contacts.material.opacity=.76;
    contacts.instanceMatrix.setUsage(T.DynamicDrawUsage);
    const shadows = projected(0x101a29, canopy, trees.length * 2, T.NormalBlending);
    shadows.instanceMatrix.setUsage(T.DynamicDrawUsage);
    const pools = projected(0xffc676, pool, lamps.length, T.AdditiveBlending);
    const halos = new T.Points(new T.BufferGeometry().setFromPoints(lamps), new T.PointsMaterial({
      color: 0xffdc9a, map: glow, size: 5.4, transparent: true,
      depthWrite: false, blending: T.AdditiveBlending, toneMapped: false, fog: false,
    }));
    halos.visible = false;
    scene.add(halos);
    const m = new T.Matrix4();
    for (const lamp of lamps) {
      m.makeRotationX(-Math.PI / 2).scale(v.set(5.9, 5.9, 1));
      m.setPosition(lamp.x, geo.height(lamp.x, lamp.z) + 0.08, lamp.z);
      pools.setMatrixAt(pools.count++, m);
    }
    pools.instanceMatrix.needsUpdate = true;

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
    let lastSun = -Infinity, lastQuality;
    function update(anchor, minutes, weather, quality) {
      const angle = (minutes / 60 - 6) * Math.PI / 12;
      const altitude = Math.sin(angle);
      const cloud = weather === 'rain' || weather === 'snow' || weather === 'fog';
      const night = clamp((0.24 - altitude) / 0.21);
      illuminate(night);
      pools.visible = halos.visible = lamps.length > 0 && night > 0;
      pools.material.opacity = 0.43 * night;
      halos.material.opacity = (cloud ? 1 : 0.88) * night;
      const direct = clamp((altitude + 0.04) / 0.19) * (cloud ? 0.42 : 1);
      shadows.visible = direct > 0 && trees.length > 0;
      shadows.material.opacity = direct * (quality === 'low' ? 0.47 : 0.25);
      if (anchor.distanceToSquared(contactCenter)>64) {
        contactCenter.copy(anchor);
        contacts.count=0;
        for(const tree of trees){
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
      if (previous.distanceToSquared(anchor) < 144 && Math.abs(minutes - lastSun) < 3 && quality === lastQuality) return;
      previous.copy(anchor);
      lastSun = minutes;
      lastQuality = quality;
      const reach = quality === 'low' ? 74 : 145;
      const sunX = Math.cos(angle), horizontal = Math.hypot(sunX, 0.47);
      const ux = -sunX / horizontal, uz = -0.47 / horizontal;
      const slope = Math.min(2.25, horizontal / Math.max(0.075, altitude));
      shadows.count = 0;
      for (const tree of trees) {
        const distanceSq = (tree.x - anchor.x) ** 2 + (tree.z - anchor.z) ** 2;
        if (distanceSq > reach * reach) continue;
        const width = Math.min(4.6, tree.length * 0.72) * clamp((1 - distanceSq / (reach * reach)) * 2);
        const offset = tree.length * 1.27 * slope;
        stamp(tree.x + ux * offset, tree.z + uz * offset, tree.base, ux, uz, width, width * Math.hypot(1, slope));
        if (distanceSq < 45 * 45) {
          stamp(tree.x + ux * offset / 2, tree.z + uz * offset / 2, tree.base, ux, uz, 0.23, offset * 0.73);
        }
      }
      shadows.instanceMatrix.needsUpdate = true;
    }

    function dispose() {
      scene.remove(shadows, pools, halos, contacts);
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
