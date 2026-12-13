// Indoor dioramas are local game scenes. All academic actions remain in student-ui.js.
(() => {
  'use strict';
  let renderer, active;
  const clamp = (x, low, high) => Math.max(low, Math.min(high, x));
  const gx = x => (x - 192) / 32;
  const gz = y => (y - 96) / 18;
  const shirts = ['#467884', '#965566', '#487864', '#c68646', '#7285a1', '#91553f'];
  const binders = ['#456a74', '#d88a58', '#e8bc65', '#f0dbc0', '#627d59', '#984e44'];

  // Batch the miniature furniture and people by primitive type. A moving player
  // gets a separate group so a step only changes their transform.
  function build(T, scene, options, resources) {
    const { kind, place, session, standing, profile, time, desks } = options;
    const exam = kind === 'exam';
    const classroom = exam || kind === 'classroom';
    const keep = object => { resources.add(object); return object; };
    const cube = keep(new T.BoxGeometry());
    const pot = keep(new T.CylinderGeometry(0.5, 0.39, 1, 10));
    const leaf = keep(new T.IcosahedronGeometry(0.5, 0));
    const material = keep(new T.MeshLambertMaterial());
    const marker = keep(new T.MeshBasicMaterial());
    const dummy = new T.Object3D();
    let instances = new Map();
    function add(shape, color, x, y, z, w, h, d, spin = 0, lit = true) {
      const key = shape.id + '/' + lit;
      if (!instances.has(key)) instances.set(key, { shape, lit, parts: [] });
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, spin, 0);
      dummy.scale.set(w, h, d);
      dummy.updateMatrix();
      instances.get(key).parts.push([dummy.matrix.clone(), new T.Color(color)]);
    }
    const box = (...args) => add(cube, ...args);
    function batch(group) {
      for (const { shape, lit, parts } of instances.values()) {
        const mesh = keep(new T.InstancedMesh(shape, lit ? material : marker, parts.length));
        parts.forEach(([matrix, color], i) => {
          mesh.setMatrixAt(i, matrix);
          mesh.setColorAt(i, color);
        });
        mesh.castShadow = mesh.receiveShadow = lit;
        group.add(mesh);
      }
      instances = new Map();
    }
    function picture(x, y, z, w, h, paint, rotation = 0) {
      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil(w * 148);
      canvas.height = Math.ceil(h * 148);
      const ctx = canvas.getContext('2d');
      paint(ctx, canvas.width, canvas.height);
      const map = keep(new T.CanvasTexture(canvas));
      map.colorSpace = T.SRGBColorSpace;
      map.anisotropy = 4;
      const plane = new T.Mesh(keep(new T.PlaneGeometry(w, h)), keep(new T.MeshBasicMaterial({ map })));
      plane.position.set(x, y, z);
      plane.rotation.y = rotation;
      scene.add(plane);
    }
    const ivory = '#ffefd6', wood = '#b47542', oak = '#edbb7a', ink = '#244c4b', iron = '#55616a';
    const night = Number(time.slice(0, 2)) >= 19 || Number(time.slice(0, 2)) < 6;
    const plant = (x, y, z, size) => {
      add(pot, '#c0734f', x, y + size * 0.22, z, size * 0.52, size * 0.44, size * 0.52);
      for (let i = 0; i < 6; i++) {
        const angle = i * Math.PI / 3;
        add(leaf, ['#45745f', '#739d58', '#608445'][i % 3], x + Math.sin(angle) * size * 0.18,
          y + size * (0.61 + (i % 2) * 0.1), z + Math.cos(angle) * size * 0.18, size * 0.38,
          size * (0.52 + i * 0.05), size * 0.33, angle);
      }
    };
    // Cutaway shell, alternating floor boards and a row of glazed windows.
    box('#765039', 0, -0.19, 0, 12.38, 0.31, 7.43);
    box('#b48458', 0, -0.11, 0, 12.4, 0.09, 7.45);
    for (let i = 0; i < 20; i++) {
      const z = -3.42 + i * 0.36;
      box(['#daba8f', '#ebcb9e', '#e6c598', '#edcfa7'][i % 4], 0, -0.035, z, 12.1, 0.07, 0.351);
    }
    for (const [color, center, h] of [[ivory, 1.7, 3.4], ['#83af9e', 0.57, 1.14], [ink, 1.15, 0.075], [wood, 0.08, 0.16], ['#d99a57', 3.43, 0.1]]) {
      const depth = color === ivory ? 0.17 : 0.22;
      box(color, 0, center, -3.61, 12.38, h, depth);
      box(color, -6.1, center, 0, depth, h, 7.35);
    }
    for (let i = 0; i < 3; i++) {
      const z = i * 2.31 - 2.23;
      box('#618e88', -5.96, 2.05, z, 0.1, 2.1, 2.06);
      picture(-5.897, 2.07, z, 1.94, 1.94, (c, w, h) => {
        const sky = c.createLinearGradient(0, 0, 0, h);
        sky.addColorStop(0, night ? '#17324b' : '#92caeb');
        sky.addColorStop(1, night ? '#57759e' : '#fffbd9');
        c.fillStyle = sky;
        c.fillRect(0, 0, w, h);
        for (let j = 0; j < 16; j++) {
          c.fillStyle = night ? '#294850' : ['#699789', '#96bf83', '#538679'][(j + i) % 3];
          c.beginPath();
          c.arc(j * 23, h - 39 + Math.cos(i * 4 + j) * 24, 46, 0, Math.PI * 2);
          c.fill();
        }
      }, Math.PI / 2);
      for (const dz of [-0.96, 0, 0.96]) box(ivory, -5.87, 2.06, z + dz, 0.09, 2.05, 0.06);
      box(ivory, -5.86, 2.45, z, 0.1, 0.055, 2);
      box('#f7dec4', -5.81, 1.07, z, 0.31, 0.1, 2.14);
      if (!night) {
        for (const dz of [-0.47, 0.47]) box('#ffe8b5', -4.65, 0.004, z + dz, 2.45, 0.006, 0.76, -0.06);
      }
    }
    plant(-5.28, 0, -2.79, 1.33);
    plant(5.43, 0, -2.96, 1.2);
    // The room clock follows the very same time used for attendance.
    box(ink, 4.96, 2.59, -3.44, 0.81, 0.81, 0.12);
    picture(4.96, 2.59, -3.37, 0.71, 0.71, (c, w, h) => {
      const [hour, minute] = time.split(':').map(Number);
      c.fillStyle = '#fff7dd';
      c.fillRect(0, 0, w, h);
      c.translate(w / 2, h / 2);
      c.fillStyle = ink;
      for (let j = 0; j < 12; j++) {
        c.fillRect(-1.6, -h * 0.46, 3.2, h * 0.08);
        c.rotate(Math.PI / 6);
      }
      for (const [angle, length] of [[(hour + minute / 60) * Math.PI / 6, 0.26], [minute * Math.PI / 30, 0.36]]) {
        c.save();
        c.rotate(angle);
        c.fillRect(-2, -h * length, 4, h * length + 4);
        c.restore();
      }
    });
    function board(title, subtitle, color = '#234d44', y = 2.06, height = 1.84) {
      box(wood, 0, y, -3.42, 7.06, height + 0.16, 0.16);
      picture(0, y, -3.327, 6.9, height, (c, w, h) => {
        c.fillStyle = color;
        c.fillRect(0, 0, w, h);
        c.fillStyle = '#fff7d7';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.font = 'bold ' + Math.floor(h * (subtitle ? 0.4 : 0.65)) + 'px "Microsoft YaHei",sans-serif';
        c.fillText(title, w / 2, h * (subtitle ? 0.36 : 0.53), w * 0.91);
        if (subtitle) {
          c.fillStyle = '#ccecd4';
          c.font = '500 ' + Math.floor(h * 0.22) + 'px "Microsoft YaHei",sans-serif';
          c.fillText(subtitle, w / 2, h * 0.77, w * 0.91);
        }
      });
      box(oak, 0, y - height / 2 - 0.07, -3.28, 7.18, 0.08, 0.31);
      box('#523f38', 2.51, y - height / 2 + 0.022, -3.22, 0.28, 0.1, 0.15);
    }
    function person(x, z, shirt, skin, hair, seated, face, variation = 0) {
      const y = seated ? -0.27 : 0;
      for (const side of [-1, 1]) {
        const dx = x + side * 0.108;
        box('#3c4854', dx, seated ? 0.27 : 0.35, z + face * (seated ? 0.19 : 0), 0.17, seated ? 0.43 : 0.57, 0.18);
        box('#403739', dx, 0.065, z + face * (seated ? 0.23 : 0.04), 0.18, 0.13, 0.27);
        box(shirt, x + side * 0.267, y + 0.91, z, 0.13, 0.34, 0.22);
        box(skin, x + side * 0.267, y + 0.715, z + face * (seated ? 0.15 : 0), 0.117, seated ? 0.15 : 0.21, seated ? 0.38 : 0.16);
        box('#2d2320', dx, y + 1.337, z + face * 0.216, 0.048, 0.07, 0.02);
      }
      box(shirt, x, y + 0.83, z, 0.43, 0.59, 0.31);
      box(skin, x, y + 1.33, z, 0.46, 0.45, 0.43);
      box(hair, x, y + 1.546, z - face * 0.012, 0.495, 0.17, 0.48);
      box(hair, x, y + 1.37, z - face * 0.173, 0.49, variation % 3 === 1 ? 0.54 : 0.27, 0.14);
      if (variation % 3 === 2) box(hair, x, y + 1.48, z - face * 0.31, 0.21, 0.27, 0.18);
    }
    function desk(x, z, w, d, h = 0.76) {
      for (const dx of [-1, 1]) for (const dz of [-1, 1]) {
        box(iron, x + dx * (w / 2 - 0.11), h / 2, z + dz * (d / 2 - 0.09), 0.069, h, 0.069);
      }
      box(wood, x, h - 0.1, z, w - 0.09, 0.13, d - 0.045);
      box(oak, x, h - 0.02, z, w, 0.08, d);
    }
    function chair(x, z, face, color = '#649080') {
      box(iron, x, 0.21, z, 0.25, 0.42, 0.2);
      box(color, x, 0.449, z, 0.49, 0.1, 0.46);
      box(color, x, 0.68, z - face * 0.24, 0.51, 0.44, 0.075);
    }
    function papers(x, z, index) {
      box(lessonColor(index), x, 0.794, z, 0.54, 0.03, 0.36, 0.045);
      box('#fff6da', x, 0.817, z, 0.5, 0.018, 0.33, 0.045);
      box('#74604e', x, 0.829, z, 0.012, 0.01, 0.32, 0.045);
      box('#466d8b', x + 0.34, 0.805, z, 0.025, 0.024, 0.3, 0.23);
    }
    function lessonColor(index) { return binders[index % binders.length]; }
    const openSeats = [];
    // Keep hit areas in model space so they follow the camera at every zoom
    // and resolution. The label points to one of the actual tabletop objects.
    let hotspot;
    function markItem(name, x, y, z, w, h, d) {
      if (!options.interaction?.run) return;
      const anchor = new T.Vector3(x, y, z);
      hotspot = { name, anchor, bounds: new T.Box3().setFromCenterAndSize(anchor, new T.Vector3(w, h, d)) };
    }
    let player, sitting;
    if (classroom) {
      board(exam ? '期末考试' : session?.title || '课间休息',
        exam ? session?.title : session?.lesson?.title || session?.room || '唐岛湾校区');
      box(wood, 0, 0.46, -2.89, 1.65, 0.92, 0.58);
      box(oak, 0, 0.93, -2.89, 1.76, 0.1, 0.66);
      box('#33444b', 0.25, 1.14, -2.98, 0.52, 0.35, 0.05);
      box('#5e7777', 0.25, 1, -2.82, 0.52, 0.05, 0.31);
      person(-1.42, -2.87, '#37506b', '#e7aa83', '#413731', false, 1);
      desks.forEach(({ x, y }, index) => {
        const dx = gx(x + 21.5), dz = gz(y + 5.5);
        const free = index % 4 === 1;
        desk(dx, dz, 1.36, 0.61);
        chair(dx, dz + 0.54, -1, free ? '#df8d32' : '#638976');
        if (free) openSeats.push({ x: dx, z: dz + 0.54, index });
        else person(dx, dz + 0.54, shirts[index % 6], '#efb98c', index % 2 ? '#514039' : '#302d33', true, -1, index);
        papers(dx, dz, index);
        if (!exam && index % 3 === 0) add(pot, '#8abaaa', dx - 0.51, 0.92, dz - 0.11, 0.119, 0.25, 0.119);
      });
      standing.slice(0, 5).forEach((p, i) => person(1.92 + i * 0.77, 3.18, p.color, '#ecba94', '#352c31', false, -1, i));
    } else if (kind === 'dorm') {
      board('学 生 公 寓', '唐岛湾校区', '#385563', 2.08, 1.61);
      for (const [i, x] of [-4.3, -1.6, 1.6, 4.3].entries()) {
        const z = 0.17;
        for (const dx of [-0.86, 0.86]) for (const dz of [-1.77, 1.77]) box(ink, x + dx, 1.27, z + dz, 0.086, 2.54, 0.086);
        box(wood, x, 1.91, z, 1.85, 0.14, 3.66);
        box(ivory, x, 2.026, z, 1.77, 0.15, 3.56);
        box(['#659691', '#cf8e6b', '#668bac', '#abb57f'][i], x, 2.162, z + 0.41, 1.78, 0.21, 2.36);
        box('#fff7dc', x, 2.197, z - 1.18, 1.25, 0.18, 0.65);
        if (i === 2) markItem('床铺', x, 2.23, z, 1.78, 0.55, 3.56);
        for (const dx of [-0.86, 0.86]) box(ink, x + dx, 2.5, z, 0.063, 0.068, 3.58);
        for (let j = 0; j < 6; j++) box(iron, x + 0.66, j * 0.32 + 0.22, z + 1.78, 0.42, 0.061, 0.083);
        box(iron, x + 0.43, 1, z + 1.78, 0.061, 2, 0.083);
        desk(x, z + 0.58, 1.65, 0.8);
        box('#33434b', x, 1.15, z + 0.42, 0.86, 0.59, 0.09);
        box('#8ec7ca', x, 1.15, z + 0.47, 0.75, 0.51, 0.024, 0, false);
        chair(x - 0.13, z + 1.32, -1);
      }
      person(0, 2.76, profile.shirt, profile.skin, profile.hair, false, -1);
    } else {
      const library = kind === 'library';
      if (library) {
        for (let s = 0; s < 5; s++) {
          const x = (s - 2) * 1.88;
          box('#885c3d', x, 1.11, -3.16, 1.84, 2.22, 0.25);
          for (let i = 0; i < 5; i++) {
            const y = 0.1 + i * 0.43;
            box(oak, x, y, -2.98, 1.82, 0.065, 0.54);
            for (let j = 0; j < 12; j++) {
              const h = 0.23 + ((j * 13 + i + s) % 6) * 0.021;
              box(lessonColor(j * 5 + i * 2 + s), x - 0.77 + j * 0.14, y + 0.04 + h / 2, -2.92, 0.119, h, 0.27);
            }
          }
        }
        board('静 心 阅 读', '', '#3f6260', 2.65, 0.75);
      } else {
        board('自选餐区     面食     饮品', '', '#a15534', 2.58, 0.89);
        box('#63867b', 0, 0.55, -2.19, 9.24, 1.1, 0.87);
        box('#f0c691', 0, 1.13, -2.19, 9.38, 0.12, 0.96);
        for (let i = 0; i < 11; i++) {
          const x = i * 0.78 - 3.9;
          box(iron, x, 1.219, -2.11, 0.68, 0.12, 0.5);
          box(['#d68549', '#7aa44b', '#f7d678'][i % 3], x, 1.28, -2.11, 0.55, 0.08, 0.39);
        }
        for (const x of [-3.5, 0, 3.5]) person(x, -2.96, ivory, '#e9b98d', '#382721', false, 1);
      }
      for (const [i, x] of [-3.58, 0, 3.58].entries()) for (const z of [-0.31, 1.99]) {
        desk(x, z, 2.55, 1.06);
        if (library) {
          box(ink, x, 1, z, 0.06, 0.44, 0.06);
          box('#437969', x, 1.27, z, 0.87, 0.19, 0.24);
          box('#fffacc', x, 1.165, z, 0.76, 0.06, 0.18, 0, false);
        }
        for (const face of [-1, 1]) {
          const dx = x - face * 0.45;
          chair(dx, z - face * 0.77, face);
          const mine = i === 1 && z > 0 && face === -1;
          if (mine) person(dx, z + 0.77, profile.shirt, profile.skin, profile.hair, true, -1);
          else if ((face === -1) === (i % 2 === 0)) person(dx, z - face * 0.77, shirts[i + 2], '#ebb687', '#362e34', true, face, i);
          // Slide the player's tray or notebook out from behind their head.
          const itemX = mine && options.interaction ? dx + 0.32 : dx;
          const itemZ = z - face * 0.21;
          if (mine) markItem(library ? '笔记本' : '餐盘', itemX, library ? 0.84 : 0.94, itemZ, 1, 0.39, 0.6);
          if (library) papers(itemX, itemZ, i);
          else {
            box('#866554', itemX, 0.8, itemZ, 0.86, 0.05, 0.42);
            add(pot, ivory, itemX, 0.875, itemZ, 0.344, 0.14, 0.344);
            add(leaf, '#e99b48', itemX, 0.97, itemZ, 0.27, 0.14, 0.27);
          }
        }
      }
    }
    batch(scene);
    if (classroom) {
      function avatar(seated) {
        const group = new T.Group();
        person(0, 0, profile.shirt, profile.skin, profile.hair, seated, -1);
        const tip = seated ? 1.68 : 1.93;
        add(leaf, '#ffcf48', 0, tip, 0, 0.39, 0.42, 0.39, 0, false);
        if (!seated) add(pot, '#ffe89c', 0, 0.024, 0, 0.76, 0.015, 0.76, 0, false);
        batch(group);
        scene.add(group);
        return group;
      }
      player = avatar(false);
      sitting = avatar(true);
    }
    const hemisphere = new T.HemisphereLight(night ? 0xe7efff : 0xfff9ee, 0xfadfca, 1.95);
    const sun = keep(new T.DirectionalLight(night ? 0xffedd2 : 0xfff3d6, 1.81));
    sun.position.set(-2.6, 9, 4.1);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.normalBias = 0.018;
    Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 0.5, far: 26 });
    sun.shadow.camera.updateProjectionMatrix();
    scene.add(hemisphere, sun);
    return { openSeats, player, sitting, hotspot };
  }

  function close() {
    if (!active) return;
    const { frame, dialog, observer, controller, resources } = active;
    active = null;
    observer?.disconnect();
    controller.abort();
    frame.remove();
    dialog.classList.remove('with-room3d');
    for (const item of resources) item.dispose();
    renderer?.renderLists.dispose();
  }

  function open(content, options) {
    const T = window.PixelEngine?.THREE;
    if (!T || !document.body.classList.contains('is-3d')) return false;
    close();
    const { place, session, time, position, canWalk, kind } = options;
    const dialog = content.closest('dialog');
    const frame = document.createElement('figure');
    frame.className = 'room3d-frame';
    frame.innerHTML = '<figcaption><span></span><time></time></figcaption>' +
      '<div class="room3d-viewport"></div><footer><span></span></footer>';
    frame.querySelector('figcaption span').textContent = [place, session?.room].filter(Boolean).join(' · ');
    frame.querySelector('time').textContent = time;
    const host = frame.querySelector('.room3d-viewport');
    const footer = frame.querySelector('footer');
    const hint = footer.querySelector('span');
    const controller = new AbortController();
    const resources = new Set();
    active = { frame, dialog, controller, resources };
    try {
      renderer ??= new T.WebGLRenderer({ alpha: true, antialias: true });
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = T.PCFSoftShadowMap;
      renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
      const canvas = renderer.domElement;
      canvas.style.cursor = '';
      canvas.tabIndex = 0;
      host.append(canvas);
      dialog.classList.add('with-room3d');
      content.append(frame);
      const scene = new T.Scene();
      const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 64);
      const { openSeats, player, sitting, hotspot } = build(T, scene, options, resources);
      const pose = player ? (position.pose ??= {}) : {};
      const reset = () => { pose.azimuth = 0.295; pose.altitude = 0.568; };
      if (pose.azimuth === undefined) reset();
      if (kind === 'exam' && position.seat === undefined) position.seat = openSeats[1].index;
      const block = new T.Box3();
      const pointer = new T.Vector2();
      const ray = new T.Raycaster();
      const plane = new T.Plane(new T.Vector3(0, 1, 0), 0);
      const target = new T.Vector3();
      const atSeat = () => openSeats.find(seat => seat.index === position.seat);
      let seatButton, prompt;
      function draw() {
        if (controller.signal.aborted || !host.clientWidth || !host.clientHeight) return;
        const w = host.clientWidth, h = host.clientHeight;
        const ratio = renderer.getPixelRatio();
        if (canvas.width !== Math.floor(w * ratio) || canvas.height !== Math.floor(h * ratio)) renderer.setSize(w, h, false);
        const depth = 21 * Math.cos(pose.altitude);
        camera.position.set(depth * Math.sin(pose.azimuth), 21 * Math.sin(pose.altitude), depth * Math.cos(pose.azimuth));
        camera.lookAt(0, 0, 0);
        camera.updateMatrixWorld();
        // Fit the cutaway itself, including its raised back and left walls.
        block.makeEmpty();
        for (const x of [-6.22, 6.22]) for (const z of [-3.75, 3.75]) {
          for (const y of [-0.36, x < 0 || z < 0 ? 3.56 : 1.76]) {
            block.expandByPoint(target.set(x, y, z).applyMatrix4(camera.matrixWorldInverse));
          }
        }
        const mid = block.getCenter(new T.Vector3());
        const size = block.getSize(new T.Vector3());
        const half = 0.523 * Math.max(size.y, size.x * h / w);
        camera.left = mid.x - half * w / h;
        camera.right = mid.x + half * w / h;
        camera.top = mid.y + half;
        camera.bottom = mid.y - half;
        camera.updateProjectionMatrix();
        if (prompt) {
          target.copy(hotspot.anchor).project(camera);
          const x = (1 + target.x) * w / 2, y = (1 - target.y) * h / 2;
          const margin = prompt.offsetWidth / 2 + 6;
          const center = clamp(x, margin, w - margin);
          prompt.style.left = center + 'px';
          prompt.style.top = y + 'px';
          prompt.style.setProperty('--pin-x', (x - center) + 'px');
        }
        if (player) {
          const seat = atSeat();
          player.visible = !seat;
          sitting.visible = Boolean(seat);
          if (seat) sitting.position.set(seat.x, 0, seat.z);
          else player.position.set(gx(position.x), 0, gz(position.y));
          seatButton.textContent = seat ? '离座' : '入座';
        }
        renderer.render(scene, camera);
      }
      function addButton(label, action) {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = label;
        button.addEventListener('click', () => {
          action();
          draw();
          canvas.focus({ preventScroll: true });
        }, { signal: controller.signal });
        footer.append(button);
        return button;
      }
      function walk(x, y) {
        if (!canWalk(x, y)) return;
        Object.assign(position, { x, y, seat: null });
        draw();
      }
      function aim(event) {
        const bounds = canvas.getBoundingClientRect();
        pointer.set((event.clientX - bounds.left) * 2 / bounds.width - 1,
          1 - (event.clientY - bounds.top) * 2 / bounds.height);
        ray.setFromCamera(pointer, camera);
      }
      function pick(event) {
        if (!player && !hotspot) return;
        aim(event);
        if (hotspot) {
          if (ray.ray.intersectsBox(hotspot.bounds)) options.interaction.run();
          return;
        }
        for (const seat of openSeats) {
          const hit = ray.ray.intersectBox(block.set(
            new T.Vector3(seat.x - 0.62, 0.05, seat.z - 0.86),
            new T.Vector3(seat.x + 0.62, 0.85, seat.z + 0.25)), target);
          if (hit) {
            position.seat = seat.index;
            draw();
            return;
          }
        }
        if (ray.ray.intersectPlane(plane, target)) walk(target.x * 32 + 192, target.z * 18 + 96);
      }
      if (player) {
        hint.textContent = '点过道移动，点橙色空座入座';
        seatButton = addButton('入座', () => { position.seat = atSeat() ? null : openSeats[1].index; });
      } else if (hotspot) {
        hint.textContent = '点标记处的' + hotspot.name + '或提示操作，拖动旋转';
        prompt = document.createElement('button');
        prompt.className = 'room3d-interact';
        prompt.type = 'button';
        prompt.textContent = options.interaction.label;
        host.append(prompt);
      } else hint.textContent = '拖动查看室内陈设';
      addButton('视角回正', reset);
      canvas.setAttribute('aria-label', place + '，拖动旋转视角。' + (player ? '聚焦后可用方向键移动，点击橙色座椅入座。' : ''));
      const on = (type, fn) => canvas.addEventListener(type, fn, { signal: controller.signal });
      let drag = null, suppressTap = false;
      function startDrag(event) {
        if (drag || event.button !== 0) return;
        suppressTap = false;
        event.currentTarget.focus({ preventScroll: true });
        event.currentTarget.setPointerCapture(event.pointerId);
        drag = { id: event.pointerId, x: event.clientX, y: event.clientY, ...pose };
      }
      function rotate(event) {
        if (!drag && hotspot && event.currentTarget === canvas && event.pointerType === 'mouse') {
          aim(event);
          canvas.style.cursor = ray.ray.intersectsBox(hotspot.bounds) ? 'pointer' : '';
        }
        if (event.pointerId !== drag?.id) return;
        const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
        if (!drag.moved && Math.hypot(dx, dy) < 5) return;
        drag.moved = true;
        pose.azimuth = clamp(drag.azimuth - dx * 0.005, -0.42, 0.98);
        pose.altitude = clamp(drag.altitude + dy * 0.005, 0.29, 1.27);
        draw();
      }
      function endDrag(event) {
        if (event.pointerId !== drag?.id) return;
        suppressTap = drag.moved || Math.hypot(event.clientX - drag.x, event.clientY - drag.y) >= 5;
        drag = null;
        if (!suppressTap && event.currentTarget === canvas) pick(event);
      }
      function cancelDrag(event) {
        if (drag?.id === event.pointerId) {
          drag = null;
          suppressTap = true;
        }
      }
      for (const surface of prompt ? [canvas, prompt] : [canvas]) {
        for (const [event, fn] of Object.entries({ pointerdown: startDrag, pointermove: rotate,
          pointerup: endDrag, pointercancel: cancelDrag, lostpointercapture: cancelDrag })) {
          surface.addEventListener(event, fn, { signal: controller.signal });
        }
      }
      if (prompt) prompt.addEventListener('click', event => {
        if (!suppressTap || event.detail === 0) options.interaction.run();
      }, { signal: controller.signal });
      if (player) on('keydown', event => {
        const directions = { arrowleft: [-6, 0], arrowright: [6, 0], arrowup: [0, -6], arrowdown: [0, 6],
          a: [-6, 0], d: [6, 0], w: [0, -6], s: [0, 6] };
        const move = directions[event.key.toLowerCase()];
        if (!move) return;
        event.preventDefault();
        walk(position.x + move[0], position.y + move[1]);
      });
      active.observer = new ResizeObserver(draw);
      active.observer.observe(host);
      draw();
      return true;
    } catch (error) {
      console.warn('室内 3D 预览不可用，保留原有活动面板。', error);
      close();
      return false;
    }
  }

  window.PixelRooms3D = { open, close };
})();
