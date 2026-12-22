// The model uses metres, the map uses a rotated grid. Use local coordinates
// parallel to Guanghua Avenue, measured north from the south entrance.
(() => {
  'use strict';
  const X=235.5, Z=435;
  function point(T,world,east,up,north) {
    const c=Math.cos(world.northAngle),s=Math.sin(world.northAngle);
    return new T.Vector3(X+c*east-s*north,up,Z-s*east-c*north);
  }

  // Identify the particular exported rooftop, not the other library wings.
  // The collision index is built from the original GLB before this step.
  function towerBase(root) {
    const building=root.children.find(group=>group.children.some(part=>
      part.material?.name==='航拍屋顶 · central-canopy'));
    if (!building) return false;
    const glass=building.children.find(n=>n.material?.name.includes('mainlibrary'));
    if (!glass?.geometry.index) return false;
    const g=glass.geometry, pos=g.attributes.position;
    let cut=0;
    while (cut<pos.count && pos.getY(cut)<1) cut+=4;
    if (cut===0 || cut>=pos.count || Math.abs(pos.getY(cut)-27.9)>.1) return false;
    // The lower quads contain the entrance and the surveyed footprint.
    glass.userData.baseVertices=cut;
    g.setDrawRange(0,cut/4*6);
    for(const part of building.children) if (part!==glass) part.visible=false;
    return true;
  }

  // Two 23 m openings traced from the original central-canopy triangle
  // boundaries. The local Y of the shape is campus north before rotation.
  function canopy(T) {
    const frame=new T.Group();
    frame.name='主楼 · 双圆孔屋盖';
    const centres=[[-40.725,591.17],[-13.827,591.40]];
    const metal=new T.MeshLambertMaterial({color:0xc3ced3});
    const edge=new T.MeshLambertMaterial({color:0xe1e6e6});
    function slab(x0,x1,n0,n1,y,h,surface) {
      const plan=new T.Shape();
      plan.moveTo(x0,n0); plan.lineTo(x0,n1);
      plan.lineTo(x1,n1); plan.lineTo(x1,n0); plan.closePath();
      for(const [x,n] of centres) {
        const hole=new T.Path();
        hole.absarc(x,n,11.5,0,Math.PI*2,false);
        plan.holes.push(hole);
      }
      const geometry=new T.ExtrudeGeometry(plan,{depth:h,bevelEnabled:false,curveSegments:48});
      const mesh=new T.Mesh(geometry,surface);
      mesh.rotation.x=-Math.PI/2;
      mesh.position.y=y;
      mesh.castShadow=mesh.receiveShadow=true;
      frame.add(mesh);
    }
    slab(-55.46,49.46,578.9,605.9,70.64,2.9,metal);
    slab(-57.5,53.5,576.75,608.25,73.54,.64,edge);
    for(const [x,n] of centres) {
      const rim=new T.Mesh(new T.TorusGeometry(11.52,.145,6,96),metal);
      rim.rotation.x=-Math.PI/2;
      rim.position.set(x,74.21,-n);
      rim.castShadow=rim.receiveShadow=true;
      frame.add(rim);
    }
    return frame;
  }

  function build(T,scene,world,sky,textures) {
    const group=new T.Group();
    group.name='图书馆与行政楼 · 南立面';
    group.position.set(X,0,Z);
    group.rotation.y=world.northAngle;
    scene.add(group);
    const pale=0xd2d9dc,metal=0x88929b,shadow=0x34434f;
    const boxes=[];
    function box(x,y,n,w,h,d,color=pale) { boxes.push([x,y,-n,w,h,d,color]); }
    const positions=[],coords=[],indices=[];
    function wall(x,n,endX,endN,y,top,count,rows) {
      const i=positions.length/3;
      positions.push(x,y,-n,endX,y,-endN,endX,top,-endN,x,top,-n);
      const key=(x+n+y)%173;
      coords.push(0,0,key,count,0,key,count,rows,key,0,rows,key);
      indices.push(i,i+1,i+2,i,i+2,i+3);
    }
    function wing(left,right,y,top,rows,columns) {
      const front=579.4,back=605.5;
      wall(left,front,right,front,y,top,columns,rows);
      wall(right,back,left,back,y,top,columns,rows);
      wall(left,back,left,front,y,top,4,rows);
      wall(right,front,right,back,y,top,4,rows);
      for (let j=0;j<=rows;j++) {
        const level=y+(top-y)*j/rows;
        for (const n of [front-.12,back+.12]) box((left+right)/2,level,n,right-left+.5,.38,.85);
        for (const x of [left,right]) box(x,level,592.45,.6,.33,26.4);
      }
      for (let j=0;j<=columns;j++) {
        const x=left+(right-left)*j/columns;
        for (const n of [front,back]) box(x,(y+top)/2,n,.34,top-y,.82);
      }
    }
    wing(-55,49,27.9,49.3,5,13);
    wing(-2,49,49.3,70.7,5,7);
    group.add(canopy(T));
    // Narrow shadow lines on the fascia. No continuous box crosses a light well.
    for(const n of [577.2,607.8]) box(-2,73.41,n,109.2,.22,.94,shadow);
    for(const x of [-56.1,52.1]) box(x,73.41,592.5,1,.22,30.2,shadow);
    box(-53.96,60,592.5,2.62,21.5,26.5,0xb0b5bb);
    for (const [y,start,rows] of [[27.9,-55,13],[49.3,-2,7]]) {
      const w=(49-start)/rows;
      for (let k=0;k<rows;k++) {
        for (let i=1;i<4;i++) box(start+(k+i/4)*w,y+10.7,579.34,.075,21.4,.175,0x596f7e);
      }
      for (let j=0;j<5;j++) box((49+start)/2,y+j*4.28+3.1,579.33,rows*w,.078,.18,0x667b86);
    }
    // From the south the higher headhouse stands directly above the core.
    box(21,75.31,595,24,2.34,12,0x98a7b0);
    box(27.3,78.77,594,10.25,9.3,10.5,0x71818b);
    for(const side of [-1,1]) box(27.3+side*5.06,78.78,594,.29,9.39,10.9,metal);
    box(27.3,83.52,594,10.84,.33,11.16,0xcbd2d5);
    for(let j=0;j<11;j++) box(27.3,79.27+j*.31,588.68,8.9,.145,.24,0x3b515d);
    box(-28.5,49.4,592.5,53,.37,26.6);
    for(const n of [579.4,605.5]) {
      for(let j=0;j<=26;j++) box(-54+j*2,50,n,.063,1.1,.063,metal);
      box(-28,50.55,n,52,.075,.08,metal);
    }
    // A light stone core breaks up the blue curtain wall. Ribbon windows
    // have their own reveals and mullions, including on the lower floors.
    box(27.3,38.9,579.55,18.8,63.7,3.1,0xc2c4c4);
    for(const side of [-1,1]) box(27.3+side*9.17,38.9,577.85,.26,63.7,.46);
    for (let j=0;j<16;j++) {
      const y=9.25+3.86*j;
      box(27.3,y,577.9,12.58,1.97,.23,shadow);
      box(27.3,y-.97,577.78,12.9,.13,.6,0xb2b9bd);
      for (let k=0;k<7;k++) {
        box(21.98+k*1.77,y,577.756,1.67,1.68,.09,(k+j)%4 ? 0x39536e:0x465e76);
      }
      box(27.3,y+1.89,577.975,18.24,.047,.075,metal);
    }
    for(let k=-4;k<=4;k++)box(27.3+k*2,38.9,577.987,.036,63.7,.038,0x94999d);
    // A cantilevered entrance above the existing walkable concourse.
    // Continue the east return to the same podium line as the GLB.
    wall(37.45,584.45,47.05,584.45,.45,27.9,2,6);
    wall(47.05,584.45,47.05,586.6,.45,27.9,1,6);
    box(42.6,27.84,581.4,12,.27,6.9);
    box(47.09,13.99,584.48,.47,27.98,.48);
    box(0,6.42,576.5,86,.95,10.8);
    box(0,6.29,571.02,86.25,.67,.31,0xe1e1dc);
    box(0,5.974,570.98,86.25,.115,.34,0x495a62);
    box(-24.7,6.42,568.2,39.9,.95,11.1);
    box(-24.7,5.88,568.2,39.8,.18,10.9,shadow);
    for (const x of [-43,-35,-27,-19,-11]) box(x,5.79,568.1,.23,.22,10.5,0xc2c8c7);
    box(0,5.88,576.5,85.5,.18,10.42,shadow);
    for (let k=-5;k<=5;k++) {
      box(k*8,3.1,579.9,.56,6,.54,metal);
      box(k*8,5.78,576.2,.23,.22,10.4,0xc2c8c7);
    }

    const wallMesh=new T.BufferGeometry();
    wallMesh.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    wallMesh.setAttribute('bayGrid',new T.Float32BufferAttribute(coords,3));
    wallMesh.setIndex(indices);
    wallMesh.computeVertexNormals();
    const glass=new T.MeshLambertMaterial({color:0x6c7b82,side:T.DoubleSide});
    glass.name='实景立面 · mainlibrary';
    window.PixelArchitecture.apply(glass,sky,textures);
    const glazing=new T.Mesh(wallMesh,glass);
    glazing.castShadow=glazing.receiveShadow=true;
    group.add(glazing);
    const stone=new T.MeshLambertMaterial();
    stone.onBeforeCompile=shader=>{
      shader.uniforms.mineral={value:textures.stone};
      shader.vertexShader='varying vec3 elevation;\n'+shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\nelevation=(instanceMatrix*vec4(position,1.)).xyz;');
      shader.fragmentShader='varying vec3 elevation; uniform sampler2D mineral;\n'+
        shader.fragmentShader.replace('#include <color_fragment>',`
          #include <color_fragment>
          vec2 uvStone=vec2(elevation.x+elevation.z,elevation.y+elevation.z*.13);
          vec2 st=uvStone*vec2(.74,1.27);
          vec2 df=min(fwidth(st),vec2(.38));
          vec2 joints=smoothstep(vec2(.479)-df*.4,vec2(.5)+df*.4,abs(fract(st)-.5));
          float age=fract(sin(dot(floor(st),vec2(31.47,55.21)))*4312.);
          diffuseColor.rgb*=vec3(.91,.956,1.03)*(.743+.29*texture2D(mineral,uvStone*.25).r
            +.119*age-.204*max(joints.x,joints.y));`);
    };
    const trim=new T.InstancedMesh(new T.BoxGeometry(),stone,boxes.length);
    const matrix=new T.Matrix4(), color=new T.Color();
    boxes.forEach(([x,y,z,w,h,d,tint],i)=>{
      trim.setMatrixAt(i,matrix.makeScale(w,h,d).setPosition(x,y,z));
      trim.setColorAt(i,color.set(tint));
    });
    trim.castShadow=trim.receiveShadow=true;
    group.add(trim);

    const canvas=document.createElement('canvas');
    canvas.width=1536;canvas.height=156;
    const ctx=canvas.getContext('2d');
    ctx.font='bold 147px KaiTi, STKaiti, SimSun, serif';
    ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.fillStyle='#98211a';
    [...'中国石油大学'].forEach((c,i)=>ctx.fillText(c,128+i*256,83));
    const map=new T.CanvasTexture(canvas);
    map.colorSpace=T.SRGBColorSpace;
    map.anisotropy=4;
    const name=new T.Mesh(new T.PlaneGeometry(27,2.8),
      new T.MeshLambertMaterial({map,alphaTest:.29,emissive:0x310606}));
    name.position.set(-30,72.05,-578.78);
    group.add(name);
  }

  // A row of pedestrian paths between the student residences. The centres
  // follow the map, leaving the full width of each footpath free.
  const walks=[
    [-152,542,-235,545],
    [-151,464,-229,461],
    [-139,342,-217,343],
  ];
  // Landscape islands in the wide paved gaps. Keep the central east-west
  // lane, north-south crossings and entrance aprons unobstructed.
  const beds=[
    [-210,282,-184,282],[-178,282,-151,282],[-208,292,-186,292],[-176,292,-147,292],
    [302,130.7,342,129.4],[365,128.7,407,127.35],
    [302,184,340,184.1],[369,184.2,404,184.3],
    [308,237.1,345,236.5],[370,236.1,402,235.6],
    [-50,692,-12,692],[18,691,57,691],[86,690,124,690],
  ];
  for(const [x,n] of [[-405,628],[-432,512.4],[-456.7,390.4],[-481,271.1]]) {
    for(const north of [n+5.8,n+12.5]) {
      beds.push([x+6,north,x+20,north],[x+37,north,x+52,north]);
    }
  }
  function along([x,y,u,v],t,offset=0) {
    const width=Math.hypot(u-x,v-y);
    return [x+t*(u-x)-(v-y)*offset/width,y+t*(v-y)+(u-x)*offset/width];
  }
  function paths(T,world,scene,lamps) {
    const frame=new T.Group(), parts=[],lights=[];
    frame.name='公寓步道 · 绿地、长椅和照明';
    frame.position.set(X,0,Z);
    frame.rotation.y=world.northAngle;
    scene.add(frame);
    function put(list,walk,t,lateral,y,width,height,depth,color) {
      const [u,v]=along(walk,t,lateral);
      const angle=Math.atan2(walk[3]-walk[1],walk[2]-walk[0]);
      const m=new T.Matrix4().makeRotationY(angle);
      m.scale(new T.Vector3(width,height,depth)).setPosition(u,y,-v);
      list.push([m,new T.Color(color)]);
    }
    for(const bed of beds) {
      const len=Math.hypot(bed[2]-bed[0],bed[3]-bed[1]);
      put(parts,bed,.5,0,.065,len,.159,2.66,0xb8bcb4);
      put(parts,bed,.5,0,.153,len-.28,.08,2.35,0x648747);
    }
    const iron=0x353c41;
    for (const walk of walks) {
      const span=Math.hypot(walk[2]-walk[0],walk[3]-walk[1]);
      for(const sign of [-1,1]) {
        for (let i=0;i<5;i++) {
          const t=(i+.5)/5;
          // Lamp head and bracket with warm luminous underside.
          put(parts,walk,t,sign*3.52,2.4,.105,4.8,.105,iron);
          put(parts,walk,t,sign*3.52,.36,.19,.72,.19,iron);
          put(parts,walk,t,sign*2.87,4.78,.105,.1,1.3,iron);
          put(parts,walk,t,sign*2.21,4.78,.38,.13,1.02,iron);
          put(lights,walk,t,sign*2.21,4.69,.31,.065,.98,0xffefd0);
          const [x,y]=along(walk,t,sign*2.21);
          lamps.push(point(T,world,x,4.62,y));
        }
        for(const t of [.25,.65]) {
          for(const d of [-1,1]) put(parts,walk,t+d*.68/span,sign*3.92,.225,.08,.45,.5,iron);
          for (let i=-1;i<=1;i++) put(parts,walk,t,sign*3.92+i*.16,.46,2.05,.07,.145,0x985f3d);
          for(let j=0;j<2;j++) put(parts,walk,t,sign*4.16,.69+j*.16,2.05,.14,.058,0xa87149);
          for(const d of [-1,1]) put(parts,walk,t+d*.68/span,sign*4.21,.64,.06,.54,.055,iron);
        }
        for(const offset of [2.92,6.58]) put(parts,walk,.5,sign*offset,.064,span-3,.14,.15,0xbab9ad);
      }
    }
    const shape=new T.BoxGeometry();
    const panels=new T.MeshLambertMaterial();
    for(const list of [parts,lights]) {
      const mesh=new T.InstancedMesh(shape,list===parts ? new T.MeshLambertMaterial() : panels,list.length);
      list.forEach(([m,c],i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,c);});
      mesh.receiveShadow=mesh.castShadow=list===parts;
      frame.add(mesh);
    }
    return brightness=>panels.emissive.set(0xffe3ba).multiplyScalar(brightness*3.15);
  }

  // Background walkers shuttle along a narrow loop on each footpath.
  // They use the same articulated rig as classmates, without conversation UI.
  function pedestrians(T,world) {
    const clothes=[0xe2d9c2,0x465c74,0x7d3b44,0x354243,0x456c69,0xdfbf88,0x908e95];
    // The main avenue has two outer pavements. Leave the junctions clear.
    const sidewalks=[];
    for (const x of [-17.56,22.1]) {
      for (const [start,end] of [[36,81],[102,156],[236,311]]) {
        sidewalks.push([x,start,x,end]);
      }
    }
    const routes=[...walks,...sidewalks].map(walk=>{
      const [x,y,u,v]=walk;
      const start=point(T,world,x,.04,y),end=point(T,world,u,.04,v);
      const tangent=end.clone().sub(start),span=tangent.length();
      tangent.normalize();
      const side=new T.Vector3(-tangent.z,0,tangent.x);
      const centre=start.clone().lerp(end,.5);
      return {start,tangent,span,side,centre};
    });
    const loopPos=new T.Vector3();
    return (actors,focus,elapsed,minutes)=>{
      if (minutes<360 || minutes>1340) return;
      for (let row=0;row<routes.length;row++) {
        const {start,tangent,span,side,centre}=routes[row];
        if (focus.distanceToSquared(centre)>155*155) continue;
        const residential=row<walks.length;
        const count=residential ? 9 : 4;
        for(let i=0;i<count;i++) {
          const speed=1.18+(i%3)*.11;
          const phase=(elapsed*speed+(i*17.41+row*9.13))%(2*span);
          const forward=phase<span ? 1 : -1;
          const along=span-Math.abs(phase-span);
          const lane=(residential ? .49+.19*(i%3) : .42)*forward;
          const nearEnd=Math.min(along,span-along);
          const offset=lane*Math.min(1,nearEnd/1.5);
          loopPos.copy(start).addScaledVector(tangent,along).addScaledVector(side,offset);
          const yaw=Math.atan2(tangent.x*forward,tangent.z*forward);
          actors.push({kind:'passerby',id:'path-'+row+'-'+i,x:loopPos.x,y:loopPos.y,z:loopPos.z,
            moving:true,speed,yaw,entity:{color:clothes[(i+row)%clothes.length]}});
        }
      }
    };
  }

  function planting(T,world,existing=[]) {
    let seed=247;
    const rand=()=>(seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296;
    const plants=[];
    function add(u,v,size,kind='hedge') {
      const {x,z}=point(T,world,u,0,v);
      plants.push({x,z,base:0,length:size,kind});
    }
    for (const sign of [-1,1]) {
      // Keep the centre of the avenue and every crosswalk clear.
      for(const [a,b] of [[40,81],[102,158],[181,214],[238,311],[354,407]]) {
        for(let v=a;v<b;v+=1.38) {
          const x=v>344 ? 7.5 : 21.86;
          add(1.7+sign*(x+rand()*.65),v,.39+rand()*.28);
          if (rand()>.58) add(1.7+sign*(x+.83),v+.64,.32+rand()*.22);
        }
        if (a>=102) {
          for(let v=a===181?202:a+3;v<b-1;v+=8.2) add(1.1+sign*(v>344?12:4.55),v,1.96+rand()*.46,'blossom');
        }
      }
      for(let j=0;j<3;j++) {
        for(let i=0;i<11;i++) {
          add(1.8+sign*(2.7+j*1.28),43+i*1.45,.52+rand()*.23,j===1?'flowers':'hedge');
          add(1.5+sign*(2.5+j*1.1),288+i*1.4,.44+rand()*.2,j===0?'hedge':'flowers');
        }
      }
      for(let j=0;j<9;j++) {
        const u=sign*(j*5.95+7);
        for(let i=0;i<6;i++) add(u+i*.91,405,.46+rand()*.32);
      }
    }
    for(let j=0;j<34;j++) {
      const a=j*Math.PI/17;
      if(Math.abs(Math.sin(a))<.4 || Math.abs(Math.cos(a))<.25) continue;
      add(-1.9+8.9*Math.cos(a),476.2+7*Math.sin(a),.51+rand()*.33);
    }
    for (const walk of walks) {
      for (const sign of [-1,1]) {
        for(let j=0;j<9;j++) {
          const [x,y]=along(walk,(j+.48)/9,sign*5.5);
          add(x,y,2.28+rand()*.73,'alley');
        }
        for(let j=0;j<48;j++) {
          const t=(j+.5)/48;
          if (t<.03 || t>.97 || Math.abs(t-.25)<.028 || Math.abs(t-.65)<.028) continue;
          const [x,y]=along(walk,t,sign*4.63);
          add(x,y,.34+rand()*.23);
        }
      }
    }
    for(const bed of beds) {
      const len=Math.hypot(bed[2]-bed[0],bed[3]-bed[1]);
      const count=Math.max(2,Math.round(len/8));
      for(let i=0;i<count;i++) {
        const [u,v]=along(bed,(i+.5)/count,0);
        add(u,v,2.32+.65*rand(),'alley');
      }
      for(let i=1;i<len-1;i+=1.27) {
        const [u,v]=along(bed,i/len,rand()*.6-.3);
        add(u,v,.56+.32*rand());
      }
    }
    // OSM 924354537, the park between Wenli and South Teaching. The
    // path junctions come from the same projection as the walking graph.
    // Keep the diagonal paths open, including the north-east spur.
    const paths=[[18,171,109,171],[109,171,179,173],[93,170,38,122],
      [102,170,102,227],[109,171,179,230],[145,201,179,203]];
    function clearance(x,y,[a,b,c,d]) {
      const dx=c-a,dy=d-b;
      const t=Math.min(1,Math.max(0,((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy)));
      return Math.hypot(x-a-t*dx,y-b-t*dy);
    }
    const occupied=existing.filter(p=>p.length>1).map(({x,z})=>[x,z]);
    function grove(u,v,size,kind) {
      const p=point(T,world,u,0,v);
      if(occupied.some(([x,z])=>(x-p.x)**2+(z-p.z)**2<16)) return;
      occupied.push([p.x,p.z]);
      add(u,v,size,kind);
    }
    for(let u=31;u<168;u+=7.7) for(let v=135;v<221;v+=7.1) {
      const x=u+rand()*4.6-2.3,y=v+rand()*4.4-2.2;
      if(paths.some(path=>clearance(x,y,path)<3.85)) continue;
      // Leave several clearings in the lawn, with taller trees at its edges.
      const edge=x<44 || x>155 || y<146 || y>208;
      if(!edge && (Math.sin(x*.12)+Math.cos(y*.189)<.32 || rand()<.26)) continue;
      grove(x,y,(edge?3.01:2.42)+rand()*1.37,edge || rand()<.83?'alley':'blossom');
    }
    // Gardens on the east pavement, then the named streets' two wooded
    // medians. Keep the busier junctions clear of canopies.
    for(const [x,a,b] of [[26,46,82],[27,89,119],[-25,40,84],[-27,101,153]]) {
      for(let y=a+2;y<b;y+=6.55) grove(x+rand(),y,3.14+rand()*.96,'alley');
    }
    for(const [a,b,left,right] of [[57,138,-4.9,11.1],[235,324,-7,9]]) {
      for(let y=a;y<=b;y+=6.85) {
        for(const x of [left+1.9,right-2]) grove(x+rand()*.46,y,2.98+rand()*1.1,'alley');
      }
    }
    // A pair of fan-shaped flower beds on each side of the sculpture.
    for(const sign of [-1,1]) for(let i=0;i<16;i++) {
      const a=.5+i*.036;
      add(1.3+sign*7.17*Math.sin(a),189.94-7.62*Math.cos(a),.59+rand()*.06,'flowers');
    }
    return plants;
  }
  // Shots use the same datum as the tower. A fixed orbit centre lets users
  // reframe the scene without moving the student or changing the game clock.
  function viewpoints(T,world) {
    return [
      ['主楼红旗',[-24,26,392],[-7,33.8,546],28],
      ['光华大道',[17,17,181],[9,6,311],45],
      ['子元广场',[82,58,434],[-56,21,437],51],
      ['宿舍楼间',[-141,13,543],[-199,9.5,547.7],50],
      ['南门校名',[.2,5.65,-21],[0,2.8,2.5],38,1320],
      ['创造太阳',[-8,14,154],[.8,6.9,188],35],
      ['田径场',[-8,99,679],[-114,4,795],57],
      ['体育馆',[-207,60,717],[-296,32,826],50],
      ['球场全景',[196,128,684],[39,3,791],55],
      ['钟楼',[-10,24,106],[-56,26,154],43],
      ['东馆与小黄山',[168,172,270],[397,32,457],58],
      ['东馆露台',[289,78,376],[380,24,423],49],
      ['十一号楼',[-419,17,578],[-380,12,605],43],
      ['黄河路连廊',[-281,25,646],[-335,13,648],49],
      ['公寓内院',[-261,71,269],[-153,14,290],49],
      ['研究生公寓',[216,44,390],[344,15,281],33],
      ['南教楼',[-12,65,150],[96,19,231],43],
      ['工科楼群',[-153,48,-58],[-323,14,48],32],
      ['工科楼E座南侧',[126,69,-102],[245,40,16],39],
      ['东南教学区',[447,124,-123],[297,38,0],43],
      ['特种实验楼',[-137,75,58],[-207,26,149],48],
      ['基础实验楼',[161,82,803],[45,16,689],42],
      ['一至三号公寓',[-48,33,350],[-107,11,450],42],
      ['玉兰苑沿街',[-248,6.3,646],[-234.5,3.1,665],44],
      ['逸夫会议中心',[-21,27,40],[-87,12,99],51],
      ['文理楼',[12,21,25],[55,10,40],48],
      ['南门中轴',[.8,20,102],[1,10.7,183],39],
      ['南门双翼',[2.1,1.85,-45],[0,10.6,3],49,1370],
      ['海侧看主楼',[1,56,-226],[0,35,327],40,1560],
      ['双圆孔屋盖',[-104,115,456],[-2,40,575],47],
      ['训练馆',[-304,36,658],[-345,25,759],43],
      ['讲堂群',[158,84,486],[275,32,694],42],
      ['西区球场',[-435,132,162],[-438,8,187],48],
      ['唐岛湾全景',[155,960,355],[155,40,455],60],
    ].map(([name,eye,target,fov,sight=0])=>{
      const focus=point(T,world,...target);
      const delta=point(T,world,...eye).sub(focus);
      return {name,focus,fov,sight,distance:delta.length(),pitch:Math.asin(delta.y/delta.length()),
        bearing:Math.atan2(target[0]-eye[0],target[2]-eye[2])};
    });
  }
  window.PixelAvenue={canopy,point,paths,pedestrians,viewpoints,towerBase,build,planting};
})();
