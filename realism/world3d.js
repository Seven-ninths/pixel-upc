(() => {
  'use strict';

  // The GLB is in metres, X east and Z south, before the rotation in campus-view.js.
  const modelOrigin = [120.1708, 35.94275];
  // GLB metres per degree at the campus origin. The 2D export used a
  // spherical projection. They must agree in lon/lat, not in planar metres.
  // Recovered from OSM way vertices and their corresponding GLB roof edges.
  const modelDegrees = [90228.8108, 110957.9395];
  const cellSize = 10;
  const tile = value => Math.floor(value / cellSize);
  const key = (i, j) => i * 65536 + j;
  const clearance = 0.32;

  function create(THREE, root, world) {
    const { originLonLat, unitsPerDegree, unitsPerMeter: scale } = world.geo;
    const c = Math.cos(world.northAngle), s = Math.sin(world.northAngle);
    const raw = window.PixelCampus.spawn;
    const dx = (modelOrigin[0] - originLonLat[0]) * unitsPerDegree[0] - raw.x;
    const dy = (originLonLat[1] - modelOrigin[1]) * unitsPerDegree[1] - raw.y;
    const tx = world.spawn.x + dx * c - dy * s;
    const ty = world.spawn.y + dx * s + dy * c;

    const scaleX = unitsPerDegree[0] / modelDegrees[0];
    const scaleZ = unitsPerDegree[1] / modelDegrees[1];

    function fromLonLat(lon, lat) {
      return new THREE.Vector3((lon-modelOrigin[0])*modelDegrees[0], 0,
        (modelOrigin[1]-lat)*modelDegrees[1]);
    }

    function toMap(x, z) {
      return { x: tx + x * scaleX * c - z * scaleZ * s,
        y: ty + x * scaleX * s + z * scaleZ * c };
    }

    function to3D(point, previousY) {
      const u = point.x - tx, v = point.y - ty;
      const x = (u*c + v*s) / scaleX, z = (v*c - u*s) / scaleZ;
      return new THREE.Vector3(x, height(x, z, previousY), z);
    }

    // The original junctions were recorded on the spherical road map.
    const junction = (x,z) => toMap(x*scale/scaleX,z*scale/scaleZ);

    // Local detours for discrepancies between the flat road graph and this
    // model. The first segment clips the tall wing of the main library;
    // the other two approach the raised deck at the east library from
    // different directions. Follow its west end to stay on the ground.
    const detours = [
      // Avoid the Yifu tree pit, the east library rail and the gate plinth.
      { from: toMap(171.177,367.928), to: toMap(166.627,371.521), via: [[169.832,370.902]] },
      { from: toMap(238.33,-174.313), to: toMap(243.341,-174.912), via: [[240.729,-175.506]] },
      { from: toMap(226.022,437.54), to: toMap(229.149,441.292), via: [[226.433,440.376]] },
      { from: junction(-73.21, -57.89), to: junction(-90.30, -80.98),
        via: [[-72.60, -65.40], [-83.95, -79.70]] },
      { from: junction(197.54, -161.10), to: junction(200.99, -183.69),
        via: [[193, -171], [192.5, -180], [194, -184]] },
      { from: junction(190.59, -176.09), to: junction(200.99, -183.69),
        via: [[192.5, -179], [194, -184]] },
    ];

    // Three nodes of the 2D approach to the administration centre are
    // inside the tower's lower wing. Keep both arrivals and departures
    // on the exterior side, including a direct map jump to the door.
    const apron = [
      [toMap(-76.804,-62.370),toMap(-72.60,-65.40)],
      [toMap(-80.230,-66.979),toMap(-76.1,-70.1)],
      [toMap(-83.656,-71.587),toMap(-79.5,-74.9)],
    ];
    function landing(point) {
      const match=apron.find(([p])=>Math.hypot(p.x-point.x,p.y-point.y)<scale*.1);
      return match ? match[1] : point;
    }

    function correctRoute(route) {
      if (!route) return route;
      const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
      const find = target => route.findIndex(point => distance(point, target) < scale * 0.1);
      for (const { from, to, via } of detours) {
        const start = find(from), end = find(to);
        if (start < 0 || end < 0) continue;
        const lo = Math.min(start, end), hi = Math.max(start, end);
        // Only substitute the original straight segment, never a different
        // path that happens to share the same two junctions.
        const span = distance(from, to);
        if (route.slice(lo + 1, hi).some(p => distance(from, p) + distance(p, to) > span + scale * 0.1)) continue;
        const bends = via.map(([x, z]) => toMap(x, z));
        if (start > end) bends.reverse();
        route = [...route.slice(0, lo + 1), ...bends, ...route.slice(hi)];
      }
      return route.map(landing);
    }

    // Static grid shared by terrain queries, the player and the orbit camera.
    // Cells store only numeric offsets into a shared triangle buffer. Large
    // triangles span many cells, so keep floor metadata once per triangle.
    const cells = new Map();
    function cell(i, j) {
      const id = key(i, j);
      let entry = cells.get(id);
      if (!entry) {
        entry = { faces: [], floors: null, trunks: null };
        cells.set(id, entry);
      }
      return entry;
    }
    const triangle = new THREE.Triangle();
    const { a, b, c: d } = triangle;

    function indexPost(x,z,low,high,radius,turns,rect) {
      const trunk = { x, z, low, high, turns, rect, radiusSq: radius * radius };
      for (let i = tile(x - radius); i <= tile(x + radius); i++) {
        for (let j = tile(z - radius); j <= tile(z + radius); j++) (cell(i, j).trunks ??= []).push(trunk);
      }
    }

    // Projecting arcade piers share the facade's centre and normal. The
    // wall behind is already solid, so both bypass points face the street.
    function indexPier(x,z,nx,nz,low,high,width,depth) {
      const reach=depth/2+clearance+.48;
      const turns=[-1,1].map(side=>new THREE.Vector3(
        x+nx*reach+nz*side*.94,low,z+nz*reach-nx*side*.94));
      const end=(depth-width)/2;
      for(const d of [-end,0,end]) {
        indexPost(x+nx*d,z+nz*d,low,high,clearance+width/2+.01,turns);
      }
    }

    // Parked vehicles and planters use rectangular footprints. Use the same
    // corners for a player, a leading bicycle wheel and a route connector.
    function hitsPost(post,x,z) {
      const dx=x-post.x,dz=z-post.z;
      if(dx*dx+dz*dz>=post.radiusSq) return false;
      if(!post.rect) return true;
      const {c,s,w,h}=post.rect;
      const edge=Math.max(0,Math.abs(c*dx-s*dz)-w);
      const end=Math.max(0,Math.abs(s*dx+c*dz)-h);
      return edge*edge+end*end<clearance*clearance;
    }
    // Use the render poses in the same spatial grid as the original trunks.
    // Three overlapping circles cover each bike from hub to hub, keeping
    // the narrow ends walkable and leaving all routes in the map unchanged.
    function indexFoyer() {
      const {left,right,front,columns,setback}=window.PixelAvenue.lobby;
      const at=(x,n)=>window.PixelAvenue.point(THREE,world,x,0,n);
      const turns=[at(left-.96,front(left)-2.6),at(right+1,front(right)-2.6)];
      // Close the volume up to the original wall. Match each glass panel
      // with a narrow oriented box, leaving the entire outer landing usable.
      for(let x=left;x<right;x+=.5) {
        const p=at(x+.25,front(x+.25)+2.15);
        indexPost(p.x,p.z,0,6.5,2.56,turns,{c,s,w:.26,h:2.18});
        indexCameraBox(p.x,p.z,world.northAngle,.25,2.18,0,6.54);
      }
      for(const x of columns) {
        const n=front(x)-setback,p=at(x,n);
        indexPost(p.x,p.z,0,6.5,clearance+.232,[at(x-.96,n-.91),at(x+.96,n-.91)]);
        indexCameraBox(p.x,p.z,world.northAngle,.226,.226,0,6.51);
      }
      const ref=at(0,0);
      for(let i=tile(at(left,566).x);i<=tile(at(right,552).x);i++)
        for(let j=tile(at(right,566).z);j<=tile(at(left,552).z);j++)
          cell(i,j).lobbyOrigin=ref;
    }
    function indexCourts(plan) {
      if(plan.lobby) indexFoyer();
      const front=window.PixelFrontages;
      for(const [x,n,r,h] of [...(front?.junctionPosts||[]),...(front?.bollards||[]),
        ...(window.PixelAvenue.walkLamps||[]).map(({foot})=>[...foot,.085,5])]) {
        const p=window.PixelAvenue.point(THREE,world,x,0,n);
        const turns=[-1,1].flatMap(i=>[-1,1].map(j=>window.PixelAvenue.point(THREE,world,x+.85*i,0,n+.85*j)));
        indexPost(p.x,p.z,0,h,r+clearance,turns);
        indexCameraBox(p.x,p.z,world.northAngle,r,r,0,h);
      }
      // The side colonnade and the rail in the middle separate two flights.
      if(front?.approach) for(const s of [-7.39,0,7.39]) {
        const turns=[-1,1].map(i=>front.approach(THREE,world,s+i*.92,9.35));
        for(let i=0;i<=28;i++) {
          const d=1.05+i*.26,p=front.approach(THREE,world,s,d);
          const y=s?0:Math.min(3.95,(8.75-d)*.545);
          indexPost(p.x,p.z,y,s?11:y+.93,clearance+(s?.18:.045),turns);
        }
      }
      for(const {u,post} of window.PixelGrounds?.westFrames || []) {
        const p=window.PixelAvenue.point(THREE,world,u,0,post);
        const turns=[];
        for(const side of [-.73,.73]) for(const d of [-.73,.73])
          turns.push(window.PixelAvenue.point(THREE,world,u+side,0,post+d));
        indexPost(p.x,p.z,0,3.46,clearance+.173,turns);
        indexCameraBox(p.x,p.z,world.northAngle,.16,.16,0,3.46);
      }
      const walls=plan.eastWalk?[plan.eastWalk.wall,plan.eastWalk.seat,plan.eastWalk.terrace]:[];
      if(plan.eastWalk?.annex) walls.push(plan.eastWalk.annex);
      if(plan.furniture) walls.push(...plan.furniture);
      for(const {x,n,halfWidth:w,halfLength:h,lamp,eave,height:top=.74} of [...(plan.forecourtBeds||[]),...walls]) {
        const site=(u,v)=>window.PixelAvenue.point(THREE,world,x+u,0,n+v);
        const p=site(0,0), angle=world.northAngle;
        const turns=[-1,1].flatMap(i=>[-1,1].map(j=>site(i*(w+.62),j*(h+.62))));
        indexPost(p.x,p.z,0,top,Math.hypot(w,h)+clearance,turns,
          {c:Math.cos(angle),s:Math.sin(angle),w,h});
        indexCameraBox(p.x,p.z,angle,w,h,0,top);
        if(eave) indexCameraBox(p.x,p.z,angle,w+eave.x,h+eave.n,eave.bottom,eave.top);
        if(lamp) {
          const q=site(-.78,-1.53);
          indexPost(q.x,q.z,0,5.9,clearance+.09,turns);
          indexCameraBox(q.x,q.z,angle,.09,.09,0,5.9);
        }
      }
      for(const {x,z,yaw} of plan.cars || []) {
        const c=Math.cos(yaw),s=Math.sin(yaw),turns=[];
        for(const side of [-1.45,1.45]) for(const d of [-2.65,2.65])
          turns.push(new THREE.Vector3(x+side*c+d*s,0,z-side*s+d*c));
        indexPost(x,z,0,1.56,2.61,turns,{c,s,w:.96,h:2.05});
        indexCameraBox(x,z,yaw,.95,2.05,.16,1.01);
        indexCameraBox(x-.16*s,z-.16*c,yaw,.84,1.38,.96,1.56);
      }
      for(const tree of plan.plants) {
        if(tree.kind!=='alley' && tree.kind!=='blossom') continue;
        const p=toMap(tree.x,tree.z);
        if(p.x<0 || p.y<0 || p.x>world.width || p.y>world.height) continue;
        const turns=Array.from({length:8},(_,k)=>new THREE.Vector3(
          tree.x+.96*Math.cos(k*Math.PI/4),0,tree.z+.96*Math.sin(k*Math.PI/4)));
        indexPost(tree.x,tree.z,tree.base,tree.base+tree.length,clearance+.165,turns);
      }
      const rows=new Map(),bikes=plan.cycles.concat(plan.libraryBikes||[],plan.courtBikes||[]);
      for(const {id,x,n,row,slot} of bikes) {
        if(rows.has(id)) continue;
        const turns=[];
        for(const side of [-1,1]) for(const end of [-1,1]) {
          const along=end*3.52-slot*.82,across=side*1.53;
          turns.push(window.PixelAvenue.point(THREE,world,x+along*Math.cos(row)-across*Math.sin(row),0,
            n+along*Math.sin(row)+across*Math.cos(row)));
        }
        rows.set(id,turns);
      }
      for(const {id,x,n,angle} of bikes) {
        const p=window.PixelAvenue.point(THREE,world,x,0,n);
        const yaw=world.northAngle+angle+Math.PI/2;
        const y=height(p.x,p.z,0);
        for(const d of [-.58,0,.58]) {
          indexPost(p.x+d*Math.cos(yaw),p.z-d*Math.sin(yaw),y,y+1.02,clearance+.17,rows.get(id));
        }
      }
    }

    // Off-road starts can be separated from the closest road by a row of
    // parked bikes or trees. Scope the search to that short connector.
    function approach(start,target,blocked2D) {
      const p=to3D(start),q=to3D(target);
      const length=p.distanceTo(q);
      if(length<.01) return [];
      const bypass=new Set();
      function clear(u,v,collect=false) {
        const count=Math.max(1,Math.ceil(u.distanceTo(v)/.12));
        for(let i=0;i<=count;i++) {
          const t=i/count,x=u.x+(v.x-u.x)*t,z=u.z+(v.z-u.z)*t;
          if(collect) {
            const posts=cells.get(key(tile(x),tile(z)))?.trunks;
            if(posts) for(const b of posts) {
              if(b.turns && hitsPost(b,x,z)) bypass.add(b.turns);
            }
          } else {
            const map=toMap(x,z);
            if(blocked2D(map.x,map.y) || blocked(x,z,0)) return false;
          }
        }
        return true;
      }
      clear(p,q,true);
      if(!bypass.size) return [];
      // Try both ends and both sides. Check each segment in 2D and 3D,
      // since the nearest end may be against a wall or another trunk.
      const nodes=[p,q];
      for(const turns of bypass) for(const v of turns) {
        if(clear(v,v)) nodes.push(v);
      }
      const dist=nodes.map(()=>Infinity),prev=[],visited=new Set();
      dist[0]=0;
      while(true) {
        let nearest=-1;
        for(let k=0;k<nodes.length;k++) {
          if(!visited.has(k) && dist[k]<(nearest<0?Infinity:dist[nearest])) nearest=k;
        }
        if(nearest<0) return null;
        if(nearest===1) break;
        visited.add(nearest);
        for(let j=1;j<nodes.length;j++) {
          if(visited.has(j)) continue;
          const length=dist[nearest]+nodes[nearest].distanceTo(nodes[j]);
          if(length>=dist[j] || !clear(nodes[nearest],nodes[j])) continue;
          prev[j]=nearest;
          dist[j]=length;
        }
      }
      const via=[];
      for(let j=prev[1];j>0;j=prev[j]) via.unshift(toMap(nodes[j].x,nodes[j].z));
      return via;
    }

    function indexTrunks(position, matrix) {
      // This asset exports one pentagonal trunk as five quads of four vertices.
      for (let start = 0; start + 19 < position.count; start += 20) {
        let x = 0, z = 0;
        for (let k = 0; k < 20; k += 4) {
          a.fromBufferAttribute(position, start + k).applyMatrix4(matrix);
          x += a.x / 5;
          z += a.z / 5;
        }
        const low = a.y;
        const radius = Math.hypot(x - a.x, z - a.z) + clearance;
        if (radius > 1.5) continue;
        a.fromBufferAttribute(position, start + 2).applyMatrix4(matrix);
        indexPost(x,z,low,a.y,radius);
      }
    }

    const jobs = [];
    const stride = 12; // three XYZ points, lowest Y, highest Y, railing flag
    let sizeNeeded = 0;
    function collectMesh(mesh) {
      if (!mesh.isMesh) return;
      const { index, attributes: { position } } = mesh.geometry;
      const material = mesh.material.name || '';
      if (/树干/.test(material)) return indexTrunks(position, mesh.matrixWorld);
      const bridge = mesh.parent?.name.includes('弧形步行桥') || mesh.name.includes('弧形步行桥');
      const railing = material.includes('细银灰玻璃框');
      // Foliage, tiny trims and netting must not pull the camera forward.
      if (railing && !bridge) return;
      if (/枝叶|阔叶混交林|土层剖面|网绳|篮球板|篮圈/.test(material)) return;
      const terrain = material.includes('校内道路');
      const floor = terrain || /浅色桥面铺装|广场花岗岩阶|铺装平台|混凝土阶梯/.test(material);
      const size = index ? index.count : position.count;
      jobs.push({ mesh, bridge, railing, terrain, floor, size, start: sizeNeeded });
      sizeNeeded += size / 3 * stride;
    }

    root.updateMatrixWorld(true);
    root.traverse(collectMesh);
    const data = new Float32Array(sizeNeeded);
    for (const { mesh, bridge, railing, terrain, floor, size, start } of jobs) {
      const { index, attributes: { position } } = mesh.geometry;
      const vertex = (point, i) => point.fromBufferAttribute(position, index ? index.getX(i) : i)
        .applyMatrix4(mesh.matrixWorld);
      for (let n = 0, k = start; n < size; n += 3, k += stride) {
        vertex(a, n);
        vertex(b, n + 1);
        vertex(d, n + 2);
        const low = Math.min(a.y, b.y, d.y), high = Math.max(a.y, b.y, d.y);
        // The mapped path crosses the low western apron. Keep the elevated
        // guardrail, but allow stepping onto the deck at this crossing.
        if (bridge && !floor && high < (railing ? 1.8 : 0.72)) continue;
        a.toArray(data, k);
        b.toArray(data, k + 3);
        d.toArray(data, k + 6);
        data[k + 9] = low;
        data[k + 10] = high;
        data[k + 11] = railing ? 1 : 0;
        // Only upward-facing, nonvertical triangles can support feet.
        const det = (b.x - a.x) * (d.z - a.z) - (d.x - a.x) * (b.z - a.z);
        const walkable = floor && (terrain ? Math.abs(det) > 1e-8 : det < -1e-8);
        const surface = walkable ? { k, inv: 1 / det, terrain, solidStair:mesh.material.name.includes('混凝土阶梯') } : null;
        const x0 = tile(Math.min(a.x, b.x, d.x) - clearance);
        const z0 = tile(Math.min(a.z, b.z, d.z) - clearance);
        const x1 = tile(Math.max(a.x, b.x, d.x) + clearance);
        const z1 = tile(Math.max(a.z, b.z, d.z) + clearance);
        for (let i = x0; i <= x1; i++) {
          for (let j = z0; j <= z1; j++) {
            const entry = cell(i, j);
            entry.faces.push(k);
            if (surface) (entry.floors ??= []).push(surface);
          }
        }
      }
    }
    function readTriangle(k) {
      a.fromArray(data, k);
      b.fromArray(data, k + 3);
      d.fromArray(data, k + 6);
    }

    function height(x, z, previousY) {
      const entry=cells.get(key(tile(x),tile(z))),ref=entry?.lobbyOrigin;
      if(ref) {
        const u=x-ref.x,v=z-ref.z;
        const stair=window.PixelAvenue.lobby.surface(c*u-s*v,-s*u-c*v);
        if(stair) return stair;
      }
      const floors=entry?.floors;
      if (!floors) return 0;
      // At an overpass, stay on the current level. A fresh spawn defaults to
      // ground level unless the overhead deck is too low to stand beneath it.
      const ceiling = Number.isFinite(previousY) ? previousY + 0.62 : 2.2;
      let elevation = -Infinity;
      for (const { k, inv, terrain, solidStair } of floors) {
        if (data[k + 10] <= elevation) continue;
        readTriangle(k);
        const u = ((x - a.x) * (d.z - a.z) - (z - a.z) * (d.x - a.x)) * inv;
        if (u < -1e-6 || u > 1.000001) continue;
        const v = ((z - a.z) * (b.x - a.x) - (x - a.x) * (b.z - a.z)) * inv;
        if (v < -1e-6 || u + v > 1.000001) continue;
        const y = a.y + u * (b.y - a.y) + v * (d.y - a.y);
        // Re-entering 3D on a solid staircase must not place the player
        // below the upper flight. Bridge decks still need the ceiling test.
        if (terrain || y <= ceiling || (solidStair && !Number.isFinite(previousY))) elevation = Math.max(elevation, y);
      }
      return Number.isFinite(elevation) ? elevation : 0;
    }

    const sample = new THREE.Vector3(), closest = new THREE.Vector3();
    // The rider is centred between axles, 53 cm behind the leading hub.
    // Probe forward along the requested step so reversing away remains possible.
    function wheelClear(rider,next) {
      const start=to3D(rider,next.y);
      const dx=next.x-start.x,dz=next.z-start.z,len=Math.hypot(dx,dz);
      if(len<1e-6) return true;
      for(const offset of [.265,.53]) {
        if(blocked(next.x+offset*dx/len,next.z+offset*dz/len,next.y)) return false;
      }
      return true;
    }

    function blocked(x, z, y = height(x, z)) {
      const entry = cells.get(key(tile(x), tile(z)));
      if (!entry) return false;
      if (entry.trunks) for (const trunk of entry.trunks) {
        if (y > trunk.high || y + 1.7 < trunk.low) continue;
        if (hitsPost(trunk,x,z)) return true;
      }
      // Retain the game's polygon collision. Test additional mesh obstacles
      // at torso and head height (e.g. gate stone, lamp posts and overhangs).
      for (const k of entry.faces) {
        if (data[k + 10] < y + 0.53 || data[k + 9] > y + 1.76) continue;
        readTriangle(k);
        sample.set(x, y + 0.86, z);
        if (triangle.closestPointToPoint(sample, closest).distanceToSquared(sample) < clearance ** 2) return true;
        sample.y = y + 1.45;
        if (triangle.closestPointToPoint(sample, closest).distanceToSquared(sample) < clearance ** 2) return true;
      }
      return false;
    }

    // Local boxes avoid an oversized axis-aligned camera barrier when
    // a car is diagonal. The glass roof is narrower than the body.
    function indexCameraBox(x,z,yaw,w,d,bottom,top) {
      const r=Math.hypot(w,d)+.2;
      const item={worldToLocal:new THREE.Matrix4().makeRotationY(yaw).setPosition(x,0,z).invert(),
        box:new THREE.Box3(new THREE.Vector3(-w-.13,bottom-.1,-d-.13),new THREE.Vector3(w+.13,top+.1,d+.13))};
      for(let i=tile(x-r);i<=tile(x+r);i++) for(let j=tile(z-r);j<=tile(z+r);j++)
        (cell(i,j).cameraBoxes ??= []).push(item);
    }
    const localRay=new THREE.Ray();
    const ray = new THREE.Ray();
    const right = new THREE.Vector3(), up = new THREE.Vector3();
    const corners = Array.from({ length: 5 }, () => new THREE.Vector3());
    const hit = new THREE.Vector3();
    function cameraDistance(origin, direction, desired) {
      if (desired <= 0) return 0;
      ray.direction.copy(direction);
      right.set(direction.z, 0, -direction.x).normalize().multiplyScalar(0.15);
      up.crossVectors(direction, right).normalize().multiplyScalar(0.11);
      corners[0].copy(origin);
      for (let i = 0; i < 4; i++) {
        corners[i + 1].copy(origin).addScaledVector(right, i & 1 ? 1 : -1)
          .addScaledVector(up, i & 2 ? 1 : -1);
      }
      const ex = origin.x + desired * direction.x, ez = origin.z + desired * direction.z;
      const ey = origin.y + desired * direction.y;
      const low = Math.min(origin.y, ey) - 0.2, high = Math.max(origin.y, ey) + 0.2;
      let distance = desired;
      for (let ix = tile(Math.min(origin.x, ex)); ix <= tile(Math.max(origin.x, ex)); ix++) {
        for (let iz = tile(Math.min(origin.z, ez)); iz <= tile(Math.max(origin.z, ez)); iz++) {
          const entry=cells.get(key(ix,iz));
          if(entry?.cameraBoxes) for(const {box,worldToLocal} of entry.cameraBoxes) {
            if(low>box.max.y || high<box.min.y) continue;
            localRay.set(origin,direction).applyMatrix4(worldToLocal);
            if(localRay.intersectBox(box,hit))
              distance=Math.min(distance,hit.distanceTo(localRay.origin)-.19);
          }
          const faces=entry?.faces;
          if (!faces) continue;
          for (const k of faces) {
            if (data[k + 11]) continue; // thin bridge rails only block walking
            if (data[k + 10] < low || data[k + 9] > high) continue;
            readTriangle(k);
            for (const point of corners) {
              ray.origin.copy(point);
              if (ray.intersectTriangle(a, b, d, false, hit)) {
                distance = Math.min(distance, hit.distanceTo(point) - 0.22);
              }
            }
          }
        }
      }
      return Math.max(0, distance);
    }

    return { to3D, toMap, fromLonLat, height, indexCourts, indexPier, approach, blocked, wheelClear, landing, cameraDistance, correctRoute, dispose: () => cells.clear() };
  }

  window.PixelWorld3D = { create };
})();
