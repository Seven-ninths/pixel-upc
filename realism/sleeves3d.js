// Camera-space arms use their own depth buffer pass, so a door frame
// cannot slice the player's hands in half. One skinned mesh per side.
(() => {
  'use strict';
  // Rest-space coordinates keep pores and joint creases on the hand as
  // the skin deforms. Derivatives fade fine details on smaller screens.
  function surface(T,geometry,handSize,which,arc,tone) {
    const uv=new Float32Array(geometry.attributes.position.count*2);
    for(let i=0;i<handSize;i++) {
      uv[2*i]=which[i]<0?1:tone[i*3+2]>0?3:2;
      uv[2*i+1]=arc[i];
    }
    geometry.setAttribute('handRegion',new T.BufferAttribute(uv,2));
    const material=new T.MeshStandardMaterial({roughness:.76,vertexColors:true});
    material.onBeforeCompile=shader=>{
      shader.vertexShader='attribute vec2 handRegion; varying vec2 zone; varying vec3 restMM;\n'+
        shader.vertexShader.replace('#include <begin_vertex>',
          '#include <begin_vertex>\nzone=handRegion;restMM=position*1000.;');
      shader.fragmentShader=`
        varying vec2 zone;
        varying vec3 restMM;
        float softLine(float x,float width){
          float aa=max(fwidth(x)*.65,.0001);
          return 1.-smoothstep(0.,width+aa,abs(x));
        }
        float speck(vec3 p){
          p=fract(p*.1031);
          p+=dot(p,p.yzx+33.33);
          return fract((p.x+p.y)*p.z)-.5;
        }
        `+shader.fragmentShader.replace('#include <color_fragment>',`
          #include <color_fragment>
          if(zone.x>.5) {
            float u=zone.y;
            float x=restMM.x, y=restMM.y, z=restMM.z;
            float footprint=length(fwidth(restMM));
            float relief=1.-smoothstep(1.,4.,footprint);
            if(zone.x<1.5){
              float dorsal=smoothstep(3.,17.,y);
              float along=smoothstep(-103.,-75.,z)*(1.-smoothstep(-25.,-2.,z));
              float vein=x+6.*sin(z*.061)+2.*sin(z*.116);
              float veins=softLine(abs(vein)-12.,1.6)*along*dorsal;
              float wrist=softLine(z+9.+.18*x,1.15)+.5*softLine(z+14.+.15*x,.9);
              diffuseColor.rgb*=vec3(1.)-vec3(.135,.044,.035)*veins;
              diffuseColor.rgb*=1.-.088*wrist*(1.-.69*dorsal);
            } else if(zone.x<2.5){
              float bend=u+.006*sin(x*.39+y*.25);
              float lines=softLine(bend-.46,.014)+.61*softLine(bend-.494,.011)
                        +.77*softLine(bend-.733,.011);
              diffuseColor.rgb*=vec3(1.)-vec3(.10,.17,.15)*lines*(.44+.56*relief);
              diffuseColor.rgb*=.89+.11*smoothstep(.01,.29,u);
            } else {
              diffuseColor.rgb+=vec3(.065,.056,.05)*softLine(u-.94,.025);
            }
            diffuseColor.rgb*=1.+(.038*speck(floor(restMM*1.4))+.023*speck(floor(restMM*.46)))*relief;
          }`).replace('#include <roughnessmap_fragment>',`
          #include <roughnessmap_fragment>
          if(zone.x>.5) roughnessFactor=zone.x>2.5?.38:.59;
          `).replace('#include <opaque_fragment>',`
          if(zone.x>.5 && zone.x<2.5) {
            float edge=1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.);
            outgoingLight+=diffuseColor.rgb*vec3(.19,.087,.059)*edge*edge;
          }
          #include <opaque_fragment>`);
    };
    return material;
  }
  function build(T,side) {
    const xyz=[],colors=[],indices=[],dyes=[];
    const ink=0x152137,ivory=0xe9e8dd;
    const tint=new T.Color(),a=new T.Vector3(),rotation=new T.Euler();
    // Local -Z points toward the fingers. Reflect the winding for the left.
    function add(g,paint,x,y,z,rx=0,ry=0,rz=0) {
      const p=g.attributes.position,start=xyz.length/3;
      rotation.set(rx,ry,rz);
      tint.set(typeof paint==='string'?0xffffff:paint);
      for(let i=0;i<p.count;i++) {
        a.fromBufferAttribute(p,i).applyEuler(rotation);
        xyz.push((a.x+x)*side,a.y+y,a.z+z);
        colors.push(tint.r,tint.g,tint.b);
      }
      if(typeof paint==='string') dyes.push({paint,start,end:start+p.count});
      for(let i=0;i<g.index.count;i+=3) {
        const j=start+g.index.getX(i),k=start+g.index.getX(i+1),l=start+g.index.getX(i+2);
        if(side>0) indices.push(j,k,l);
        else indices.push(j,l,k);
      }
      g.dispose();
    }
    function band(paint,z,length,r1,r2) {
      add(new T.CylinderGeometry(r2,r1,length,24).scale(1,1,.84),paint,0,0,z,Math.PI/2);
    }
    // Work in millimetres in right-hand space. The palm flattens and
    // fans out from the wrist. Its knuckles arc back towards the little finger.
    const tone=[],which=[],arc=[];
    const roots=[[-30.6,4.2,-89,84,10.1],[-10,5,-92,92,10.3],
      [10.8,3,-88,86,9.65],[30,-1.5,-81,70,8.7]];
    const clamp=t=>Math.min(1,Math.max(0,t));
    const V=(x,y,z)=>new T.Vector3(x,y,z);
    const mix=(a,b,t)=>a+(b-a)*t;
    const smooth=t=>t<=0?0:t>=1?1:t*t*(3-2*t);
    const bell=x=>Math.exp(-x*x);
    const sections=[
      [56,31,23,0],[32,32,23,0],[13,31,22,0],[0,30,21,0],
      [-9,31,21,0],[-19,32,21,0],[-31,33,22,-1],[-46,37,22,-1],
      [-58,39,21,0],[-69,41,20,0],[-80,41.5,17,1],[-89,42,15.4,2],
      [-94,42,14,2],[-98,41,11.6,2],[-102,39,8.8,2],[-105,37,5.8,1],
      [-107,31,2,1],[-107,6,.3,1]
    ];

    // Use the same vertex order for every grip, including the thumb and nails.
    function handPose(grip) {
      const points=[],triangles=[];
      let current=-1,progress=0;
      function vertex(x,y,z,light,flush=0,nail=0) {
        points.push(x*.001,y*.001,z*.001);
        if(!grip) {tone.push(light,flush,nail);which.push(current);arc.push(progress);}
      }
      function join(base,n,row) {
        if(!row) return;
        for(let j=0;j<n;j++){
          const k=base+(row-1)*n+j,l=base+(row-1)*n+(j+1)%n;
          triangles.push(k,k+n,l,l,k+n,l+n);
        }
      }
      const count=56;
      for(let i=0;i<sections.length;i++) {
        const [z,w,h,y]=sections[i];
        const flare=smooth((-z-23)/62);
        for(let j=0;j<count;j++) {
          const a=j*2*Math.PI/count,c=Math.cos(a),s=Math.sin(a);
          const x=w*c,arch=flare*(c+.28)**2;
          const ridge=Math.cos(Math.PI*(x/(8+2.32*flare)-1));
          const mcp=bell((z+92)/11)*flare;
          const mound=bell((z+51)/26)*bell((c+.69)/.42);
          const back=Math.max(s,0);
          const tendon=back*flare*(.9+grip*.29)*ridge;
          const top=y+h*Math.sign(s)*Math.abs(s)**.73-arch*2.9+
            tendon+back*mcp*(.54+1.15*grip)*(1+.82*ridge)-mound*4;
          const edge=1-.13*mound-.13*bell((z-2)/12);
          vertex(x-3.8*mound,top,z+8.6*arch,
            edge+.032*ridge*back*flare-.13*mcp*(1-back),.37*mcp+.14*mound);
        }
        join(0,count,i);
      }
      // A swept cross section follows the proximal, middle and distal
      // phalanges. The pads have more depth on the palm side of each joint.
      function digit(id,frames,radius) {
        current=id;
        const isThumb=id===4;
        const start=points.length/3,n=20;
        for(let r=0;r<frames.length;r++) {
          const {t,p,right,up,w}=frames[r];
          progress=t;
          const joint=bell((t-.46)/.04)+bell((t-.73)/.035);
          const fold=bell((t-.48)/.015)+bell((t-.748)/.013);
          for(let j=0;j<n;j++){
            const a=j*2*Math.PI/n,c=Math.cos(a),s=Math.sin(a);
            const dorsal=Math.max(0,s);
            const u=c*w*radius,v=s*w*radius*(1.01-.14*dorsal+.12*bell((t-.88)/.11))-.38*fold;
            const q=p.clone().addScaledVector(right,u).addScaledVector(up,v);
            const shade=.99-.064*fold-.13*(1-dorsal)*joint-(isThumb?.03:.09)*bell((t-.05)/.19)+.026*Math.cos(3*a);
            vertex(q.x,q.y,q.z,shade,.18*joint+.2*bell((t-.94)/.14)+.05);
          }
          join(start,n,r);
        }
        // A curved, oval nail plate over the last pad, with a pale free edge.
        const nailBase=points.length/3;
        const nailFrames=frames.filter(f=>f.t>=.795 && f.t<=.975);
        for(let r=0;r<nailFrames.length;r++) {
          const {p,right,up,w,t}=nailFrames[r];
          progress=t;
          const end=r/(nailFrames.length-1);
          const width=(isThumb?.83:.77)*Math.sqrt(1-.9*(2*end-1)**4);
          for(let j=0;j<=8;j++) {
            const a=(j-4)*width/4;
            const u=Math.sin(a)*w*radius;
            const v=Math.cos(a)*w*radius*(.87+.12*bell((t-.88)/.11))+.48;
            const q=p.clone().addScaledVector(right,u).addScaledVector(up,v);
            vertex(q.x,q.y,q.z,.99,.08,end>.83?.78:.38);
            if(!r || !j) continue;
            const k=nailBase+r*9+j;
            triangles.push(k-10,k-9,k-1,k-9,k,k-1);
          }
        }
      }
      const rings=[[0,1.08],[.1,1.14],[.22,1.03],[.33,.97],[.4,.97],[.46,1.026],
        [.48,1.01],[.51,.977],[.58,.93],[.66,.88],[.71,.91],[.73,.935],[.748,.9],
        [.78,.86],[.795,.853],[.82,.83],[.86,.82],[.895,.805],[.933,.765],[.957,.67],
        [.975,.545],[.992,.331],[1,.008]];
      // A straight bind pose keeps finger lengths invariant while
      // bending. Grip morphs affect only palm soft tissue and thumb opposition.
      for(let i=0;i<roots.length;i++) {
        const [x,y,z,length,radius]=roots[i];
        const frames=rings.map(([t,w])=>({
          p:V(x,y,z-t*length),right:V(1,0,0),up:V(0,1,0),t,w
        }));
        digit(i,frames,radius);
      }
      // Opposition brings the thumb across the index finger as the grip closes.
      // Leave room for the index PIP joint before crossing over it.
      const opposition=smooth((grip-.565)/.409);
      const thumb=new T.CatmullRomCurve3([
        V(-17,-3,-21),V(-28,-6,-48),
        V(-40-2*grip,-12,-72),
        V(-51-4.8*grip,mix(-15,-31,grip),-92),
        V(mix(-58,-50,opposition),mix(-19,-43,grip),-111),
        V(mix(-60,-23,opposition),mix(-24,-53,grip),mix(-123,-119,opposition))
      ]);
      const frames=[];
      for(const [t,w] of rings) {
        const p=thumb.getPoint(t),f=thumb.getTangent(t);
        const right=f.clone().cross(V(-.87,.42-grip*.38,-grip*.75)).normalize();
        const up=right.clone().cross(f).normalize();
        frames.push({p,right,up,w:w*(1+.27*bell((t-.29)/.28)),t});
      }
      digit(4,frames,11.5);
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(points,3));
      g.setIndex(triangles);
      return g;
    }
    add(handPose(0),'skin',0,0,0);
    const handSize=xyz.length/3;
    // Turned cuff and curved fabric folds along the forearm. Each stripe
    // shares the same rib profile to avoid overlapping cylinder surfaces.
    function fabric(paint,rows,ribbed) {
      const pos=[],tri=[],n=ribbed?96:40;
      for(let i=0;i<rows.length;i++) {
        const [z,r,slant=0,fold=0]=rows[i];
        for(let j=0;j<n;j++) {
          const a=2*Math.PI*j/n;
          const radius=r+(ribbed?.36*Math.cos(32*a):.64*Math.sin(6*a+.015*z))
            +fold*Math.cos(3*a+.016*z);
          pos.push(.001*radius*Math.cos(a),.00085*radius*Math.sin(a),.001*(z+slant*Math.sin(a+.5)));
          if(!i) continue;
          const k=(i-1)*n+j,l=(i-1)*n+(j+1)%n;
          tri.push(k,l,k+n,l,l+n,k+n);
        }
      }
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
      g.setIndex(tri);
      add(g,paint,0,0,0);
    }
    fabric(ink,[[42,28],[39,33],[40,36],[43,37],[49,38]],true);
    fabric('shirt',[[49,38],[54,38.5]],true);
    fabric(ivory,[[54,38.5],[57,39]],true);
    fabric('shirt',[[57,39],[64,39.7]],true);
    fabric(ivory,[[64,39.7],[67,40]],true);
    fabric('shirt',[[67,40],[78,41.4]],true);
    fabric(ink,[[78,41.4],[91,43],[94,42],[95,40]],true);
    fabric(ivory,[[91,39],[94,46],[99,50,1,1],[105,51,3,2],[111,47,6,3],
      [116,51,7,2],[123,54,5,1],[130,53,2,2],[135,50,-3,2],[143,56,-6,3],
      [150,56,-5,3],[162,53,2,1],[175,59,7,2],[190,61,9,1],
      [215,63,3,1],[249,68,1],[308,74]],false);
    const pointers=[];
    function pointer(length,width,y,paint,period) {
      const start=xyz.length/3;
      add(new T.BoxGeometry(width,.001,length),paint,0,y,.018-length/2);
      pointers.push({start,end:xyz.length/3,period});
    }
    if(side<0) {
      band(ink,.018,.026,.033,.035);
      for(const x of [-1,1]) {
        add(new T.BoxGeometry(.009,.005,.023),0x596578,x*.019,.026,.018,0,0,-x*.36);
      }
      add(new T.CylinderGeometry(.003,.003,.004,12),0x80929b,0,.031,-.005,Math.PI/2);
      add(new T.CylinderGeometry(.023,.023,.009,32),0x647489,0,.030,.018);
      add(new T.CylinderGeometry(.0205,.0205,.003,32),0x112031,0,.036,.018);
      for(let k=0;k<12;k++) {
        const angle=k*Math.PI/6;
        add(new T.BoxGeometry(.0014,.001,.003),ivory,.017*Math.sin(angle),.0378,.018+.017*Math.cos(angle),0,angle);
      }
      pointer(.012,.0027,.038,ivory,720);
      pointer(.017,.0016,.039,0xfaba69,60);
      add(new T.CylinderGeometry(.0018,.0018,.001,16),ivory,0,.04,.018);
    }
    const geometry=new T.BufferGeometry();
    geometry.setIndex(indices);
    geometry.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
    const rgb=new T.Float32BufferAttribute(colors,3);
    geometry.setAttribute('color',rgb);
    geometry.computeVertexNormals();
    // The thumb moves across the palm in four stages. The bones below
    // control the other fingers independently.
    const segments=4;
    geometry.morphTargetsRelative=true;
    geometry.morphAttributes.position=[];
    geometry.morphAttributes.normal=[];
    let prev=geometry;
    for(let step=1;step<=segments;step++) {
      const target=handPose(step/segments);
      const pos=target.attributes.position;
      if(side<0) {
        for(let i=0;i<pos.count;i++) pos.setX(i,-pos.getX(i));
        const index=target.index.array;
        for(let i=0;i<index.length;i+=3) {
          const j=index[i+1]; index[i+1]=index[i+2]; index[i+2]=j;
        }
      }
      target.computeVertexNormals();
      for(const name of ['position','normal']) {
        const src=target.attributes[name].array,prior=prev.attributes[name].array;
        const delta=new Float32Array(xyz.length);
        for(let i=0;i<src.length;i++) delta[i]=src[i]-prior[i];
        geometry.morphAttributes[name].push(new T.BufferAttribute(delta,3));
      }
      if(prev!==geometry) prev.dispose();
      prev=target;
    }
    prev.dispose();
    // One bone per phalanx. Blend over the knuckle instead of rotating
    // the nail, pad and distal phalanx around separate centres.
    const forearm=new T.Bone(),wrist=new T.Bone();
    forearm.name='forearm';
    wrist.name='wrist';
    wrist.position.z=-.012;
    forearm.add(wrist);
    const bones=[forearm,wrist];
    function joint(name,parent,x,y,z) {
      const b=new T.Bone();
      b.name=name;
      b.position.set(x*side*.001,y*.001,z*.001);
      parent.add(b);
      bones.push(b);
      return b;
    }
    const digits=roots.map(([x,y,z,length],i)=>{
      const id=['index','middle','ring','little'][i];
      const finger=joint(id,wrist,x,y,z+12);
      const pip=joint(id+'-pip',finger,0,0,-length*.452);
      const tip=joint(id+'-dip',pip,0,0,-length*.282);
      return {finger,pip,tip};
    });
    const thumb=joint('thumb',wrist,-26,-7,-32);
    const thumbTip=joint('thumb-ip',thumb,-26,-23,-55);
    const ids=new Uint16Array(xyz.length/3*4),weights=new Float32Array(ids.length);
    function link(i,parent,child,f) {
      ids[4*i]=parent;
      ids[4*i+1]=child;
      weights[4*i]=1-f;
      weights[4*i+1]=f;
    }
    for(let i=0;i<xyz.length/3;i++) {
      if(i>=handSize) {link(i,0,1,0);continue;}
      const id=which[i],t=arc[i];
      if(id<0) {
        link(i,0,1,smooth((.006-xyz[i*3+2])/.047));
      } else if(id===4) {
        const index=bones.length-2;
        if(t<.58) link(i,1,index,smooth((t-.13)/.36));
        else link(i,index,index+1,smooth((t-.59)/.2));
      } else {
        const base=2+3*id;
        if(t<.28) link(i,1,base,smooth(t/.18));
        else if(t<.61) link(i,base,base+1,smooth((t-.31)/.28));
        else link(i,base+1,base+2,smooth((t-.626)/.21));
      }
    }
    geometry.setAttribute('skinIndex',new T.Uint16BufferAttribute(ids,4));
    geometry.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4));
    let lastMinute=-1;
    function clock(minutes) {
      const minute=Math.floor(minutes);
      if(!pointers.length || minute===lastMinute) return;
      lastMinute=minute;
      const p=geometry.attributes.position;
      for(const {start,end,period} of pointers) {
        const angle=minute*Math.PI*2/period,s=Math.sin(angle),c=Math.cos(angle);
        for(let i=start;i<end;i++){
          const x=xyz[3*i],z=xyz[3*i+2]-.018;
          p.setXYZ(i,x*c-z*s,xyz[3*i+1],.018+x*s+z*c);
        }
        p.addUpdateRange(start*3,(end-start)*3);
      }
      p.needsUpdate=true;
    }
    const mesh=new T.SkinnedMesh(geometry,surface(T,geometry,handSize,which,arc,tone));
    mesh.add(forearm);
    mesh.bind(new T.Skeleton(bones));
    mesh.frustumCulled=false;
    // Exact critically damped response with a linearly changing input.
    // Track in seconds so a dropped frame does not speed up the wrists.
    function follower(frequency) {
      let value,previous,velocity=0;
      return (target,dt)=>{
        if(value===undefined || !(dt>0 && dt<=.2)) {
          previous=value=target;
          velocity=0;
        } else {
          const rate=(target-previous)/dt;
          const a=value-previous+2*rate/frequency;
          const b=velocity-rate+frequency*a;
          const decay=Math.exp(-frequency*dt);
          value=target-2*rate/frequency+(a+b*dt)*decay;
          velocity=rate+(b-frequency*(a+b*dt))*decay;
          previous=target;
        }
        return value;
      };
    }
    const extension=follower(37),ulnar=follower(34),grasp=follower(31);
    let lastTime;
    function flex(arm,pose,seconds) {
      const {wrist:bend,deviation,drive,lag,run,impact,breathing}=arm;
      const dt=seconds-lastTime;
      lastTime=seconds;
      const grip=clamp(grasp(arm.grip,dt));
      const {air,weight,phase,compress}=pose;
      const spread=1-grip;
      // Extension is greatest just after the hand passes the hip. The
      // watch rotates with the forearm, before the bend of the wrist.
      wrist.rotation.set(extension(bend+.058*lag-.043*drive*run,dt),
        side*ulnar(deviation+.038*lag-.058*air,dt),side*(.036*lag-.062*grip),'YXZ');
      for(let j=0;j<digits.length;j++){
        const {finger,pip,tip}=digits[j];
        // Independent phase delays and closing order, little finger first.
        const flexion=weight*side*Math.sin(phase-.39-.19*j)*(1-air);
        const drift=.012*Math.sin(seconds*2.77+.86*j+.23*side);
        const curl=clamp(grip+(1-air)*((j-1.3)*(.03+.012*spread)+drift+
          .039*flexion-.023*lag+.024*compress-.019*impact));
        const lateral=(j-1.18)*(.013+.074*spread+.085*air)+.013*flexion;
        const base=.114+1.28*curl+.025*j-.105*air-.045*flexion;
        const mid=.14+1.54*curl+.013*j+.048*flexion+.028*lag;
        const end=.067+.521*mid+.038*lag+.009*j;
        finger.rotation.set(-base,-side*lateral,side*(j-1.6)*.038,'YXZ');
        pip.rotation.x=-mid;
        tip.rotation.x=-end;
      }
      thumb.rotation.set(.067*lag-.044*drive+.033*air,
        side*(.021*breathing+.042*air+.026*lag),side*(.048*drive-.063*air),'YXZ');
      thumbTip.rotation.set(-.042*lag-.082*grip,side*(-.106*grip+.044*drive),side*.046*lag);
      for(let i=0;i<segments;i++)
        mesh.morphTargetInfluences[i]=clamp(grip*segments-i);
    }
    mesh.name=side<0?'左臂与手表':'右臂';
    let previousSkin,previousShirt;
    function color(skin,shirt) {
      if(skin===previousSkin && shirt===previousShirt) return;
      previousSkin=skin;
      previousShirt=shirt;
      for(const {paint,start,end} of dyes) {
        const base=tint.set(paint==='shirt'?shirt:skin);
        for(let i=start;i<end;i++) {
          if(paint==='shirt') {rgb.setXYZ(i,base.r,base.g,base.b);continue;}
          const light=tone[3*i],flush=tone[3*i+1],nail=tone[3*i+2];
          const r=base.r*light*(.98+.189*flush),g=base.g*light*(.956-.30*flush),b=base.b*light*(1.074-.14*flush);
          rgb.setXYZ(i,mix(r,.985,nail),mix(g,.644,nail),mix(b,.591,nail));
        }
      }
      rgb.needsUpdate=true;
    }
    return {mesh,side,color,clock,flex};
  }
  function create(T) {
    const scene=new T.Scene(),camera=new T.PerspectiveCamera(58,1,.02,2);
    const arms=[build(T,-1),build(T,1)];
    const sky=new T.HemisphereLight(0xfff8ec,0x9cabc7,1.7);
    const sun=new T.DirectionalLight(0xfff2d9,1.6);
    sun.position.set(-.55,1,.4);
    scene.add(sky,sun,...arms.map(a=>a.mesh));
    function update(aspect,pose,player,time,minutes,eye,environment) {
      if(camera.aspect!==aspect) {
        camera.aspect=aspect;
        camera.updateProjectionMatrix();
      }
      const day=Math.min(1,Math.max(0,.5+3*Math.sin((minutes/60-6)*Math.PI/12)));
      sky.intensity=.67+1.04*day;
      sun.intensity=.24+1.22*day;
      if(eye && environment) {
        // This pass is rendered in eye space. Transform the campus sun
        // into the same space, so highlights do not rotate with the player.
        sun.position.copy(environment.skyColors.sunDir.value).transformDirection(eye.matrixWorldInverse);
        sun.color.copy(environment.sun.color);
        sun.intensity=.76*environment.sun.intensity;
        sky.color.copy(environment.light.color);
        sky.groundColor.copy(environment.light.groundColor);
        sky.intensity=environment.light.intensity;
      }
      const {weight,air,compress,turn=0}=pose;
      const rhythm=window.PixelMotion.rhythm(pose);
      const scale=Math.min(1,Math.max(.55,aspect/1.25));
      for(const {mesh,side,color,clock,flex} of arms) {
        color(player.skin||0xe5b492,player.color||0x21456b);
        clock(minutes);
        const arm=window.PixelMotion.armSwing(pose,rhythm,side,time);
        const {forward,lag,run,impact,breathing,drive}=arm;
        flex(arm,pose,time);
        // The forward arm traces an inward arc. The returning hand drops
        // below the lower edge of the view instead of hovering in front.
        const arch=forward*forward;
        const z=.488+.089*forward+.013*arch+.012*lag-.023*run+.028*air;
        const reach=forward*(.042+.034*run)+.017*lag+.013*arch;
        const x=Math.min(.346,.203*aspect)*z/.515-reach*scale;
        const y=-.468+weight*(.139+.031*run)+forward*(.078+.016*run)
          +.021*arch+.011*lag+.004*breathing+.016*impact+.26*rhythm.bounce
          +air*(.225-.143*weight)-.061*compress;
        mesh.position.set(side*x+.036*rhythm.bank,y-.015*side*turn*weight,-z);
        mesh.scale.setScalar(scale);
        const pitch=.342+.216*run+.085*drive-.101*lag+.24*air+.024*impact;
        const yaw=.51+.142*forward+.123*run-.038*lag;
        const roll=.45-.11*forward-.972*run+.149*lag+.32*air;
        mesh.rotation.set(pitch,side*yaw,side*roll,'YXZ');
      }
    }
    function draw(renderer) {
      const auto=renderer.autoClear;
      renderer.autoClear=false;
      try {renderer.clearDepth();renderer.render(scene,camera);}
      finally {renderer.autoClear=auto;}
    }
    function dispose() {
      for(const {mesh} of arms) {mesh.skeleton.dispose();mesh.geometry.dispose();mesh.material.dispose();}
    }
    return {update,draw,dispose};
  }
  window.PixelSleeves={create};
})();
