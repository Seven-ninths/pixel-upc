// Camera-space arms use their own depth buffer pass, so a door frame
// cannot slice the player's hands in half. One static mesh per side.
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
    function oval(paint,x,y,z,w,h,d,rx=0,ry=0,rz=0) {
      add(new T.SphereGeometry(1,16,12).scale(w,h,d),paint,x,y,z,rx,ry,rz);
    }
    function band(paint,z,length,r1,r2) {
      add(new T.CylinderGeometry(r2,r1,length,24).scale(1,1,.84),paint,0,0,z,Math.PI/2);
    }
    // One continuous skin surface from cuff to knuckles. Sections narrow
    // around the wrist and flatten across the back of the hand.
    const sections=[
      [-.120,.028,.014,.004],[-.109,.041,.021,.003],
      [-.094,.045,.025,.001],[-.078,.044,.026,.001],
      [-.063,.041,.025,.001],[-.048,.035,.024,.001],
      [-.032,.032,.023,0],[-.012,.031,.024,0],
      [.007,.032,.025,0],[.034,.032,.024,0],[.058,.03,.023,0]
    ];
    const hand=new T.BufferGeometry(),points=[],triangles=[];
    for(let i=0;i<sections.length;i++) {
      const [z,w,h,y]=sections[i];
      for(let j=0;j<28;j++) {
        const a=j*Math.PI/14,c=Math.cos(a),s=Math.sin(a);
        const ridge=i<6 && s>0 ? .0015*Math.cos(12*c)*(1-i/6)*s:0;
        points.push(c*w,y+h*Math.sign(s)*Math.abs(s)**.79+ridge-.002*c,z);
        if(!i) continue;
        const k=(i-1)*28+j,l=(i-1)*28+(j+1)%28;
        triangles.push(k,l,k+28,l,l+28,k+28);
      }
    }
    hand.setAttribute('position',new T.Float32BufferAttribute(points,3));
    hand.setIndex(triangles);
    add(hand,'skin',0,0,0);
    oval('skin',-.025,-.004,-.078,.021,.022,.039,-.09,.28);
    // Sample the knuckles in hand space. Build both extremes once and
    // interpolate position and normals on the GPU as the hand closes.
    const digits=[];
    function finger(i,curl) {
      const point=[],tri=[],n=12;
      const x=(i-1.5)*.0204;
      const length=[.076,.083,.077,.060][i];
      const radius=[.0107,.011,.0102,.0091][i];
      const spread=(i-1.25)*(.138-.127*curl);
      // Bending is distributed about the three finger joints. The last
      // two rings turn into the fingertip rather than ending in a flat cap.
      const rings=[[0,1.04],[.09,1.11],[.24,1.01],[.41,.93],[.46,1.01],
        [.54,.95],[.67,.9],[.73,.94],[.8,.87],[.91,.81],[.96,.67],[.992,.42],[1,.045]];
      let cy=.004-i*.001,cz=-.099+.003*(i-1)**2;
      let last=0;
      for(let r=0;r<rings.length;r++) {
        const [t,width]=rings[r];
        const joint=(p,w)=>Math.min(1,Math.max(0,(t-p)/w));
        const angle=.085+.046*i+curl*.96+
          (.315+curl*1.03)*joint(.34,.21)+(.22+curl*.65)*joint(.65,.16);
        const c=Math.cos(angle),s=Math.sin(angle);
        cy-=(t-last)*length*s;
        cz-=(t-last)*length*c;
        last=t;
        for(let j=0;j<n;j++){
          const a=j*Math.PI*2/n,dy=Math.sin(a)*radius*width;
          point.push(x+t*length*spread+Math.cos(a)*radius*width,
            cy+dy*c,cz-dy*s);
          if(!r) continue;
          const k=(r-1)*n+j,l=(r-1)*n+(j+1)%n;
          tri.push(k,k+n,l,l,k+n,l+n);
        }
      }
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(point,3));
      g.setIndex(tri);
      return g;
    }
    for(let i=0;i<4;i++) {
      const start=xyz.length;
      add(finger(i,0),'skin',0,0,0);
      const closed=finger(i,1);
      const data=closed.attributes.position.array;
      for(let j=0;j<data.length;j+=3) data[j]*=side;
      digits.push({start,data});
      closed.dispose();
    }
    oval('skin',-.042,-.008,-.103,.015,.014,.03,-.41,-.05);
    oval('skin',-.036,-.023,-.128,.014,.013,.023,-.43,.6);
    oval('nail',-.046,-.022,-.135,.005,.009,.011,-.41,.52);
    // Sweater cuff in team colours, a pair of narrow woven stripes.
    band(ink,.071,.064,.037,.044);
    band('shirt',.061,.032,.037,.042);
    band(ivory,.055,.004,.04,.04);
    band(ivory,.065,.004,.042,.042);
    band(ivory,.125,.069,.047,.056);
    band(ivory,.228,.163,.055,.074);
    for(let j=0;j<4;j++) {
      const r=.052+.003*j;
      oval(ivory,0,0,.105+j*.025,r,.84*r,.019,(j%2?-.19:.18),.18*Math.sin(4*j));
    }
    const pointers=[];
    function pointer(length,width,y,paint,period) {
      const start=xyz.length/3;
      add(new T.BoxGeometry(width,.001,length),paint,0,y,.018-length/2);
      pointers.push({start,end:xyz.length/3,period});
    }
    if(side<0) {
      band(ink,.018,.027,.035,.036);
      add(new T.CylinderGeometry(.023,.023,.009,32),0x647489,0,.030,.018);
      add(new T.CylinderGeometry(.0205,.0205,.003,32),0x112031,0,.036,.018);
      for(let k=0;k<12;k++) {
        const angle=k*Math.PI/6;
        add(new T.BoxGeometry(.0014,.001,.003),ivory,.017*Math.sin(angle),.0378,.018+.017*Math.cos(angle),0,angle);
      }
      pointer(.012,.0027,.038,ivory,720);
      pointer(.017,.0016,.039,0xfaba69,60);
    }
    const geometry=new T.BufferGeometry();
    geometry.setIndex(indices);
    geometry.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
    const rgb=new T.Float32BufferAttribute(colors,3);
    geometry.setAttribute('color',rgb);
    geometry.computeVertexNormals();
    const closed=geometry.clone();
    for(const {start,data} of digits) closed.attributes.position.array.set(data,start);
    closed.computeVertexNormals();
    geometry.morphAttributes.position=[closed.attributes.position];
    geometry.morphAttributes.normal=[closed.attributes.normal];
    // Only the fingers morph. Use relative deltas so the analogue watch
    // can be updated at minute intervals without resetting its hands.
    for(const name of ['position','normal']) {
      const base=geometry.attributes[name].array,delta=geometry.morphAttributes[name][0].array;
      for(let i=0;i<delta.length;i++) delta[i]-=base[i];
    }
    geometry.morphTargetsRelative=true;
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
    const mesh=new T.Mesh(geometry,new T.MeshStandardMaterial({roughness:.71,vertexColors:true}));
    mesh.name=side<0?'左臂与手表':'右臂';
    let previousSkin,previousShirt;
    function color(skin,shirt) {
      if(skin===previousSkin && shirt===previousShirt) return;
      previousSkin=skin;
      previousShirt=shirt;
      for(const {paint,start,end} of dyes) {
        tint.set(paint==='shirt'?shirt:skin);
        if(paint==='nail') tint.lerp(new T.Color(0xffdfcb),.38);
        for(let i=start;i<end;i++) rgb.setXYZ(i,tint.r,tint.g,tint.b);
      }
      rgb.needsUpdate=true;
    }
    return {mesh,side,color,clock};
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
      const {phase,weight,sprint,air,lead,compress}=pose;
      const sway=Math.cos(phase-.26)*weight*(1-air)+lead*air;
      const scale=Math.min(1,Math.max(.55,aspect/1.25));
      for(const {mesh,side,color,clock} of arms) {
        color(player.skin||0xe7ad7e,player.color||0x21456b);
        clock(minutes);
        const forward=sway*side;
        const follow=side*Math.sin(phase-.55)*weight*(1-air);
        mesh.morphTargetInfluences[0]=Math.min(1,(.14+.065*forward+.78*sprint+.12*compress)*(1-air));
        const lift=weight*(.089+.019*sprint)+forward*(.037+.013*sprint)+air*(.102-.062*weight);
        const z=.515+forward*.041;
        const x=Math.min(.337,.205*aspect)*z/.515-forward*.043*scale;
        const y=-.36+lift+.005*Math.sin(time*2.57)-compress*.043-.068*(1-weight)*(1-air)+.009*follow;
        mesh.position.set(side*x,y,-z);
        mesh.scale.setScalar(scale);
        mesh.rotation.set(.25+.14*sprint+.08*forward+.32*air-.069*follow,side*(.49+.12*forward),
          side*(.17-.14*forward+.13*follow),'YXZ');
      }
    }
    function draw(renderer) {
      const auto=renderer.autoClear;
      renderer.autoClear=false;
      try {renderer.clearDepth();renderer.render(scene,camera);}
      finally {renderer.autoClear=auto;}
    }
    function dispose() {
      for(const {mesh} of arms) {mesh.geometry.dispose();mesh.material.dispose();}
    }
    return {update,draw,dispose};
  }
  window.PixelSleeves={create};
})();
