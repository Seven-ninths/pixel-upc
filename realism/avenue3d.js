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

  // The photos constrain the outline and proportions, not survey points.
  // Fit the sweep between the two measured returns of the library podium.
  const lobby={
    left:-44,right:-8,panes:24,rise:.145,landing:1.82,tread:.41,setback:1.34,columnRadius:.226,
    front(x) {
      const ease=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
      return 555.12+5.36*ease((x+44)/18)+3.02*ease((x+17)/9);
    },
    columns:[-43.25,-38.75,-34.25,-29.75,-23.75,-19.25,-14.75,-10.25],
    surface(x,n) {
      if(x<this.left || x>this.right) return 0;
      const d=this.front(x)-n;
      if(d<0 || d>this.landing+2*this.tread) return 0;
      return (d<=this.landing?3:d<=this.landing+this.tread?2:1)*this.rise;
    }
  };

  function foyer(T,parent,sky) {
    const group=new T.Group();
    group.name='图书馆 · 弧形玻璃门厅';
    parent.add(group);
    const {left,right,panes,front,rise,landing,tread,columns}=lobby;
    const pitch=(right-left)/panes,deck=3*rise;
    const metal=0x54636a,steel=0x9ca6a7,graphite=0x27333b;
    const batches=new Map(),box=new T.BoxGeometry(),round=new T.CylinderGeometry(1,1,1,24);
    const up=new T.Vector3(0,1,0),v=(x,y,n)=>new T.Vector3(x,y,-n);
    function solid(kind,shape,pose,tint) {
      if(!batches.has(kind)) batches.set(kind,{shape,items:[]});
      batches.get(kind).items.push([pose,tint]);
    }
    function block(kind,x,y,n,w,h,d,tint,angle=0) {
      solid(kind,box,new T.Matrix4().makeRotationY(angle).scale(v(w,h,-d)).setPosition(x,y,-n),tint);
    }
    function beam(kind,a,b,r,tint) {
      const vec=b.clone().sub(a),len=vec.length();
      solid(kind,round,new T.Matrix4().compose(a.clone().lerp(b,.5),
        new T.Quaternion().setFromUnitVectors(up,vec.normalize()),new T.Vector3(r,len,r)),tint);
    }
    // Each ribbon is continuous at the joints, including the three nosings.
    function ribbon(name,lo,hi,near,far,tint,glow) {
      const verts=[],indices=[],levels=[],color=new T.Color(tint);
      for(let j=0;j<=panes*3;j++) {
        const x=left+(right-left)*j/(panes*3),n=front(x);
        const a=n+near,b=n+far,i=verts.length/3;
        for(const [y,z,light] of [[lo,a,.48],[hi,a,.76],[hi,a,1],[hi,b,.82],
          [hi,b,.65],[lo,b,.51],[lo,b,.61],[lo,a,.68]]) {
          verts.push(x,y,-z);
          levels.push(color.r*light,color.g*light,color.b*light);
        }
        if(j) for(let k=i;k<i+8;k+=2) indices.push(k-8,k,k+1,k-8,k+1,k-7);
        if(!j || j===panes*3) indices.push(i,i+1,i+3,i,i+3,i+5);
      }
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(verts,3));
      g.setAttribute('color',new T.Float32BufferAttribute(levels,3));
      g.setIndex(indices);g.computeVertexNormals();
      const mesh=new T.Mesh(g,surface(glow));
      mesh.material.vertexColors=true;mesh.material.side=T.DoubleSide;
      mesh.name=name;mesh.castShadow=mesh.receiveShadow=true;
      group.add(mesh);
    }
    function surface(boost) {
      const mat=new T.MeshLambertMaterial();
      if(boost) {
        mat.customProgramCacheKey=()=>'foyer-'+boost;
        mat.onBeforeCompile=shader=>{
          shader.uniforms.libraryDay=sky.day;
          shader.vertexShader='varying vec3 foyerSite;\n'+shader.vertexShader.replace(
            '#include <begin_vertex>',`
              #include <begin_vertex>
              #ifdef USE_INSTANCING
                foyerSite=(instanceMatrix*vec4(position,1.)).xyz;
              #else
                foyerSite=position;
              #endif`);
          shader.fragmentShader='uniform float libraryDay; varying vec3 foyerSite;\n'+shader.fragmentShader.replace(
            '#include <emissivemap_fragment>',`
              #include <emissivemap_fragment>
              vec3 r=foyerSite;
              float h=r.y;
              float u=r.x+.32*r.z;
              float grain=fract(52.982*fract(dot(floor(vec2(u,h-r.z)*137.),vec2(.06711,.005837))));
              float spill=.53+.47*smoothstep(.34,1.25,h)+.44*smoothstep(3.9,6.36,h);
              float bounce=.64+.36*smoothstep(0.,1.4,abs(h-.42));
              float falloff=.79+.18*cos(2.46*r.x+.43*r.z)+.1*sin(u*1.72);
              float facing=.72+.34*abs(normal.z)+.3*max(0.,normal.y);
              float light=spill*facing*(falloff+.08*grain)*bounce;
              if(h<.44) light=(.45+.32*falloff+.16*grain)*(.4+.43*normal.y);
              if(h>6.4) light=(.64+.11*cos(r.x*3.3)+.04*grain)*(.6+.65*abs(normal.y));
              ${boost===.38?'light=(.51+.54*normal.x+.41*abs(normal.z)+.12*grain)*spill;':''}
              ${boost===3.15?'light=1.;':''}
              totalEmissiveRadiance+=diffuseColor.rgb*mix(${boost.toFixed(3)},.041,libraryDay)
                *vec3(1.,.981,.957)*max(.08,light);`);
        };
      }
      return mat;
    }
    for(let k=0;k<3;k++) ribbon('花岗岩踏步',k*rise,(k+1)*rise,-landing-(2-k)*tread,3.4,
      k===2?0xb4b7b5:0x70797e,k===2?.83:.52);
    ribbon('金属包边檐口',6.54,7.25,-2.1,4.1,0x909da5,.12);
    ribbon('檐底',6.48,6.54,-2.06,3.65,0xd6d8d6,.52);
    ribbon('吊顶',6.37,6.47,.02,3.5,0xe6e5df,.91);
    for(const x of columns) {
      const n=front(x)-lobby.setback;
      beam('columns',v(x,deck,n),v(x,6.5,n),lobby.columnRadius,0x9da2a4);
      for(const h of [deck+.058,6.39]) beam('columns',v(x,h-.057,n),v(x,h+.057,n),.234,metal);
    }
    for(let j=0;j<panes;j++) {
      const a=left+j*pitch,b=a+pitch,x=(a+b)*.5,n=(front(a)+front(b))*.5;
      const theta=Math.atan2(front(b)-front(a),pitch),w=pitch/Math.cos(theta);
      const strip=(kind,y,d,h,t,col)=>block(kind,x,y,n+d,w+.008,h,t,col,theta);
      strip('glass',3.42,0,5.95,.016,0xafc6cf);
      strip('room',3.42,2.32,6,.15,j%5===0?0xc2c1ba:0xe3e1d9);
      strip('room',.58,2.16,.29,.23,0x747b80);
      strip('room',5.44,2.13,.16,.33,0xb3b7b5);
      for(const y of [deck+.04,1.93,3.41,4.89,6.35]) {
        strip('joinery',y,-.017,.021,.025,metal);
        // Point-fixing plates straddle each pane joint. Keep the arms
        // flush against the glass and clear of the walking surface.
        block('joinery',a,y,front(a)-.043,.068,.068,.055,graphite,theta);
        if(y>1. && y<6.) for(const side of [-1,1]) {
          const u=a+.087*side;
          block('joinery',u,y,front(u)-.042,.161,.018,.023,steel,theta);
          beam('columns',v(u,y,front(u)-.077),v(u,y,front(u)-.044),.024,metal);
        }
      }
      block('joinery',a,3.42,front(a)-.022,.02,5.94,.028,metal);
      for(const z of [.48,1.44]) strip('light',6.32,z,.061,.42,0xffffff);
      if(j%3===0) block('room',x,3.44,n+2.01,.27,5.93,.49,0xfbf9ed);
      if(j<8 || j>=21) {
        strip('room',2.58,2.03,2.53,.11,0x728489);
        for(let k=0;k<4;k++) strip('room',1.6+k*.52,1.96,.035,.15,0xb6b6ab);
      }
    }
    for(const x of [left,right]) block('room',x,3.39,front(x)+2.5,.17,6.1,5,0xbcbcb8);
    // Vestibule doors and a suspended laminated-glass canopy.
    const gate=-26.75,n0=front(gate);
    for(let i=-2;i<=2;i++) {
      const x=gate+i*1.22;
      block('joinery',x,1.95,front(x)-.085,.081,3.01,.12,graphite);
      if(i) {
        const u=x-Math.sign(i)*.14,n=front(u);
        beam('columns',v(u,1.22,n-.21),v(u,2.06,n-.21),.023,steel);
        for(const y of [1.28,2.]) beam('columns',v(u,y,n-.21),v(u,y,n-.02),.018,metal);
      }
    }
    block('joinery',gate,3.38,n0-.24,5,.19,.42,graphite);
    block('joinery',gate,3.67,n0-2.46,6.42,.079,4.55,0x536c73);
    for(let i=-3;i<=3;i++) {
      const x=gate+i*1.04;
      block('joinery',x,3.57,n0-2.46,.083,.14,4.66,graphite);
      if(i%2) beam('columns',v(x,3.7,n0-4.31),v(x,6.52,front(x)-1.86),.022,metal);
    }
    // Stair flight, intermediate landing and handrail visible through the east bays.
    const sx=-22.8,sn=561.55;
    for(let k=0;k<21;k++) {
      const x=sx+k*.298,h=deck+.163*(k+1);
      block('room',x,h-.092,sn,.319,.184,1.25,0xc7c7c1);
      block('room',x,h,sn,.315,.039,1.29,0xf4efe9);
      if(k%2===0) block('joinery',x,h+.48,sn-.62,.031,.96,.031,metal);
    }
    for(const y of [1.02,1.51]) beam('columns',v(sx,y,sn-.62),v(sx+5.96,y+3.26,sn-.62),.034,metal);
    // A single level landing meets the sloping rail at its last post.
    const upper=sx+20*.298;
    block('room',upper+2.31,3.75,sn+.16,4.68,.24,1.65,0xb2b8b9);
    for(let i=1;i<=4;i++) block('joinery',upper+i*1.15,4.35,sn-.62,.032,.99,.04,metal);
    for(const y of [4.28,4.77]) beam('columns',v(upper,y,sn-.62),v(upper+4.61,y,sn-.62),.032,metal);
    // Low silhouettes visible behind the glazing, without guessing signage.
    for(const x of [-33.5,-31.4,-19.4,-17.3,-15.2]) {
      const n=front(x)+1.61;
      block('room',x,.91,n,2.08,.94,.68,0xaca7a1);
      block('joinery',x,1.42,n,2.09,.08,.76,0x73787c);
    }
    for(let i=-2;i<=2;i++) {
      const x=gate+.83*i,n=front(x)+1.72;
      block('room',x,1.97,n,.8,3.04,.12,0x54727a);
      block('room',x,3.64,n,1.,.22,.24,0xa79d8d);
      block('light',x,3.17,n-.14,.72,.065,.12,0xffedd6);
    }
    // Folded blades arch out from a common stem, with the tips bending
    // towards the floor. One shared mesh for the entire row of pots.
    const foliage=new T.BufferGeometry(),blades=[],triangles=[];
    for(let j=0;j<=7;j++) {
      const t=j/7,w=Math.pow(Math.sin(Math.PI*t),.76),k=j*3;
      const y=.73*t+.27*Math.sin(2.48*t),z=.57*t*t;
      blades.push(-w,y,z,w*.08,y+.066*w,z-.051*w,w,y,z);
      if(j) triangles.push(k-3,k,k+1,k-3,k+1,k-2,k-2,k+1,k+2,k-2,k+2,k-1);
    }
    foliage.setAttribute('position',new T.Float32BufferAttribute(blades,3));
    foliage.setIndex(triangles);
    foliage.computeVertexNormals();
    for(const x of [-41,-38,-35.5,-30.7,-23.3,-21.5,-14.7,-12,-10.4]) {
      const n=front(x)+.68;
      beam('plants',v(x,deck,n),v(x,deck+.53,n),.208,0x858c89);
      beam('plants',v(x,deck+.486,n),v(x,deck+.535,n),.226,0xbab9ac);
      beam('plants',v(x,deck+.536,n),v(x,deck+.543,n),.179,0x392e23);
      for(let k=0;k<39;k++) {
        const az=k*2.4+x,r=.18+.084*Math.sin(k*4.31+x),h=1.31+.26*Math.cos(az*4);
        const p=v(x+r*Math.cos(az),h,n+r*Math.sin(az));
        beam('plants',v(x,.94,n),p,.016,0x44502b);
        const leaf=new T.Matrix4().makeRotationY(az+1.57).multiply(new T.Matrix4().makeRotationX(.32+.67*Math.sin(k*3.7)));
        const span=.48+.16*Math.cos(k*2.18+x);
        solid('leaves',foliage,leaf.scale(new T.Vector3(.045+.021*Math.sin(az*3),span,span*.89)).setPosition(p),k%3?0x386140:0x56744a);
      }
    }
    // Thin horizontal fins continue around the end of the west wing.
    const angle=Math.atan2(58.1,-3.);
    for(let j=1;j<=6;j++) {
      const h=j*4.65;
      for(let k=0;k<3;k++) {
        block('joinery',-44.52,h-.2-k*.29,526.75,58.3,.089,.6,0x73808a,angle);
        block('joinery',-48.61,h-.2-k*.29,497.07,10.5,.089,.6,0x73808a,.039);
      }
    }
    block('joinery',-58.53,27.96,494.27,34.6,.31,12.7,0xb8bcb8,.036);
    for(const [name,{shape,items}] of batches) {
      const glow={room:1.32,light:3.15,columns:.38,joinery:.28,plants:.93,leaves:.91};
      const glass=name==='glass';
      const mat=glass?new T.MeshPhongMaterial({transparent:true,opacity:.175,depthWrite:false,
        shininess:83,specular:0x89a9b5}):surface(glow[name]);
      if(name==='leaves') mat.side=T.DoubleSide;
      if(glass) mat.onBeforeCompile=shader=>{
        Object.assign(shader.uniforms,{libraryDay:sky.day,libraryCover:sky.cloudCover,
          librarySky:sky.clearSky,libraryHeights:sky.crownsXZ});
        shader.fragmentShader='uniform float libraryDay,libraryCover; uniform sampler2D librarySky,libraryHeights;\n'+shader.fragmentShader.replace(
          '#include <opaque_fragment>',`
          // The glass is curved. Convert the reflected direction back
          // into world space before looking up the sky and the plaza.
          vec3 gaze=normalize(vViewPosition);
          vec3 viewRay=inverseTransformDirection(reflect(-gaze,normal),viewMatrix);
          vec3 origin=cameraPosition-inverseTransformDirection(gaze,viewMatrix)*length(vViewPosition);
          float grazing=pow(1.-abs(dot(gaze,normal)),3.);
          vec2 skyUV=vec2(.42-atan(-viewRay.z,viewRay.x)*.159155,asin(clamp(viewRay.y,0.,1.))*.63662);
          vec3 skyColour=texture2D(librarySky,skyUV).rgb;
          vec3 reflected=mix(vec3(.129,.14,.136),skyColour*skyColour,smoothstep(-.12,.24,viewRay.y));
          float silhouette=0.;
          for(int i=1;i<=5;i++) {
            vec3 p=origin+viewRay*float(i)*9.;
            vec2 top=textureLod(libraryHeights,.5+p.xz/2048.,0.).rg*vec2(25.5,127.5);
            float h=max(top.x,top.y);
            silhouette=max(silhouette,smoothstep(-.63,1.13,h-p.y)*smoothstep(.18,1.7,p.y));
          }
          reflected=mix(reflected,vec3(.053,.079,.092),silhouette*.86);
          reflected=mix(reflected,vec3(dot(reflected,vec3(.28,.57,.15))),libraryCover*.8);
          outgoingLight=mix(outgoingLight*.41+.048,reflected,libraryDay);
          diffuseColor.a=.077+.42*grazing+.315*libraryDay;
          #include <opaque_fragment>`);
      };
      const mesh=new T.InstancedMesh(shape,mat,items.length);
      mesh.name='门厅 · '+name;
      items.forEach(([m,color],i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,new T.Color(color));});
      mesh.castShadow=!glass && name!=='light';mesh.receiveShadow=!glass;
      group.add(mesh);
    }
    return group;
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
    foyer(T,group,sky);
    // Narrow shadow lines on the fascia. No continuous box crosses a light well.
    for(const n of [577.2,607.8]) box(-2,73.41,n,109.2,.22,.94,shadow);
    for(const x of [-56.1,52.1]) box(x,73.41,592.5,1,.22,30.2,shadow);
    box(-53.96,60,592.5,2.62,21.5,26.5,0xb0b5bb);
    for (const [y,start,rows] of [[27.9,-55,13],[49.3,-2,7]]) {
      const w=(49-start)/rows;
      for (let k=0;k<rows;k++) {
        for (let i=1;i<4;i++) box(start+(k+i/4)*w,y+10.7,579.34,.075,21.4,.175,0x596f7e);
      }
      for(let j=0;j<5;j++) {
        const top=y+j*4.28+3.1;
        // Paired blades project past the mullions on the south elevation.
        box((49+start)/2,top,579.27,rows*w,.078,.34,0x51626e);
        box((49+start)/2,top+.31,579.23,rows*w,.078,.41,0x768994);
      }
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
  // Keep the metalwork, head centre and collision cylinders on the same
  // projected lines, including the small skew on the Huadong Road row.
  const walkLamps=walks.flatMap(walk=>[-1,1].flatMap(sign=>
    Array.from({length:5},(_,i)=>{
      // Set the north row into the hedge, clear of the service hall route.
      const t=(i+.5)/5,edge=walk===walks[2] && sign<0 && i>0?4.54:3.52;
      return {walk,sign,t,edge,foot:along(walk,t,sign*edge),head:along(walk,t,sign*(edge-1.31))};
    })));
  // Match the existing OSM polygons by projected centre and land cover.
  // A missing or shifted way is skipped, never replaced by a guessed rectangle.
  // The way numbers allow a map refresh without relying on array order.
  const sites=[
    // Wenli and South Teaching, engineering A/B/E, foundation labs, South Hall.
    [924354537,98,178],[932310140,25,281],[932310164,81.5,335],[932310165,137.5,335],
    [932310199,27,104],[932310200,26,63.5],[932310132,214,81],[932310133,280,80.5],
    [932310138,-223,22.5],[932310139,-310.5,28.5],[924354548,-57,621.5],
    [924354549,-44,648.5],[935425221,32,649],[935425222,88.5,649],[935425223,101,595.5],
    [924354550,256,600],[924354552,333,601.5],[924354554,400,618],
    // Residence gardens, western courtyards and the east side of the campus.
    [930702721,-191.5,504.5],[930702722,-192.5,426],[930702724,-177,336.5],
    [930702725,-406,354.5],[932310141,-122.5,355],[932310142,-191.5,352],
    [932310176,-90,554],[932310177,-88.5,478.5],[932310178,-88.5,394.5],
    [924354542,-383,465.5],[930702688,-343,426.5],[932310168,-364,310],[932310166,264,267],
    // Lawns across the road from the graduate residences.
    [924354538,228,127],[932310130,358,81.5],[932310131,401.5,79.5],
  ];
  // OSM footprints, clockwise in metres. Each row starts along an edge,
  // with its aisle on the inside. Only way 982163075 specifies a lot
  // capacity. The two narrow parking_space features get one car each.
  const forecourts=[
    {id:935425213,ring:[[-55.74,85.03],[-55.2,34.84],[-62.69,35.44],[-62.87,85.29]],
      rows:[[0,17,[9]]]},
    {id:935425214,ring:[[-80.77,62.4],[-72.98,61.76],[-72.99,30.29],[-79.86,30.79],[-80.26,41.59]],
      rows:[[1,10,[8]]]},
    {id:982163075,ring:[[-444.07,157.31],[-369.52,154.76],[-368.19,140.08],[-443.61,139.26]],
      rows:[[0,20,[0,3,4,7,10,14,15,19]]]},
    {id:930702747,ring:[[-465.03,559.12],[-455.69,592.34],[-450.29,591.02],[-442.4,589.09],[-451.9,556.16]],
      rows:[[0,11,[1,2,6,9]]]},
    {id:924350924,ring:[[184.25,197.66],[268.97,196.36],[269.77,160.04],[184.16,160.9]],
      rows:[[0,26,[0,3,6,7,10,15,19,22,23]],[2,26,[1,2,6,9,16,20,24]]]},
  ];
  // Local east from the main library toward Nantang. The south edge
  // parallels the surveyed road (50.79,582.02) to (155.33,584.35).
  // Small features are photo estimates, not additional surveyed POIs.
  const eastWalk={
    centre:x=>572.88+(x-50.79)*.02229,
    // Taper onto the south shoulder of the existing road, ending at
    // the mapped footway to the hall, with breaks for its side paths.
    shoulder:[[131.5,574.68],[133.1,575.46],[135.5,579.05],[155.33,579.54],
      [213.34,581.89],[284.4,585.09]],
    // The low buff facade is seen past the timber seat. Its rear extent
    // is inferred from the space between existing trees and the cross path.
    annex:{x:106.85,n:563.18,halfWidth:2.56,halfLength:2.62,height:3.98,
      eave:{x:.52,n:.455,bottom:2.80,top:3.24}},
    wall:{x:87.7,n:568.21,halfWidth:.205,halfLength:3.52,height:1.29},
    terrace:{x:91.5,n:568.74,halfWidth:3.56,halfLength:2.54,height:.37},
    seat:{x:91.55,n:571.62,halfWidth:3.28,halfLength:.305,height:.48}
  };
  function precincts(T,world,geo,existing,candidates=[]) {
    const c=Math.cos(world.northAngle),s=Math.sin(world.northAngle);
    const local=({x,z})=>[(x-X)*c-(z-Z)*s,-(x-X)*s-(z-Z)*c];
    const project=([x,y])=>local(geo.to3D({x,y}));
    const shapes=list=>list.map(item=>{
      const ring=item.points.map(project);
      if(!item.width && ring.length>2 && (ring[0][0]!==ring.at(-1)[0] || ring[0][1]!==ring.at(-1)[1])) ring.push(ring[0]);
      const xx=ring.map(p=>p[0]),yy=ring.map(p=>p[1]);
      return {ring,street:item.kind==='road' && !item.vehicleRamp && !/primary|secondary|motorway|trunk/.test(item.highway),x0:Math.min(...xx),x1:Math.max(...xx),n0:Math.min(...yy),n1:Math.max(...yy),
        radius:item.width/(2*world.geo.unitsPerMeter)||0};
    });
    const parcels=shapes(world.areas.filter(a=>a.kind==='grass'||a.kind==='forest'));
    const roads=shapes(world.roads.filter(r=>!r.bridge && !r.tunnel && !(r.layer>0 || r.layer<0)));
    const walls=shapes(world.buildings.filter(b=>!b.walkable));
    const zones=[],plants=[],cycles=[],grass=new Map();
    let seed=937;
    const random=()=>(seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296;
    function distance(x,y,ring,area=false) {
      let inside=false,nearest=Infinity;
      for(let i=1;i<ring.length;i++) {
        const [a,b]=ring[i-1],[u,v]=ring[i],dx=u-a,dy=v-b;
        const t=Math.min(1,Math.max(0,((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy||1)));
        nearest=Math.min(nearest,(x-a-dx*t)**2+(y-b-dy*t)**2);
        if(area && (b>y)!==(v>y) && x<a+(y-b)*dx/dy) inside=!inside;
      }
      return Math.sqrt(nearest)*(inside?-1:1);
    }
    const nearby=(x,n,m,f)=>x>f.x0-m && x<f.x1+m && n>f.n0-m && n<f.n1+m;
    const free=(x,n,r,rs=roads,ws=walls)=>
      !rs.some(a=>nearby(x,n,a.radius+r,a) && distance(x,n,a.ring)<a.radius+r) &&
      !ws.some(a=>nearby(x,n,r,a) && distance(x,n,a.ring,true)<r);
    // Filter supplemental planting against the same paths and walls as
    // the mapped parcels. Keep original GLB trunks and their indices intact.
    const extra=candidates.filter(t=>{
      if(t.kind!=='alley' && t.kind!=='blossom') return true;
      const [x,n]=local(t);
      return free(x,n,.65) && !geo.blocked(t.x,t.z,t.base) &&
        Math.abs(geo.height(t.x,t.z,t.base)-t.base)<.09;
    });
    existing=existing.concat(extra);
    const canopy=existing.filter(t=>t.length>1).map(local);
    function tree(x,n,h,row=false,yard=false) {
      if(canopy.some(([u,v])=>(u-x)**2+(v-n)**2<23) || !free(x,n,1.28)) return;
      const p=point(T,world,x,0,n);
      if(geo.blocked(p.x,p.z,0) || Math.abs(geo.height(p.x,p.z,0))>.08) return;
      plants.push({x:p.x,z:p.z,base:0,length:h,kind:'alley',row,yard});
      canopy.push([x,n]);
    }
    // OSM tree_row 981314177 in front of residences 1–3. Respect the
    // two intersecting walks and already modelled tree crowns.
    for(let j=0;j<27;j++) {
      const t=(j+.45)/27;
      tree(-104.4+3.8*t,573.3-201.2*t,2.72+.72*random(),true);
    }
    for(const site of world.cycleParking) {
      const {id,angle}=site;
      const [u,v]=local(geo.to3D(site));
      for(let i=-3;i<=3;i++) {
        // Leave staggered empty spaces in the four rows.
        if((id===9122015338 && (i===-2 || i===3)) ||
          (id===9122015336 && i===1) || (id===9122015335 && i===-3)) continue;
        const offset=i*.82;
        const x=u+Math.cos(angle)*offset,n=v+Math.sin(angle)*offset-(id===9122015335 ? 1.19 : 0);
        const p=point(T,world,x,0,n);
        if(!free(x,n,1.09) || geo.blocked(p.x,p.z,0) || Math.abs(geo.height(p.x,p.z,0))>.08 ||
          existing.some(t=>(t.x-p.x)**2+(t.z-p.z)**2<(t.length>1?1.28:1.82)**2)) continue;
        cycles.push({id,x,n,row:angle,angle:angle+.19*(random()-.5),slot:i});
      }
    }
    for(const [id,u,v] of sites) {
      const a=parcels.find(p=>Math.hypot((p.x0+p.x1)*.5-u,(p.n0+p.n1)*.5-v)<1.15);
      if(!a) continue;
      zones.push({...a,id});
      const near=b=>b.x0<a.x1+9 && b.x1>a.x0-9 && b.n0<a.n1+9 && b.n1>a.n0-9;
      const rs=roads.filter(near),ws=walls.filter(near);
      const space=(x,n,r)=>distance(x,n,a.ring,true)<-r && free(x,n,r,rs,ws) &&
        cycles.every(b=>(b.x-x)**2+(b.n-n)**2>(r+1.27)**2);
      const width=a.x1-a.x0,depth=a.n1-a.n0;
      const grove=width>20 && depth>17;
      if(grove && id!==924354537 && id!==924354538) {
        for(let x=a.x0+4;x<a.x1;x+=8.4) for(let n=a.n0+5;n<a.n1;n+=9) {
          const east=x+random()*2,north=n+random()*2;
          if(space(east,north,3.45)) tree(east,north,2.22+random()*.83);
        }
      }
      // Short, broken groups of shrubs follow the longer edges. Leave
      // the middle of the lawns and the approaches to each door open.
      for(let i=1;i<a.ring.length;i++) {
        const p=a.ring[i-1],q=a.ring[i],dx=q[0]-p[0],dy=q[1]-p[1],len=Math.hypot(dx,dy);
        if(len<14) continue;
        const sign=dx*(v-p[1])-dy*(u-p[0])>0?1:-1;
        for(let d=2.3;d<len-2;d+=1.18) {
          const lateral=sign*(1.53+random()*.31);
          const x=p[0]+(dx*d-dy*lateral)/len,n=p[1]+(dy*d+dx*lateral)/len;
          if((d+id%11)%13>7 || !space(x,n,1.25)) continue;
          const at=point(T,world,x,0,n);
          if(Math.abs(geo.height(at.x,at.z,0))>.08 || geo.blocked(at.x,at.z,0) ||
            existing.some(t=>(t.x-at.x)**2+(t.z-at.z)**2<1.6)) continue;
          plants.push({x:at.x,z:at.z,base:0,length:.32+random()*.19,kind:'hedge',
            bankAngle:world.northAngle+Math.atan2(dy,dx),bronze:id%5===2});
        }
      }
      // Extra blades are concentrated around the edges seen from footpaths.
      for(let x=a.x0;x<a.x1;x+=.56) for(let n=a.n0;n<a.n1;n+=.56) {
        const e=x+random()*.56,y=n+random()*.56;
        if(distance(e,y,a.ring,true)<-3.8) {
          // A short, irregular sward in the two broad lawns. Preserve the
          // planting sequence and leave paved diagonals clear.
          if(id!==924354537 && id!==924354538) continue;
          const t=.43*Math.sin(e*1.29+y*.24)+.32*Math.cos(y*2.31-e*.57)+.25*Math.sin(y*4.5+e*2.);
          if(t<.17) continue;
        }
        if(!space(e,y,.43)) continue;
        // Keep projected positions only. The renderer populates one small
        // dynamic buffer from the tiles within walking distance.
        const i=Math.floor(e/15),j=Math.floor(y/15),key=i*1024+j;
        if(!grass.has(key)) grass.set(key,{center:point(T,world,i*15+7.5,0,j*15+7.5),xz:[]});
        grass.get(key).xz.push(X+c*e-s*y,Z-s*e-c*y);
      }
    }
    // Position at the edge of the service strip, not in the through walk.
    // The canopy faces south. Bounds include the wheels and folded lid.
    const furniture=[
      {kind:'station',x:-217.18,n:356.91,halfWidth:2.24,halfLength:.82,height:2.31},
      {kind:'hydrant',x:-221.86,n:335.76,halfWidth:.22,halfLength:.18,height:.72}
    ];
    const station=furniture[0];
    const hardstand=(e,n)=>Math.abs(e-station.x)<station.halfWidth+.1 &&
      n>station.n-1.83 && n<station.n+station.halfLength+.12;
    // Cut a continuous clear strip through the existing parcel foliage.
    const inWalk=(e,n)=>e>-226.4 && e<-184.9 && Math.abs(n-352.81-(e+231.4)*.0433)<2.19;
    for(let i=plants.length-1;i>=0;i--) {
      if(plants[i].kind==='hedge' && inWalk(...local(plants[i]))) plants.splice(i,1);
    }
    for(const tile of grass.values()) {
      const p=tile.xz;
      let k=0;
      for(let i=0;i<p.length;i+=2) {
        const [e,n]=local({x:p[i],z:p[i+1]});
        if(inWalk(e,n) || hardstand(e,n)) continue;
        p[k++]=p[i];p[k++]=p[i+1];
      }
      p.length=k;
    }
    // Huadong Road between Huicui Road and the north entrance to no. 18.
    // Leave the side accesses and the opening through the hedge clear.
    for(let i=0;i<51;i++) {
      const x=-220.3+i*.685;
      for(const sign of [-1,1]) {
        const n=343.22+(x+231.4)*.0433+sign*5.12;
        const p=point(T,world,x,0,n);
        if(free(x,n,.8) && !geo.blocked(p.x,p.z,0) && !canopy.some(([e,y])=>(x-e)**2+(y-n)**2<.32))
          plants.push({x:p.x,z:p.z,base:0,length:.41+.045*Math.sin(i*3.56),kind:'hedge',hedgeAngle:world.northAngle+.04326});
      }
    }
    for(const [x,n] of [[-224.76,308],[-225.13,316.25],[-225.68,324.4],[-198.5,351.4],[-191.3,351.73]])
      tree(x,n,3.68+.48*Math.sin(x));
    // The street photographs show a double row receding past the junction.
    // Interpolate between existing stems, leaving entrances and paths open.
    for(let i=0;i<10;i++) {
      const n=357.6+i*8.03;
      for(const west of [true,false]) {
        const x=(west?-237.7:-224.3)+.021*(n-355);
        if(!cycles.some(b=>Math.hypot(b.x-x,b.n-n)<2.45))
          tree(x,n,3.82+.44*Math.cos(i*2.7+x));
      }
    }
    // Shrubs seen behind the pavement on the residence side. Keep the
    // doorways clear, including the bank sign and the walk to the north.
    for(const [x,n,count,step] of [[-221.3,357.02,9,1.31],[-212.8,301.68,6,1.24]]) {
      for(let i=0;i<count;i++) {
        const e=x+i*step,y=n+.21*Math.sin(2.24*i);
        if(!free(e,y,.59) || inWalk(e,y)) continue;
        if(furniture.some(b=>Math.abs(b.x-e)<b.halfWidth+.84 && Math.abs(b.n-y)<b.halfLength+.84)) continue;
        const p=point(T,world,e,0,y);
        if(geo.blocked(p.x,p.z,0) || Math.abs(geo.height(p.x,p.z,0))>.05) continue;
        plants.push({x:p.x,z:p.z,base:0,length:.84+.15*Math.cos(i*1.23),kind:'hedge',foundation:true});
      }
    }
    // Keep the two accesses and the crosswalk on the laboratory side
    // clear. Halfway stems fill in the measured 13.5 m gaps.
    for(let j=0;j<6;j++) {
      const x=63.86+j*13.49;
      tree(x,eastWalk.centre(x)+2.27,3.19+.25*Math.sin(j));
    }
    for(let j=0;j<112;j++) {
      const x=55.24+j*.682;
      if(Math.abs(x-81.93)<1.94 || Math.abs(x-114.22)<2.12) continue;
      const n=eastWalk.centre(x)+2.36,p=point(T,world,x,0,n);
      if(!free(x,n,.75)) continue;
      plants.push({x:p.x,z:p.z,base:0,length:.34,kind:'hedge',rust:true,hedgeAngle:world.northAngle+.02229});
    }
    for(let j=0;j<12;j++) {
      const p=point(T,world,86.79,0,564.5+.683*j);
      plants.push({x:p.x,z:p.z,base:0,length:.36,kind:'hedge',rust:true,hedgeAngle:world.northAngle+Math.PI/2});
    }
    // Plant the open ground beyond the raised bed in loose groups,
    // leaving the two side paths and existing canopies undisturbed.
    for(const [x,n,h] of [[97.9,561.9,3.38],[100.6,553.9,4.17],[105.8,554.7,3.65],
      [120,566,3.29],[123.5,561,4.21],[120,557,3.46],
      [128.7,558.9,3.93],[133,553,3.52],[93.7,551.2,3.25]]) {
      const count=plants.length;
      tree(x,n,h);
      if(plants.length>count) plants.at(-1).conifer=true;
    }
    // Small evergreen groups among the bare park trees. Stay off mapped
    // walks, the two cross streets and the back of the stone seat.
    for(let j=0;j<8;j++) {
      const e=96+j*5.13,n=562.87+Math.cos(j*3.27)*4.58;
      if(Math.abs(e-114)<3) continue;
      for(let i=0;i<3;i++) {
        const x=e+i*.99,y=n+Math.cos(i+j)*.38,p=point(T,world,x,0,y);
        if(!free(x,y,1.31) || geo.blocked(p.x,p.z,0) || Math.abs(geo.height(p.x,p.z,0))>.045) continue;
        if(canopy.some(([u,v])=>(x-u)**2+(y-v)**2<1.52)) continue;
        plants.push({x:p.x,z:p.z,base:0,length:.67+.17*Math.sin(4*j+i),kind:'hedge',foundation:true});
      }
    }
    // Low, irregular groups below the eaves. Leave the grille and the
    // transverse path clear, including the two existing plane trees.
    const annex=eastWalk.annex;
    for(const [u,v,h] of [[-3.38,-2.32,.62],[-3.31,-1.66,.49],[-3.42,2.19,.65],
      [-2.8,2.92,.57],[-1.99,3.29,.43],[1.86,-3.4,.53],[1.22,-3.37,.71]]) {
      const x=annex.x+u,n=annex.n+v;
      if(!free(x,n,.75) || canopy.some(([e,y])=>(x-e)**2+(n-y)**2<1.2)) continue;
      const p=point(T,world,x,0,n);
      plants.push({x:p.x,z:p.z,base:0,length:h,kind:'hedge',foundation:true});
    }
    // Along the east side of the forecourt the photographs show two
    // interrupted rows of dressed stone beds. Fit to existing stems, in
    // particular the 13.5 m repeat at 421.43 / 434.93. Keep the transverse
    // walk, flag court, entrance and map routes clear of the new geometry.
    // West reading-wing lamps share the same spacing as the east row.
    const forecourtBeds=[];
    for(const start of [407.94,493.07]) for(let j=0;j<9;j++) {
      const n=start+6.75*j;
      const west=start>490 && j%2===1;
      for(const x of west?[-20.1,5.05,13.55]:[5.05,13.55]) {
        const p=point(T,world,x,0,n);
        const stem=existing.find(t=>{
          if(t.length<1) return false;
          const [e,v]=local(t);
          return Math.abs(e-x)<.61 && Math.abs(v-n)<.76;
        });
        if(!free(x,n,2.7) || Math.abs(geo.height(p.x,p.z,0))>.065) continue;
        if(!stem) {
          const count=plants.length;
          tree(x,n,3.72+.41*Math.sin(n*1.81+x));
          if(plants.length===count) continue;
        }
        const trunk=stem||plants.at(-1);
        trunk.winterBare=true;
        trunk.inBed=true;
        const lamp=(x>10 || x<0) && j%2===1;
        forecourtBeds.push({x,n,halfWidth:1.23,halfLength:2.21,lamp});
        for(let k=0;k<6;k++) {
          const h=point(T,world,x,0,n+(k-2.5)*.69);
          plants.push({x:h.x,z:h.z,base:0,length:.53,kind:'hedge',inBed:true,
            hedgeAngle:world.northAngle+Math.PI/2});
        }
      }
    }
    // The east side of the main walk has another narrow paved lane, then
    // beds of clipped hedge, rounded bushes and taller conifers. Align
    // the breaks with the gaps in the existing raised tree surrounds.
    const sideGardens=[];
    for(const [lo,hi] of [[405.84,423.5],[426.13,443.72],[446.37,457.3],[497.83,539.78]]) {
      const e=18.86,end=33.64;
      sideGardens.push({ring:[[e,lo],[end,lo],[end,hi],[e,hi],[e,lo]]});
      for(let n=lo+.91;n<hi-.48;n+=1.29) {
        if(Math.sin(.52*n)<-.71) continue;
        const p=point(T,world,e+.81,0,n);
        plants.push({kind:'hedge',base:0,x:p.x,z:p.z,length:.43+.032*Math.cos(n),
          bankAngle:world.northAngle+Math.PI/2,bronze:Math.sin(.27*n)<-.38});
      }
      for(let n=lo+2.1;n<hi-1;n+=4.41) {
        const x=e+3.14+1.28*Math.sin(2*n);
        for(let j=0;j<3;j++) {
          const p=point(T,world,x+.85*j,0,n+.44*Math.cos(j*2));
          if(canopy.some(([a,b])=>Math.hypot(x+.85*j-a,n-b)<1.29)) continue;
          plants.push({kind:'hedge',base:0,x:p.x,z:p.z,length:.58+.28*Math.cos(j*1.5+n),foundation:true});
        }
      }
      for(let j=0,n=lo+3.85;n<hi-1.9;n+=6.95,j++) {
        const count=plants.length;
        const x=(j%2?29.25:24.81)+1.02*Math.cos(n);
        tree(x,n,4.51+.63*Math.sin(n*4));
        if(plants.length>count) plants.at(-1).conifer=true;
      }
    }
    // Square tree grates and short groups of bicycles beside the residence
    // courtyards. Work from the mapped gaps between the south and north
    // returns. Do not occupy the cross path, lobby approach or stair bays.
    const courtBikes=[];
    const clearSite=(x,n,margin)=>free(x,n,margin) &&
      cycles.every(b=>Math.hypot(b.x-x,b.n-n)>2.45) &&
      courtBikes.every(b=>Math.hypot(b.x-x,b.n-n)>2.45);
    for(const [start,end,n,drift] of [[-220,-163,389.55,-.005],[-221,-163,431.5,.012],
      [-221,-166,467.34,.029],[-220,-166,505,.018],[-221,-166,550,.004]]) {
      for(let x=start;x<end;x+=9.1) {
        const y=n+(x-start)*drift;
        if(clearSite(x,y,2.55)) tree(x,y,3.12+.29*Math.sin(x+n),true,true);
      }
    }
    // Bicycles continue along the far wing in the December courtyard
    // views. Break the line at the door and keep both ends of the yard clear.
    for(const [id,u,v,row] of [[1,-216,393.55,-.006],[2,-188,393.35,-.006],
        [3,-218,380.2,.005],[6,-178.3,393.3,-.006],[7,-198,380.35,.005],
        [8,-189.7,380.49,.005],[9,-173.6,380.68,.005],[4,-242.54,366.26,1.589],[5,-244.03,385.34,1.589]]) {
      const batch=[];
      for(let slot=-3;slot<=3;slot++) {
        const stagger=.21*Math.sin(5.1*slot+1.72*id);
        const x=u+slot*.82*Math.cos(row)-stagger*Math.sin(row);
        const n=v+slot*.82*Math.sin(row)+stagger*Math.cos(row);
        if((slot===1 && id%2) || !clearSite(x,n,1.48) ||
          canopy.some(([a,b])=>Math.hypot(x-a,n-b)<1.88)) continue;
        const p=point(T,world,x,0,n);
        if(geo.blocked(p.x,p.z,0) || Math.abs(geo.height(p.x,p.z,0))>.07) continue;
        batch.push({id,slot,x,n,row,angle:row+.19*Math.sin(3*slot+id)});
      }
      if(batch.length>=3) courtBikes.push(...batch);
    }
    // Plant along the inner edge of the dining hall pavement. The two
    // wide gaps lead to the entrance and the path along the service wing.
    for(let i=0;i<76;i++) {
      const n=357+i*1.29,x=-241.15+.02*(n-357);
      if(n>369.8 && n<382.6 || !clearSite(x,n,1.02) ||
        canopy.some(([a,b])=>Math.hypot(x-a,n-b)<1.09)) continue;
      const p=point(T,world,x,0,n);
      if(geo.blocked(p.x,p.z,0) || Math.abs(geo.height(p.x,p.z,0))>.07) continue;
      plants.push({x:p.x,z:p.z,base:0,length:.44+.09*Math.cos(.4*i),kind:'hedge',
        bankAngle:world.northAngle+1.551});
    }
    for(let j=0;j<16;j++) {
      const n=360+j*8.11,x=-237.65+.02*(n-357);
      if(!clearSite(x,n,1.42)) continue;
      const stem=existing.concat(plants).find(t=>{
        if(t.length<1) return false;
        const [a,b]=local(t);
        return Math.abs(a-x)<1.32 && Math.abs(b-n)<4.06;
      });
      if(stem) stem.paved=true;
      else tree(x,n,3.9+.26*Math.sin(n),true);
    }
    // The winter photographs show low, multi-stemmed trees behind the
    // clipped garden edge. Keep them within the beds, with an open strip
    // at both ends. The exact positions are estimated, not surveyed.
    for(const {ring} of sideGardens) {
      const [[west,lo],[east],[,hi]]=ring;
      for(let j=0,n=lo+2.6;n<hi-2.3;j++,n+=3.9) {
        const x=east-2.02-.96*Math.cos(n*.4);
        const u=n+.46*Math.sin(j*2.3+lo);
        const p=point(T,world,x,0,u);
        if(free(x,u,1.35) && !geo.blocked(p.x,p.z,0) && Math.abs(geo.height(p.x,p.z,0))<.067 &&
          canopy.every(([e,y])=>(x-e)**2+(u-y)**2>10.9)) {
          plants.push({x:p.x,z:p.z,base:0,length:2.31+.27*Math.sin(n*3.6),
            kind:'alley',winterBare:true,ornamental:true});
          canopy.push([x,u]);
        }
      }
      // A second, lower ribbon of foliage is separated from the outer
      // hedge by exposed soil. Leave gaps between the groups at the pines.
      for(let n=lo+1.24;n<hi-1.1;n+=1.23) {
        const x=west+6.58+.21*Math.sin(n*.35);
        if(Math.sin(n*.59)<-.54 || !free(x,n,.96) ||
          canopy.some(([e,y])=>(x-e)**2+(n-y)**2<1.54)) continue;
        const p=point(T,world,x,0,n);
        if(geo.blocked(p.x,p.z,0) || Math.abs(geo.height(p.x,p.z,0))>.063) continue;
        plants.push({kind:'hedge',base:0,x:p.x,z:p.z,length:.32+.056*Math.cos(n*2.33),
          bankAngle:world.northAngle+Math.PI/2,bronze:true});
      }
    }
    // Low, forked deciduous crowns between the pavement and No. 9.
    // Keep a setback at the collection station and the transverse path.
    for(const [x,n,h] of [[-222.09,356.45,2.37],[-213.1,356.62,2.27],
      [-196.95,357.08,2.13],[-190.54,357.25,2.38]]) {
      const p=point(T,world,x,0,n);
      if(!free(x,n,.43) || inWalk(x,n) || hardstand(x,n) ||
        geo.blocked(p.x,p.z,0) || Math.abs(geo.height(p.x,p.z,0))>.08 ||
        canopy.some(([u,v])=>Math.hypot(u-x,v-n)<3.16)) continue;
      plants.push({x:p.x,z:p.z,base:0,length:h,kind:'alley',radius:.098,winterBare:true,orchard:true});
      canopy.push([x,n]);
    }
    // Alternate russet shrubs and clipped evergreens, leaving breaks
    // along the ground-floor frontage. Preserve the GLB stem positions.
    for(const [left,count,n] of [[-197.24,3,357.02],[-191.84,3,357.16],
      [-217.66,5,350.41],[-203.98,4,351.11],[-195.41,3,351.41]]) {
      for(let i=0;i<count;i++) {
        const x=left+1.14*i,y=n+.16*Math.cos(3*i+n);
        const p=point(T,world,x,0,y);
        if(inWalk(x,y) || !free(x,y,.49) || geo.blocked(p.x,p.z,0) ||
          Math.abs(geo.height(p.x,p.z,0))>.066 || Math.abs(x+207.7)<3.04) continue;
        plants.push({x:p.x,z:p.z,base:0,length:.613+.169*Math.sin(4.7*x),kind:'hedge',
          foundation:true,bronze:i!==0 && Math.sin(left)>.06});
      }
    }
    for(const t of existing.concat(plants)) {
      if(t.length<1) continue;
      const [x,n]=local(t);
      // Anchor all planting at its surveyed foot. A low frequency field keeps
      // clusters of evergreens together, with a little tree-to-tree variation.
      const phase=x*2.41+n*1.17;
      const rake=.021+.047*Math.sin(phase*1.82);
      t.leanX=rake*Math.cos(phase);
      t.leanZ=rake*Math.sin(phase);
      if(t.conifer) {
        t.leanX*=.42;t.leanZ*=.42;
        continue;
      }
      const avenue=x>-48 && x<291 && n>(x>90?456:490) && n<606;
      if(avenue) {
        if(n>550 || (x<-8 && Math.sin(phase)>-.8) || (x>40 && Math.sin(phase)>-.96)) t.winterBare=true;
      } else if(n>0 && n<976 && Math.abs(x)<540) {
        const grove=.52*Math.sin(x*.082+n*.033)+.29*Math.cos(n*.14-x*.051)+.19*Math.sin(phase);
        if(t.row || t.kind==='blossom' || grove<(t.length>4.8?.09:.41)) t.winterBare=true;
      }
      if((x>40 && x<291 && n>535 && n<604 && (n>550 || Math.cos(x+n)>.03)) ||
        (x>-12 && x<49 && n>404 && n<554 && (x<20 || Math.cos(x*4+n)>.01)) ||
        (x>-109 && x<-78 && n>342 && n<435) ||
        (Math.abs(x+231)<12 && n>=392 && n<468) || x>-285 && x<-119 && n>267 && n<392 &&
        (Math.abs(x+231)<10 || Math.abs(n-344)<10 || Math.sin(x*5+n)>.08))
        t.winterBare=true;
    }
    for(const tile of grass.values()) tile.xz=new Float32Array(tile.xz);
    // OSM 924350847 is tagged as a pitch with no sport specified.
    // Keep its surveyed outline without guessing the internal markings.
    const pitch=shapes(world.areas.filter(a=>a.kind==='sport')).find(a=>
      Math.abs(a.x0-350.5)<1 && Math.abs(a.x1-447.1)<1 && Math.abs(a.n0-101.5)<1 && Math.abs(a.n1-125.9)<1);
    // Do not add obstacles to road corridors, planted space or steps.
    // Share the same bay centres with the paint, actor and collision passes.
    const lots=[],cars=[],colors=[0xc1c9cb,0x364355,0xe4e7dc,0x57768c,0x933e39,0xdddcd3,0x30373d];
    for(const {id,ring,rows} of forecourts) {
      const outline=[...ring,ring[0]],bays=[];
      lots.push({id,ring,bays});
      for(const [edge,count,occupied] of rows) {
        const [a,b]=ring[edge],[endX,endN]=ring[edge+1];
        const len=Math.hypot(endX-a,endN-b),u=(endX-a)/len,v=(endN-b)/len;
        const width=2.78,depth=5.32;
        for(let j=0;j<count;j++) {
          const along=(len+(2*j+1-count)*width)/2;
          const x=a+along*u+3.34*v,n=b+along*v-3.34*u;
          const at=(l,d)=>point(T,world,x+l*u+d*v,0,n+l*v-d*u);
          const corners=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([l,d])=>at(l*width/2,d*depth/2));
          if(corners.some(p=>distance(...local(p),outline,true)>=0)) continue;
          bays.push(corners);
          if(!occupied.includes(j)) continue;
          const p=at(0,0);
          if(canopy.some(([e,y])=>(e-x)**2+(y-n)**2<7.84) ||
            [-1.25,0,1.25].some(d=>!free(x+d*v,n-d*u,1.28)) ||
            [...corners,p].some(q=>geo.blocked(q.x,q.z,0) || Math.abs(geo.height(q.x,q.z,0))>.08)) continue;
          const yaw=world.northAngle+Math.atan2(v,u)+(j%3===0?Math.PI:0);
          cars.push({id:'park-'+id+'-'+edge+'-'+j,kind:'car',lot:id,x:p.x,y:.034,z:p.z,yaw,
            entity:{color:colors[(id+j*3+edge)%colors.length]},moving:false,speed:0});
        }
      }
    }
    // A short, irregular bicycle row outside the west return. It is
    // street furniture, separate from the four mapped rental stations.
    const libraryBikes=[];
    for(let i=-3;i<=3;i++) {
      const x=-42.17+.12*Math.sin(i*3.8),n=545.3+.82*i,p=point(T,world,x,0,n);
      if(!free(x,n,1.12) || geo.blocked(p.x,p.z,0)) continue;
      libraryBikes.push({id:0,slot:i,x,n,row:Math.PI/2,angle:Math.PI/2+.13*Math.cos(i*5)});
    }
    return {plants:extra.concat(plants),lobby,libraryBikes,courtBikes,forecourtBeds,sideGardens,eastWalk,furniture,zones,roads,walls,cycles,grass,pitch,lots,cars};
  }

  // Two shared meshes for the mapped parking areas. Only the sites come
  // from the survey. The mix of frames, colours and occupancy is illustrative.
  function commuter(T,city) {
    const verts=[],normals=[],colours=[],painted=[],indices=[];
    const tube=new T.CylinderGeometry(1,1,1,6,1,true),cube=new T.BoxGeometry();
    const v=new T.Vector3(),nm=new T.Matrix3(),col=new T.Color(),axis=new T.Vector3(0,1,0);
    const V=(...p)=>new T.Vector3(...p);
    const dark=0x252c30,rubber=0x171c21,chrome=0xa9babb,frame=0xffffff;
    function add(g,mat,tint) {
      const k=verts.length/3;
      nm.getNormalMatrix(mat);
      col.set(tint);
      const {position,normal}=g.attributes;
      for(let j=0;j<position.count;j++) {
        v.fromBufferAttribute(position,j).applyMatrix4(mat);verts.push(v.x,v.y,v.z);
        v.fromBufferAttribute(normal,j).applyNormalMatrix(nm);normals.push(v.x,v.y,v.z);
        colours.push(col.r,col.g,col.b);
        painted.push(tint===frame?1:0);
      }
      for(const i of g.index.array) indices.push(k+i);
    }
    function bar(a,b,r,tint) {
      const start=V(...a),end=V(...b),delta=end.clone().sub(start);
      const len=delta.length();
      add(tube,new T.Matrix4().compose(start.lerp(end,.5),new T.Quaternion().setFromUnitVectors(axis,delta.normalize()),V(r,len,r)),tint);
    }
    function box(x,y,z,w,h,d,tint) {add(cube,new T.Matrix4().makeScale(w,h,d).setPosition(x,y,z),tint);}
    function ring(x,y,z,r,t,tint,arc=Math.PI*2,start=0) {
      add(new T.TorusGeometry(r,t,6,arc>5?28:15,arc),new T.Matrix4().makeRotationZ(start).setPosition(x,y,z),tint);
    }
    for(const x of [-.53,.53]) {
      ring(x,.34,0,.317,.023,rubber);
      ring(x,.34,0,.292,.009,chrome);
      bar([x,.34,-.065],[x,.34,.065],.032,dark);
      for(let i=0;i<9;i++) {
        const a=Math.PI*i/9,u=.29*Math.cos(a),h=.29*Math.sin(a);
        bar([x-u,.34-h,0],[x+u,.34+h,0],.0027,chrome);
      }
      if(city) ring(x,.34,0,.361,.011,dark,2.23,x<0 ? .65 : .4);
    }
    for(const side of [-1,1]) {
      const z=side*.047;
      bar([-.53,.34,z],[-.075,.30,z],.013,frame);
      bar([-.53,.34,z],[-.19,.735,0],.012,frame);
      bar([.53,.34,z],[.424,.69,0],.016,frame);
      bar([.4,1,0],[.335,1,side*.19],.013,chrome);
      bar([.335,1,side*.19],[.299,.99,side*.29],.019,rubber);
      bar([-.075,.30,z],[-.075+side*.138,.30+side*.059,z],.014,chrome);
      box(-.075+side*.138,.30+side*.059,side*.099,.085,.022,.113,dark);
    }
    bar([-.075,.30,0],[-.19,.735,0],.023,frame);
    bar([-.19,.735,0],[-.226,.87,0],.015,chrome);
    bar([-.075,.30,0],[.424,.69,0],.026,frame);
    bar([.43,.65,0],[.394,.842,0],.026,frame);
    bar([.394,.842,0],[.4,1,0],.015,chrome);
    bar(city?[-.111,.44,0]:[-.19,.735,0],[.398,.81,0],.017,frame);
    bar([-.21,.32,0],[-.32,.006,.172],.009,dark);
    add(new T.SphereGeometry(1,10,6),new T.Matrix4().makeScale(.136,.038,.084).setPosition(-.212,.87,0),rubber);
    ring(-.075,.30,.052,.092,.012,dark);
    for(const sign of [-1,1]) bar([-.53,.34+sign*.027,.052],[-.075,.3+sign*.092,.052],.006,dark);
    box(-.24,.804,0,.028,.033,.041,0xc33727);
    if(city) {
      box(-.542,.743,0,.4,.019,.138,dark);
      for(const side of [-1,1]) bar([-.53,.34,side*.056],[-.68,.74,side*.058],.009,dark);
      box(.583,.746,0,.274,.012,.309,dark);
      for(let j=0;j<=3;j++) {
        const y=.75+.056*j;
        for(const side of [-1,1]) {
          bar([.445,y,side*.155],[.72,y,side*.155],.0055,dark);
          const x=side===1 ? .72 : .445;
          bar([x,y,-.155],[x,y,.155],.0055,dark);
        }
      }
      for(const x of [.445,.582,.72]) for(const z of [-.155,.155]) bar([x,.75,z],[x,.92,z],.006,dark);
    }
    const g=new T.BufferGeometry();
    for(const [key,values,n] of [['position',verts,3],['normal',normals,3],['color',colours,3],['painted',painted,1]])
      g.setAttribute(key,new T.Float32BufferAttribute(values,n));
    g.setIndex(indices);
    return g;
  }

  function bicycleSites(T,scene,world,geo,plan) {
    const frames=[commuter(T,false),commuter(T,true)];
    const material=new T.MeshLambertMaterial({vertexColors:true});
    material.onBeforeCompile=shader=>{
      shader.vertexShader='attribute float painted;\n'+shader.vertexShader.replace('#include <color_vertex>',
        '#include <color_vertex>\nvColor.rgb=color.rgb*mix(vec3(1.),instanceColor,painted);');
    };
    const palette=[0x467c8b,0x353c46,0xba6037,0x978b6f,0x27557e,0xc5c8c3,0x427d71];
    const groups=[];
    // Small soft contacts keep the wheels grounded in the shade, where
    // there is no direct sun shadow. All four sites share one draw call.
    const shade=new T.ShaderMaterial({
      depthWrite:false,transparent:true,
      vertexShader:`
        varying vec2 offset;
        void main() {
          offset=position.xy;
          gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
        }`,
      fragmentShader:`
        varying vec2 offset;
        void main(){
          vec2 d=vec2(abs(offset.x)-.53,offset.y);
          float tyre=exp(-65.*d.x*d.x-190.*d.y*d.y);
          float shadow=exp(-3.5*offset.x*offset.x-22.*offset.y*offset.y);
          gl_FragColor=vec4(.03,.04,.05,.46*tyre+.27*shadow);
        }`
    });
    const yard=plan.courtBikes||[];
    const contacts=new T.InstancedMesh(new T.PlaneGeometry(2.1,1.14),shade,
      Math.max(1,plan.cycles.length+(plan.libraryBikes?.length||0)+yard.length));
    contacts.count=0;
    contacts.instanceMatrix.setUsage(T.DynamicDrawUsage);
    contacts.frustumCulled=false;
    contacts.name='车轮接地阴影';
    scene.add(contacts);
    const groupsById=new Map([[0,plan.libraryBikes||[]]]);
    for(const b of plan.cycles.concat(yard)) {
      if(!groupsById.has(b.id)) groupsById.set(b.id,[]);
      groupsById.get(b.id).push(b);
    }
    for(const [id,bikes] of groupsById) {
      for(let k=0;k<2;k++) {
        const items=bikes.filter(b=>Math.abs(b.slot+id)%2===k);
        if(!items.length) continue;
        const mesh=new T.InstancedMesh(frames[k],material,items.length);
        mesh.name=id===0?'图书馆 · 檐下自行车':id<=9?'生活区 · 靠墙自行车':'自行车停放点 · '+id;
        const pads=[];
        items.forEach(({x,n,angle,slot},i)=>{
          const p=point(T,world,x,.012,n);
          p.y+=geo.height(p.x,p.z,0);
          const mat=new T.Matrix4().makeRotationY(world.northAngle+angle+Math.PI*(slot===2 ? -.5 : .5));
          const contact=mat.clone().multiply(new T.Matrix4().makeRotationX(-Math.PI/2));
          pads.push(contact.setPosition(p.x,p.y+.016,p.z));
          mat.multiply(new T.Matrix4().makeRotationX(.059+.021*k));
          mat.setPosition(p);
          mesh.setMatrixAt(i,mat);
          mesh.setColorAt(i,new T.Color(palette[(id+slot+3)%palette.length]));
        });
        mesh.castShadow=mesh.receiveShadow=true;
        mesh.computeBoundingSphere();
        scene.add(mesh);
        mesh.visible=false;
        groups.push({mesh,pads});
      }
    }
    contacts.visible=false;
    return (camera,low,aerial)=>{
      let changed=false;
      for(const {mesh} of groups) {
        const near=!aerial && mesh.boundingSphere.distanceToPoint(camera.position)<(low?37:81);
        if(mesh.visible!==near) changed=true;
        mesh.visible=near;
      }
      if(!changed) return;
      contacts.count=0;
      for(const {mesh,pads} of groups) if(mesh.visible)
        for(const pad of pads) contacts.setMatrixAt(contacts.count++,pad);
      contacts.visible=contacts.count>0;
      if(contacts.visible) {
        contacts.instanceMatrix.clearUpdateRanges();
        contacts.instanceMatrix.addUpdateRange(0,contacts.count*16);
        contacts.instanceMatrix.needsUpdate=true;
      }
    };
  }

  // The walk has white multi-globe standards and alternating vertical
  // banners. Draw the readable lettering once, without importing photographs.
  function plazaLights(T,scene,world,lamps,beds) {
    const sites=beds.filter(b=>b.lamp);
    if(!sites.length) return ()=>{};
    const frame=new T.Group(),posts=[],bulbs=[],flags=[[],[]];
    frame.name='主楼前 · 白色庭院灯';
    frame.position.set(X,0,Z);frame.rotation.y=world.northAngle;
    scene.add(frame);
    const up=new T.Vector3(0,1,0);
    function rod(a,b,r) {
      const d=b.clone().sub(a),len=d.length();
      posts.push(new T.Matrix4().compose(a.clone().lerp(b,.5),
        new T.Quaternion().setFromUnitVectors(up,d.normalize()),new T.Vector3(r,len,r)));
    }
    sites.forEach(({x,n},i)=>{
      const at=(u,y,v=0)=>new T.Vector3(x-.78+u,y,-n+1.53+v);
      rod(at(0,.17),at(0,5.69),.058);
      // The lamp standards sit on stepped plinths behind the granite lip.
      for(const [a,b,r] of [[.015,.123,.19],[.12,.192,.165],[.18,.59,.14],[.58,.67,.11],
        [.65,.72,.091],[2.31,2.428,.073],[4.15,4.27,.073],[4.986,5.061,.132],
        [5.02,5.23,.11],[5.211,5.284,.135],[5.23,5.5,.082],[5.504,5.71,.069],[5.69,5.76,.114]])
        rod(at(0,a),at(0,b),r);
      for(let j=0;j<6;j++) {
        const a=j*Math.PI/3;
        let last=at(0,5.27);
        const arm=(r,y)=>at(Math.cos(a)*r,y,Math.sin(a)*r);
        for(let k=1;k<=9;k++) {
          const t=k/9,r=.528*Math.sin(t*1.57),q=arm(r,5.27-.223*Math.sin(t*Math.PI)+.24*t*t);
          rod(last,q,.022);last=q;
        }
        // Short scrolls and a collar connect the arms to the glass shades.
        let scroll=arm(.119,5.36);
        for(let k=1;k<=8;k++) {
          const t=k/8,q=arm(.119+.201*t+.109*Math.sin(Math.PI*t),5.36-.247*t+.049*Math.sin(t*6.28));
          rod(scroll,q,.014);scroll=q;
        }
        rod(arm(.528,5.421),arm(.528,5.489),.041);
        rod(arm(.528,5.48),arm(.528,5.529),.074);
        bulbs.push(new T.Matrix4().makeScale(.126,.166,.126).setPosition(last.addScaledVector(up,.151)));
      }
      bulbs.push(new T.Matrix4().makeScale(.19,.25,.19).setPosition(at(0,5.87)));
      for(const y of [2.37,4.21]) rod(at(.05,y),at(-.88,y),.017);
      flags[i%2].push(new T.Matrix4().makeTranslation(x-1.25,3.29,-n+1.53));
      lamps.push(point(T,world,x-.78,5.52,n-1.53));
    });
    function batch(geometry,material,list) {
      const mesh=new T.InstancedMesh(geometry,material,list.length);
      list.forEach((m,i)=>mesh.setMatrixAt(i,m));
      mesh.castShadow=true;mesh.receiveShadow=true;
      frame.add(mesh);
    }
    batch(new T.CylinderGeometry(.94,1,1,9),new T.MeshPhongMaterial({color:0xe3e1db,specular:0x373535,shininess:24}),posts);
    const glass=new T.MeshPhongMaterial({color:0xfff9ed,specular:0x747870,shininess:37});
    batch(new T.SphereGeometry(1,16,12),glass,bulbs);
    flags.forEach((list,i)=>{
      const canvas=document.createElement('canvas');
      canvas.width=256;canvas.height=640;
      const ctx=canvas.getContext('2d');
      const grad=ctx.createLinearGradient(85,0,165,640);
      grad.addColorStop(0,i?'#951731':'#03337d');
      grad.addColorStop(.65,i?'#cc2028':'#0051aa');
      grad.addColorStop(1,i?'#f6a232':'#21a4df');
      ctx.fillStyle=grad;ctx.fillRect(0,0,256,640);
      ctx.fillStyle='#fffbef';ctx.textAlign='center';
      ctx.font='bold 19px "Microsoft YaHei",sans-serif';
      ctx.fillText('中国石油大学',128,57);
      ctx.fillRect(28,83,47,2);ctx.fillRect(181,83,47,2);
      ctx.font='17px "Microsoft YaHei",sans-serif';
      ctx.fillText('价值追求',128,90);
      ctx.font='bold 42px "Microsoft YaHei",sans-serif';
      ['关爱学生','尊重学者','崇尚学术'].forEach((words,col)=>
        [...words].forEach((letter,j)=>ctx.fillText(letter,63+col*65,162+col*76+j*54)));
      const texture=new T.CanvasTexture(canvas);
      texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=4;
      const material=new T.MeshLambertMaterial({map:texture,side:T.DoubleSide});
      // Legible in both walking directions.
      material.onBeforeCompile=shader=>{
        shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',
          'diffuseColor*=texture2D(map,vec2(gl_FrontFacing?vMapUv.x:1.-vMapUv.x,vMapUv.y));');
      };
      const fabric=new T.PlaneGeometry(.765,1.82,10,10),pos=fabric.attributes.position;
      for(let j=0;j<pos.count;j++) {
        const x=pos.getX(j),y=pos.getY(j);
        pos.setZ(j,(.021*Math.sin(x*14.+y*2.3)+.046)*(1.-(y/.91)**2));
      }
      fabric.computeVertexNormals();
      batch(fabric,material,list);
    });
    return night=>glass.emissive.set(0xffe9c7).multiplyScalar(night*2.7);
  }

  function paths(T,world,scene,lamps,forecourtBeds=[]) {
    const lightWalk=plazaLights(T,scene,world,lamps,forecourtBeds);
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
    // Single-arm walkway luminaires. A curved stay rises tangentially
    // from the post. Keep the heads over the path and the bases outside it.
    const rods=[],up=new T.Vector3(0,1,0),white=0xd7d9d4,alloy=0x989fa1;
    for(const {walk,t,sign,edge,foot:[x,n],head:[hx,hn]} of walkLamps) {
      const at=(r,y)=>new T.Vector3(x+(hx-x)*r/1.31,y,-n-(hn-n)*r/1.31);
      function tube(a,b,diameter,tint) {
        const axis=b.clone().sub(a);
        const m=new T.Matrix4().makeRotationFromQuaternion(
          new T.Quaternion().setFromUnitVectors(up,axis.clone().normalize()));
        m.scale(new T.Vector3(diameter,axis.length(),diameter)).setPosition(a.clone().lerp(b,.5));
        rods.push([m,new T.Color(tint)]);
      }
      tube(at(0,.04),at(0,4.94),.106,white);
      tube(at(0,.044),at(0,.265),.15,alloy);
      tube(at(0,.244),at(0,.31),.164,white);
      tube(at(0,4.93),at(0,4.996),.081,0x4b5056);
      put(parts,walk,t,sign*edge,.068,.26,.074,.26,0x7e8183);
      for(const y of [3.82,3.916,4.012]) tube(at(0,y),at(0,y+.027),.139,alloy);
      tube(at(0,4.48),at(1.06,4.755),.067,white);
      let last=at(0,4.03);
      for(let j=1;j<=5;j++) {
        const q=j/5,next=at(.821*q*q,4.03+1.06*q-.397*q*q);
        tube(last,next,.033,white);
        last=next;
      }
      put(parts,walk,t,sign*(edge-1.31),4.772,.25,.095,.886,0x50595f);
      put(parts,walk,t,sign*(edge-1.31),4.72,.243,.027,.876,alloy);
      put(lights,walk,t,sign*(edge-1.31),4.692,.202,.032,.702,0xe6e1cd);
      lamps.push(point(T,world,hx,4.62,hn));
    }
    const steel=new T.InstancedMesh(new T.CylinderGeometry(.46,.54,1,10),new T.MeshLambertMaterial(),rods.length);
    rods.forEach(([m,c],i)=>{steel.setMatrixAt(i,m);steel.setColorAt(i,c);});
    steel.name='公寓步道 · 圆杆与弧形撑臂';
    steel.castShadow=steel.receiveShadow=true;
    frame.add(steel);
    const iron=0x353c41;
    for (const walk of walks) {
      const span=Math.hypot(walk[2]-walk[0],walk[3]-walk[1]);
      for(const sign of [-1,1]) {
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
    // Match the planted islands to their original instance transforms.
    // Split the coping into blocks and shade the soil at the inside edge.
    const bedCount=beds.length*2;
    const lining=new T.InstancedBufferAttribute(new Float32Array(parts.length*2),2);
    for(let j=0;j<bedCount;j++) lining.setXY(j,Math.hypot(parts[j][0].elements[0],parts[j][0].elements[2]),j%2?2:1);
    shape.setAttribute('bedPart',lining);
    const material=new T.MeshLambertMaterial();
    material.onBeforeCompile=shader=>{
      shader.vertexShader='attribute vec2 bedPart; varying vec3 borderSite; varying float part;\n'+
        shader.vertexShader.replace('#include <begin_vertex>',`
          #include <begin_vertex>
          borderSite=vec3(position.x*bedPart.x,position.y,position.z);
          part=bedPart.y;
        `);
      shader.fragmentShader='varying vec3 borderSite; varying float part;\n'+
        shader.fragmentShader.replace('#include <color_fragment>',`
          #include <color_fragment>
          float along=borderSite.x;
          float joint=abs(fract(along)-.5);
          float edge=1.-smoothstep(.004,.015+fwidth(along),joint);
          float fine=fract(sin(dot(floor(borderSite.xz*vec2(36.,90.)),vec2(4.6,19.78)))*3768.);
          fine=mix(fine,.5,smoothstep(.02,.06,fwidth(along)));
          if(part>.5 && part<1.5) {
            diffuseColor.rgb*=(.73+.22*fine+.19*borderSite.y)*(1.-.4*edge);
          } else if(part>1.5) {
            float strip=smoothstep(.28,.50,abs(borderSite.z));
            diffuseColor.rgb*=.57+.22*fine+.13*sin(2.3*along)+.12*strip;
          }
        `);
    };
    for(const list of [parts,lights]) {
      const mesh=new T.InstancedMesh(shape,list===parts ? material : panels,list.length);
      list.forEach(([m,c],i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,c);});
      mesh.receiveShadow=mesh.castShadow=list===parts;
      frame.add(mesh);
    }
    return brightness=>{
      panels.emissive.set(0xffe3ba).multiplyScalar(brightness*3.15);
      lightWalk(brightness);
    };
  }

  // Background walkers shuttle along a narrow loop on each footpath.
  // They use the same articulated rig as classmates, without conversation UI.
  function pedestrians(T,world) {
    const clothes=[0xe2d9c2,0x465c74,0x7d3b44,0x354243,0x456c69,0xdfbf88,0x908e95];
    // The main avenue has two outer pavements. Leave the junctions clear.
    // At the seven obstructions in the model the route either splits
    // around the trunk or both lanes bend to the wider side. Each entry
    // gives northing, lateral centre shift and half spacing in metres.
    const sidewalks=[
      [-17.56,36,-17.56,81],
      [-17.56,102,-17.56,156,[[126.2,0,.68]]],
      [-17.56,236,-17.56,311,[[262.44,.55,.31],[296.4,-.36,.37]]],
      [22.1,36,22.1,81,[[46.3,0,.68],[80.2,-.37,.37]]],
      [22.1,102,22.1,156],
      [22.1,236,22.1,311,[[250.36,.32,.42],[284.37,.27,.42]]],
    ];
    // At the Huadong Road junction the old route ran through the asphalt.
    // Pedestrians take the north pavement. Two-way bicycle traffic stays
    // beside the kerb on the approach to the marked intersection.
    const bikeLane=[-229.83,308,-231.34,342.3];
    const plaza=[9.3,410,9.3,549],lab=[55,eastWalk.centre(55),131,eastWalk.centre(131)];
    const routes=[...walks,...sidewalks,plaza,lab,bikeLane].map((line,i)=>{
      const walk=i===2?[-186.1,354.77,-224.93,353.09]:line;
      const [x,y,u,v,bends=[]]=walk;
      const start=point(T,world,x,.04,y),end=point(T,world,u,.04,v);
      const tangent=end.clone().sub(start),span=tangent.length();
      tangent.normalize();
      const side=new T.Vector3(-tangent.z,0,tangent.x);
      const centre=start.clone().lerp(end,.5);
      return {start,tangent,span,side,centre,bends,north:y,
        spacing:line===plaza?.92:line===lab?.89:.42,phaseShift:line===lab?7:0};
    });
    const loopPos=new T.Vector3();
    return (actors,focus,elapsed,minutes)=>{
      if (minutes<360 || minutes>1340) return;
      for (let row=0;row<routes.length;row++) {
        const {start,tangent,span,side,centre,bends,north,spacing,phaseShift}=routes[row];
        if (focus.distanceToSquared(centre)>155*155) continue;
        const residential=row<walks.length;
        const cycling=row===routes.length-1;
        const count=cycling ? 3 : residential ? 9 : 4;
        for(let i=0;i<count;i++) {
          const speed=cycling?3.15+i*.19:1.18+(i%3)*.11;
          // Two straight lanes joined by half circles. Measure phase in
          // metres of arc length so the walkers turn without reversing in place.
          const radius=cycling?2.36:residential?.49+.19*(i%3):spacing;
          const arc=radius*Math.PI/2,half=span+2*(arc-radius);
          const phase=(elapsed*speed+i*17.41+row*9.13+phaseShift)%(2*half);
          const forward=phase<half ? 1 : -1;
          const progress=half-Math.abs(phase-half);
          const end=progress>half*.5;
          const gap=end?half-progress:progress;
          const turn=gap<arc?gap/radius:Math.PI*.5;
          const run=Math.sin(turn),across=(end?-1:1)*Math.cos(turn);
          const distance=gap<arc?radius*(1.-Math.cos(turn)):gap-arc+radius;
          const along=end?span-distance:distance;
          let offset=forward*radius*run,drift=across;
          for(const [n,shift,width] of bends) {
            const delta=north+along-n,t=(Math.abs(delta)-.65)/2.4;
            if(t>=1) continue;
            const weight=t<=0?1:1-t*t*(3-2*t);
            const slope=t<=0?0:-6*t*(1-t)*Math.sign(delta)/2.4;
            const amount=shift+forward*(width-radius)*run;
            offset+=weight*amount;
            drift+=slope*forward*run*amount+weight*across*(width-radius)/radius;
          }
          loopPos.copy(start).addScaledVector(tangent,along).addScaledVector(side,offset);
          const yaw=Math.atan2(tangent.x*forward*run+side.x*drift,tangent.z*forward*run+side.z*drift);
          actors.push({kind:'passerby',id:'path-'+row+'-'+i,x:loopPos.x,y:loopPos.y,z:loopPos.z,
            moving:true,cycling,speed,yaw,entity:{color:clothes[(i+row)%clothes.length]}});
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
  // Named walk links are fixed, tested positions. A link cannot inject
  // arbitrary world coordinates or start a student session.
  function walkStart(T,world,geo,key) {
    const pose=key==='nantang'?[79.1,573.39,1.79]:
      key==='grove'?[86.55,573.36,1.94]:
      key==='garden'?[96.7,573.87,-2.38]:key==='huadong'?[-221.5,352.83,.8]:
      key==='balcony'?[-226.3,353.1,1.28]:key==='passage18'?[-129.87,335.07,3.1]:
      key==='huicui'?[-229.7,370.4,-1.29]:key==='dorm'?[-219,384,1.04]:
      key==='avenue'?[-226.3,382,-.02]:key==='gate'?[12,97,.25]:
      key==='plaza'?[9.3,411.6,0]:key==='library'?[-9.6,548.2,-.94]:null;
    if(!pose) return null;
    const p=point(T,world,pose[0],0,pose[1]);
    if(geo.blocked(p.x,p.z,geo.height(p.x,p.z,0))) return null;
    return {...geo.toMap(p.x,p.z),bearing:pose[2],moving:false};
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
      ['图书馆往南堂',[78.72,1.63,572.52],[86.21,1.39,570.98],56],
      ['主楼前林荫步道',[9.3,1.62,413],[9.3,6.72,451],53],
      ['风华路警务室',[-101.85,1.63,389.9],[-105.52,2.21,387.42],63],
      ['十八号楼下通道',[-129.87,1.62,335.07],[-129.45,2.68,323.4],53],
      ['后勤服务大厅',[-165.1,1.62,338.51],[-170.9,3.18,330.52],46],
      ['十八号公寓街角',[-226.8,1.66,288.48],[-219.7,5.47,302.73],54],
      ['华东路人行道',[-220,1.68,353.32],[-201,2.45,354.13],52],
      ['九号公寓街角',[-232.2,1.64,331.18],[-216.3,7.67,355.3],52],
      ['荟萃苑南阶',[-226.7,1.63,316.86],[-242.9,5.28,351.4],44],
      ['西区球场',[-435,132,162],[-438,8,187],48],
      ['唐岛湾全景',[155,960,355],[155,40,455],60],
    ].map(([name,eye,target,fov,sight=0])=>{
      const focus=point(T,world,...target);
      const delta=point(T,world,...eye).sub(focus);
      return {name,focus,fov,sight,distance:delta.length(),pitch:Math.asin(delta.y/delta.length()),
        bearing:Math.atan2(target[0]-eye[0],target[2]-eye[2])};
    });
  }
  window.PixelAvenue={walkLamps,lobby,foyer,eastWalk,walkStart,canopy,point,precincts,bicycleSites,paths,pedestrians,viewpoints,towerBase,build,planting};
})();
