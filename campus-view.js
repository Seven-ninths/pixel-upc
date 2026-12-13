(() => {
  'use strict';

  const source = window.PixelCampus;
  const details = window.PixelCampusDetails;
  // Entrance positions are projected from the local model's facade references.
  const entrances = {
    '南教楼': [427.72, 484.39],
    '图书馆总馆': [330.09, 386.6],
    '工科楼A': [369.40, 631.05],
    '唐岛湾餐厅': [500.43, 460.22],
    '荟萃苑餐厅': [288.33, 537.97],
  };
  const modelLandmarks = [
    { name: '逸夫楼钟塔', x: 427.8, y: 571.1, rank: 2 },
    { name: '小黄山', x: 636.6, y: 128.4, rank: 2 },
    { name: '田径场', x: 216.7, y: 331.6, rank: 2 },
  ];

  // The two carriageways run in opposing directions in OSM. Face all their
  // segments south before summing so longer mapped segments carry more weight.
  function avenueAngle(roads) {
    let east = 0;
    let south = 0;
    for (const road of roads) {
      if (road.name !== '光华大道') continue;
      for (let i = 1; i < road.points.length; i++) {
        const [x0, y0] = road.points[i - 1];
        const [x1, y1] = road.points[i];
        const dy = y1 - y0;
        east += (x1 - x0) * (dy < 0 ? -1 : 1);
        south += Math.abs(dy);
      }
    }
    return Math.atan2(east, south);
  }

  const northAngle = avenueAngle(source.roads);
  const sin = Math.sin(northAngle);
  const cos = Math.cos(northAngle);
  const rotate = ([x, y]) => [x * cos - y * sin, x * sin + y * cos];
  const outline = source.boundary.map(rotate);
  const xs = outline.map(([x]) => x);
  const ys = outline.map(([, y]) => y);
  const left = Math.min(...xs);
  const top = Math.min(...ys);
  const right = Math.max(...xs);
  const bottom = Math.max(...ys);

  const unitsPerMeter = source.geo.unitsPerMeter;
  const margin = 96 * unitsPerMeter;
  const bay = source.labels.find(label => label.name === '唐岛湾');
  const bayY = bay ? rotate([bay.x, bay.y])[1] : bottom;
  const viewLeft = Math.floor(left - margin);
  const viewTop = Math.floor(top - margin);
  const viewRight = Math.ceil(right + margin);
  const viewBottom = Math.ceil(Math.max(bottom + 2 * margin, bayY + margin / 2));

  function project(point) {
    const [x, y] = rotate(point);
    return [x - viewLeft, y - viewTop];
  }

  function projectPosition(position) {
    const [x, y] = project([position.x, position.y]);
    return { ...position, x, y };
  }

  function projectLabel(label) {
    const position = projectPosition(label);
    const entrance = entrances[label.name];
    if (entrance) {
      const [x, y] = project(entrance);
      position.entrance = { x, y };
    }
    return position;
  }

  function projectFeature(feature) {
    return { ...feature, points: feature.points.map(project) };
  }

  const { rows, origin, step } = details.woodland;
  const woodland = rows.flatMap((row, iy) => [...row].flatMap((coverage, ix) => {
    if (coverage === '0') return [];
    const [x, y] = project([origin[0] + (ix + 0.5) * step, origin[1] + (iy + 0.5) * step]);
    return [{ x, y, dense: coverage === '2' }];
  }));

  window.PixelCampusView = {
    ...source,
    width: viewRight - viewLeft,
    height: viewBottom - viewTop,
    spawn: projectPosition(source.spawn),
    boundary: source.boundary.map(project),
    buildings: source.buildings.map(projectFeature),
    roads: source.roads.map(projectFeature),
    areas: source.areas.map(projectFeature),
    labels: [...source.labels, ...modelLandmarks].map(projectLabel),
    details: details.surfaces.map(surface => ({ kind: surface.kind, rings: surface.rings.map(ring => ring.map(project)) })),
    woodland,
    sources: [...source.sources, { name: '全景石大 · 三维外观参考', url: 'https://www.720yun.com/vr/f83jzgyOea6' }],
    campusBounds: {
      left: left - viewLeft,
      top: top - viewTop,
      right: right - viewLeft,
      bottom: bottom - viewTop,
    },
    northAngle,
  };
})();
