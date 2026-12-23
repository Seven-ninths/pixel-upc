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
    // Curved fist with staggered knuckles and separate proximal and distal joints.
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
    for(let i=0;i<4;i++) {
      const x=(i-1.5)*.0205,y=.012-i*.0013,z=-.119+.004*(i-1)**2;
      const radius=.0127-i*.00056;
      oval('skin',x,y,z+.011,radius,.015,.024,.14);
      oval('skin',x,y-.013,z-.013,radius,.013,.024,-.72,-.05);
      oval('skin',x-.002,y-.035,z-.023,radius*.93,.021,.011,.24);
      oval('skin',x-.003,y-.047,z-.006,radius*.88,.011,.02,.26,.09);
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
    if(side<0) {
      band(ink,.018,.027,.035,.036);
      add(new T.CylinderGeometry(.023,.023,.009,32),0x647489,0,.030,.018);
      add(new T.CylinderGeometry(.0205,.0205,.003,32),0x112031,0,.036,.018);
      for(let k=0;k<12;k++) {
        const angle=k*Math.PI/6;
        add(new T.BoxGeometry(.0014,.001,.003),ivory,.017*Math.sin(angle),.0378,.018+.017*Math.cos(angle),0,angle);
      }
      add(new T.BoxGeometry(.002,.001,.012),ivory,-.004,.038,.014,0,.79);
      add(new T.BoxGeometry(.002,.001,.017),0xfaba69,.007,.0385,.014,0,-1.05);
    }
    const geometry=new T.BufferGeometry();
    geometry.setIndex(indices);
    geometry.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
    const rgb=new T.Float32BufferAttribute(colors,3);
    geometry.setAttribute('color',rgb);
    geometry.computeVertexNormals();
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
    return {mesh,side,color};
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
      for(const {mesh,side,color} of arms) {
        color(player.skin||0xe7ad7e,player.color||0x21456b);
        const forward=sway*side;
        const lift=weight*(.089+.019*sprint)+forward*(.037+.013*sprint)+air*(.102-.062*weight);
        const z=.515+forward*.041;
        const x=Math.min(.337,.205*aspect)*z/.515-forward*.043*scale;
        const y=-.36+lift+.005*Math.sin(time*2.57)-compress*.043;
        mesh.position.set(side*x,y,-z);
        mesh.scale.setScalar(scale);
        mesh.rotation.set(.28+.11*sprint+.05*forward+.18*air,side*(.49+.12*forward),
          side*(.105-.105*forward),'YXZ');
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
