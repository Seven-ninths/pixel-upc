(() => {
  'use strict';

  // One batch per primitive, shared by all actors. Feet are on y=0, forward is +Z.
  const TAU = Math.PI * 2;
  const sides = [-1, 1];
  const clamp = x => Math.min(1, Math.max(0, x));
  const skinTones = [0xf1c4a1, 0xe7ad7e, 0xc5815d, 0xf4c6a9, 0xd89a70];
  const hairTones = [0x29202b, 0x332834, 0x502e23, 0x263243, 0x472d30, 0x201e25];
  const pantsTones = [0x2d415d, 0x394e68, 0x454453, 0x384554, 0x78675c];
  const bagTones = [0x2b4357, 0xd19b55, 0x4b695d, 0x885166, 0x535778, 0x723f37];
  const ink = 0x202839, cream = 0xfff5df, gold = 0xffc445;

  // Travel is accelerated for campus-scale distances. Share a bounded visual
  // cadence with the audio layer, in full strides or pedal rotations per second.
  function playerCadence(speed, cycling) {
    if (cycling) return Math.min(1.55, speed * 0.095);
    if (speed <= 5) return Math.min(speed / 1.16, 1.25 * Math.sqrt(speed / 5));
    return Math.min(1.65, 1.25 + (speed - 5) * 0.1);
  }

  function seedFor(id) {
    const text = String(id);
    let hash = 2166136261;
    for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
    return hash >>> 0;
  }

  function create(T, scene) {
    const root = new T.Group();
    root.name = '校园生活 · 同学、猫与车辆';
    scene.add(root);
    const poses = new Map(), colors = new Map(), batches = [];
    const matte = new T.MeshStandardMaterial({ roughness: 0.86, metalness: 0.02 });
    const bright = new T.MeshBasicMaterial();
    const tint = new T.Color();
    const shadowPixels = new Uint8Array(32 * 32 * 4);
    for (let i = 0; i < 32 * 32; i++) {
      const r2 = ((i % 32 - 15.5) ** 2 + ((i >> 5) - 15.5) ** 2) / 248;
      shadowPixels.set([255, 255, 255, Math.round(225 * clamp(1 - r2) ** 1.5)], 4 * i);
    }
    const shadowMap = new T.DataTexture(shadowPixels, 32, 32);
    shadowMap.magFilter = T.LinearFilter;
    shadowMap.minFilter = T.LinearFilter;
    shadowMap.needsUpdate = true;
    const shadowMat = new T.MeshBasicMaterial({
      transparent: true, opacity: 0.54, depthWrite: false, map: shadowMap,
      polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    });

    // Bevel the silhouettes without loading an external character or texture.
    function blockGeometry(cabin = false) {
      const base = new T.BoxGeometry(1, 1, 1, 3, 3, 3);
      const p = base.attributes.position;
      const edge = v => Math.sign(v) * (Math.abs(v) > 0.4 ? 0.5 : 0.37);
      for (let i = 0; i < p.count; i++) {
        const x = edge(p.getX(i)), y = edge(p.getY(i)), z = edge(p.getZ(i));
        const factor = Math.sqrt((Math.abs(x) === 0.5) + (Math.abs(y) === 0.5) + (Math.abs(z) === 0.5));
        const cut = v => Math.abs(v) < 0.5 ? v : Math.sign(v) * (0.37 + 0.13 / factor);
        const top = cabin ? cut(y) + 0.5 : 0;
        p.setXYZ(i, cut(x) * (1 - 0.14 * top), cut(y), cut(z) * (1 - 0.36 * top) - top * 0.04);
      }
      const flat = base.toNonIndexed();
      base.dispose();
      flat.computeVertexNormals();
      return flat;
    }

    function resize(batch, size) {
      const old = batch.mesh;
      const mesh = new T.InstancedMesh(batch.geometry, batch.material, size);
      mesh.name = batch.name;
      mesh.castShadow = mesh.receiveShadow = batch.material === matte;
      mesh.frustumCulled = false; // The caller culls actors before submitting them.
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      mesh.setColorAt(0, tint);
      mesh.instanceColor.setUsage(T.DynamicDrawUsage);
      mesh.count = 0;
      if (old) {
        mesh.instanceMatrix.array.set(old.instanceMatrix.array);
        mesh.instanceColor.array.set(old.instanceColor.array);
        mesh.count = old.count;
        root.remove(old);
        old.dispose();
      }
      root.add(mesh);
      batch.mesh = mesh;
    }

    function batch(name, geometry, capacity, material = matte) {
      const result = { name, geometry, material };
      resize(result, capacity);
      batches.push(result);
      return result;
    }
    const block = batch('轮廓', blockGeometry(), 512);
    const box = batch('衣饰与细节', new T.BoxGeometry(), 512);
    const wheel = batch('车轮', new T.CylinderGeometry(0.5, 0.5, 1, 12), 192);
    const cabin = batch('车窗', blockGeometry(true), 48);
    const tire = batch('自行车胎', new T.TorusGeometry(0.294, 0.027, 6, 28), 2);
    const ear = batch('猫耳', new T.ConeGeometry(0.5, 1, 4, 1, false, Math.PI / 4), 24);
    const contacts = batch('接触阴影', new T.PlaneGeometry(), 96, shadowMat);
    const ring = batch('附近互动', new T.RingGeometry(0.46, 0.5, 48), 4, bright);
    const lamp = batch('反光片', new T.BoxGeometry(), 192, bright);

    const euler = new T.Euler(), rotation = new T.Quaternion(), scale = new T.Vector3();
    const point = new T.Vector3(), temp = new T.Matrix4(), bones = [];
    let cursor, detailed;
    function transform(out, parent, x, y, z, rx, ry, rz, w, h, d) {
      rotation.setFromEuler(euler.set(rx, ry, rz, 'YXZ'));
      out.compose(point.set(x, y, z), rotation, scale.set(w, h, d));
      return parent ? out.premultiply(parent) : out;
    }
    function bone(parent, x, y, z, rx = 0, ry = 0, rz = 0, size = 1) {
      const matrix = bones[cursor++] ?? (bones[cursor - 1] = new T.Matrix4());
      return transform(matrix, parent, x, y, z, rx, ry, rz, size, size, size);
    }
    function shape(batch, parent, color, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0, shade = 1) {
      if (batch === block && !detailed) batch = box;
      const size = batch.mesh.instanceMatrix.count;
      if (batch.mesh.count >= size) resize(batch, size * 2);
      const mesh = batch.mesh, index = mesh.count++;
      if (!colors.has(color)) colors.set(color, new T.Color(color));
      mesh.setColorAt(index, tint.copy(colors.get(color)).multiplyScalar(shade));
      mesh.setMatrixAt(index, transform(temp, parent, x, y, z, rx, ry, rz, w, h, d));
    }
    function bar(parent, color, x, y, z, endY, endZ, width, depth = width, type = block) {
      const dy = endY - y, dz = endZ - z;
      shape(type, parent, color, x, y + dy / 2, z + dz / 2, width, Math.hypot(dy, dz) + 0.009, depth, Math.atan2(dz, dy));
    }
    function shadow(parent, width, depth, offset = 0) {
      shape(contacts, parent, 0x17263a, 0, 0.026, offset, width, depth, 1, -Math.PI / 2);
    }

    function bicycle(base, pose) {
      const paint = 0xf3ab3b, metal = 0xb6cfce;
      for (const end of sides) {
        const axle = bone(base, 0, 0.321, end * 0.53, pose.roll);
        shape(tire, axle, ink, 0, 0, 0, 1, 1, 1, 0, Math.PI / 2);
        for (let i = 0; i < 6; i++) shape(box, axle, metal, 0, 0, 0, 0.012, 0.56, 0.009, i * Math.PI / 6);
        shape(wheel, axle, ink, 0, 0, 0, 0.08, 0.13, 0.08, 0, 0, Math.PI / 2);
      }
      bar(base, paint, 0, 0.32, -0.53, 0.31, 0, 0.046);
      bar(base, paint, 0, 0.32, -0.53, 0.72, -0.13, 0.04);
      bar(base, paint, 0, 0.31, 0, 0.79, -0.15, 0.053);
      bar(base, paint, 0, 0.31, 0, 0.69, 0.43, 0.068);
      bar(base, paint, 0, 0.69, 0.43, 0.64, -0.12, 0.042);
      bar(base, metal, 0, 0.32, 0.53, 1.04, 0.395, 0.048);
      shape(block, base, ink, 0, 0.794, -0.145, 0.18, 0.06, 0.245);
      shape(block, base, metal, 0, 1.04, 0.395, 0.575, 0.035, 0.035);
      shape(lamp, base, cream, 0, 0.85, 0.448, 0.076, 0.052, 0.053);
      shape(lamp, base, 0xff6641, 0, 0.721, -0.205, 0.074, 0.054, 0.04);
      for (const side of sides) {
        shape(block, base, ink, side * 0.242, 1.04, 0.395, 0.116, 0.052, 0.054);
        const y = 0.31 + side * 0.128 * Math.sin(pose.phase);
        const z = side * 0.128 * Math.cos(pose.phase);
        bar(base, ink, side * 0.067, 0.31, 0, y, z, 0.027);
        shape(box, base, ink, side * 0.124, y, z, 0.133, 0.03, 0.083);
      }
    }

    function backpack(torso, bag, player) {
      shape(block, torso, ink, 0, 0.264, -0.166, 0.359, 0.408, 0.108);
      shape(block, torso, bag, 0, 0.26, -0.221, 0.359, 0.397, 0.168);
      if (!detailed) return;
      for (const s of sides) {
        shape(block, torso, ink, s * 0.133, 0.344, 0.138, 0.049, 0.264, 0.033, 0, 0, s * 0.13);
        shape(block, torso, ink, s * 0.132, 0.486, 0, 0.052, 0.042, 0.283);
        shape(box, torso, bag, s * 0.139, 0.293, 0.159, 0.039, 0.029, 0.012);
      }
      shape(block, torso, ink, 0, 0.481, -0.204, 0.121, 0.052, 0.043);
      shape(block, torso, bag, 0, 0.179, -0.315, 0.302, 0.151, 0.076, 0, 0, 0, 0.77);
      shape(box, torso, ink, 0, 0.235, -0.355, 0.266, 0.013, 0.01);
      shape(box, torso, gold, 0.09, 0.219, -0.365, 0.016, 0.037, 0.01);
      if (player) {
        shape(block, torso, 0x264863, 0, 0.351, -0.308, 0.12, 0.112, 0.024);
        for (const s of sides) shape(box, torso, cream, s * 0.026, 0.356, -0.323, 0.015, 0.054, 0.009);
        shape(box, torso, cream, 0, 0.328, -0.323, 0.051, 0.014, 0.009);
      } else shape(box, torso, cream, 0, 0.348, -0.308, 0.089, 0.045, 0.015);
    }

    function face(head, skin, hair, style, glasses, blink) {
      shape(block, head, skin, 0, 0, 0, 0.406, 0.398, 0.371);
      shape(block, head, hair, 0, 0.137, -0.016, 0.454, 0.181, 0.432);
      shape(block, head, hair, 0, 0.012, -0.118, 0.438, 0.289, 0.218);
      if (style === 1 || style === 3) {
        shape(block, head, hair, 0, -0.1, -0.17, 0.429, 0.31, 0.141);
        if (style === 3) shape(block, head, hair, 0, 0.19, -0.213, 0.188, 0.177, 0.203, 0.4);
      }
      if (!detailed) return;
      for (const side of sides) {
        shape(block, head, skin, side * 0.201, -0.057, 0, 0.053, 0.089, 0.075);
        shape(block, head, hair, side * 0.196, 0.026, 0.089, 0.05, style === 1 ? 0.34 : 0.129, 0.124);
        shape(block, head, ink, side * 0.089, -0.035, 0.187, 0.034, blink ? 0.009 : 0.052, 0.014);
        if (!blink) shape(box, head, cream, side * 0.089 - 0.005, -0.023, 0.196, 0.01, 0.011, 0.006);
        shape(box, head, hair, side * 0.09, 0.024, 0.189, 0.056, 0.012, 0.009, 0, 0, side * 0.06);
        shape(box, head, 0xce7960, side * 0.129, -0.084, 0.185, 0.046, 0.014, 0.006);
        if (glasses) {
          for (const k of sides) {
            shape(box, head, ink, side * 0.091, -0.033 + k * 0.05, 0.205, 0.13, 0.01, 0.01);
            shape(box, head, ink, side * 0.091 + k * 0.061, -0.033, 0.205, 0.01, 0.098, 0.01);
          }
        }
      }
      if (glasses) shape(box, head, ink, 0, -0.023, 0.205, 0.056, 0.012, 0.009);
      shape(block, head, hair, -0.052, 0.109, 0.182, 0.273, 0.118, 0.078, 0.03, 0, 0.21);
      shape(block, head, hair, 0.139, 0.094, 0.169, 0.113, 0.112, 0.08, 0, 0, -0.29);
      shape(block, head, hair, -0.031, 0.203, -0.01, 0.277, 0.077, 0.308, 0, 0.18, 0.13);
      shape(box, head, 0x843d37, 0, -0.12, 0.187, 0.048, 0.012, 0.007);
      for (const s of sides) shape(box, head, 0x843d37, s * 0.028, -0.114, 0.187, 0.014, 0.012, 0.007);
    }

    function person(base, a, pose, time) {
      const entity = a.entity || a;
      const player = a.kind === 'player', bike = !!a.cycling;
      const seed = pose.seed;
      const skin = entity.skin || (player ? 0xe7ad7e : skinTones[seed % skinTones.length]);
      const hair = entity.hair || (player ? 0x241e20 : hairTones[(seed >>> 3) % hairTones.length]);
      const shirt = entity.color || entity.shirt || 0x50859a;
      const pants = player ? 0x2d4058 : pantsTones[(seed >>> 6) % pantsTones.length];
      const bag = player ? 0xe28241 : bagTones[(seed >>> 11) % bagTones.length];
      const clock = time + seed % 31;
      const phase = pose.phase, weight = pose.weight;
      const sprint = pose.sprint;
      const lean = bike ? 0.235 : weight * (0.054 + 0.134 * sprint);
      const swing = bike ? 0 : weight * Math.cos(phase);
      const hipY = bike ? 0.89 : 0.742 - Math.cos(phase * 2) * (0.025 + 0.024 * sprint) * weight;
      const hipZ = bike ? -0.149 : 0;
      const breath = Math.sin(clock * 2.64) * 0.005 * (1 - weight);
      const torso = bone(base, 0, hipY, hipZ, lean, -0.085 * swing, 0.028 * swing);
      shadow(base, bike ? 1.05 : 0.94, bike ? 2.36 : 0.89);
      if (bike) bicycle(base, pose);
      shape(block, torso, pants, 0, 0.03, 0, 0.373, 0.171, 0.255);
      shape(block, torso, shirt, 0, 0.289 + breath, 0, 0.423, 0.43, 0.289);
      shape(block, torso, skin, 0, 0.51, 0, 0.181, 0.14, 0.165);
      if (detailed) {
        shape(block, torso, shirt, 0, 0.099, 0, 0.425, 0.05, 0.29, 0, 0, 0, 0.71);
        shape(block, torso, cream, 0, 0.497, 0.068, 0.205, 0.043, 0.17);
        shape(box, torso, cream, 0.07, 0.355, 0.145, 0.067, 0.037, 0.011);
      }
      if (player || seed % 4 !== 0) backpack(torso, bag, player);
      const head = bone(torso, 0, 0.744 + breath, 0.013, -lean * 0.8, 0.067 * swing + Math.sin(clock * 0.8) * (1 - weight) * 0.12);
      face(head, skin, hair, player ? 0 : (seed >>> 14) % 4, !player && seed % 5 === 1, clock % 4.3 < 0.11);
      for (const side of sides) {
        // Keep a planted shoe moving backwards at travel speed until toe-off.
        const u = (phase / TAU + (side < 0 ? 0.5 : 0)) % 1;
        const contact = 0.56 - 0.16 * sprint;
        const flight = Math.max(0, (u - contact) / (1 - contact));
        const lift = Math.sin(flight * Math.PI);
        const reach = contact * pose.stride * 0.5 * weight;
        const footZ = bike ? side * 0.128 * Math.cos(phase) - 0.035
          : reach * (u < contact ? 1 - 2 * u / contact : 2 * flight * flight * (3 - 2 * flight) - 1);
        const ankleY = bike ? 0.418 + side * 0.128 * Math.sin(phase) : 0.095 + (0.12 + sprint * 0.115) * lift * weight;
        const x = side * (bike ? 0.127 : 0.102);
        // Analytic two-link knee, shared by walking, running and pedals.
        const dy = hipY - ankleY, dz = footZ - hipZ;
        const leg = bike ? 0.375 : 0.324 + weight * 0.033;
        const bend = Math.sqrt(Math.max(0, leg ** 2 / (dy * dy + dz * dz) - 0.25));
        const ky = (hipY + ankleY) / 2 + dz * bend;
        const kz = (hipZ + footZ) / 2 + dy * bend;
        bar(base, pants, x, hipY, hipZ, ky, kz, 0.164, 0.191);
        bar(base, pants, x, ky, kz, ankleY, footZ, 0.138, 0.152);
        const shoe = bone(base, x, ankleY, footZ, bike ? 0 : Math.cos(flight * Math.PI) * lift * 0.43 * weight);
        shape(block, shoe, player ? 0x25405c : shirt, 0, -0.029, 0.048, 0.163, 0.092, 0.276);
        shape(block, shoe, cream, 0, -0.074, 0.049, 0.169, 0.042, 0.282);
        if (detailed) shape(box, shoe, cream, 0, 0.011, 0.11, 0.092, 0.016, 0.05);
        const ax = side * 0.25;
        let ay = 0.412, az = 0, ey, ez, hy, hz;
        if (bike) {
          ay = hipY + Math.cos(lean) * 0.412;
          az = hipZ + Math.sin(lean) * 0.412;
          hy = 1.04;
          hz = 0.395;
          const elbow = Math.sqrt(Math.max(0, 0.298 ** 2 / ((hy - ay) ** 2 + (hz - az) ** 2) - 0.25));
          ey = (ay + hy) / 2 - (hz - az) * elbow;
          ez = (az + hz) / 2 + (hy - ay) * elbow;
        } else {
          const upper = -swing * side * (0.42 + 0.31 * sprint) - 0.09 - 0.26 * sprint;
          const lower = upper + 0.2 + sprint * 0.92;
          ey = ay - 0.268 * Math.cos(upper);
          ez = 0.268 * Math.sin(upper);
          hy = ey - 0.244 * Math.cos(lower);
          hz = ez + 0.244 * Math.sin(lower);
        }
        const arm = bike ? base : torso;
        bar(arm, shirt, ax, ay, az, ey, ez, 0.14, 0.157);
        bar(arm, player || seed % 3 ? shirt : skin, ax, ey, ez, hy, hz, 0.121, 0.128);
        shape(block, arm, skin, ax, hy, hz, 0.118, 0.14, 0.119);
        if (detailed) shape(block, arm, cream, ax, ay * 0.28 + ey * 0.72, az * 0.28 + ez * 0.72,
          0.143, 0.03, 0.163, Math.atan2(ez - az, ey - ay));
      }
    }

    function cat(base, a, pose, time) {
      const fur = a.entity?.color || 0xe39c5c;
      const clock = time + pose.seed % 13;
      const bob = 0.012 * pose.weight * Math.cos(2 * pose.phase);
      const body = bone(base, 0, 0.232 + bob, 0);
      shadow(base, 0.59, 0.92);
      shape(block, body, fur, 0, 0, 0, 0.236, 0.217, 0.452);
      shape(block, body, cream, 0, -0.024, 0.185, 0.194, 0.184, 0.107);
      if (a.entity?.found) {
        shape(block, body, 0x2697a0, 0, 0.065, 0.187, 0.241, 0.046, 0.155);
        shape(block, body, gold, 0, 0.036, 0.267, 0.038, 0.039, 0.024);
      }
      for (const side of sides) {
        for (const end of sides) {
          const cycle = pose.phase + (side === end ? Math.PI : 0);
          const step = Math.sin(cycle) * pose.weight;
          const lift = Math.max(0, Math.cos(cycle)) * 0.065 * pose.weight;
          const z = end * 0.147, foot = z + step * 0.074;
          bar(base, fur, side * 0.072, 0.184 + bob, z, 0.045 + lift, foot, 0.078, 0.089);
          shape(block, base, cream, side * 0.072, 0.03 + lift, foot + 0.01, 0.084, 0.06, 0.105);
        }
      }
      const head = bone(body, 0, 0.146, 0.205, 0.04 * Math.sin(clock * 2.4), Math.sin(clock * 1.23) * (1 - pose.weight) * 0.46);
      shape(block, head, fur, 0, 0, 0, 0.283, 0.226, 0.224);
      for (const s of sides) {
        shape(ear, head, fur, s * 0.089, 0.133, -0.009, 0.143, 0.126, 0.161, -0.12, 0, -s * 0.22);
        if (detailed) {
          shape(ear, head, 0xe18e83, s * 0.089, 0.126, 0.027, 0.085, 0.086, 0.099, -0.12, 0, -s * 0.22);
          shape(block, head, ink, s * 0.073, -0.003, 0.111, 0.031, clock % 3.84 < 0.1 ? 0.009 : 0.039, 0.013);
          shape(block, head, cream, s * 0.027, -0.048, 0.116, 0.071, 0.051, 0.041);
          shape(box, head, fur, s * 0.035, 0.082, 0.11, 0.014, 0.041, 0.009, 0, 0, s * 0.1, 0.53);
          for (const n of sides) shape(box, head, 0x654e44, s * 0.118, -0.055 + n * 0.011, 0.117,
            0.117, 0.004, 0.005, 0, 0, s * n * 0.13);
          shape(block, body, fur, 0, 0.085, -0.06 + s * 0.063, 0.21, 0.057, 0.044, 0, 0, 0, 0.62);
        }
      }
      shape(block, head, 0xb45852, 0, -0.027, 0.139, 0.035, 0.021, 0.012);
      let tail = bone(body, 0, 0.029, -0.19, -0.93 - pose.weight * 0.22, 0.46 * Math.sin(clock * 2.6));
      for (let i = 0; i < 5; i++) {
        shape(block, tail, i === 4 ? cream : fur, 0, 0.04, 0, 0.065, 0.103, 0.065, 0, 0, 0, i % 2 ? 0.62 : 1);
        tail = bone(tail, 0, 0.081, 0, i === 3 ? -0.67 : 0.385, 0, Math.sin(clock * 2.6 - i * 0.38) * 0.142);
      }
    }

    function car(base, a, pose) {
      const paint = a.entity?.color || 0x7998a6;
      const hatch = pose.seed % 2 === 1;
      const roof = hatch ? 1.511 : 1.397;
      shadow(base, 3.02, 5.92);
      shape(block, base, ink, 0, 0.399, 0, 1.722, 0.33, 3.991);
      shape(block, base, paint, 0, 0.675, 0, 1.786, 0.624, 4.03);
      shape(cabin, base, 0x304e64, 0, (roof + 0.92) / 2, -0.155, 1.705, roof - 0.92, hatch ? 2.85 : 2.65);
      shape(block, base, paint, 0, roof, -0.264, 1.493, 0.106, hatch ? 1.89 : 1.757);
      shape(box, base, ink, 0, 0.544, 2.016, 0.781, 0.178, 0.022);
      for (const side of sides) {
        shape(lamp, base, 0xffefba, side * 0.558, 0.755, 1.957, 0.414, 0.12, 0.148);
        shape(lamp, base, 0xe64a3d, side * 0.546, 0.745, -1.957, 0.438, 0.131, 0.148);
        for (const end of sides) {
          shape(wheel, base, 0x232838, side * 0.822, 0.321, end * 1.267, 0.644, 0.238, 0.644, 0, 0, Math.PI / 2);
          if (detailed) {
            shape(wheel, base, 0xc4d0cf, side * 0.822, 0.321, end * 1.267, 0.409, 0.257, 0.409, 0, 0, Math.PI / 2);
            shape(box, base, ink, side * 0.952, 0.321, end * 1.267, 0.016, 0.084, 0.361, pose.roll);
            shape(block, base, ink, side * 0.894, 0.834, end * 0.521 - 0.362, 0.029, 0.047, 0.166);
          }
        }
        if (detailed) {
          shape(block, base, paint, side * 0.939, 1.026, 0.778, 0.217, 0.119, 0.179);
          shape(box, base, 0x255b90, 0, 0.548, side * 2.036, 0.422, 0.109, 0.026);
          shape(box, base, paint, side * 0.786, (roof + 0.94) / 2, -0.239,
            0.076, roof - 0.906, 0.129, 0, 0, side * 0.223);
        }
      }
    }

    const bounds = new T.Sphere();
    function update({ actors, dt, time, camera, frustum }) {
      for (const b of batches) b.mesh.count = 0;
      const delta = Math.max(0, Math.min(0.1, dt || 0));
      const blend = 1 - Math.exp(-delta * 14);
      for (const a of actors) {
        const key = a.id;
        let pose = poses.get(key);
        if (!pose) {
          const seed = seedFor(key);
          pose = { seed, phase: a.kind === 'player' ? 0 : (seed % 97) * TAU / 97,
            weight: 0, speed: 0, roll: 0, detailed: true };
          poses.set(key, pose);
        }
        const isCar = a.kind === 'car', isCat = a.kind === 'cat', player = a.kind === 'player';
        const limit = (isCar ? 48 : isCat ? 17 : 23) + (pose.detailed ? 3 : 0);
        const rangeSq = camera ? camera.position.distanceToSquared(a) : 0;
        detailed = pose.detailed = player || a.highlight || rangeSq <= limit * limit;
        const speed = a.moving ? Math.abs(a.speed ?? (isCar ? 8 : 1.4)) : 0;
        pose.speed += (speed - pose.speed) * blend;
        pose.weight += ((speed > 0.025 ? 1 : 0) - pose.weight) * blend;
        pose.sprint = player ? clamp((pose.speed - 5) / 4) : clamp((pose.speed - 1.6) / 1.45);
        pose.stride = a.cycling ? 3.7 : isCat ? 0.32 : 1.16 + 0.61 * pose.sprint;
        const cadence = player ? playerCadence(speed, a.cycling)
          : Math.min(isCat ? 3.6 : 2.3, pose.speed / pose.stride);
        pose.phase = (pose.phase + TAU * delta * cadence) % TAU;
        if (player && !a.cycling && pose.weight < 0.04 && !a.moving) pose.phase = 0;
        const rollingSpeed = a.cycling ? cadence * pose.stride : speed;
        pose.roll = (pose.roll + delta * rollingSpeed / 0.321) % TAU;
        // Advance poses even when the actor is offscreen, without building its parts.
        if (frustum && !player) {
          bounds.center.set(a.x, a.y + 1, a.z);
          bounds.radius = isCar ? 4 : 2.5;
          if (!frustum.intersectsSphere(bounds)) continue;
        }
        cursor = 0;
        const size = player || isCar || isCat || a.cycling ? 1 : 0.928 + (pose.seed % 12) * 0.011;
        const base = bone(null, a.x, a.y, a.z, 0, a.yaw || 0, 0, size);
        if (isCar) car(base, a, pose);
        else if (isCat) cat(base, a, pose, time);
        else person(base, a, pose, time);
        if (a.highlight) {
          const span = (isCat ? 0.9 : 1.32) + 0.04 * Math.sin(time * 4);
          shape(ring, base, gold, 0, 0.048, 0, span, span, 1, -Math.PI / 2);
        }
      }
      for (const { mesh } of batches) {
        mesh.visible = mesh.count > 0;
        if (!mesh.visible) continue;
        for (const attr of [mesh.instanceMatrix, mesh.instanceColor]) {
          attr.clearUpdateRanges();
          attr.addUpdateRange(0, mesh.count * attr.itemSize);
          attr.needsUpdate = true;
        }
      }
    }

    function dispose() {
      scene.remove(root);
      for (const b of batches) {
        b.mesh.dispose();
        b.geometry.dispose();
      }
      for (const material of [matte, bright, shadowMat]) material.dispose();
      shadowMap.dispose();
      colors.clear();
      poses.clear();
    }
    return { update, dispose };
  }

  window.PixelActors3D = { create, playerCadence };
})();
