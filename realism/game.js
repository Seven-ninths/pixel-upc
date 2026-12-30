(() => {
  'use strict';

  const world = window.PixelCampusView;
  const view = window.PixelView;
  const byId = id => document.getElementById(id);
  const scene = byId('scene');
  const canvas3d = byId('scene3d');
  const settings = byId('view-options');
  document.addEventListener('toggle', event => {
    if (event.target instanceof HTMLDialogElement && event.target.open && three) spatial.mute();
  }, true);
  const modeButton = byId('mode-toggle');
  const status = byId('status');
  let statusTimer;
  function announce(message, timeout = 5500) {
    clearTimeout(statusTimer);
    status.textContent = message;
    if (message) statusTimer = setTimeout(() => { status.textContent = ''; }, timeout);
  }
  const curtain = byId('loading3d');
  let spatial = null;
  let three = false;
  let loading = false;
  let pending = null;
  let conversation = null;
  const readPref = key => { try { return localStorage.getItem('pixel-upc-realism-' + key); } catch { return null; } };
  const writePref = (key, value) => { try { localStorage.setItem('pixel-upc-realism-' + key, value); } catch {} };
  const map = byId('full-map');
  const mapDialog = byId('map-dialog');
  const zoomIn = byId('zoom-in');
  const zoomOut = byId('zoom-out');
  const landmarkSelect = byId('landmark-select');
  const landmarkCard = byId('landmark-card');
  const walkStart = byId('walk-start');
  const mapTeleport = byId('map-teleport');
  const chatDialog = byId('chat-dialog');
  const photoDialog = byId('photo-dialog');
  const helpDialog = byId('help-dialog');
  const miniMap = byId('mini-map');
  const fullscreen = byId('fullscreen-button');
  const locationName = byId('location-name');
  const player = { ...world.spawn, dir: 'up', moving: false };
  const radius = world.geo.unitsPerMeter * 1.1;
  let sceneDirty = true;
  let travel = null;
  let navigator;
  let nearby = null;
  let arrival = null;
  let mapStop = null;
  let openedLandmark = null;
  let selectedPoint = null;
  let previewRoute = null;
  let sceneProjection;
  let studentUi;
  let bikeActive = false;
  const landmarks = window.PixelLandmarks.flatMap(details => {
    const location = world.labels.find(label => label.name === details.name);
    return location ? [{ ...location, ...details }] : [];
  });
  const venueInfo = {
    '南教楼': '在这里上高等数学。打开学生手册查看本周的上课时间，到教学楼前可以进入教室、挑选座位并参加课堂活动。',
    '工科楼A': '这里是游戏里程序设计基础的上课地点。到楼前查看本日的课程安排，学期末也要留意考试时间。',
    '19号学生公寓': '学生模式中的住处。晚上回到这里休息，睡到第二天可以恢复精力，也可以看看室友的消息。',
    '唐岛湾餐厅': '课后可以在这里吃正餐、买零食或补充日用品。记得查看生活费和饥饿程度。',
    '荟萃苑餐厅': '位于生活区的用餐地点。学生模式中可以在此用餐、购买日用品，或和同学相约吃饭。',
    '玉兰苑餐厅': '学生模式中的用餐地点。两节课之间可以来这里吃一顿饭，也可以只买一份零食。',
    '学苑餐厅': '学生模式中的用餐地点。购买正餐、零食和生活用品的花费会记入本学期的生活开销。',
  };
  const landmarkNames = new Set(landmarks.map(landmark => landmark.name));
  const venues = new Set(['19号学生公寓', '玉兰苑餐厅', '学苑餐厅', ...window.PixelStudentGame.courses.map(item => item.landmark)]);
  const mapDestinations = [...landmarks, ...world.labels.filter(label => (label.entrance || venues.has(label.name)) && !landmarkNames.has(label.name))];
  const areas = [
    ['南门', '滨海入口'], ['荟萃广场', '生活区'], ['体育馆', '文体区'],
    ['子元广场', '教学区'], ['讲堂群', '教学区'], ['图书馆东馆', '东馆一带'],
  ].flatMap(([name, area]) => {
    const label = world.labels.find(item => item.name === name);
    return label ? [{ ...label, area }] : [];
  });
  // A building name is enough for directions, but doesn't establish a door
  // or an interaction. Only draw the extra locations when selected or zoomed in.
  const selectable = new Map(mapDestinations.map(item => [item.name, item]));
  const teaching = [], residences = [], shops = [];
  for (const item of world.labels) {
    const name = item.name;
    const group = /^(工科楼[A-E]|南堂|南教楼|文理楼|讲堂群|逸夫实验楼|基础实验楼群(D区)?)$/.test(name)
      ? teaching : /^(\d+号学生公寓|研究生公寓\d+号楼|留学生与培训生综合楼)$/.test(name) ? residences : null;
    if (!group) continue;
    if (!selectable.has(name)) selectable.set(name, item);
    group.push(selectable.get(name));
  }
  const byNumber = new Intl.Collator('zh-CN', { numeric: true });
  residences.sort((a, b) => byNumber.compare(a.name, b.name));
  teaching.sort((a, b) => byNumber.compare(a.name, b.name));
  for (const item of residences) areas.push({ ...item, area: item.name.startsWith('研究生') ? '研究生公寓区' : '生活区' });
  for (const item of teaching) areas.push({ ...item, area: '教学区' });
  const buildings = new Set([...teaching, ...residences]);
  const extraBuildings = [...buildings].filter(item => !mapDestinations.includes(item));
  const extraStops = new Set([...extraBuildings, ...world.cycleParking]);
  for (const item of world.cycleParking) selectable.set(item.name, item);
  const expandedMarkers = [...mapDestinations, ...extraStops];
  const makeOption = item => new Option(item.name, item.name);
  for (const item of mapDestinations) {
    if (item.shop) shops.push(item);
    else if (!buildings.has(item)) landmarkSelect.add(makeOption(item));
  }
  for (const [label, items] of [['教学楼与实验楼', teaching], ['学生公寓', residences], ['校园店铺与服务', shops], ['自行车停放点', world.cycleParking]]) {
    const group = document.createElement('optgroup');
    group.label = label;
    for (const item of items) group.append(makeOption(item));
    landmarkSelect.append(group);
  }

  const { collisionAt, inCampus, obstacles, enclosing, closestEdge } = window.PixelCollision.create(world, radius);

  function blocked(x, y) {
    return Boolean(collisionAt(x, y));
  }

  function roadNavigator() {
    navigator ??= window.PixelNavigation.build(world, blocked);
    return navigator;
  }

  const activities = window.PixelActivities.create(world, blocked);
  const life = window.PixelLife.create(world, blocked, roadNavigator());
  const makeLandmarkTarget = landmark => ({
    landmark,
    footprints: obstacles.filter(shape => shape.name === landmark.name),
    approach: roadNavigator().landing(landmark),
  });
  const landmarkTargets = landmarks.map(makeLandmarkTarget);
  const shopTargets=world.shops.map(makeLandmarkTarget);
  const studentTargets = new Map();
  const seasonNames = { spring: '春', summer: '夏', autumn: '秋', winter: '冬' };
  const modalOpen = () => loading || settings.open || mapDialog.open || chatDialog.open || photoDialog.open || helpDialog.open || studentUi?.open;

  function switchView(enabled, remember = true) {
    clearInput();
    document.body.classList.remove('clean-view');
    three = enabled;
    loading = false;
    curtain.hidden = true;
    document.body.classList.toggle('is-3d', three);
    canvas3d.hidden = !three;
    byId('world-labels').hidden = !three;
    byId('camera-actions').hidden = !three;
    scene.hidden = three;
    modeButton.textContent = three ? '切换 2D' : '进入 3D';
    byId('walk-fast').hidden = !three;
    if (!three) {
      delete player.bearing;
      spatial?.suspend();
    } else {
      spatial.reset(player);
      if (travel && !travelTo(travel.target)) {
        stopTravel();
        announce('切换视角后没有找到可用的步行路线。');
      }
      spatial.sound(byId('audio3d').checked);
    }
    activities.setSpatial(three);
    if (remember) writePref('view', three ? '3d' : '2d');
    lastFrame = undefined;
    resize();
    updateCampusHud();
  }

  function failed3D(error) {
    console.warn('3D 校园未能显示', error);
    try { spatial?.dispose(); }
    catch (cleanupError) { console.warn('三维场景清理未完成', cleanupError); }
    pending = spatial = null;
    switchView(false, false);
    announce(error.message + '。已切换 2D，可点「进入 3D」重试。', 11000);
  }

  async function enter3D(remember = true, walk = null) {
    if (three || loading) return;
    loading = true;
    clearInput();
    curtain.hidden = false;
    announce('');
    const progress = (value, task) => {
      byId('load-meter').value = value;
      byId('load-state').textContent = task;
    };
    progress(6, '正在准备三维校园…');
    try {
      if (!window.PixelScene3D) throw Error('三维漫游文件不完整，请全部解压游戏');
      pending ??= window.PixelScene3D.create({
        canvas: canvas3d, world, progress, blocked, destinations: mapDestinations,
        selectStudent(person) { if (three && !modalOpen()) talk(person); },
        lost() { if (three) failed3D(Error('显卡连接中断')); },
      });
      spatial = await pending;
      if (!loading) return;
      spatial.quality(byId('quality').value);
      const start=walk && !studentUi.active && !travel && spatial.walkStart(walk);
      if (start && !blocked(start.x,start.y)) {
        Object.assign(player,start);
        activities.resetPosition?.(player);
        changeSeason('winter');
        life.setWeather('clear');
        life.seek(walk==='library'?1220:576);
        spatial.toggleCamera();
        updateLocation();
      }
      switchView(true, remember);
    } catch (error) {
      pending = null;
      if (loading) failed3D(error);
    }
  }

  function visitSouthGate() {
    announce('');
    stopTravel();
    arrival = null;
    nearby = null;
    showLandmark(null);
    Object.assign(player, world.spawn, { dir: 'up', moving: false });
    if (three) { delete player.bearing; spatial.reset(player); }
    activities.resetPosition?.(player);
    sceneDirty = true;
    updateLocation();
  }

  function updateLocation() {
    let closest;
    let nearest = world.width * 0.061;
    for (const label of world.labels) {
      const distance = Math.hypot(label.x - player.x, label.y - player.y);
      if (distance < nearest) {
        closest = label;
        nearest = distance;
      }
    }
    const nearestLandmark = findLandmark(player);
    const venue = findTarget(player, studentTargets.values());
    if (mapStop && Math.hypot(player.x - mapStop.x, player.y - mapStop.y) > 4 * world.geo.unitsPerMeter)
      mapStop = null;
    const name = mapStop?.name || (nearestLandmark?.shop && nearestLandmark.name) || venue?.name || nearestLandmark?.name || closest?.name || '唐岛湾校区';
    if (name !== locationName.textContent) locationName.textContent = name;
    if (openedLandmark) {
      byId('landmark-student-action').hidden = !studentUi?.availableAt(openedLandmark.name) || !studentIsNear(openedLandmark.name);
    }
    if (nearestLandmark === nearby) return;
    nearby = nearestLandmark;
    if (nearby) activities.visit(nearby.name);
  }

  function proximity(point, { landmark, footprints, approach }) {
    if (landmark.shop) return approach ?
      Math.hypot(point.x-approach.x,point.y-approach.y)/(4.15*world.geo.unitsPerMeter) : Infinity;
    let score = approach ? Math.hypot(point.x - approach.x, point.y - approach.y) / 8 : Infinity;
    if (footprints.length) {
      for (const shape of footprints) {
        if (!enclosing(shape, point.x, point.y, 6)) continue;
        score = Math.min(score, Math.sqrt(closestEdge(shape, point.x, point.y).distance) / 6);
      }
    } else {
      score = Math.min(score, Math.hypot(point.x - landmark.x, point.y - landmark.y) / 18);
    }
    return score;
  }

  function findTarget(point, targets) {
    let closest = null;
    let best = 1;
    for (const target of targets) {
      const score = proximity(point, target);
      if (score < best) {
        best = score;
        closest = target.landmark;
      }
    }
    return closest;
  }

  function findLandmark(point) {
    const shop=findTarget(point,shopTargets);
    if (shop) return shop;
    if (arrival && !arrival.landmark.shop && Math.hypot(point.x - arrival.x, point.y - arrival.y) < 12) return arrival.landmark;
    if (arrival && point === player) arrival = null;
    return findTarget(point, landmarkTargets);
  }

  function studentIsNear(name) {
    const target = studentTargets.get(name) || landmarkTargets.find(item => item.landmark.name === name);
    return Boolean(target && proximity(player, target) < 1);
  }

  function questPoint() {
    const task = studentUi?.objective;
    if (!task) return null;
    const target = studentTargets.get(task.place) || landmarkTargets.find(item => item.landmark.name === task.place);
    return target?.approach || target?.landmark || null;
  }

  function trackMission() {
    if (modalOpen() || !studentUi?.active) return;
    if (travel && travel.target.name === studentUi.objective?.place && !studentIsNear(travel.target.name)) return;
    stopTravel();
    showLandmark(null);
    studentUi.track();
  }

  let missionText = '';
  function refreshMission() {
    const plan = studentUi?.mission;
    const task = plan?.current;
    const hud = byId('quest-hud');
    hud.hidden = !task;
    document.body.classList.toggle('has-quest', !!task);
    if (!task) return;
    const onRoute = travel?.target.name === task.place;
    const near = studentIsNear(task.place);
    const point = questPoint();
    const gap = point ? Math.ceil(Math.hypot(player.x - point.x, player.y - point.y) / world.geo.unitsPerMeter) : 0;
    const heading = '主线 ' + plan.count + '/' + plan.tasks.length + '   ·   ' + task.time + '   ·   ' + task.place;
    const action = near ? (task.type === 'photo' ? '拍照 P' : '进入 E') : onRoute ? '导航中' : '前往 Q';
    const hint = !near && !onRoute && gap ? action + ' · ' + gap + ' m' : action;
    const key = heading + task.title + hint;
    if (key !== missionText) {
      byId('quest-chapter').textContent = heading;
      byId('quest-task').textContent = task.title;
      byId('quest-go').textContent = hint;
      byId('quest-go').disabled = onRoute && !near;
      missionText = key;
    }
  }

  function studentPlace() {
    return findTarget(player, studentTargets.values())?.name || findLandmark(player)?.name || '';
  }

  function arriveAt(landmark) {
    arrival = { x: player.x, y: player.y, landmark };
    nearby = landmark;
    if (landmark.summary) activities.visit(landmark.name);
    locationName.textContent = landmark.name;
  }

  function linksFor(sources) {
    return sources.map(source => {
      const link = document.createElement('a');
      link.href = source.url;
      link.textContent = source.name;
      link.target = '_blank';
      link.rel = 'noopener';
      return link;
    });
  }

  function showLandmark(landmark) {
    openedLandmark = landmark;
    landmarkCard.hidden = !landmark;
    if (!landmark) return;
    byId('landmark-student-action').hidden = !studentUi?.availableAt(landmark.name) || !studentIsNear(landmark.name);
    if (landmark.summary) activities.visit(landmark.name);
    byId('landmark-name').textContent = landmark.name;
    byId('landmark-summary').textContent = landmark.summary || venueInfo[landmark.name];
    byId('landmark-sources').replaceChildren(...linksFor(landmark.sources || []));
    const details = (landmark.details || []).map(detail => {
      const paragraph = document.createElement('p');
      paragraph.textContent = detail;
      return paragraph;
    });
    byId('landmark-details').replaceChildren(...details);
    updateLandmarkImage(landmark);
    byId('landmark-content').scrollTop = 0;
  }

  function updateLandmarkImage(landmark) {
    const image = byId('landmark-image');
    const credit = byId('landmark-image-credit');
    const showIllustration = () => {
      if (openedLandmark !== landmark) return;
      image.onerror = null;
      if (three && spatial) {
        image.alt = landmark.name + '附近的三维校园场景';
        image.src = spatial.capture().toDataURL('image/jpeg', .86);
        credit.href = 'https://www.720yun.com/vr/f83jzgyOea6';
        credit.textContent = '三维场景截图 · 模型影像参考全景石大';
        return;
      }
      image.alt = landmark.name + '的校区地图局部示意';
      image.src = view.landmarkIllustration(world, landmark, activities.season);
      credit.href = 'https://www.openstreetmap.org/copyright';
      credit.textContent = '校区地图局部示意 · © OpenStreetMap 贡献者';
    };
    image.hidden = false;
    credit.hidden = false;
    const photo = landmark.image;
    if (!photo?.src) {
      showIllustration();
      return;
    }
    function showPhoto() {
      if (openedLandmark !== landmark) return;
      image.onerror = showIllustration;
      image.alt = photo.alt || landmark.name;
      image.src = photo.src;
      credit.href = photo.source || landmark.sources[0]?.url;
      credit.textContent = photo.credit || '图片来源';
    }
    if (/^https?:\/\//.test(photo.src)) {
      showIllustration();
      const pendingPhoto = new Image();
      pendingPhoto.onload = showPhoto;
      pendingPhoto.src = photo.src;
    } else {
      showPhoto();
    }
  }

  function stopTravel() {
    if (!travel) return;
    travel = null;
    sceneDirty = true;
    byId('walk-bar').hidden = true;
  }

  function remainingMeters(route = travel.route, next = travel.next) {
    let distance = 0, last = player;
    for (let i = next; i < route.length; i++) {
      const point = route[i];
      distance += Math.hypot(point.x - last.x, point.y - last.y);
      last = point;
    }
    return distance / world.geo.unitsPerMeter;
  }

  // Keep navigation, its time estimate and fast-forward on the same metres/second scale.
  const paces = {
    slow:   { walk: 1.12, run: 3.1, auto: 4, bike: 7, sprint: 10 },
    normal: { walk: 1.55, run: 4.35, auto: 8, bike: 12, sprint: 16 },
    fast:   { walk: 2.12, run: 6.2, auto: 13, bike: 18, sprint: 23 },
  };
  const paceSelect = byId('pace3d');
  const savedPace = readPref('pace3d');
  paceSelect.value = Object.hasOwn(paces, savedPace) ? savedPace : 'normal';
  let speeds = paces[paceSelect.value];
  paceSelect.addEventListener('change', () => {
    speeds = paces[paceSelect.value];
    writePref('pace3d', paceSelect.value);
  });
  function commuteSpeed() { return bikeActive ? speeds.bike : speeds.auto; }

  byId('walk-fast').addEventListener('click', () => {
    if (!three || !travel || modalOpen()) return;
    const meters = remainingMeters();
    const destination = travel.target;
    const seconds = meters / commuteSpeed();
    const start = { ...player };
    const walked = [];
    followRoute(seconds + 0.01, walked);
    const actual = walked.reduce((result, p, i) => {
      const last = i ? walked[i - 1] : start;
      return result + Math.hypot(p.x - last.x, p.y - last.y);
    }, 0);
    life.update(0, life.absoluteMinutes + actual / world.geo.unitsPerMeter / commuteSpeed() / 20);
    studentUi.tick();
    activities.resetPosition(player);
    spatial.reset(player, destination);
    sceneDirty = true;
    updateLocation();
    updateCampusHud();
  });

  function startTravel() {
    const target = selectedDestination();
    const message = byId('map-route-message');
    if (!target) return;
    if (!travelTo(target, previewRoute)) {
      message.textContent = '这里暂时没有查到到达该地标的地面步行路线。';
      return;
    }
    message.textContent = '';
    mapDialog.close();
    if (three) canvas3d.focus({preventScroll:true});
  }

  function planRoute(target) {
    const route = roadNavigator().route(player, target, three ? spatial.approach : undefined);
    if (!route?.length) return null;
    return three ? spatial.correctRoute(route) : route;
  }

  function travelTo(target, route = planRoute(target)) {
    if (!route?.length) return false;
    announce('');
    travel = { target, route, next: 0 };
    arrival = null;
    nearby = null;
    showLandmark(null);
    byId('walk-destination').textContent = '沿路前往 ' + target.name;
    byId('walk-bar').hidden = false;
    clearInput();
    sceneDirty = true;
    return true;
  }

  function studentRoute(name) {
    const target = landmarks.find(landmark => landmark.name === name) || world.labels.find(label => label.name === name);
    return Boolean(target && travelTo(target));
  }

  function studentHome(name) {
    const destination = studentTargets.get(name)?.approach;
    if (!destination) return;
    stopTravel();
    arrival = null;
    nearby = null;
    Object.assign(player, destination, { dir: 'up', moving: false });
    if (three) spatial.reset(player, studentTargets.get(name)?.landmark);
    activities.resetPosition?.(player);
    sceneDirty = true;
    updateLocation();
  }

  function restoreStudentPosition(position) {
    if (!position || blocked(position.x, position.y)) return;
    Object.assign(player, position, { moving: false });
    if (three) spatial.reset(player);
    activities.resetPosition?.(player);
  }

  function selectedDestination() {
    return selectable.get(landmarkSelect.value) || selectedPoint;
  }

  function teleport() {
    const target = selectedDestination();
    if (!target) return;
    const destination = roadNavigator().landing(target);
    if (!destination) {
      byId('map-route-message').textContent = '这个位置附近没有可落脚的校内道路。';
      return;
    }
    stopTravel();
    clearInput();
    Object.assign(player, three ? spatial.landing(destination) : destination, { dir: 'up', moving: false });
    if (three) spatial.reset(player, target);
    activities.resetPosition?.(player);
    mapDialog.close();
    if (three) canvas3d.focus({preventScroll:true});
    showLandmark(null);
    nearby = null;
    arrival = null;
    mapStop = extraStops.has(target) ? { name: target.name, x: player.x, y: player.y } : null;
    if (target.summary) arriveAt(target);
    else updateLocation();
    sceneDirty = true;
    announce('已到达' + (selectable.has(target.name) ? target.name + '附近。' : '所选地点附近。'));
  }

  function routeLine() {
    return travel ? [player, ...travel.route.slice(travel.next)] : [];
  }

  const pressed = new Set();
  const touching = new Map();
  const joystick = byId('joystick');
  const joystickThumb = byId('joystick-thumb');
  const jumpButton = byId('jump-button');
  function tryJump() {
    if (three && !modalOpen() && !bikeActive && !conversation) spatial.jump();
  }
  // A separate pointer leaves the movement stick captured by the other thumb.
  jumpButton.addEventListener('pointerdown', event => {
    if (event.button !== 0) return;
    event.preventDefault();
    tryJump();
  });
  jumpButton.addEventListener('click', event => {
    if (event.detail === 0) tryJump();
  });
  const stick = { pointer: null, x: 0, y: 0 };
  const movement = new Map([
    ['w', 'up'], ['arrowup', 'up'], ['a', 'left'], ['arrowleft', 'left'],
    ['s', 'down'], ['arrowdown', 'down'], ['d', 'right'], ['arrowright', 'right'],
  ]);

  function clearInput() {
    spatial?.brake();
    spatial?.cancelJump();
    pressed.clear();
    touching.clear();
    resetStick();
  }

  function resetStick() {
    Object.assign(stick, { pointer: null, x: 0, y: 0 });
    if (joystickThumb) joystickThumb.style.transform = '';
  }

  function pushStick(event) {
    const rect = joystick.getBoundingClientRect();
    const range = rect.width * 0.31;
    const x = (event.clientX - rect.left - rect.width / 2) / range;
    const y = (event.clientY - rect.top - rect.height / 2) / range;
    const length = Math.hypot(x, y);
    stick.x = length > 0.15 ? x / Math.max(1, length) : 0;
    stick.y = length > 0.15 ? y / Math.max(1, length) : 0;
    if (joystickThumb) joystickThumb.style.transform = 'translate(' + stick.x * range + 'px,' + stick.y * range + 'px)';
  }

  joystick?.addEventListener('pointerdown', event => {
    if (event.button !== 0 || stick.pointer !== null) return;
    event.preventDefault();
    stopTravel();
    stick.pointer = event.pointerId;
    joystick.setPointerCapture(event.pointerId);
    pushStick(event);
  });
  joystick?.addEventListener('pointermove', event => {
    if (stick.pointer === event.pointerId) pushStick(event);
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    joystick?.addEventListener(type, event => {
      if (stick.pointer === event.pointerId) resetStick();
    });
  }

  const bounds = world.campusBounds;
  const mapHome = {
    zoom: 1,
    centerX: (bounds.left + bounds.right) / 2,
    centerY: (bounds.top + bounds.bottom) / 2,
  };
  const mapCamera = { ...mapHome };
  const mapPointers = new Map();
  const zoomMaximum = 4;
  let mapProjection;
  let tapOrigin;
  let isDragging = false;

  function fitBackingStore(canvas) {
    const pixels = Math.min(devicePixelRatio || 1, 2.5);
    const width = Math.max(1, Math.round(canvas.clientWidth * pixels));
    const height = Math.max(1, Math.round(canvas.clientHeight * pixels));
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
  }

  function mapMarkers(selected) {
    if (mapCamera.zoom >= 1.65) return expandedMarkers;
    return extraStops.has(selected) ? [...mapDestinations, selected] : mapDestinations;
  }

  function redrawMap() {
    if (!mapDialog.open) return;
    fitBackingStore(map);
    const selected = selectedDestination();
    const approach = selected?.entrance ? studentTargets.get(selected.name)?.approach :
      extraStops.has(selected) ? roadNavigator().landing(selected) : null;
    const entrance = three && approach ? spatial.landing(approach) : approach;
    mapProjection = view.drawMap(map, world, player, mapCamera, {
      landmarks: mapMarkers(selected), selected: landmarkSelect.value, selectedPoint, entrance,
      route: selected ? (previewRoute ? [player, ...previewRoute] : []) : routeLine(), season: activities.season,
    });
    zoomOut.disabled = mapCamera.zoom <= mapHome.zoom;
    zoomIn.disabled = mapCamera.zoom >= zoomMaximum;
  }

  function canvasPoint({ x, y }) {
    const rect = map.getBoundingClientRect();
    return {
      x: (x - rect.left) * map.width / rect.width,
      y: (y - rect.top) * map.height / rect.height,
    };
  }

  function moveMap(multiplier, from = { x: map.width / 2, y: map.height / 2 }, to = from) {
    if (!mapProjection) return;
    const location = {
      x: (from.x - mapProjection.x) / mapProjection.scale,
      y: (from.y - mapProjection.y) / mapProjection.scale,
    };
    mapCamera.zoom = Math.min(zoomMaximum, Math.max(mapHome.zoom, mapCamera.zoom * multiplier));
    const { scale } = view.mapTransform(map, world, mapCamera);
    mapCamera.centerX = Math.min(bounds.right, Math.max(bounds.left, location.x - (to.x - map.width / 2) / scale));
    mapCamera.centerY = Math.min(bounds.bottom, Math.max(bounds.top, location.y - (to.y - map.height / 2) / scale));
    redrawMap();
  }

  function resetMap() {
    Object.assign(mapCamera, mapHome);
    redrawMap();
  }

  // While the map is modal the player cannot move. Compute once on
  // selection, reuse the resulting path for zoom, pan and the actual walk.
  function previewWalk() {
    const target = selectedDestination();
    previewRoute = target ? planRoute(target) : null;
    walkStart.disabled = !previewRoute;
    mapTeleport.disabled = !target;
    let hint = '';
    if (target?.parking) hint = '蓝点为自行车停放点，方框为步行落点。';
    else if (extraStops.has(target)) hint = '方框是楼旁步行落点，具体楼门未核实。';
    else if (target?.shop) hint = target.shop.address + ' · 入口位置为示意。';
    else if (target?.entrance) hint = '方框是入口附近的可达落点。';
    else if (selectedPoint) hint = '已选地图落点';
    const distance = previewRoute ? '沿路约 ' + Math.ceil(remainingMeters(previewRoute, 0)) + ' 米' :
      target ? '未找到可通行的路线' : '';
    byId('map-route-message').textContent = [distance, hint].filter(Boolean).join(' · ');
    redrawMap();
  }

  function selectLandmark(name) {
    selectedPoint = null;
    landmarkSelect.value = name;
    const destination = selectedDestination();
    if (extraStops.has(destination)) {
      mapCamera.zoom = Math.max(mapCamera.zoom, map.clientWidth < 550 ? 3.4 : 2.35);
    }
    if (destination && mapCamera.zoom > 1) {
      mapCamera.centerX = destination.x;
      mapCamera.centerY = destination.y;
    }
    previewWalk();
  }

  function pickLandmark(position) {
    const point = canvasPoint(position);
    let nearest;
    let distance = 28 * map.width / map.clientWidth;
    for (const landmark of mapMarkers(selectedDestination())) {
      const separation = Math.hypot(
        landmark.x * mapProjection.scale + mapProjection.x - point.x,
        landmark.y * mapProjection.scale + mapProjection.y - point.y,
      );
      if (separation < distance) {
        distance = separation;
        nearest = landmark;
      }
    }
    if (nearest) {
      selectLandmark(nearest.name);
      return;
    }
    const x = (point.x - mapProjection.x) / mapProjection.scale;
    const y = (point.y - mapProjection.y) / mapProjection.scale;
    if (!inCampus(x, y)) return;
    selectedPoint = { x, y, name: '地图落点' };
    landmarkSelect.value = '';
    previewWalk();
  }

  landmarkSelect.addEventListener('change', () => selectLandmark(landmarkSelect.value));
  walkStart.addEventListener('click', startTravel);
  mapTeleport.addEventListener('click', teleport);
  byId('walk-stop').addEventListener('click', stopTravel);
  byId('landmark-close').addEventListener('click', () => showLandmark(null));

  zoomIn.addEventListener('click', () => moveMap(1.35));
  zoomOut.addEventListener('click', () => moveMap(1 / 1.35));
  byId('zoom-reset').addEventListener('click', resetMap);
  map.addEventListener('wheel', event => {
    event.preventDefault();
    const delta = event.deltaY * ([1, 16, map.clientHeight][event.deltaMode] || 1);
    moveMap(Math.exp(-delta * 0.0025), canvasPoint({ x: event.clientX, y: event.clientY }));
  }, { passive: false });

  function mapGesture(points) {
    const [first, second] = points;
    if (!second) return { center: canvasPoint(first), length: 1 };
    return {
      center: canvasPoint({ x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 }),
      length: Math.max(1, Math.hypot(first.x - second.x, first.y - second.y)),
    };
  }

  map.addEventListener('pointerdown', event => {
    if (event.button !== 0 || mapPointers.size >= 2) return;
    map.setPointerCapture(event.pointerId);
    if (!mapPointers.size) {
      tapOrigin = { x: event.clientX, y: event.clientY };
      isDragging = false;
    } else isDragging = true;
    mapPointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  });
  map.addEventListener('pointermove', event => {
    if (!mapPointers.has(event.pointerId)) return;
    if (!isDragging && Math.hypot(event.clientX - tapOrigin.x, event.clientY - tapOrigin.y) < 5) return;
    isDragging = true;
    map.classList.add('is-panning');
    const before = mapGesture(mapPointers.values());
    mapPointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const after = mapGesture(mapPointers.values());
    moveMap(after.length / before.length, before.center, after.center);
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    map.addEventListener(type, event => {
      if (type === 'pointerup' && mapPointers.has(event.pointerId) && !isDragging) {
        pickLandmark({ x: event.clientX, y: event.clientY });
      }
      mapPointers.delete(event.pointerId);
      if (!mapPointers.size) map.classList.remove('is-panning');
    });
  }
  mapDialog.addEventListener('close', () => {
    mapPointers.clear();
    map.classList.remove('is-panning');
  });
  mapDialog.addEventListener('keydown', event => {
    if (event.key === '+' || event.key === '=' || event.key === '-' || event.key === '0') {
      event.preventDefault();
      if (event.key === '0') resetMap();
      else moveMap(event.key === '-' ? 1 / 1.35 : 1.35);
    }
  });
  map.addEventListener('keydown', event => {
    const offset = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[event.key];
    if (!offset) return;
    event.preventDefault();
    const center = { x: map.width / 2, y: map.height / 2 };
    const distance = Math.min(map.width, map.height) / 12;
    moveMap(1, center, { x: center.x + offset[0] * distance, y: center.y + offset[1] * distance });
  });

  function toggleMap() {
    clearInput();
    if (mapDialog.open) {
      mapDialog.close();
      return;
    }
    mapDialog.showModal();
    previewWalk();
  }

  const interactionButton = byId('interact-button');
  const interactionLabel = byId('interact-label');
  const clockTime = byId('clock-time');
  const clockPhase = byId('clock-phase');
  const clockJump = byId('clock-jump');
  const seasonButtons = [...document.querySelectorAll('[data-season]')];
  const chatOptions = byId('chat-options');
  let progressKey = '';

  function closestTo(point, entries, limit) {
    let closest = null;
    for (const item of entries) {
      const distance = Math.hypot(item.x - point.x, item.y - point.y);
      if (distance < limit) {
        closest = item;
        limit = distance;
      }
    }
    return closest;
  }

  function interactionTarget() {
    const student = closestTo(player, life.students, three ? 3.25 : 12.5);
    const cat = closestTo(player, activities.cats, three ? 2.7 : 8);
    const location = findTarget(player, studentTargets.values());
    const sign = findLandmark(player) || (!studentUi?.active && location && venueInfo[location.name] ? location : null);
    const gate = landmarks.find(landmark => landmark.name === '南门');
    const gateCheck = activities.progress.find(item => item.id === 'gate');
    const atGate = gate && gateCheck && !gateCheck.done && Math.hypot(gate.x - player.x, gate.y - player.y) < 25;
    const venue = studentUi?.active ? (sign?.shop ? (studentTargets.has(sign.name) ? sign : null) : location) : null;
    return { student, cat, sign, gate: atGate, venue };
  }

  function renderChat(title, text, topics) {
    byId('chat-title').textContent = title;
    byId('chat-text').textContent = text;
    chatOptions.replaceChildren(...topics.map(topic => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = topic.label;
      button.addEventListener('click', () => {
        if (topic.action) {
          topic.action();
          return;
        }
        byId('chat-text').textContent = topic.reply;
        chatOptions.querySelector('[aria-pressed="true"]')?.setAttribute('aria-pressed', 'false');
        button.setAttribute('aria-pressed', 'true');
      });
      button.setAttribute('aria-pressed', 'false');
      return button;
    }));
  }

  function openChat(title, text, topics = []) {
    if (modalOpen()) return;
    stopTravel();
    clearInput();
    renderChat(title, text, topics);
    chatDialog.showModal();
  }

  function talk(student) {
    if (modalOpen()) return;
    conversation = student;
    sceneDirty = true;
    studentUi?.observe(student);
    const exchange = studentUi?.talk(student);
    if (exchange && !modalOpen()) {
      const caption = typeof student.destination === 'string' && student.destination
        ? (student.status || '在校园里活动') + ' · 去往' + student.destination
        : '';
      const title = exchange.dialogue.name || student.name;
      const present = dialogue => {
        const options = (dialogue.choices || []).map(choice => ({
          label: choice.label,
          action: () => {
            const response = studentUi.choose(exchange.peerId, choice.id);
            if (response) present(response);
          },
        }));
        renderChat(dialogue.name || title, (caption ? caption + '。\n' : '') + dialogue.text, options);
      };
      openChat(title, exchange.dialogue.text);
      present(exchange.dialogue);
      return;
    }
    if (studentUi?.active && typeof student.destination === 'string' && student.destination) {
      openChat(student.name, (student.status || '在校园里活动') + ' · 去往' + student.destination, student.topics);
      return;
    }
    openChat(student.name, student.greeting || '你好，我在校园里走走。你想聊什么？', student.topics);
  }

  function interact() {
    if (modalOpen()) return;
    const target = interactionTarget();
    const task = studentUi?.objective;
    if (task && task.type !== 'photo' && studentIsNear(task.place)) {
      trackMission();
      return;
    }
    if (target.gate || (target.cat && !target.cat.found)) {
      const result = activities.interact(player);
      if (result) {
        openChat(result.title, result.text);
        return;
      }
    }
    if (three && target.student && !target.venue && Math.hypot(target.student.x-player.x,target.student.y-player.y)<1.6) {
      talk(target.student);
      return;
    }
    if (target.venue) {
      if (target.sign?.name === target.venue.name && openedLandmark?.name !== target.venue.name) {
        stopTravel();
        clearInput();
        showLandmark(target.sign);
        announce('点右侧「校园活动」，也可以再按 E 进入。');
      } else {
        studentUi.openLocation(target.venue.name);
      }
      return;
    }
    if (target.sign) {
      stopTravel();
      clearInput();
      showLandmark(openedLandmark === target.sign ? null : target.sign);
      return;
    }
    if (target.student) {
      talk(target.student);
      return;
    }
    const result = activities.interact(player);
    if (result) {
      openChat(result.title, result.text);
    } else {
        announce('走近同学、校园猫或地标后即可互动。');
    }
  }

  function formattedTime() {
    const minutes = Math.floor(life.minutes);
    return [Math.floor(minutes / 60), minutes % 60].map(value => String(value).padStart(2, '0')).join(':');
  }

  function makePostcard() {
    if (modalOpen()) return;
    clearInput();
    const card = document.createElement('canvas');
    const width = 960, padding = 30, imageWidth = width - padding * 2, imageHeight = 500;
    card.width = width;
    card.height = 696;
    const ctx = card.getContext('2d');
    ctx.fillStyle = '#f5efdd';
    ctx.fillRect(0, 0, card.width, card.height);
    const frameCanvas = three ? spatial.capture() : scene;
    const scale = Math.min(frameCanvas.width / imageWidth, frameCanvas.height / imageHeight);
    const widthIn = imageWidth * scale, heightIn = imageHeight * scale;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(frameCanvas, (frameCanvas.width - widthIn) / 2, (frameCanvas.height - heightIn) / 2, widthIn, heightIn,
      padding, 25, imageWidth, imageHeight);
    ctx.fillStyle = '#1b3d39';
    ctx.font = '700 32px "Microsoft YaHei", sans-serif';
    ctx.fillText('唐岛湾 · ' + locationName.textContent, padding, 576);
    ctx.font = '19px "Microsoft YaHei", sans-serif';
    ctx.fillText('中国石油大学（华东）　' + seasonNames[activities.season] + ' · ' + formattedTime(), padding, 618);
    ctx.font = '14px sans-serif';
    ctx.fillText('像素 UPC　·　© OpenStreetMap 贡献者　openstreetmap.org/copyright', padding, 661);
    ctx.strokeStyle = '#9d6746';
    ctx.lineWidth = 2;
    ctx.strokeRect(814, 548, 108, 76);
    ctx.font = '700 16px "Microsoft YaHei",sans-serif';
    ctx.fillStyle = '#9d6746';
    ctx.fillText('唐岛湾漫游', 828, 591);
    const url = card.toDataURL('image/png');
    byId('photo-preview').src = url;
    const save = byId('photo-save');
    save.href = url;
    save.download = '像素UPC-' + locationName.textContent + '.png';
    byId('photo-title').textContent = studentUi.recordPhoto() ? '采风完成 · 记得保存明信片' : '唐岛湾明信片';
    photoDialog.showModal();
  }

  function updateCampusHud() {
    refreshMission();
    if (travel) {
      const meters = Math.ceil(remainingMeters());
      byId('walk-destination').textContent = travel.target.name + ' · ' + meters + ' 米';
      if (three) byId('walk-fast').textContent = '快进约 ' + Math.ceil(meters / commuteSpeed() / 20) + ' 分钟';
    }
    clockTime.textContent = formattedTime();
    clockPhase.textContent = life.phase || (life.breakActive ? '课间' : '平常时段');
    const progress = activities.progress;
    const key = progress.map(item => item.done ? '1' : '0').join('');
    if (key !== progressKey) {
      progressKey = key;
      const entries = progress.map(item => {
        const li = document.createElement('li');
        li.classList.toggle('is-done', item.done);
        li.textContent = (item.done ? '✓ ' : '○ ') + item.label;
        return li;
      });
      byId('campus-checklist').replaceChildren(...entries);
      byId('progress-count').textContent = progress.filter(item => item.done).length + '/' + progress.length;
    }
    byId('cat-count').textContent = activities.cats.filter(cat => cat.found).length + '/' + activities.cats.length;
    byId('axis-distance').textContent = Math.floor(activities.distance) + ' / 120 米';
    const { student, cat, sign, gate, venue } = interactionTarget();
    const nextToStudent = three && student && Math.hypot(student.x-player.x,student.y-player.y)<1.6;
    const text = gate ? '南门报到' : cat && !cat.found ? '认识校园猫' : venue ? '互动 · ' + venue.name : nextToStudent ? '和' + student.name + '聊天' : sign ? '查看地标' : student ? '和' + student.name + '聊天' : '互动';
    const task = studentUi?.objective;
    const atGoal = task && task.type !== 'photo' && studentIsNear(task.place);
    if (interactionLabel) interactionLabel.textContent = atGoal ? '主线 · ' + (task.room || task.place) : text;
    interactionButton.classList.toggle('can-interact', Boolean(gate || student || cat || sign || venue));
    if (miniMap.clientWidth > 0 && miniMap.clientHeight > 0) {
      fitBackingStore(miniMap);
      view.drawMini(miniMap, world, player, activities.season, landmarks, routeLine());
    }
    const zone = byId('mini-region');
    const position = byId('mini-position');
    if (zone) zone.textContent = closestTo(player, areas, Infinity)?.area || '校区';
    if (position) position.textContent = three ? locationName.textContent + ' · ' + (bikeActive ? '骑行' : '步行') : locationName.textContent + ' · ' + Math.round(player.x) + ', ' + Math.round(player.y);
  }

  function changeSeason(season) {
    if (!Object.hasOwn(seasonNames, season)) return;
    activities.setSeason(season);
    if (three || studentUi?.active) life.setWeather?.(season === 'winter' ? 'snow' : 'clear');
    for (const button of seasonButtons) button.setAttribute('aria-pressed', String(button.dataset.season === season));
    sceneDirty = true;
    updateCampusHud();
    redrawMap();
  }

  interactionButton.addEventListener('click', interact);
  byId('quest-go').addEventListener('click', trackMission);
  byId('quest-book').addEventListener('click', () => studentUi.showStory());
  chatDialog.addEventListener('close', () => { conversation = null; sceneDirty = true; });
  byId('student-dialog').addEventListener('close', () => {
    updateCampusHud();
    sceneDirty = true;
  });
  modeButton.addEventListener('click', async event => {
    if (three) return switchView(false);
    await enter3D();
    if (three && event.detail && document.activeElement===modeButton) canvas3d.focus({preventScroll:true});
  });
  byId('load-cancel').addEventListener('click', () => switchView(false));
  // Give the scene focus before showModal saves the opener. Otherwise
  // Space reopens a dismissed panel instead of starting the next jump.
  document.addEventListener('click', event => {
    if (!three || !event.detail) return;
    const button = event.target.closest?.('button');
    if (button === document.activeElement && !button.closest('dialog')) canvas3d.focus({preventScroll:true});
  }, true);
  byId('camera-toggle').addEventListener('click', () => spatial?.toggleCamera());
  byId('film-view').addEventListener('click', event => spatial?.nextComposition(event.shiftKey));
  byId('aerial-toggle').addEventListener('click', () => spatial?.toggleAerial());
  function openSettings() {
    clearInput();
    byId('weather3d').value = life.weather;
    settings.showModal();
  }
  byId('world-options').addEventListener('click', openSettings);
  byId('options-close').addEventListener('click', () => settings.close());
  byId('weather3d').addEventListener('change', event => life.setWeather(event.target.value));
  byId('student-clock-speed').addEventListener('change', event => event.target.blur());
  byId('quality').value = readPref('quality') || 'auto';
  byId('quality').addEventListener('change', event => {
    spatial?.quality(event.target.value);
    writePref('quality', event.target.value);
  });
  byId('audio3d').addEventListener('change', event => spatial?.sound(event.target.checked));
  settings.addEventListener('close', () => { sceneDirty = true; });
  byId('landmark-student-action').addEventListener('click', () => {
    if (openedLandmark && studentIsNear(openedLandmark.name)) studentUi.openLocation(openedLandmark.name);
  });
  byId('chat-close').addEventListener('click', () => chatDialog.close());
  byId('photo-open').addEventListener('click', makePostcard);
  byId('photo-close').addEventListener('click', () => photoDialog.close());
  byId('help-open').addEventListener('click', () => {
    clearInput();
    helpDialog.showModal();
  });
  byId('help-close').addEventListener('click', () => helpDialog.close());
  clockJump?.addEventListener('change', () => {
    if (!clockJump.value) return;
    life.seek(Number(clockJump.value));
    clockJump.blur();
    clockJump.value = '';
    updateCampusHud();
    sceneDirty = true;
  });
  for (const button of seasonButtons) button.addEventListener('click', () => changeSeason(button.dataset.season));
  byId('mini-panel').addEventListener('toggle', updateCampusHud);
  scene.addEventListener('click', event => {
    if (!sceneProjection || modalOpen()) return;
    const rect = scene.getBoundingClientRect();
    const x = (event.clientX - rect.left) * scene.width / rect.width;
    const y = (event.clientY - rect.top) * scene.height / rect.height;
    const point = { x: sceneProjection.left + x / sceneProjection.scale, y: sceneProjection.top + y / sceneProjection.scale };
    const student = closestTo({ x: point.x, y: point.y + 2 }, life.students, 3.5);
    if (student && Math.hypot(student.x - player.x, student.y - player.y) < 12.5) talk(student);
  });

  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen();
      } else {
        announce('已铺满浏览器窗口。可通过浏览器菜单进入全屏。');
      }
    } catch {
      announce('已铺满浏览器窗口。可通过浏览器菜单进入全屏。');
    }
  }

  if (fullscreen) {
    fullscreen.addEventListener('click', toggleFullscreen);
    document.addEventListener('fullscreenchange', () => {
      const active = Boolean(document.fullscreenElement);
      fullscreen.setAttribute('aria-pressed', String(active));
      fullscreen.setAttribute('aria-label', active ? '退出全屏' : '进入全屏');
      const text = fullscreen.querySelector('[data-fullscreen-label]');
      if (text) text.textContent = active ? '退出全屏' : '全屏';
    });
  }

  window.addEventListener('keydown', event => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.target.matches?.('input, textarea, select') || (modalOpen() && !mapDialog.open)) return;
    const key = event.key.toLowerCase();
    if (three && !mapDialog.open && (event.code === 'Space' || key === ' ')) {
      // Keep Space activation for keyboard users navigating the HUD.
      if (event.target.closest?.('button:focus-visible,summary,a,[contenteditable]')) return;
      event.preventDefault();
      if (!event.repeat) tryJump();
      return;
    }
    if (three && !mapDialog.open && (key === 'h' || (key === 'escape' && document.body.classList.contains('clean-view')))) {
      event.preventDefault();
      if (!event.repeat) document.body.classList.toggle('clean-view');
      return;
    }
    if (!mapDialog.open && key === 'q' && studentUi.active) {
      event.preventDefault();
      if (!event.repeat) trackMission();
      return;
    }
    if (!mapDialog.open && key === 'escape' && openedLandmark) {
      event.preventDefault();
      showLandmark(null);
      return;
    }
    if (!mapDialog.open && key === 'escape' && travel) {
      event.preventDefault();
      stopTravel();
      return;
    }
    if (three && !mapDialog.open && ['escape', 'c', 'v', 'b', 'g'].includes(key)) {
      event.preventDefault();
      if (!event.repeat) {
        if (key === 'escape') openSettings();
        if (key === 'v') spatial.toggleCamera();
        if (key === 'b') spatial.toggleAerial();
        if (key === 'g') spatial.nextComposition(event.shiftKey);
        if (key === 'c') spatial.recenter();
      }
      return;
    }
    if (key === 'm' || (!mapDialog.open && (key === 'f' || key === 'r'))) {
      event.preventDefault();
      if (!event.repeat) {
        if (key === 'm') toggleMap();
        if (key === 'f') toggleFullscreen();
        if (key === 'r') visitSouthGate();
      }
    } else if (!mapDialog.open && (movement.has(key) || key === 'shift')) {
      event.preventDefault();
      if (movement.has(key)) stopTravel();
      pressed.add(key);
    } else if (!mapDialog.open && (key === 'e' || key === 'p')) {
      event.preventDefault();
      if (!event.repeat) {
        if (key === 'e') interact();
        else makePostcard();
      }
    }
  });
  window.addEventListener('keyup', event => pressed.delete(event.key.toLowerCase()));
  window.addEventListener('blur', clearInput);
  document.addEventListener('visibilitychange', () => { if (document.hidden) clearInput(); });
  for (const button of document.querySelectorAll('[data-move]')) {
    button.addEventListener('pointerdown', event => {
      if (event.button !== 0) return;
      event.preventDefault();
      stopTravel();
      button.setPointerCapture(event.pointerId);
      touching.set(event.pointerId, button.dataset.move);
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      button.addEventListener(type, event => touching.delete(event.pointerId));
    }
  }

  byId('map-toggle').addEventListener('click', toggleMap);
  byId('map-close').addEventListener('click', () => mapDialog.close());
  (byId('reset') || byId('home')).addEventListener('click', visitSouthGate);
  const sources = byId('sources');
  if (sources && world.sources?.length) {
    sources.replaceChildren(...linksFor(world.sources));
  }

  function resize() {
    if (three) spatial.resize();
    else fitBackingStore(scene);
    sceneDirty = true;
    redrawMap();
  }

  function slideStep(dx, dy) {
    const hit = collisionAt(player.x + dx, player.y + dy);
    if (!hit) {
      const point = { x: player.x + dx, y: player.y + dy };
      if (!three || spatial.clear(point, player)) return point;
      for (const [x, y] of [[point.x, player.y], [player.x, point.y]]) {
        if ((x !== player.x || y !== player.y) && !blocked(x, y) && spatial.clear({ x, y }, player)) return { x, y };
      }
      return null;
    }
    const contact = closestEdge(hit, player.x, player.y);
    const normalX = player.x - contact.x, normalY = player.y - contact.y;
    const distance = Math.hypot(normalX, normalY);
    const edgeLength = Math.sqrt(contact.edge.lengthSquared);
    const tx = distance > 1e-6 ? -normalY / distance : contact.edge.dx / edgeLength;
    const ty = distance > 1e-6 ? normalX / distance : contact.edge.dy / edgeLength;
    const tangentSpeed = dx * tx + dy * ty;
    const candidates = [[tx * tangentSpeed, ty * tangentSpeed], [dx, 0], [0, dy]];
    let result = null;
    let best = 1e-8;
    for (const [mx, my] of candidates) {
      for (const fraction of [1, 0.5]) {
        const score = (mx * dx + my * dy) * fraction;
        if (score <= best) break;
        const x = player.x + mx * fraction, y = player.y + my * fraction;
        if (blocked(x, y) || (three && !spatial.clear({ x, y }, player))) continue;
        result = { x, y };
        best = score;
        break;
      }
    }
    return result;
  }

  function move(elapsed, walkedPoints) {
    const held = new Set([...Array.from(pressed, key => movement.get(key)), ...touching.values()]);
    const keyX = Number(held.has('right')) - Number(held.has('left'));
    const keyY = Number(held.has('down')) - Number(held.has('up'));
    const keyboard = keyX !== 0 || keyY !== 0;
    let dx = keyboard ? keyX : stick.x;
    let dy = keyboard ? keyY : stick.y;
    let strength = Math.hypot(dx,dy);
    const fast = pressed.has('shift') || (!keyboard && strength > 0.83);
    let distance;
    if (three) {
      [dx,dy]=spatial.relative(dx,dy);
      const speed=bikeActive ? (fast ? speeds.sprint : speeds.bike) : (fast ? speeds.run : speeds.walk);
      const factor=speed/Math.max(1,strength);
      dx*=factor;
      dy*=factor;
      if (bikeActive) spatial.brake();
      else [dx,dy]=spatial.drive(dx,dy,elapsed);
      strength=Math.hypot(dx,dy);
      distance=world.geo.unitsPerMeter*strength*elapsed;
    } else {
      const pace = bikeActive ? (fast ? 0.115 : 0.090) : (fast ? 0.070 : 0.035);
      distance=world.width*pace*elapsed*Math.min(1,strength);
    }
    if (!strength) return;
    player.dir = Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
    const steps = Math.max(1, Math.ceil(distance / (three ? radius * 0.35 : radius)));
    const step = distance / strength / steps;
    for (let i = 0; i < steps; i++) {
      const position = slideStep(dx * step, dy * step);
      if (!position) { if (three) spatial.brake(); break; }
      if (step === 0) break;
      Object.assign(player, position, { moving: true });
      walkedPoints.push(position);
    }
  }

  function followRoute(elapsed, walkedPoints) {
    let remaining = (three ? commuteSpeed() * world.geo.unitsPerMeter : world.width * (bikeActive ? 0.09 : 0.047)) * elapsed;
    while (remaining > 0 && travel.next < travel.route.length) {
      const point = travel.route[travel.next];
      const dx = point.x - player.x, dy = point.y - player.y;
      const distance = Math.hypot(dx, dy);
      if (distance < 0.001) {
        travel.next++;
        continue;
      }
      const step = Math.min(remaining, distance, radius);
      const x = player.x + dx / distance * step;
      const y = player.y + dy / distance * step;
      if (blocked(x, y)) {
        stopTravel();
        announce('已在道路障碍前停下。可以手动移动或重新选择地标。');
        return;
      }
      player.dir = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : (dy < 0 ? 'up' : 'down');
      Object.assign(player, { x, y, moving: true });
      walkedPoints.push({ x, y });
      remaining -= step;
      if (step === distance) travel.next++;
    }
    if (travel.next >= travel.route.length) {
      const target = travel.target;
      stopTravel();
      if (three) spatial.face(target, player);
      mapStop = extraStops.has(target) ? { name: target.name, x: player.x, y: player.y } : null;
      if (target.summary) {
        arriveAt(target);
        announce('已到达' + target.name + '附近。' +
          (studentUi.objective?.type === 'photo' && studentUi.objective.place === target.name ? '按 P 拍照。' : '按 E 互动。'));
      }
      else {
        arrival = null;
        nearby = null;
        updateLocation();
        if (target.entrance || (studentUi?.active && studentTargets.has(target.name))) {
          announce('已到达' + target.name + '附近。按 E 互动。');
        } else if (buildings.has(target) || target.parking) {
          announce('已到达' + target.name + '附近。');
        }
      }
    }
  }

  let lastFrame;
  let lastLocation = -Infinity;
  function frame(now) {
    const elapsed = lastFrame === undefined ? 0 : Math.min(three ? 0.12 : 0.045, (now - lastFrame) / 1000);
    lastFrame = now;
    const wasMoving = player.moving;
    const previousDirection = player.dir;
    player.moving = false;
    if (!modalOpen()) {
      const walkedPoints = [];
      if (travel) { spatial?.brake(); followRoute(elapsed, walkedPoints); }
      else move(elapsed, walkedPoints);
      life.update(elapsed, undefined, three);
      life.setListener?.(player);
      studentUi.tick();
      activities.update(player, elapsed, walkedPoints);
    }
    if (!modalOpen() || sceneDirty || player.moving || wasMoving || previousDirection !== player.dir) {
      const { student, cat, sign, gate } = interactionTarget();
      const details = {
        goal: questPoint(), goalName: studentUi.objective?.place,
        vehicles: life.vehicles, students: life.students, cats: activities.cats,
        season: activities.season, minutes: life.minutes, weather: three || studentUi.active ? life.weather : undefined,
        highlight: gate ? player : cat && !cat.found ? cat : sign ? player : student || cat,
      };
      if (three) {
        try {
          spatial.draw(player, elapsed, travel, details, conversation);
        } catch (error) { failed3D(error); }
      } else if (!loading) sceneProjection = view.drawScene(scene, world, player, now, routeLine(), details);
      sceneDirty = false;
    }
    if (now - lastLocation > 180) {
      updateLocation();
      updateCampusHud();
      lastLocation = now;
    }
    requestAnimationFrame(frame);
  }

  const observer = new ResizeObserver(resize);
  studentUi = window.PixelStudentUI.create({
    life,
    ready: () => !modalOpen(),
    beforeOpen: () => { stopTravel(); clearInput(); },
    route: studentRoute,
    takePhoto: makePostcard,
    goHome: studentHome,
    isNear: studentIsNear,
    here: studentPlace,
    onChange(profile, bike) {
      Object.assign(player, { color: profile.shirt, hair: profile.hair, skin: profile.skin, cycling: bike });
      bikeActive = bike;
      jumpButton.hidden = bike;
      sceneDirty = true;
    },
    markStatus: announce,
    getPosition: () => ({ x: player.x, y: player.y, dir: player.dir }),
    restorePosition: restoreStudentPosition,
  });
  for (const name of studentUi.locationNames) {
    const location = world.labels.find(item => item.name === name);
    if (location) studentTargets.set(name, makeLandmarkTarget(location));
  }
  studentUi.initialize();
  window.addEventListener('pagehide', studentUi.save);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) studentUi.save();
  });
  observer.observe(scene);
  observer.observe(byId('map-viewport'));
  window.addEventListener('resize', resize);
  resize();
  updateLocation();
  changeSeason(activities.season);
  const query = new URLSearchParams(location.search);
  const preferredView = query.get('view') || readPref('view');
  if (preferredView !== '2d') enter3D(false, query.get('walk'));
  requestAnimationFrame(frame);
})();
