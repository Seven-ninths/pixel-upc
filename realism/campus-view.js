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

  // A mapped footway (924350863) crosses the east end of 18. The arcade
  // is open at ground level, with a glazed corridor above. Intersect that
  // centreline with the two original wall edges; retain the roof outline.
  const roads=source.roads.map(projectFeature);
  const buildings=source.buildings.map(projectFeature);
  const hall18=buildings.find(t=>t.name==='18号学生公寓');
  const [start,end]=roads.find(t=>t.osmWay===924350863).points.slice(-2);
  const passageHalf=3.05;
  const opening=edge=>{
    const a=hall18.points[edge],b=hall18.points[edge+1];
    const dx=b[0]-a[0],dy=b[1]-a[1],px=end[0]-start[0],py=end[1]-start[1];
    const t=((start[0]-a[0])*py-(start[1]-a[1])*px)/(dx*py-dy*px);
    const r=passageHalf*unitsPerMeter/Math.hypot(dx,dy);
    const at=u=>[a[0]+u*dx,a[1]+u*dy];
    return {edge,lo:t-r,hi:t+r,first:at(t-r),last:at(t+r),center:at(t)};
  };
  const northDoor=opening(0),southDoor=opening(3);
  const passage18={half:passageHalf,northDoor,southDoor};
  const [ne,nw,sw,mid,se]=hall18.points;
  hall18.collisionParts=[[northDoor.last,nw,sw,mid,southDoor.first],
    [ne,northDoor.first,southDoor.last,se]];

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
    [8579025243,'肯德基（石油大学店）','玉兰苑附近','meal',120.1670222,35.9423991,yulan,11,0xb22c31],
    [8579026085,'超市（11 号公寓）','11 号学生公寓','market',120.1666859,35.9417932,[-291.1,621,-291.9,643],7.4,0x275596],
    [8629536354,'超市（15 号公寓）','15 号学生公寓','market',120.1675595,35.9397913,[-363.6,406.9,-363.8,390.4],9,0x235889],
    [9122015368,'超市（17 号公寓）','17 号学生公寓','market',120.1683182,35.9386353,[-480.9,249.1,-366.5,252.7],7.1,0x275596],
    [8629536334,'超市（研 2 公寓）','研究生公寓 2 号楼','market',120.1746284,35.9419143,[289.6,222.9,289.3,199.8],10.2,0x235889],
  ];
  const [lng0,lat0]=source.geo.originLonLat,[mx,my]=source.geo.unitsPerDegree;
  const toMap=(lng,lat)=>project([(lng-lng0)*mx,(lat0-lat)*my]);

  // OSM bicycle_parking. Node 9122015334 falls inside residence 18 in
  // the model, so it is left out pending better survey information.
  const cycleParking = [
    [9122015335, '19号公寓旁', 120.1699283, 35.9398804, 0],
    [9122015336, '南教楼西侧', 120.1715846, 35.9413389, Math.PI/2],
    [9122015337, '讲堂群西侧', 120.1707388, 35.9448805, 1.18],
    [9122015338, '讲堂群西南侧', 120.1707600, 35.9443876, .03],
  ].map(([id,area,lon,lat,angle]) => {
    const [x,y]=toMap(lon,lat);
    // The nearest road to residence 19 ends 17 m away. Continue along
    // the unobstructed path between the two courtyard beds.
    const unit=source.geo.unitsPerMeter;
    const approach=id===9122015335 ? {x:x+2.6*unit,y:y-3.1*unit} : null;
    return { x,y,id,angle,approach,parking:true,name:area+'停车点',rank:3 };
  });

  function outlet([id,name,address,kind,lon,lat,wall,width,color]) {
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
    const note=kind==='meal'?'可在学生模式中点餐。':'学生模式可购买零食和日用品。';
    const school=kind==='meal'
      ? {name:'学校就餐说明',url:'https://cie.upc.edu.cn/admission_cn/xysh1/xyss.htm'}
      : {name:'校方生活网点指南',url:'https://hqc.upc.edu.cn/2026/0904/c22148a499027/page.htm'};
    return {x,y,name,rank:3,entrance:{x:ex,y:ey},shop:{id,kind,east,north,u,v,width,color,address},
      summary:address+'。'+note,details:['入口与外观为示意，价格仅用于游戏。实际营业情况请以现场为准。'],
      sources:[school,{name:'地图点位',url:'https://www.openstreetmap.org/node/'+id}]};
  }
  // The school identifies the side of each residence, not a surveyed
  // doorway. Use that facade for the marker and a separate walkable stop.
  function service(id,name,address,wall,width,color,photo=false) {
    const [a,b,c,d]=wall,len=Math.hypot(c-a,d-b);
    const u=(c-a)/len,v=(d-b)/len,east=(a+c)/2,north=(b+d)/2;
    const at=out=>{
      const e=east+out*v,n=north-out*u;
      const [x,y]=toMap(120.1708+(235.5+cos*e-sin*n)/90228.8108,
        35.94275-(435-sin*e-cos*n)/110957.9395);
      return {x,y};
    };
    return {...at(0),name,rank:3,entrance:at(4.65),shop:{kind:'service',id,east,north,u,v,width,color,address},
      summary:address+'。',details:photo?['按实拍和地图圈注定位，具体门面位置为估算。']:['校方指南标注了楼栋和方位。门面与到达点为示意，具体位置和办理时间请以现场为准。'],
      sources:[{name:photo?'学校后勤指南（快递点方位）':'学校后勤服务指南',url:'https://hqc.upc.edu.cn/2026/0626/c22148a496051/page.htm'},
        {name:'公寓地图轮廓',url:'https://www.openstreetmap.org/way/'+id}]};
  }
  const shops=outlets.map(outlet).concat([
    service(924350817,'中国邮政营业厅','13号学生公寓东侧',[-317.71,493.99,-319.02,527.46],8.2,0x156049),
    service(932310170,'后勤服务大厅','18号学生公寓北侧',[-125.49,326.67,-219,328.38],9.6,0x453349),
    service(924350829,'中国石油大学警务室','3号学生公寓风华路一侧',[-107.84,380.32,-107.78,387.84],7.52,0x14294e,true),
  ]);

  window.PixelCampusView = {
    ...source,
    width: viewRight - viewLeft,
    height: viewBottom - viewTop,
    spawn: projectPosition(source.spawn),
    boundary: source.boundary.map(project),
    buildings, roads, passage18,
    areas: source.areas.map(projectFeature),
    labels: [...source.labels, ...modelLandmarks].map(projectLabel).concat(shops),
    shops, cycleParking,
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
