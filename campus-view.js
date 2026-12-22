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

  // OSM point locations (WGS84). The fronts are surveyed GLB wall endpoints,
  // in campus metres, ordered with the outside on the right. The marker is
  // inside the shop. Project an independent walkable stop onto the street.
  const yulan=[-232.0,684,-232.6,654.5];
  const outlets=[
    [8579025243,'肯德基（石油大学店）','玉兰苑一楼 · 荟萃路','meal',120.1670222,35.9423991,yulan,11,0xb22c31],
    [9122015375,'超级奶爸','玉兰苑一楼 · 荟萃路','drink',120.1669397,35.9424858,yulan,4.32,0x287353],
    [8579025246,'优同便利','玉兰苑一楼 · 北油路口','market',120.1669146,35.9425252,yulan,4.86,0x17766f],
    [8579026085,'维客校园超市','11 号学生公寓东侧','market',120.1666859,35.9417932,[-291.1,621,-291.9,643],7.4,0x275596],
    [9122015374,'沪上阿姨','11 号学生公寓南侧','drink',120.1666945,35.9416483,[-405.1,605.9,-290.6,609.5],6.3,0x934652],
    [8629536354,'利群超市（15 号楼）','15 号学生公寓内院','market',120.1675595,35.9397913,[-363.6,406.9,-363.8,390.4],9,0x235889],
    [9122015368,'维客便利','17 号学生公寓南侧','market',120.1683182,35.9386353,[-480.9,249.1,-366.5,252.7],7.1,0x275596],
    [8629536334,'利群超市（研 2）','研究生公寓 2 号楼西侧','market',120.1746284,35.9419143,[289.6,222.9,289.3,199.8],10.2,0x235889],
    [8579026086,'快递服务中心','3 号学生公寓南侧','parcel',120.169792,35.9408435,[-144.9,372.7,-107.9,372.8],8.2,0x276775],
  ];
  function outlet([id,name,address,kind,lon,lat,wall,width,color]) {
    const [lng0,lat0]=source.geo.originLonLat,[mx,my]=source.geo.unitsPerDegree;
    const toMap=(lng,lat)=>project([(lng-lng0)*mx,(lat0-lat)*my]);
    const [x,y]=toMap(lon,lat);
    // Use the same origin and scale as world3d.js. The spherical 2D
    // projection and the 3D model are not interchangeable at metre scale.
    const dx=(lon-120.1708)*90228.8108-235.5,dz=(35.94275-lat)*110957.9395-435;
    const [a,b,c,d]=wall,len=Math.hypot(c-a,d-b),u=(c-a)/len,v=(d-b)/len;
    const offset=(dx*cos-dz*sin-a)*u+(-dx*sin-dz*cos-b)*v;
    const along=Math.min(len-width/2-.12,Math.max(width/2+.12,offset));
    const east=a+along*u,north=b+along*v;
    const e=east+2.65*v,n=north-2.65*u;
    const [ex,ey]=toMap(120.1708+(235.5+cos*e-sin*n)/90228.8108,
      35.94275-(435-sin*e-cos*n)/110957.9395);
    const note={meal:'可在学生模式中点餐。',market:'学生模式可购买零食和日用品。',
      drink:'学生模式可购买饮品。',parcel:'位于学生生活区，沿公寓南侧步道可到达。'}[kind];
    return {x,y,name,rank:3,entrance:{x:ex,y:ey},shop:{id,kind,east,north,u,v,width,color,address},
      summary:address+'。'+note,details:['门店位置参考校园地图。名称和门面可能随时间调整。'],
      sources:[{name:'地图点位',url:'https://www.openstreetmap.org/node/'+id}]};
  }
  const shops=outlets.map(outlet);

  window.PixelCampusView = {
    ...source,
    width: viewRight - viewLeft,
    height: viewBottom - viewTop,
    spawn: projectPosition(source.spawn),
    boundary: source.boundary.map(project),
    buildings: source.buildings.map(projectFeature),
    roads: source.roads.map(projectFeature),
    areas: source.areas.map(projectFeature),
    labels: [...source.labels, ...modelLandmarks].map(projectLabel).concat(shops),
    shops,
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
