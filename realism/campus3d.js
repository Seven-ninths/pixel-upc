(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const clamp = (x, low, high) => Math.max(low, Math.min(high, x));
  const damp = (from, to, k, dt) => from + (to - from) * (1 - Math.exp(-k * dt));
  const turn = (from, to, k, dt) => damp(from, from + Math.atan2(Math.sin(to - from), Math.cos(to - from)), k, dt);
  const assets = new Map();
  function script(path) {
    if (!assets.has(path)) assets.set(path, new Promise((resolve, reject) => {
      const item = document.createElement('script');
      item.src = path;
      item.dataset.optional = '3d';
      item.onload = () => { item.remove(); resolve(); };
      item.onerror = () => {
        item.remove();
        assets.delete(path);
        reject(Error('缺少 ' + path + '，请完整解压项目'));
      };
      document.head.append(item);
    }));
    return assets.get(path);
  }

  function decodeModel(encoded) {
    if (Uint8Array.fromBase64) return Uint8Array.fromBase64(encoded).buffer;
    // Bound the temporary binary string on older offline browsers.
    const padding = encoded.endsWith('==') ? 2 : encoded.endsWith('=') ? 1 : 0;
    const bytes = new Uint8Array(encoded.length / 4 * 3 - padding);
    const chunk = 65536;
    for (let i = 0, offset = 0; i < encoded.length; i += chunk) {
      const raw = atob(encoded.slice(i, i + chunk));
      for (let j = 0; j < raw.length; j++) bytes[offset++] = raw.charCodeAt(j);
    }
    return bytes.buffer;
  }

  async function modelBuffer(progress) {
    const binary = document.querySelector('meta[name="campus-glb"]');
    if (binary?.content) {
      const response = await fetch(binary.content);
      if (!response.ok) throw Error('无法加载校园模型 (' + response.status + ')');
      // Fetch yields decoded bytes even when the CDN reports a compressed Content-Length.
      const size = Number(binary.dataset.bytes);
      if (!response.body?.getReader || !Number.isSafeInteger(size) || size <= 0)
        return response.arrayBuffer();
      const reader = response.body.getReader();
      const buffer = new Uint8Array(size);
      const total = (size / 1e6).toFixed(1);
      let offset = 0, last = -1;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (offset + value.length > size) {
          await reader.cancel();
          throw Error('校园模型版本已更改，请刷新页面');
        }
        buffer.set(value, offset);
        offset += value.length;
        const percent = Math.floor(100 * offset / size);
        if (percent !== last && offset < size) {
          last = percent;
          progress(25 + 29 * offset / size,
            `正在读取校园模型 · ${(offset / 1e6).toFixed(1)} / ${total} MB`);
        }
      }
      if (offset !== size) throw Error('校园模型未下载完整');
      progress(54, '模型已读取，正在准备场景资源…');
      return buffer.buffer;
    }
    const file = 'assets3d/campus-data.js';
    const embedded = $('embedded-campus');
    if (!window.PixelCampusGLB && !embedded) await script(file);
    try {
      return decodeModel(embedded?.textContent || window.PixelCampusGLB);
    } finally {
      delete window.PixelCampusGLB;
      assets.delete(file);
    }
  }

  async function loadScene(progress) {
    const modules = [
      ['architecture3d.js?v=c4f33c0', window.PixelArchitecture], ['avenue3d.js?v=c4f33c0', window.PixelAvenue],
      ['assets3d/district.js', window.PixelDistrict], ['grounds3d.js?v=c4f33c0', window.PixelGrounds],
      ['elevations3d.js', window.PixelElevations], ['terraces3d.js', window.PixelTerraces],
      ['landscape3d.js?v=c4f33c0', window.PixelLandscape], ['assets3d/landscape-data.js', window.CampusTextures],
      ['assets3d/engine.js', window.PixelEngine], ['portrait3d.js?v=c4f33c0', window.PixelPortrait], ['actors3d.js?v=c4f33c0', window.PixelActors3D],
      ['world3d.js?v=c4f33c0', window.PixelWorld3D], ['paving3d.js?v=c4f33c0', window.PixelPaving3D],
    ];
    progress(25, '正在读取唐岛湾校区模型…');
    const [buffer] = await Promise.all([
      modelBuffer(progress),
      ...modules.filter(([,loaded]) => !loaded).map(([path]) => script(path)),
    ]);
    progress(55, '正在铺设道路与建筑立面…');
    const loader = new window.PixelEngine.GLTFLoader();
    const [gltf,textures] = await Promise.all([
      new Promise((resolve, reject) => loader.parse(buffer, '', resolve, reject)),
      window.PixelLandscape.load(window.PixelEngine.THREE),
    ]);
    return {root:gltf.scene,textures};
  }

  // Prepare fixed scenery once. Keep individual landmark nodes intact.
  function environment(T, scene, root, geo, world, renderer, textures, shade, layout) {
    const fog = scene.fog = new T.Fog(0xcddfdf, 80, 470);
    const light = new T.HemisphereLight(0xe9f6ff, 0xf5daba, 1.9);
    const sun = new T.DirectionalLight(0xfff6dd, 2);
    textures.crownsXZ=window.PixelLandscape.canopyMap(T,shade?.trees||[],root);
    textures.obstruction=window.PixelLandscape.skyObstruction(T,textures.crownsXZ);
    const skyColors = {
      crownsXZ:{value:textures.crownsXZ},obstruction:{value:textures.obstruction},aggregate:{value:textures.stone},
      clearSky: {value:textures.day}, eveningSky:{value:textures.sunset}, cloudCover:{value:0}, wet:{value:0},
      horizon: { value: fog.color }, rainTime: { value: -1 }, winterSky:{value:0},
      sunDir: { value: new T.Vector3() }, dusk: { value: 0 }, day: { value: 1 }
    };
    const sky = new T.Mesh(new T.SphereGeometry(850, 32, 18), new T.ShaderMaterial({
      uniforms: skyColors, depthWrite: false, side: T.BackSide, fog: false,
      vertexShader: 'varying vec3 dir; void main(){dir=position; gl_Position=(projectionMatrix*modelViewMatrix*vec4(position,1.)).xyww;}',
      fragmentShader: window.PixelLandscape.skyShader,
    }));
    // Opaque geometry writes depth first, so hidden sky pixels skip the cloud shader.
    sky.renderOrder = 100;
    sun.shadow.mapSize.set(1536, 1536);
    Object.assign(sun.shadow.camera, { left:-36, right:36, top:36, bottom:-36, near:1, far:190 });
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.bias = -0.00028;
    sun.shadow.normalBias = 0.055;
    scene.add(sky, light, sun, sun.target);
    const foliage = new Map(), lamps = new Set(), windows = new Set();
    const blocks = root.children.map(node => ({
      node, box: new T.Box3().setFromObject(node),
      tree: /^校园树木/.test(node.userData.name || node.name),
      near: true,
    }));
    const frustum = new T.Frustum(), clip = new T.Matrix4();
    const wind = { value: 0 }, strength = { value: 0 };
    if(shade?.stems) window.PixelLandscape.bark(shade.stems.material,textures);
    const trees = shade?.trees?.length
      ? window.PixelLandscape.grove(T,scene,shade.trees,textures,skyColors,wind,strength,shade.stems) : null;
    const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    if (window.PixelAvenue.towerBase(root)) window.PixelAvenue.build(T,scene,world,skyColors,textures);
    const {updateTrim,shotLimit,entranceGlass}=window.PixelArchitecture.prepare(T,scene,root,geo,skyColors);
    textures.windowSpill=skyColors.windowSpill.value;
    const plaza=window.PixelArchitecture.plaza(T,scene,geo,world,wind,strength);
    const materials = new Map();
    root.traverse(node => {
      // The GLB transforms are fixed and already resolved by the terrain index.
      node.matrixAutoUpdate = node.matrixWorldAutoUpdate = false;
      if (!node.isMesh) return;
      const original = node.material;
      if (trees && /枝叶|阔叶/.test(original.name)) {
        node.visible = false;
        return;
      }
      if (!materials.has(original)) {
        const mat = new T.MeshLambertMaterial({
          name: original.name, color: original.color, map: original.map, side: original.side,
          transparent: original.transparent, opacity: original.opacity, alphaTest: original.alphaTest,
          vertexColors: original.vertexColors, depthWrite: !original.transparent,
        });
        if (mat.map) mat.map.anisotropy = anisotropy;
        if (/枝叶|阔叶|grassroof/.test(mat.name)) {
          foliage.set(mat, mat.color.clone());
          if (/枝叶|阔叶/.test(mat.name)) {
            mat.onBeforeCompile = shader => {
              shader.uniforms.windTime = wind;
              shader.uniforms.breeze = strength;
              shader.vertexShader = 'uniform float windTime, breeze;\n' + shader.vertexShader.replace(
                '#include <begin_vertex>',
                '#include <begin_vertex>\ntransformed.x += breeze * sin(windTime + position.x * .16 + position.z * .21 + position.y * .32);');
            };
          }
        }
        if (/灯罩|灯光|灯头|灯面|发光|灯带/.test(mat.name)) lamps.add(mat);
        if (/玻璃|glass/.test(mat.name)) windows.add(mat);
        if (!window.PixelArchitecture.apply(mat,skyColors,textures))
          window.PixelLandscape.facade(mat,skyColors,textures);
        materials.set(original, mat);
      }
      node.material = materials.get(original);
      node.castShadow = !node.material.transparent && !/校内道路|土层/.test(original.name);
      node.receiveShadow = true;
      node.geometry.computeBoundingSphere();
    });
    const terraces=window.PixelTerraces.build(T,scene,root,skyColors,textures);
    window.PixelElevations.dress(T,scene,root,world,skyColors);
    const frontages=window.PixelFrontages.build(T,scene,world,root,textures,skyColors,entranceGlass);
    const grounds=window.PixelGrounds.build(T,scene,root,world,skyColors);
    // Some exported GLBs place every part at the world origin. Distance to
    // each block's bounds works even when its pivot is outside the block.
    const floor = new T.Mesh(new T.PlaneGeometry(5600, 5600), new T.MeshLambertMaterial({ color: 0x95ab78 }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.15;
    floor.receiveShadow = true;
    scene.add(floor);
    // The GLB stops at the campus edge. Preserve the coastal polygons already
    // used by the overview map, including the little pools on campus.
    const bay = window.PixelLandscape.waterfront(T,scene,layout,skyColors,textures);
    const waters = bay.water;
    for (const area of world.areas) {
      if (area.kind!=='water' || area.points.length<3) continue;
      const points = area===layout.sea ? layout.outline.map(([x,z])=>new T.Vector2(x,-z)) : area.points.map(([x,y])=>{
        const p = geo.to3D({x,y});
        return new T.Vector2(p.x,-p.z);
      });
      const lake = new T.Mesh(new T.ShapeGeometry(new T.Shape(points)),waters);
      lake.rotation.x = -Math.PI/2;
      lake.position.y = .012;
      scene.add(lake);
    }

    const roadside = [], paint = [];
    function stripe(vertices, a, b, width, level) {
      const length = Math.hypot(b.x-a.x, b.z-a.z);
      if (!length) return;
      const x = (b.z-a.z)*width/length, z = (a.x-b.x)*width/length;
      const p = [a.x+x,level,a.z+z], q = [a.x-x,level,a.z-z];
      const r = [b.x+x,level,b.z+z], s = [b.x-x,level,b.z-z];
      vertices.push(...p,...r,...q,...r,...s,...q);
    }
    const motorRoads = new Set(['长江西路','江山南路','漓江西路','太行山路']);
    for (const road of world.roads) {
      if (!motorRoads.has(road.name) || road.tunnel || road.layer < 0) continue;
      const points = road.points.map(([x,y]) => geo.to3D({x,y}));
      for (let i = 1; i < points.length; i++) {
        const a = points[i-1], b = points[i], len = a.distanceTo(b);
        stripe(roadside,a,b,5.6,0.018);
        for (let d=0; d<len; d+=9) stripe(paint,a.clone().lerp(b,d/len),a.clone().lerp(b,Math.min(1,(d+4)/len)),0.065,0.038);
      }
    }
    for (const [vertices,color] of [[roadside,0x606c72],[paint,0xeee5ba]]) {
      if (!vertices.length) continue;
      const surface = new T.BufferGeometry();
      surface.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
      surface.computeVertexNormals();
      scene.add(new T.Mesh(surface, new T.MeshLambertMaterial({color,side:T.DoubleSide})));
    }
    const drops = new Float32Array(1920*3);
    for (let i=0; i<drops.length; i+=3) {
      drops[i] = Math.random()*40-20;
      drops[i+1] = Math.random()*20-4;
      drops[i+2] = Math.random()*40-20;
    }
    // Project each drop's trajectory, so its streak tilts with the
    // camera. A soft disc uses the same buffer when the weather is snowy.
    const rainGeometry = new T.BufferGeometry();
    rainGeometry.setAttribute('position',new T.BufferAttribute(drops,3).setUsage(T.DynamicDrawUsage));
    const precipitation=new T.ShaderMaterial({
      transparent:true,depthWrite:false,
      uniforms:{snow:{value:0},day:skyColors.day,heightPx:{value:720}},
      vertexShader:`
        uniform float snow,heightPx;
        varying vec2 falling;
        varying float fade,width;
        void main(){
          vec4 p=modelViewMatrix*vec4(position,1.);
          gl_Position=projectionMatrix*p;
          vec3 v=mat3(modelViewMatrix)*vec3(1.6,-16.,0.);
          float distanceZ=max(.35,-p.z);
          vec2 motion=v.xy+v.z*p.xy/distanceZ;
          float velocity=max(.01,length(motion));
          falling=motion/velocity;
          float pixels=.5*heightPx*projectionMatrix[1][1]/distanceZ;
          float diameter=mix(clamp(.012*velocity*pixels,4.,36.),clamp(.056*pixels,1.6,12.),snow);
          gl_PointSize=diameter;
          width=clamp(1.22/diameter,.036,.24);
          fade=smoothstep(.6,2.1,distanceZ)*(1.-smoothstep(10.,22.,distanceZ));
        }`,
      fragmentShader:`
        uniform float day,snow;
        varying vec2 falling;
        varying float fade,width;
        void main(){
          vec2 q=(gl_PointCoord-.5)*vec2(1.,-1.);
          float along=dot(q,falling);
          float across=dot(q,vec2(falling.y,-falling.x));
          float streak=(1.-smoothstep(0.,width,abs(across)))*
            (1.-smoothstep(.13,.49,abs(along)))*(.84+.72*along);
          float flake=1.-smoothstep(.09,.5,length(q));
          float alpha=fade*mix(.42*streak,.78*flake,snow);
          gl_FragColor=vec4(mix(vec3(.22,.27,.36),vec3(.81,.90,.98),day),alpha);
          #include <colorspace_fragment>
        }`
    });
    const particles=new T.Points(rainGeometry,precipitation);
    particles.frustumCulled=false;
    particles.visible=false;
    scene.add(particles);
    const summer = new T.Color(0xffffff), spring = new T.Color(1.14,1.16,.76);
    const autumn = new T.Color(2.2,.78,.34), snow = new T.Color(0xd3e3e8);
    const evening = new T.Color(0xffa962), pale = new T.Color(0xc6d8e5);
    const night = new T.Color(0x303441);
    const gray = new T.Color(0x97aabb);
    const huicui=window.PixelAvenue.point(T,world,-229,0,343);
    const lightX=new T.Vector3(),lightY=new T.Vector3(),target=new T.Vector3(),up=new T.Vector3(0,1,0);
    let lastSeason, lastLight, lastSetting, shadowRadius;
    function update(camera, anchor, dt, { season, minutes, weather }, quality, aerial, sight=0) {
      sky.position.copy(camera.position);
      wind.value += dt * (weather==='wind' ? 3.1 : 1.5);
      strength.value = weather==='wind' ? .44 : weather==='rain' ? .15 : .035;
      updateTrim(camera,quality);
      const high = quality === 'high', low = quality === 'low';
      const altitudeGain=aerial ? clamp((camera.position.y-45)*2.5,0,760) : 0;
      const baseReach = low ? Math.max(370+altitudeGain*.7,Math.min(camera.position.y*1.86,1680))
        : (high ? 1020 : 920)+altitudeGain;
      // Reserve enough visibility for the tower at the far end of the
      // entrance axis, including when the camera is near street level.
      const reach=Math.max(baseReach,sight);
      fog.far = weather === 'fog' ? 105 : reach;
      fog.near = weather === 'fog' ? 8 : Math.min(reach*.74,reach*.071+altitudeGain*.92);
      if(season==='winter' && weather==='clear' && !aerial && !sight) {
        const haze=clamp((184-camera.position.distanceTo(huicui))/92,0,1);
        fog.near+=haze*(6-fog.near);
        fog.far-=haze*Math.max(0, fog.far-483);
      }
      // Street-level film views share the pedestrian shadow footprint.
      const wide=aerial && camera.position.y>13;
      const size=wide?170:high?34:43;
      if (size!==shadowRadius) {
        shadowRadius=size;
        Object.assign(sun.shadow.camera, {left:-size,right:size,top:size,bottom:-size,far:wide?680:240});
        sun.shadow.camera.updateProjectionMatrix();
        sun.shadow.normalBias=wide?.16:high?.029:.044;
        sun.shadow.bias=wide?-.00028:high?-.00012:-.00018;
        sun.shadow.radius=wide?1:1.23;
      }
      if (lastSetting !== quality) {
        renderer.shadowMap.enabled = sun.castShadow = !low;
        // Interpolate across texels so the shadows of fine twigs and
        // mullions don't break into a grid on oblique stone surfaces.
        const resolution=high?2048:1536;
        if(sun.shadow.mapSize.x!==resolution) {
          sun.shadow.map?.dispose();
          sun.shadow.map=null;
          sun.shadow.mapSize.set(resolution,resolution);
        }
        renderer.shadowMap.type = T.PCFSoftShadowMap;
        for (const mat of materials.values()) mat.needsUpdate = true;
        lastSetting = quality;
      }
      if (lastSeason !== season) {
        for (const [mat,base] of foliage) {
          mat.color.copy(base).multiply(season === 'spring' ? spring : season === 'autumn' ? autumn : summer);
          if (season === 'winter') mat.color.lerp(snow,.64);
        }
        lastSeason = season;
      }
      const key = [Math.floor(minutes), weather, quality, season].join('/');
      if (lastLight !== key) {
        lastLight = key;
        const winter=season==='winter';
        const {east,up:altitude,south}=window.PixelLandscape.sunlight(minutes,season);
        const day=clamp((altitude+(winter?.13:.20))*(winter?5:2.86),0,1);
        const dusk=winter ? clamp(1.05-Math.abs(altitude)*4.2,0,1) : clamp(1.4-Math.abs(altitude)*3.35,0,1);
        skyColors.winterSky.value=winter?1:0;
        const overcast = weather === 'rain' || weather === 'fog' || weather === 'snow';
        skyColors.wet.value=weather==='rain'?1:0;
        skyColors.day.value = day;
        frontages.setDaylight(day);
        skyColors.dusk.value = dusk;
        skyColors.sunDir.value.set(east,Math.max(.05,altitude),south).normalize();
        skyColors.cloudCover.value=overcast ? .85 : 0;
        fog.color.copy(night).lerp(overcast ? gray : pale,day).lerp(evening,dusk*day*.66);
        light.intensity = .62+day*(.91-.46*dusk+.29*Number(overcast));
        light.color.set(0x849eda).lerp(new T.Color(0xcbdffa),day).lerp(new T.Color(0xe7ad9a),dusk*.66);
        sun.intensity = (.22+day*(2.85+.98*dusk))*(overcast ? .31 : 1);
        sun.color.set(0xffefd1).lerp(evening,dusk);
        if(winter && !overcast && day>0) {
          const lowSun=clamp((.49-altitude)*2.45,0,1);
          // Warm direct light and cool scattered skylight separate the two sides of a facade.
          light.color.set(0xb9d1ff).lerp(new T.Color(0x849eda),1-day);
          light.intensity=.62+day*(.63-.15*lowSun);
          sun.color.set(0xfff2df).lerp(new T.Color(0xffc28a),lowSun);
          sun.intensity=.22+day*(4.93+.36*lowSun);
          fog.color.lerp(new T.Color(0xd4e4ed),day*.62);
        }
        // Bounce in a shaded courtyard is cooler and weaker than the
        // direct sun. Keep the lower hemisphere from lighting soffits
        // as brightly as the upper storey, even without the depth pass.
        light.groundColor.set(0x948b83).lerp(new T.Color(0xb4aaa0),day*.84);
        if (day < .05) sun.color.set(0x9bcaff);
        for (const mat of lamps) mat.emissive.set(0xffd480).multiplyScalar((1-day)*2.4);
        for (const mat of windows) mat.emissive.set(0xe19e52).multiplyScalar((1-day)*.023);
      }
      // Update the sun before testing offscreen branches for visible shadows.
      trees?.(aerial?anchor:camera.position,low ? 220 : aerial ? reach : high ? 600 : 430,season,quality,aerial,camera);
      bay.update(anchor,dt,weather);
      terraces(camera,quality);
      grounds(minutes,camera,quality);
      plaza.update(camera);
      const axis=skyColors.sunDir.value;
      target.copy(anchor);
      if(!wide) {
        camera.getWorldDirection(lightX);
        target.copy(camera.position).addScaledVector(lightX,Math.min(size*.34,12));
        // Quantize in light space to avoid a crawling shadow pattern on the paving.
        lightX.crossVectors(up,axis).normalize();
        lightY.crossVectors(axis,lightX);
        const step=2*size/sun.shadow.mapSize.x;
        for(const dir of [lightX,lightY]) {
          const d=target.dot(dir);
          target.addScaledVector(dir,Math.round(d/step)*step-d);
        }
      }
      sun.target.position.copy(target);
      sun.position.copy(target).addScaledVector(axis,wide ? 338 : 119);
      frustum.setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      const projection = camera.projectionMatrix.elements;
      const farCorner = fog.far * Math.hypot(1, 1 / projection[0], 1 / projection[5]) + 20;
      // Reject whole building groups before Three.js visits their individual meshes.
      // Keep offscreen casters for the high-quality shadow pass.
      for (const block of blocks) {
        const { node, box, tree } = block;
        const distance = box.distanceToPoint(anchor);
        const limit = tree ? reach : farCorner;
        block.near = distance < limit + (block.near ? 15 : 0);
        node.visible = block.near && ((!low && distance < (aerial ? 280 : 145)) || frustum.intersectsBox(box));
      }
      // Use elapsed seconds rather than the accelerated semester clock.
      const raining = weather === 'rain';
      skyColors.rainTime.value = raining && !aerial && !low ? Math.max(0,skyColors.rainTime.value)+dt : -1;
      const wetWeather = weather === 'snow' || raining;
      if(wetWeather) {
        const snowing=weather==='snow';
        precipitation.uniforms.snow.value=snowing?1:0;
        precipitation.uniforms.heightPx.value=renderer.domElement.height;
        // Keep the precipitation in world space when walking or jumping.
        const dx=particles.visible?particles.position.x-anchor.x:0;
        const dy=particles.visible?particles.position.y-anchor.y:0;
        const dz=particles.visible?particles.position.z-anchor.z:0;
        particles.position.copy(anchor);
        for(let i=0;i<drops.length;i+=3) {
          const flutter=wind.value+i*.57;
          drops[i] += dx + dt * (snowing ? .48+.69*Math.sin(flutter) : 1.6);
          drops[i+1] += dy - dt * (snowing ? 1.43+.25*Math.cos(flutter) : 16);
          drops[i+2] += dz + dt * (snowing ? .33*Math.cos(flutter) : 0);
          if (drops[i+1]<-4 || drops[i+1]>=16) {
            drops[i+1]-=20*Math.floor((drops[i+1]+4)/20);
            drops[i]=Math.random()*40-20;
          }
          if(Math.abs(drops[i])>20) drops[i]-=40*Math.round(drops[i]/40);
          if(Math.abs(drops[i+2])>20) drops[i+2]-=40*Math.round(drops[i+2]/40);
        }
        rainGeometry.attributes.position.needsUpdate=true;
      }
      particles.visible=wetWeather;
    }
    return { update, frustum, skyColors, light, sun, shotLimit, bayFocus:bay.focus, pole:plaza.anchor };
  }
  // A short ribbon on the current section avoids drawing a line through
  // walls or across the whole campus when only the next turn is visible.
  function routeDisplay(T, scene, geo) {
    const points = new Float32Array(120 * 6 * 3);
    const mesh = new T.BufferGeometry();
    const attr = new T.BufferAttribute(points, 3).setUsage(T.DynamicDrawUsage);
    mesh.setAttribute('position', attr);
    const stripe = new T.Mesh(mesh, new T.MeshBasicMaterial({
      color:0x00dab0, transparent:true, opacity:.92, side:T.DoubleSide,
      depthWrite:false, polygonOffset:true, polygonOffsetFactor:-2, polygonOffsetUnits:-1,
    }));
    stripe.frustumCulled = false;
    const arrows = new T.InstancedMesh(new T.ConeGeometry(.31,.77,3),new T.MeshBasicMaterial({color:0xfff4b0}),30);
    const marker = new T.Object3D();
    arrows.frustumCulled = false;
    scene.add(stripe, arrows);
    return (travel, player, time) => {
      stripe.visible = arrows.visible = Boolean(travel);
      if (!travel) return;
      let n = 0, length = 0, arrow = 1.5 + (time * 1.8) % 4.5;
      let previous = player;
      arrows.count = 0;
      for (let i = travel.next; i < travel.route.length && length < 90 && n < points.length; i++) {
        const end = geo.to3D(travel.route[i],previous.y);
        const distance = Math.hypot(end.x-previous.x,end.z-previous.z);
        if (distance < .001) continue;
        const dx = (end.x-previous.x)/distance, dz = (end.z-previous.z)/distance;
        const steps = Math.ceil(distance/1.8);
        let a = previous;
        for (let j=1; j<=steps && n<points.length && length<90; j++) {
          const b = previous.clone().lerp(end,j/steps);
          b.y = geo.height(b.x,b.z,a.y);
          for (const [p,side] of [[a,1],[a,-1],[b,1],[a,-1],[b,-1],[b,1]]) {
            points[n++] = p.x + dz*.155*side;
            points[n++] = p.y + .085;
            points[n++] = p.z - dx*.155*side;
          }
          if (arrow >= length && arrow < length + distance/steps) {
            marker.position.copy(a).lerp(b,(arrow-length)*steps/distance);
            marker.position.y += .16;
            marker.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),new T.Vector3(dx,0,dz));
            marker.updateMatrix();
            arrows.setMatrixAt(arrows.count++,marker.matrix);
            arrow += 4.5;
          }
          length += distance/steps;
          a = b;
        }
        previous = a;
      }
      arrows.instanceMatrix.needsUpdate = attr.needsUpdate = true;
      mesh.setDrawRange(0, n/3);
    };
  }

  // A half-resolution depth pass restores contact under ledges, wheels
  // and shrubs. Use the scene's existing depth, never render it twice.
  // Leave the normal canvas path (including MSAA) on constrained devices.
  function contactLight(T,renderer,sky) {
    const gl=renderer.getContext();
    if(!gl.getExtension('EXT_color_buffer_float')) return null;
    const samples=[gl.RGBA16F,gl.DEPTH_COMPONENT24].map(format=>
      gl.getInternalformatParameter(gl.RENDERBUFFER,format,gl.SAMPLES));
    if(!samples.every(counts=>counts?.includes(4))) return null;
    const depth=new T.DepthTexture(1,1,T.UnsignedIntType);
    const frame=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,samples:4,depthTexture:depth});
    const occlusion=new T.WebGLRenderTarget(1,1,{format:T.RGFormat,type:T.HalfFloatType,depthBuffer:false});
    const highlights=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:false});
    const spill=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:false});
    const quad=new T.PlaneGeometry(2,2);
    const ortho=new T.OrthographicCamera(-1,1,1,-1,0,1);
    const uniforms={
      colour:{value:frame.texture},depthMap:{value:depth},shadeMap:{value:occlusion.texture},
      brightMap:{value:highlights.texture},glowMap:{value:spill.texture},
      clipAB:{value:new T.Vector2()},extent:{value:new T.Vector2()},
      pixel:{value:new T.Vector2()},day:sky.day,cloud:sky.cloudCover
    };
    function pass(code) {
      const material=new T.ShaderMaterial({uniforms,depthTest:false,depthWrite:false,
        vertexShader:'varying vec2 st; void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}',
        fragmentShader:`
          varying vec2 st;
          uniform sampler2D colour,depthMap,shadeMap;
          uniform sampler2D brightMap,glowMap;
          uniform vec2 clipAB,extent,pixel;
          uniform float day,cloud;
          float depthAt(vec2 uv) {
            return clipAB.x/max(1.e-6,1.-textureLod(depthMap,uv,0.).r*clipAB.y);
          }
        `+code});
      const mesh=new T.Mesh(quad,material);
      mesh.frustumCulled=false;
      return mesh;
    }
    const sample=pass(`
      vec3 positionAt(vec2 uv) {
        return vec3((uv*2.-1.)*extent,-1.)*depthAt(uv);
      }
      // At silhouettes use the neighbour on the same side of the edge.
      vec3 tangentAt(vec3 p,vec2 stepUV) {
        vec3 a=positionAt(st+stepUV)-p, b=p-positionAt(st-stepUV);
        return abs(a.z)<abs(b.z)?a:b;
      }
      void main() {
        vec3 p=positionAt(st);
        float d=-p.z;
        if(d>72.) { gl_FragColor=vec4(0.,d,0.,1.);return; }
        vec3 N=normalize(cross(tangentAt(p,vec2(pixel.x,0.)),tangentAt(p,vec2(0.,pixel.y))));
        float radius=clamp(.085+.063*d,.16,1.32);
        float reach=clamp(radius/(2.*d*extent.y*pixel.y),4.,56.);
        float phase=6.283185*fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
        vec2 dir=vec2(cos(phase),sin(phase));
        float sum=0.;
        for(int i=0;i<10;i++) {
          float r=(float(i)+.5)/10.;
          vec2 uv=st+pixel*floor(dir*(1.4+reach*r*r)+.5);
          vec3 v=positionAt(uv)-p;
          float len2=max(1.e-6,dot(v,v));
          float upper=(dot(N,v)-.0011*d)*inversesqrt(len2);
          sum+=max(0.,upper-.095)*max(0.,1.-len2/(radius*radius));
          dir=mat2(-.73737,.67549,-.67549,-.73737)*dir;
        }
        float ao=min(.64,sum*.227)*(1.-smoothstep(37.,72.,d));
        gl_FragColor=vec4(ao,d,0.,1.);
      }`);
    // Source the optical spread from visible lights in linear HDR. This
    // keeps the glow behind walls when a lamp disappears from view. Only
    // two small buffers run at night, with no second scene render.
    const bright=pass(`
      vec3 luminous(vec2 delta) {
        vec3 c=max(texture2D(colour,st+pixel*delta).rgb,vec3(0.));
        float peak=max(c.r,max(c.g,c.b));
        return min(c,vec3(3.8))*smoothstep(.28,1.22,peak);
      }
      void main() {
        vec3 c=luminous(vec2(-1.,1.))+luminous(vec2(1.,1.))
          +luminous(vec2(-1.,-1.))+luminous(vec2(1.,-1.));
        gl_FragColor=vec4(.25*c,1.);
      }`);
    const spread=pass(`
      void main() {
        vec3 c=vec3(0.);
        for(int j=-2;j<=2;j++) for(int i=-2;i<=2;i++) {
          vec2 d=vec2(float(i),float(j));
          c+=texture2D(brightMap,st+pixel*7.*d).rgb*(3.-abs(d.x))*(3.-abs(d.y));
        }
        gl_FragColor=vec4(c/81.,1.);
      }`);
    const resolve=pass(`
      void main() {
        vec3 rgb=texture2D(colour,st).rgb;
        float d=depthAt(st);
        if(d<72.) {
          // Bilateral upsample keeps the shade on its receiver and off
          // foreground railings. Depth tolerance follows perspective.
          vec2 sum=vec2(0.,.04);
          for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++) {
            vec2 q=vec2(float(x),float(y));
            vec2 tap=textureLod(shadeMap,st+pixel*q*2.,0.).rg;
            float distanceRatio=(tap.y-d)/(.028*d+.015);
            float w=1./((1.+distanceRatio*distanceRatio)*(1.+dot(q,q)*.71));
            sum+=vec2(tap.x,1.)*w;
          }
          rgb*=1.-sum.x/sum.y*(.88+.20*day);
        }
        if(day<.97) {
          vec2 p=pixel*15.;
          vec3 glow=texture2D(glowMap,st).rgb*4.+texture2D(glowMap,st+p).rgb+
            texture2D(glowMap,st-p).rgb+texture2D(glowMap,st+vec2(-p.x,p.y)).rgb+
            texture2D(glowMap,st+vec2(p.x,-p.y)).rgb;
          rgb+=glow*(.021+.014*cloud)*(1.-smoothstep(.0,.97,day));
        }
        // A soft shoulder retains sunlit limestone and white paint
        // without dimming the dark glass or crushing winter shadows.
        rgb=max(rgb,vec3(0.));
        float clear=day*(1.-cloud);
        float l=dot(rgb,vec3(.2126,.7152,.0722));
        rgb=mix(vec3(l),rgb,.958-.062*clear);
        // Hold the deepest shadows open while adding contrast through
        // the diffuse middle tones. Keep a soft rolloff for white paint.
        float contrast=smoothstep(.04,.49,l);
        rgb*=1.+clear*(.018+.148*contrast);
        rgb+=vec3(.0021,.0024,.0031)*(1.-smoothstep(.0,.055,l));
        vec3 hot=max(rgb-.69,vec3(0.));
        rgb=min(rgb,vec3(.69))+.31*hot/(.31+hot);
        gl_FragColor=vec4(rgb,1.);
        #include <colorspace_fragment>
      }`);
    function draw(scene,camera) {
      const {width:w,height:h}=renderer.domElement;
      if(w<2||h<2||w*h>2700000) {
        if(frame.width>1) {frame.setSize(1,1);occlusion.setSize(1,1);highlights.setSize(1,1);spill.setSize(1,1);}
        return false;
      }
      frame.setSize(w,h);
      occlusion.setSize(Math.ceil(w*.5),Math.ceil(h*.5));
      const p=camera.projectionMatrix.elements;
      uniforms.clipAB.value.set(camera.near,1-camera.near/camera.far);
      uniforms.extent.value.set(1/p[0],1/p[5]);
      uniforms.pixel.value.set(1/w,1/h);
      renderer.setRenderTarget(frame);
      renderer.render(scene,camera);
      renderer.setRenderTarget(occlusion);
      renderer.render(sample,ortho);
      if(sky.day.value<.97) {
        highlights.setSize(Math.ceil(w/4),Math.ceil(h/4));
        spill.setSize(Math.ceil(w/12),Math.ceil(h/12));
        renderer.setRenderTarget(highlights);
        renderer.render(bright,ortho);
        renderer.setRenderTarget(spill);
        renderer.render(spread,ortho);
      }
      renderer.setRenderTarget(null);
      renderer.render(resolve,ortho);
      return true;
    }
    function dispose() {
      frame.dispose();occlusion.dispose();quad.dispose();
      highlights.dispose();spill.dispose();
      bright.material.dispose();spread.material.dispose();
      sample.material.dispose();resolve.material.dispose();
    }
    return {draw,dispose};
  }

  async function create({canvas, world, progress, blocked, destinations, selectStudent, lost}) {
    if (!canvas.getContext('webgl2', {antialias:true, alpha:false, powerPreference:'high-performance'}))
      throw Error('当前浏览器没有可用的 WebGL 2');
    const {root,textures} = await loadScene(progress);
    const T = window.PixelEngine.THREE;
    const scene = new T.Scene();
    scene.add(root);
    progress(79, '正在校准地面、桥梁和入口…');
    await new Promise(resolve => requestAnimationFrame(resolve));
    window.PixelGrounds.alignClock(T,root,world);
    window.PixelElevations.calibrate(root);
    window.PixelElevations.academic(T,root,world);
    window.PixelFrontages.refit(T,root,world);
    window.PixelGrounds.prepareStone(T,root);
    const geo = window.PixelWorld3D.create(T,root,world);
    const renderer = new T.WebGLRenderer({ canvas, context:canvas.getContext('webgl2'), antialias:true });
    const camera = new T.PerspectiveCamera(57, 1, .075, 1950);
    const layout = window.PixelLandscape.bayLayout(geo,world);
    const shade = window.PixelShade3D?.create(T,scene,root,geo,world,layout);
    const courts=shade?.courts ?? window.PixelAvenue.precincts(T,world,geo,[]);
    const parkedBounds=new T.Sphere(new T.Vector3(),2.6);
    const updateBikes=window.PixelAvenue.bicycleSites(T,scene,world,geo,courts);
    geo.indexCourts(shade ? courts : {...courts,plants:[]});
    const traffic = window.PixelTraffic3D?.create(world,(x,y)=>{
      if (blocked(x,y)) return true;
      const p=geo.to3D({x,y});
      return geo.blocked(p.x,p.z,p.y);
    });
    const env = environment(T,scene,root,geo,world,renderer,textures,shade,layout);
    const updateVerge=window.PixelPaving3D.build(T,scene,root,geo,world,textures,shade?.trees,env.skyColors,courts);
    const updateLitter=window.PixelLandscape.litter(T,scene,shade?.trees||[],geo,env.skyColors);
    const cast = window.PixelActors3D.create(T,scene);
    const motion=window.PixelMotion.create();
    let sleeves=null,showArms=false;
    function jump() {
      return active && !aerial && motion.requestJump();
    }
    let ambient;
    function renderFrame() {
      if(preset==='high') {
        if(ambient===undefined) ambient=contactLight(T,renderer,env.skyColors);
      } else if(ambient) {
        ambient.dispose();
        ambient=undefined;
      }
      if(!ambient?.draw(scene,camera)) renderer.render(scene,camera);
      if(showArms) sleeves.draw(renderer);
    }
    const walkers=window.PixelAvenue.pedestrians(T,world);
    const audio = window.PixelAudio3D?.create();
    const drawRoute = routeDisplay(T,scene,geo);
    const beacon = new T.Group();
    const gold = new T.MeshBasicMaterial({color:0xffc358,side:T.DoubleSide,transparent:true,opacity:0.94});
    const ring = new T.Mesh(new T.RingGeometry(1.6,1.8,48),gold);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = .16;
    const diamond = new T.Mesh(new T.OctahedronGeometry(.42),gold);
    diamond.scale.y = 1.55;
    const shine = new T.Mesh(new T.OctahedronGeometry(.24),new T.MeshBasicMaterial({color:0xfff7cc}));
    shine.position.set(0,.17,.15);
    diamond.add(shine);
    beacon.add(ring,diamond);
    beacon.visible = false;
    scene.add(beacon);
    const events = new AbortController();
    const listen = (el,type,handler) => el.addEventListener(type,handler,{signal:events.signal});
    const labels = $('world-labels');
    const unit = world.geo.unitsPerMeter;
    const north = world.northAngle;
    const screen = new T.Vector3();
    const actorState = new Map();
    const gateStone = geo.toMap(235.5,435);
    const pins = destinations.map(landmark => ({
      name:landmark.name,shop:!!landmark.shop,pos:geo.to3D(landmark.name==='南门' ? gateStone : landmark.entrance || landmark),
    }));
    let selectedQuality = 'auto', preset = 'medium', ratio = 1, frameCount = 0, frameTime = 0;
    let bearing = 0, pitch = .153, distance = 6.2, actual = distance;
    let heading = 0, elapsed = 0, firstPerson = false, lastDrag = -10;
    let aerial = false, flightDistance = 85, seaView = false;
    const compositions=window.PixelAvenue.viewpoints(T,world);
    let composition=null, lens=1;
    function resetComposition() {
      composition=null;
      lens=1;
      $('film-view').textContent='视频机位';
      $('film-view').setAttribute('aria-pressed','false');
      camera.zoom=1;
      camera.updateProjectionMatrix();
    }
    function nextComposition(reverse=false) {
      if (!aerial) toggleAerial();
      if (seaView) leaveBay();
      const current=compositions.indexOf(composition);
      const next=reverse ? (current<0 ? compositions.length-1 : current-1) : current+1;
      if (next<0 || next>=compositions.length) {recenter();return;}
      composition=compositions[next];
      bearing=composition.bearing;
      pitch=composition.pitch;
      actual=composition.distance;
      lens=1;
      lastDrag=elapsed;
      $('film-view').textContent=composition.name+' ›';
      $('film-view').setAttribute('aria-pressed','true');
    }
    let last = null, speed = 0, autonomous = null, active = true;
    const touch = new Map();
    let dragged = false;
    let clickable = [];
    const pivot = new T.Vector3(), back = new T.Vector3();
    const playerDir = { up:0, right:Math.PI/2, down:Math.PI, left:-Math.PI/2 };
    const turnTo = (a,b) => Math.atan2(b.x-a.x,a.y-b.y);

    function resize() {
      const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;
      camera.aspect = w/h;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(Math.min(devicePixelRatio || 1, ratio, 2560/Math.max(w,h)));
      renderer.setSize(w,h,false);
    }
    function quality(value) {
      selectedQuality = value;
      preset = value === 'auto' ? 'medium' : value;
      ratio = ({low:.75,medium:1.15,high:1.65})[preset] || 1;
      frameCount = frameTime = 0;
      resize();
    }
    function face(target,player) {
      if (target?.name==='南门') target = gateStone;
      if (target && Math.hypot(target.x-player.x,target.y-player.y)>.1) {
        heading = turnTo(player,target);
        bearing = heading;
      }
    }
    function reset(player,target) {
      active = true;
      if (seaView) leaveBay();
      if (composition) resetComposition();
      heading = bearing = player.bearing ?? playerDir[player.dir] ?? 0;
      pitch = aerial ? .26 : firstPerson ? .04 : .153;
      if (target) face(target,player);
      // A map jump or a view switch can be followed by Space and a
      // movement key before the next animation frame. Seed both the
      // flight origin and the collision probe from the arrival surface.
      last = geo.to3D(player);
      motion.reset(last.y);
      showArms=false;
      speed = 0;
      lastDrag = -10;
      actual = distance;
      actorState.clear();
    }
    function relative(x,y) {
      if ((seaView || composition) && (x || y)) recenter();
      return [x*Math.cos(bearing)-y*Math.sin(bearing),x*Math.sin(bearing)+y*Math.cos(bearing)];
    }
    function clear(point,player) {
      const pos = geo.to3D(point,last?.y);
      if (Math.hypot(pos.x-env.pole.x,pos.z-env.pole.z)<1.85) return false;
      if (!motion.clearsRise(pos.y) || geo.blocked(pos.x,pos.z,pos.y) || (last && Math.abs(last.y-pos.y)>=1.05)) return false;
      if (player?.cycling && !geo.wheelClear(player,pos)) return false;
      // An airborne player still collides with the ground-level footprint.
      return !motion.state.airborne || !geo.blocked(pos.x,pos.z,last.y+motion.state.offset);
    }
    function leaveBay() {
      seaView = false;
      $('camera-toggle').textContent = '望海';
      $('camera-toggle').title = '转向海湾 V';
    }
    function recenter() {
      if (composition) resetComposition();
      if (seaView) leaveBay();
      bearing = heading;
      pitch = aerial ? .26 : firstPerson ? .04 : .153;
    }
    function toggleAerial() {
      if (seaView || composition) recenter();
      motion.cancelJump();
      aerial = !aerial;
      $('film-view').hidden=!aerial;
      pitch = aerial ? .26 : firstPerson ? .04 : .153;
      $('aerial-toggle').textContent = aerial ? '落地' : '航拍';
      $('aerial-toggle').setAttribute('aria-pressed',String(aerial));
      $('camera-toggle').textContent = aerial ? '望海' : firstPerson ? '第三人称' : '第一人称';
      $('camera-toggle').title = aerial ? '转向海湾 V' : '切换视角 V';
      if (!aerial) actual = distance;
      lastDrag = elapsed;
    }
    function toggleCamera() {
      if (aerial) {
        if (seaView) { recenter(); return; }
        if (composition) resetComposition();
        seaView = true;
        $('camera-toggle').textContent = '回校园';
        $('camera-toggle').title = '回到角色上方 V';
        bearing = north + Math.PI - 1.57;
        pitch = .235;
        lastDrag = elapsed;
        return;
      }
      firstPerson = !firstPerson;
      pitch = firstPerson ? .035 : .153;
      $('camera-toggle').textContent = firstPerson ? '第三人称' : '第一人称';
    }
    function zoom(scale) {
      if (composition) {lens=clamp(lens/scale,.7,2.5);return;}
      if (aerial) { flightDistance = clamp(flightDistance*scale,30,160); return; }
      if (firstPerson) toggleCamera();
      distance = clamp(distance*scale,1.18,38);
    }
    listen(canvas,'wheel',e => { e.preventDefault(); zoom(Math.exp(clamp(e.deltaY,-110,110)*.0018)); });
    listen(canvas,'contextmenu',e => e.preventDefault());
    listen(canvas,'pointerdown',e => {
      if (touch.size === 0) dragged = false;
      else dragged = true;
      canvas.setPointerCapture(e.pointerId);
      touch.set(e.pointerId,{x:e.clientX,y:e.clientY,x0:e.clientX,y0:e.clientY});
      document.activeElement?.blur();
    });
    listen(canvas,'pointermove',e => {
      const p = touch.get(e.pointerId);
      if (!p) return;
      const dx = e.clientX - p.x, dy = e.clientY - p.y;
      if (Math.hypot(e.clientX-p.x0,e.clientY-p.y0) > 3) dragged = true;
      if (touch.size>1) {
        const other = [...touch.values()].find(item => item!==p);
        zoom(Math.max(12,Math.hypot(p.x-other.x,p.y-other.y))/Math.max(12,Math.hypot(e.clientX-other.x,e.clientY-other.y)));
      } else if (dragged) {
        bearing += dx * .005;
        pitch = clamp(pitch + dy*.004,composition ? -.16 : aerial ? .08 : firstPerson ? -1.28 : -.18,1.32);
        lastDrag = elapsed;
      }
      p.x = e.clientX; p.y = e.clientY;
    });
    listen(canvas,'pointerup',e => {
      if (!dragged && touch.has(e.pointerId) && !document.body.classList.contains('clean-view')) {
        const rect = canvas.getBoundingClientRect();
        const item = clickable.find(p => Math.hypot(e.clientX-rect.left-p.x,e.clientY-rect.top-p.y)<p.r);
        if (item) selectStudent(item.student);
      }
      touch.delete(e.pointerId);
    });
    listen(canvas,'lostpointercapture',e => touch.delete(e.pointerId));
    listen(canvas,'webglcontextlost',e => { e.preventDefault(); if (active) lost(); });
    // The collision index is static. A stationary shot can reuse its ray tests
    // until the user orbits or changes the subject, even when zooming the lens.
    const shotBack=new T.Vector3();
    let shot=null,clearance=0;
    function shotDistance() {
      if (shot!==composition || !shotBack.equals(back)) {
        shot=composition;
        shotBack.copy(back);
        clearance=env.shotLimit(pivot,back,geo.cameraDistance(pivot,back,composition.distance));
      }
      return clearance;
    }
    function setCamera(pos,dt,travel) {
      if (!composition && !seaView && travel && elapsed-lastDrag>2.5) {
        let next = travel.next;
        while (next+1<travel.route.length && geo.to3D(travel.route[next]).distanceTo(pos)<3.5) next++;
        const target = travel.route[next];
        const origin = geo.toMap(pos.x,pos.z);
        if (target && Math.hypot(target.x-origin.x,target.y-origin.y)>.05)
          bearing = turn(bearing,turnTo(origin,target),6,dt);
      }
      const a = bearing - north;
      const tilt = aerial || firstPerson ? pitch : Math.max(pitch, -Math.asin(Math.min(1,1.24/distance)));
      back.set(-Math.sin(a)*Math.cos(tilt),Math.sin(tilt),Math.cos(a)*Math.cos(tilt));
      if (composition) {
        // A portrait screen must fit the full width of the campus plan.
        const framing=composition.distance>800 ? Math.min(1,camera.aspect/1.53)
          : Math.max(.5,Math.min(1,camera.aspect/1.35));
        const zoom=Math.tan(57*Math.PI/360)/Math.tan(composition.fov*Math.PI/360)
          *framing*lens;
        if (zoom!==camera.zoom) {camera.zoom=zoom;camera.updateProjectionMatrix();}
      }
      pivot.copy(composition?.focus ?? (seaView ? env.bayFocus : pos));
      pivot.y += composition ? 0 : seaView ? -5 : aerial ? 26 : firstPerson ? 1.61 : 1.48;
      if (!aerial) {
        const {offset,compress}=motion.state;
        const floor=pos.y+motion.state.bodyLift;
        const lag=motion.state.followLevel-floor;
        pivot.y+=motion.state.bodyLift+(firstPerson ? offset : .43*offset+.57*lag)-(firstPerson ? .078 : .04)*compress;
        if(firstPerson) {
          const beat=window.PixelMotion.rhythm(motion.state);
          const sway=-.013*beat.transfer+.03*beat.bank;
          pivot.x+=sway*Math.cos(a);
          pivot.z+=sway*Math.sin(a);
          pivot.y+=.37*beat.bounce-.002*beat.recoil;
        }
      }
      const allowed = composition ? shotDistance()
        : seaView ? Math.max(65,flightDistance*1.36)
        : aerial ? geo.cameraDistance(pivot,back,flightDistance)
        : firstPerson ? 0 : env.shotLimit(pivot,back,geo.cameraDistance(pivot,back,distance));
      actual = Math.min(allowed,damp(actual,allowed,8,dt));
      camera.position.copy(pivot).addScaledVector(back,actual);
      camera.position.y = Math.max(camera.position.y,geo.height(camera.position.x,camera.position.z,pos.y)+.23);
      // Keep centimetre-thick paving layers separable in the depth buffer.
      const near=camera.position.y>180 ? 8 : camera.position.y>85 ? 1 : .075;
      if(camera.near!==near) { camera.near=near; camera.updateProjectionMatrix(); }
      camera.lookAt(pivot.clone().addScaledVector(back, -1));
      camera.updateMatrixWorld();
    }

    function placeLabels(actors,pos,travel,goalName) {
      let used = 0;
      const enabled = $('markers3d').checked;
      const occupied = [];
      const w=canvas.clientWidth, h=canvas.clientHeight;
      clickable = [];
      function project(x,y,z) {
        screen.set(x,y,z).project(camera);
        if (screen.z>1 || screen.z<0 || Math.abs(screen.x)>.98 || Math.abs(screen.y)>.98) return null;
        return { x:(screen.x+1)*w*.5, y:(1-screen.y)*h*.5 };
      }
      function label(text,point,type) {
        if (!point || !enabled || used>=7 || point.y<68 || point.y>h-72) return;
        if (goalName && point.y<171 && Math.abs(point.x-w*.5)<230) return;
        if (goalName && w<680 && point.y<309 && (point.x<171 || point.x>w-171)) return;
        if (occupied.some(p=>Math.abs(p.x-point.x)<136 && Math.abs(p.y-point.y)<42)) return;
        if (point.y<250 && (point.x<Math.min(w*.29,210) || point.x>w-Math.min(w*.29,187))) return;
        occupied.push(point);
        const el = labels.children[used++] || labels.appendChild(document.createElement('span'));
        el.hidden = false;
        if (el.textContent!==text) el.textContent = text;
        if (el.className!==type) el.className = type;
        el.style.transform = 'translate3d('+Math.round(point.x)+'px,'+Math.round(point.y)+'px,0) translate(-50%,-100%)';
      }
      if (goalName && enabled) {
        const target = beacon.position;
        const metres = Math.round(pos.distanceTo(target));
        if (metres>5) {
          const height = target.y + clamp(metres*.09,3.7,37);
          label('◆ ' + goalName + '  ' + metres + ' m',project(target.x,height,target.z),'target-label');
        }
      }
      for (const actor of actors) {
        if (actor.kind!=='student' && actor.kind!=='cat') continue;
        const cat = actor.kind==='cat';
        const gap = Math.hypot(actor.x-pos.x,actor.z-pos.z);
        if (gap > (cat ? 16 : 25)) continue;
        if (!cat && gap<22) {
          const p = project(actor.x,actor.y+1,actor.z);
          if (p) {
            const dir = new T.Vector3(actor.x,actor.y+1,actor.z).sub(pivot);
            const dist = dir.length();
            if (geo.cameraDistance(pivot,dir.normalize(),dist)<dist-.45) continue;
            clickable.push({...p,r:Math.max(24,h*.58/(gap+actual)),student:actor.entity});
            const labelPoint = project(actor.x,actor.y+2.05,actor.z);
            if (labelPoint && enabled && (gap<15 || actor.entity.id==='south-gate-guide'))
              clickable.push({x:labelPoint.x,y:labelPoint.y-12,r:29,student:actor.entity});
          }
        }
        if (!actor.entity.follow && (cat || gap<15 || actor.entity.id==='south-gate-guide'))
          label(actor.entity.name,project(actor.x,actor.y+(cat ? .94 : 2.05),actor.z),cat?'cat-label':'peer-label');
      }
      if (enabled) {
        if (travel && !pins.some(pin=>pin.name===travel.target.name) && travel.target.name!==goalName) {
          const end=geo.to3D(travel.route.at(-1));
          const d=end.distanceTo(pos);
          if(d>5 && d<220) label(travel.target.name+'  '+Math.round(d)+' m',
            project(end.x,end.y+3.1,end.z),'target-label');
        }
        for (const item of pins) {
          if (item.name === goalName) continue;
          const d = pos.distanceTo(item.pos);
          if (d<8 || d>255) continue;
          const target = item.name===travel?.target.name;
          if (item.shop && !target && d>65) continue;
          const level = item.shop ? 4.65 : /广场|南门|求索园|创造太阳/.test(item.name) ? 5 : 17;
          if (item.pos.distanceTo(pos)>42 && geo.cameraDistance(pivot,item.pos.clone().add(new T.Vector3(0,level,0)).sub(pivot).normalize(),22)<20) continue;
          label(item.name+'  '+Math.round(d)+' m',project(item.pos.x,item.pos.y+level,item.pos.z),target?'target-label':'place-label');
        }
      }
      for (let i=used;i<labels.children.length;i++) labels.children[i].hidden=true;
    }

    function draw(player,dt,travel,details,conversation) {
      elapsed += dt;
      const pos = geo.to3D(player,last?.y);
      const delta = last ? Math.hypot(pos.x-last.x,pos.z-last.z) : 0;
      speed = player.moving && dt>0 ? Math.min(24,delta/dt) : 0;
      const previousHeading=heading;
      if (delta>.0001) heading = turn(heading, Math.atan2(pos.x-last.x,last.z-pos.z)+north,16,dt);
      if (conversation) heading = turnTo(player,conversation);
      else if (firstPerson && !aerial && !travel) heading = bearing;
      player.bearing = (composition || seaView) ? heading : bearing;
      if (travel && autonomous !== travel) lastDrag = -10;
      autonomous = travel;
      const stride=motion.advance(dt,speed,player.cycling,pos.y,
        h=>geo.blocked(pos.x,pos.z,pos.y+h));
      // Shortest arc across north. Bank into a turn without tilting the horizon.
      const gap=heading-previousHeading;
      const yawRate=dt>0 && last && !player.cycling ? Math.atan2(Math.sin(gap),Math.cos(gap))/dt : 0;
      stride.turn+=(Math.max(-1,Math.min(1,yawRate/3.8))-stride.turn)*(1-Math.exp(-dt*9));
      window.PixelMotion.fitGround(stride,geo,pos,Math.PI+north-heading,dt,player.cycling);
      showArms=firstPerson && !aerial && !player.cycling && !conversation;
      setCamera(pos,dt,travel);
      const focus = composition?.focus ?? (seaView ? env.bayFocus : pos);
      const highView=aerial && (!composition || camera.position.y>13);
      env.update(camera,focus,dt,details,preset,highView,composition?.sight);
      updateVerge(camera,preset,highView,dt,details.weather,details.season);
      updateBikes(camera,preset==='low',highView);
      updateLitter(camera,preset,highView,dt,details.weather,details.season);
      if(showArms) {
        sleeves??=window.PixelSleeves.create(T);
        sleeves.update(camera.aspect,stride,player,elapsed,details.minutes,camera,env);
      }
      shade?.update(focus,details.minutes,details.weather,preset,dt,details.season,camera.position);
      traffic?.update(dt,player,details.students);
      drawRoute(travel,pos,elapsed);
      beacon.visible = !!details.goal && $('markers3d').checked;
      if (beacon.visible) {
        beacon.position.copy(geo.to3D(details.goal));
        const gap = pos.distanceTo(beacon.position);
        beacon.visible = gap < 105;
        diamond.visible = gap > 3;
        diamond.position.y = 2.25 + .16 * Math.sin(elapsed * 2.8);
        diamond.rotation.y = elapsed * 1.3;
        ring.scale.setScalar(1 + .05 * Math.sin(elapsed * 3));
      }
      const actors = [];
      const showPlayer=actual>(distance<1.95 ? .94 : 1.9);
      const castPlayer=!showPlayer && !aerial && !composition && env.sun.castShadow && env.skyColors.day.value>.1;
      if (showPlayer || castPlayer) actors.push({shadowOnly:castPlayer,id:'player',kind:'player',entity:player,x:pos.x,y:pos.y+.04+stride.offset,z:pos.z,gait:stride,
        yaw:Math.PI+north-heading,moving:speed>.05,speed,cycling:player.cycling,highlight:false});
      const reach = preset==='low'?95:180;
      const used = new Set();
      const personal = [pos];
      if (player.cycling) {
        const dx=.53*Math.sin(heading-north),dz=-.53*Math.cos(heading-north);
        personal.push({x:pos.x+dx,z:pos.z+dz},{x:pos.x-dx,z:pos.z-dz});
      }
      const vicinity=composition ? geo.toMap(focus.x,focus.z) : player;
      function add(entity,kind,id) {
        const dx=entity.x-vicinity.x, dy=entity.y-vicinity.y;
        const radial=Math.hypot(dx,dy)/unit;
        if (radial>(kind==='car'?reach*1.5:reach)) return;
        const old = actorState.get(id);
        const point = geo.to3D(entity,old?.y);
        // Only apply short-range separation to the displayed position.
        // The timetable retains an independent progress value per person.
        if (kind==='student' && radial<48) {
          let x=point.x, z=point.z;
          for (const near of personal) {
            if (entity.queue && near!==pos) continue;
            const gap = Math.hypot(x-near.x,z-near.z);
            const minimum = near===pos ? 1.14 : .84;
            if (gap>=minimum) continue;
            if (gap<.01) x+=minimum;
            else { x+=(x-near.x)*(minimum-gap)/gap; z+=(z-near.z)*(minimum-gap)/gap; }
          }
          if (x!==point.x || z!==point.z) {
            const map = geo.toMap(x,z);
            if (!blocked(map.x,map.y) && !geo.blocked(x,z,point.y)) {point.x=x; point.z=z;}
          }
          personal.push(point);
        }
        const car = kind==='car';
        if (car && !entity.campus) {
          const theta = entity.angle-north;
          point.x-=Math.sin(theta)*1.83;
          point.z+=Math.cos(theta)*1.83;
          point.y=.04;
        }
        const length = old ? Math.hypot(point.x-old.x,point.z-old.z) : 0;
        let yaw = old?.yaw ?? Math.PI+north-(playerDir[entity.dir]||0);
        let velocity = dt && old ? clamp(length/dt,0,car?16:7) : 0;
        const moving = car || entity.moving;
        if (conversation===entity) yaw = Math.atan2(pos.x-point.x,pos.z-point.z);
        else if (moving && Number.isFinite(entity.angle)) yaw=turn(yaw,Math.PI/2-entity.angle+north,13,dt);
        else if (length>.0001) yaw=turn(yaw,Math.atan2(point.x-old.x,point.z-old.z),15,dt);
        const actor={id,kind,x:point.x,y:point.y+.04,z:point.z,yaw,entity,moving,speed:velocity,
          cycling:false,highlight:details.highlight===entity};
        used.add(id);
        actorState.set(id,actor);
        actors.push(actor);
      }
      for (const p of details.students) add(p,'student',p.id);
      for (const p of details.cats) add(p,'cat',p.id);
      details.vehicles.forEach((car,i)=>add(car,'car','car-'+i));
      traffic?.vehicles.forEach((car,i)=>add(car,'car','campus-car-'+i));
      for (const id of actorState.keys()) if (!used.has(id)) actorState.delete(id);
      walkers(actors,focus,elapsed,details.minutes);
      const parkingRange=preset==='low'?115:185;
      for(const car of courts.cars) {
        const dist=(car.x-focus.x)**2+(car.z-focus.z)**2;
        if(dist>=parkingRange**2) continue;
        parkedBounds.center.set(car.x,.78,car.z);
        if(dist<42**2 || env.frustum.intersectsSphere(parkedBounds)) actors.push(car);
      }
      cast.update({actors,dt,time:elapsed,camera,season:details.season,frustum:preset === 'low' ? env.frustum : null});
      audio?.update({dt,speed,cycling:player.cycling,gait:stride,minutes:details.minutes,weather:details.weather,nearby:$('location-name').textContent,paused:!!conversation});
      labels.hidden = aerial;
      if (aerial) clickable = [];
      else placeLabels(actors,pos,travel,$('markers3d').checked && details.goal ? details.goalName : null);
      last = pos.clone();
      renderFrame();
      if (selectedQuality === 'auto' && dt>0 && dt<.119) {
        frameCount++;
        frameTime+=dt;
        if (frameCount>=65) {
          if (frameTime/frameCount>.036 && preset!=='low') {
            preset='low'; ratio=.8; resize();
          }
          frameCount=frameTime=0;
        }
      }
    }

    progress(95,'正在准备人物和镜头…');
    return {
      drive:motion.drive, brake:motion.brake, cancelJump:motion.cancelJump,
      draw, jump, relative, clear, resize, recenter, toggleCamera, toggleAerial, nextComposition, quality, reset, face,
      walkStart:key=>window.PixelAvenue.walkStart(T,world,geo,key),
      correctRoute: geo.correctRoute, landing: geo.landing, approach:geo.approach,
      sound(value) { audio?.sound(value); },
      mute() { audio?.update({dt:0,paused:true}); },
      capture() { renderFrame(); return canvas; },
      suspend() { active=false; audio?.sound(false); touch.clear(); },
      dispose() {
        if (aerial) toggleAerial();
        active=false;
        events.abort();
        audio?.dispose();
        labels.replaceChildren();
        cast.dispose();
        sleeves?.dispose();
        ambient?.dispose();
        shade?.dispose();
        geo.dispose();
        disposeScene(scene,textures);
        renderer.dispose();
      },
    };
  }
  // The landscape cache also contains scalar shader uniforms, such as
  // the winter whitewash strength. Only actual textures own GPU storage.
  function disposeScene(scene,textures) {
    const resources=new Set(Object.values(textures).filter(value=>value?.isTexture));
    function material(mat) {
      if(!mat || resources.has(mat)) return;
      resources.add(mat);
      for(const value of Object.values(mat)) if(value?.isTexture) resources.add(value);
    }
    scene.traverse(node=>{
      if(node.geometry) resources.add(node.geometry);
      if(Array.isArray(node.material)) node.material.forEach(material);
      else material(node.material);
      material(node.customDepthMaterial);
      if(node.shadow) resources.add(node.shadow);
      if(node.isInstancedMesh) resources.add(node);
    });
    for(const item of resources) item.dispose();
  }
  window.PixelScene3D = { create, disposeScene, contactLight };
})();
