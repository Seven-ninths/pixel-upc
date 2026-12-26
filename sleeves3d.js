// Camera-space arms use their own depth buffer pass, so a door frame
// cannot slice the player's hands in half. One skinned mesh per side.
(() => {
  'use strict';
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
    const tone=[];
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
      function vertex(x,y,z,light,flush=0,nail=0) {
        points.push(x*.001,y*.001,z*.001);
        if(!grip) tone.push(light,flush,nail);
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
          const tendon=back*flare*(.79+grip*.35)*ridge;
          const top=y+h*Math.sign(s)*Math.abs(s)**.73-arch*2.9+
            tendon+back*mcp*(.75+1.43*grip)*(1+.58*ridge)-mound*4;
          const edge=1-.13*mound-.13*bell((z-2)/12);
          vertex(x-3.8*mound,top,z+8.6*arch,
            edge+.018*ridge*back*flare-.08*mcp*(1-back),.22*mcp+.09*mound);
        }
        join(0,count,i);
      }
      // A swept cross section follows the proximal, middle and distal
      // phalanges. The pads have more depth on the palm side of each joint.
      function digit(isThumb,frames,radius) {
        const start=points.length/3,n=20;
        for(let r=0;r<frames.length;r++) {
          const {t,p,right,up,w}=frames[r];
          const joint=bell((t-.46)/.04)+bell((t-.73)/.035);
          const fold=bell((t-.48)/.015)+bell((t-.748)/.013);
          for(let j=0;j<n;j++){
            const a=j*2*Math.PI/n,c=Math.cos(a),s=Math.sin(a);
            const dorsal=Math.max(0,s);
            const u=c*w*radius,v=s*w*radius*(1.01-.14*dorsal+.12*bell((t-.88)/.11))-.38*fold;
            const q=p.clone().addScaledVector(right,u).addScaledVector(up,v);
            const shade=.99-.14*fold-.13*(1-dorsal)*joint-(isThumb?.03:.09)*bell((t-.05)/.19)+.026*Math.cos(3*a);
            vertex(q.x,q.y,q.z,shade,.18*joint+.2*bell((t-.94)/.14)+.05);
          }
          join(start,n,r);
        }
        // A curved, oval nail plate over the last pad, with a pale free edge.
        const nailBase=points.length/3;
        const nailFrames=frames.filter(f=>f.t>=.795 && f.t<=.975);
        for(let r=0;r<nailFrames.length;r++) {
          const {p,right,up,w,t}=nailFrames[r];
          const end=r/(nailFrames.length-1);
          const width=(isThumb?.83:.77)*Math.sqrt(1-.9*(2*end-1)**4);
          for(let j=0;j<=8;j++) {
            const a=(j-4)*width/4;
            const u=Math.sin(a)*w*radius;
            const v=Math.cos(a)*w*radius*(.87+.12*bell((t-.88)/.11))+.48;
            const q=p.clone().addScaledVector(right,u).addScaledVector(up,v);
            vertex(q.x,q.y,q.z,.99,.08,end>.83?.84:.46);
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
      for(let i=0;i<4;i++) {
        const p=V([-30.6,-10,10.8,30][i],[4.2,5,3,-1.5][i],[-89,-92,-88,-81][i]);
        const length=[84,92,86,70][i];
        const radius=[10.3,10.4,9.9,8.8][i];
        const spread=(i-1.18)*mix(.178,.006,grip);
        const frames=[];
        let last=0;
        for(const [t,w] of rings) {
          const bend=.034+.049*i+grip*(1.31+i*.028)+
            (.17+.034*i+grip*1.28)*smooth((t-.34)/.22)+
            (.105+.024*i+grip*.69)*smooth((t-.65)/.17);
          const direction=V(spread*Math.cos(bend),-Math.sin(bend),-Math.cos(bend)).normalize();
          p.addScaledVector(direction,length*(t-last));
          last=t;
          const right=V(1,0,spread).normalize();
          const up=right.clone().cross(direction).normalize();
          frames.push({p:p.clone(),right,up,w,t});
        }
        digit(false,frames,radius);
      }
      // Opposition brings the thumb across the index finger as the grip closes.
      // Leave room for the index PIP joint before crossing over it.
      const opposition=smooth((grip-.49)/.45);
      const thumb=new T.CatmullRomCurve3([
        V(-17,-3,-21),V(-28,-6,-48),
        V(-40-2*grip,-12,-72),
        V(-51-4.3*grip,mix(-15,-31,grip),-92),
        V(mix(-59,-48,opposition),mix(-19,-43,grip),-110),
        V(mix(-62,-21,opposition),mix(-24,-50,grip),mix(-126,-119,opposition))
      ]);
      const frames=[];
      for(const [t,w] of rings) {
        const p=thumb.getPoint(t),f=thumb.getTangent(t);
        const right=f.clone().cross(V(-.87,.42-grip*.38,-grip*.75)).normalize();
        const up=right.clone().cross(f).normalize();
        frames.push({p,right,up,w:w*(1+.27*bell((t-.29)/.28)),t});
      }
      digit(true,frames,11.7);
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
    // Four adjacent grip intervals preserve finger length through the
    // middle of a fist. Only the hand vertices need nonzero morph deltas.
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
    // Blend rotation at the actual wrist, leaving the watch attached to
    // the forearm. The hand and sleeve still require only one draw call.
    const ids=new Uint16Array(xyz.length/3*4),weights=new Float32Array(ids.length);
    for(let i=0;i<xyz.length/3;i++) {
      const f=i<handSize?smooth((.004-xyz[i*3+2])/.042):0;
      ids[4*i+1]=1;
      weights[4*i]=1-f;
      weights[4*i+1]=f;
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
    const mesh=new T.SkinnedMesh(geometry,new T.MeshStandardMaterial({roughness:.67,vertexColors:true}));
    const forearm=new T.Bone(),wrist=new T.Bone();
    wrist.position.z=-.012;
    forearm.add(wrist);
    mesh.add(forearm);
    mesh.bind(new T.Skeleton([forearm,wrist]));
    mesh.frustumCulled=false;
    function flex(grip,bend,veer) {
      wrist.rotation.set(bend,side*veer,-side*.052*grip,'YXZ');
      for(let i=0;i<segments;i++)
        mesh.morphTargetInfluences[i]=Math.max(0,Math.min(1,grip*segments-i));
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
          const r=base.r*light*(1+.18*flush),g=base.g*light*(1-.29*flush),b=base.b*light*(1-.19*flush);
          rgb.setXYZ(i,mix(r,.99,nail),mix(g,.73,nail),mix(b,.64,nail));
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
    function update(aspect,pose,player,time,minutes) {
      if(camera.aspect!==aspect) {
        camera.aspect=aspect;
        camera.updateProjectionMatrix();
      }
      const day=Math.min(1,Math.max(0,.5+3*Math.sin((minutes/60-6)*Math.PI/12)));
      sky.intensity=.67+1.04*day;
      sun.intensity=.24+1.22*day;
      const {weight,sprint,air,compress}=pose;
      const {swing,follow,bounce}=window.PixelMotion.rhythm(pose);
      const scale=Math.min(1,Math.max(.55,aspect/1.25));
      for(const {mesh,side,color,clock,flex} of arms) {
        color(player.skin||0xe7ad7e,player.color||0x21456b);
        clock(minutes);
        const forward=swing*side,lag=follow*side;
        const grip=(.124+.031*forward+.032*lag+.774*sprint+.097*compress)*(1-air);
        flex(grip,.084*lag-.052*forward+.052*sprint+.087*air-.105*compress,
          -.051*lag+.058*forward+.034*sprint);
        // The wrist travels on an arc toward the sternum. The forearm
        // pronates on its way back and turns thumb-up on the forward swing.
        const lift=weight*(.088+.029*sprint)+forward*(.048+.021*sprint)+air*(.1-.06*weight);
        const z=.51+forward*(.047-.022*sprint)+.017*lag;
        const x=Math.min(.337,.201*aspect)*z/.515-(forward*(.039+.027*sprint)+.013*lag)*scale;
        const y=-.36+lift+.004*Math.sin(time*2.57)-compress*.043-.074*(1-weight)*(1-air)
          +.013*lag+.23*bounce;
        mesh.position.set(side*x,y,-z);
        mesh.scale.setScalar(scale);
        mesh.rotation.set(.433+.128*sprint+.04*forward+.21*air-.075*lag,
          side*(.46+.121*forward+.091*sprint-.048*lag),
          side*(.354-.143*forward-.473*sprint+.154*lag+.34*air),'YXZ');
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
