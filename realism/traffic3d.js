(() => {
  'use strict';

  // These are game itineraries over mapped motor roads, not local traffic rules.
  // Each pair of consecutive OSM ways must share a junction, including the last
  // and first. A missing connection disables the loop instead of inventing a link.
  const loops = [
    // East carriageway of Guanghua, Huadong, east of the teaching block, south gate.
    { ways: [930702734, 222840503, 222840506, 222840502], count: 3, start: 0.045 },
    // West carriageway, Huanghai, Huanghe and Huadong.
    { ways: [299086415, 222840604, 222840512, 222840503], count: 4, start: 0.07 },
    // East of the teaching block, towards the East Library.
    { ways: [222840503, 856272976, 222840506], count: 1, start: 0.26 },
  ];
  const paint = ['#427492', '#e2ded2', '#ab5547', '#638981', '#d5b876', '#b5c9d7', '#4c5b72', '#eae9df'];
  const wrap = (x, total) => ((x % total) + total) % total;
  const length = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);
  const along = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

  function itinerary(roads, ids) {
    const ways = ids.map(id => roads.get(id));
    if (ways.some(way => !way?.nodeIds)) return [];
    const joins = ways.map((way, i) => {
      const next = ways[(i + 1) % ways.length];
      return way.nodeIds.find(node => next.nodeIds.includes(node));
    });
    const result = [];
    for (let i = 0; i < ways.length; i++) {
      const way = ways[i];
      const first = way.nodeIds.indexOf(joins.at(i - 1));
      const last = way.nodeIds.indexOf(joins[i]);
      if (first < 0 || last < 0 || first === last) return [];
      for (let j = first; j !== last; j += Math.sign(last - first)) {
        const [x, y] = way.points[j];
        result.push({ x, y, road: way.name || '校内道路' });
      }
    }
    return result;
  }

  function buildTrack(nodes, u, offset) {
    if (nodes.length < 3) return null;
    // Intersect consecutive right-hand offsets, then round the bend with a
    // short tangent-continuous curve. All distances here are in map units.
    const lane = nodes.map((p, i) => {
      const prev = nodes.at(i - 1), next = nodes[(i + 1) % nodes.length];
      const a = Math.atan2(p.y - prev.y, p.x - prev.x);
      const b = Math.atan2(next.y - p.y, next.x - p.x);
      const m = offset * u / Math.max(0.8, 1 + Math.cos(b - a));
      return { x: p.x - (Math.sin(a) + Math.sin(b)) * m,
        y: p.y + (Math.cos(a) + Math.cos(b)) * m, road: p.road };
    });
    const pts = [];
    for (let i = 0; i < lane.length; i++) {
      const p = lane[i], a = lane.at(i - 1), b = lane[(i + 1) % lane.length];
      const before = length(p, a), after = length(p, b);
      if (Math.min(before, after) < 0.001) return null;
      const trim = Math.min(4.25 * u, before * 0.45, after * 0.45);
      const enter = along(p, a, trim / before), exit = along(p, b, trim / after);
      for (let j = 0; j <= 10; j++) {
        const t = j / 10;
        const point = along(along(enter, p, t), along(p, exit, t), t);
        pts.push({ ...point, road: t < 0.5 ? a.road : p.road });
      }
    }
    let total = 0;
    pts.forEach((p, i) => {
      p.start = total;
      p.next = pts[(i + 1) % pts.length];
      p.span = length(p, p.next);
      total += p.span;
    });
    function sample(distance) {
      const at = wrap(distance, total);
      let l = 0, h = pts.length - 1;
      while (l < h) {
        const m = (l + h + 1) >> 1;
        if (pts[m].start <= at) l = m;
        else h = m - 1;
      }
      const p = pts[l], next = p.next;
      const progress = (at - p.start) / (p.span || 1);
      return { x: p.x + (next.x - p.x) * progress, y: p.y + (next.y - p.y) * progress,
        road: p.road, angle: Math.atan2(next.y - p.y, next.x - p.x) };
    }
    return { length: total, sample };
  }

  function clear(track, u, blocked) {
    if (!track) return false;
    for (let d = 0; d < track.length; d += u * 1.2) {
      const { x, y, angle } = track.sample(d);
      for (const lateral of [0, -0.73, 0.73]) {
        if (blocked(x - Math.sin(angle) * lateral * u, y + Math.cos(angle) * lateral * u)) return false;
      }
    }
    return true;
  }

  function create(world, blocked = () => false) {
    const u = world.geo.unitsPerMeter;
    const roads = new Map();
    for (const way of world.roads) {
      if (way.kind !== 'road' || !['tertiary', 'residential'].includes(way.highway)) continue;
      if (way.width < u * 6 || way.tunnel || way.bridge || way.vehicleRamp || way.layer < 0) continue;
      roads.set(way.osmWay, way);
    }
    const vehicles = [];
    for (const loop of loops) {
      const nodes = itinerary(roads, loop.ways);
      let track = buildTrack(nodes, u, 1.32);
      if (!clear(track, u, blocked)) {
        track = buildTrack(nodes, u, 1.04);
        if (!clear(track, u, blocked)) continue;
      }
      for (let n = 0; n < loop.count; n++) {
        const i = vehicles.length;
        const distance = track.length * (loop.start + n / loop.count);
        const cruise = (4.4 + (i * 7 % 5) * 0.33) * u;
        vehicles.push({ id: 'campus-car-' + i, campus: true, track, distance,
          speed: cruise, cruise, color: paint[i % paint.length], ...track.sample(distance) });
      }
    }

    function update(dt, player, students = []) {
      if (!(dt > 0)) return;
      dt = Math.min(0.15, dt);
      for (const car of vehicles) {
        const cos = Math.cos(car.angle), sin = Math.sin(car.angle);
        let desired = car.cruise;
        const bend = Math.abs(Math.sin((car.track.sample(car.distance + 8 * u).angle - car.angle) / 2));
        desired *= 1 - Math.min(0.57, bend * 0.9);
        let space = Infinity;
        // Check along the next stretch, including turns, instead of projecting a
        // long straight line through a footpath on the outside of a corner.
        function yieldTo(other, vehicle) {
          if (!other || other === car || other.visible === false) return;
          const dx = other.x - car.x, dy = other.y - car.y;
          const forward = dx * cos + dy * sin;
          if (forward < 0 || dx * dx + dy * dy > (16 * u) ** 2) return;
          const buffer = (vehicle ? 5.4 : 3.3) * u;
          const clearance = (vehicle ? 2.12 : 1.57) * u;
          for (let j = 0; j <= 16; j++) {
            const p = car.track.sample(car.distance + j * u);
            const a = other.x - p.x, b = other.y - p.y;
            if (a * a + b * b > clearance * clearance) continue;
            const gap = j * u + a * Math.cos(p.angle) + b * Math.sin(p.angle) - buffer;
            space = Math.min(space, Math.max(0, gap));
            return;
          }
        }
        yieldTo(player, false);
        for (const student of students) yieldTo(student, false);
        for (const next of vehicles) yieldTo(next, true);
        desired = Math.min(desired, Math.sqrt(2 * 2.2 * u * space), space * 1.85);
        const dv = Math.max(-3.6 * u * dt, Math.min(1.65 * u * dt, desired - car.speed));
        car.speed = Math.min(space / dt, Math.max(0, car.speed + dv));
        if (car.speed < 0.02 * u) car.speed = 0;
        car.distance = wrap(car.distance + car.speed * dt, car.track.length);
        const p = car.track.sample(car.distance);
        const before = car.track.sample(car.distance - u), after = car.track.sample(car.distance + u);
        car.x = p.x;
        car.y = p.y;
        car.road = p.road;
        car.angle = Math.atan2(after.y - before.y, after.x - before.x);
      }
    }
    return { update, vehicles };
  }

  window.PixelTraffic3D = { create };
})();
