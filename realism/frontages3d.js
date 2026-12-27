// Street-level architecture along Huicui Road and the southern campus axis.
// Coordinates follow PixelAvenue: metres east and north of the south gate.
(() => {
  'use strict';

  // Split the two roofs along the neck of the mapped building. Reuse the
  // exported wall vertices so all exterior edges stay fixed on the map.
  function refit(T,root,world) {
    const group=root.children.find(g=>g.children.some(m=>m.material?.name==='航拍屋顶 · way-924350814'));
    if(!group || group.userData.yifu) return;
    const original=group.children.find(m=>m.material.name==='实景立面 · yifu');
    const p=original?.geometry.attributes.position;
    if(p?.count!==136 || Math.abs(p.getY(2)-19)>.01) return;
    const points=Array.from({length:34},(_,i)=>new T.Vector2(p.getX(i*4),-p.getZ(i*4)));
    const local=(u,n)=>{
      const v=window.PixelAvenue.point(T,world,u,0,n);
      return new T.Vector2(v.x,-v.z);
    };
    const interpolate=(a,b,t)=>points[a].clone().lerp(points[b],t);
    const corner=interpolate(15,16,.83),pier=interpolate(17,18,.17);
    const high=points.slice(4,21);
    const low=[points[4],...points.slice(20),...points.slice(0,4)];
    // The dark quadrangle and the glass lantern are both visible in the
    // orthorectified roof image. The courtyard is open to the sky.
    const court=[local(-159,64),local(-159,77.5),local(-136.5,77.5),local(-136.5,64)];
    const walls=[],uv=[],indices=[],caps=[],faces=[];
    function wall(a,b,bottom,top,rows) {
      const k=walls.length/3,bays=Math.max(1,Math.round(a.distanceTo(b)/3.85));
      walls.push(a.x,bottom,-a.y,b.x,bottom,-b.y,b.x,top,-b.y,a.x,top,-a.y);
      uv.push(0,rows,bays,rows,bays,0,0,0);
      indices.push(k,k+1,k+2,k,k+2,k+3);
    }
    function lid(outline,y,holes=[],down=false) {
      const start=caps.length/3;
      const tris=T.ShapeUtils.triangulateShape(outline,holes);
      for(const v of outline.concat(...holes)) caps.push(v.x,y,-v.y);
      for(const tri of tris) for(const i of down?tri.reverse():tri) faces.push(i+start);
    }
    lid(high,19,[court]);
    lid(low,9.5);
    for(let i=0;i<4;i++) wall(court[i],court[(i+1)%4],0,19,5);
    for(let i=0;i<34;i++) {
      const a=points[i],b=points[(i+1)%34];
      if(i===15 || i===17) {
        // Three upper storeys spanning the garden at the laboratory end.
        const left=i===15?a:pier,right=i===15?corner:b;
        wall(left,right,7.6,19,3);
        wall(i===15?corner:a,i===15?b:pier,0,19,5);
      } else {
        const lab=i>=4 && i<20;
        wall(a,b,0,lab?19:9.5,lab?5:2);
      }
    }
    wall(points[20],points[4],9.5,19,2);
    wall(pier,corner,0,7.6,2);
    wall(points[15],points[18],0,7.6,2);
    lid([points[15],corner,pier,points[18]],7.6,[],true);
    function mesh(name,vertices,idx,mat,tex) {
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
      if(tex) g.setAttribute('uv',new T.Float32BufferAttribute(tex,2));
      g.setIndex(idx);
      g.computeVertexNormals();
      g.computeBoundingBox();
      g.computeBoundingSphere();
      const m=new T.Mesh(g,mat);
      m.name=name;
      group.add(m);
    }
    const door=group.children.find(m=>m.material.name==='实景入口 · yifu_entry');
    group.clear();
    mesh('逸夫实验楼与会议中心 · 分层外墙',walls,indices,original.material,uv);
    mesh('逸夫实验楼与会议中心 · 屋面',caps,faces,
      new T.MeshLambertMaterial({name:'航拍屋顶 · way-924350814',color:0xb2b8b8}));
    if(door) {
      const v=door.geometry.attributes.position;
      for(let j=0;j<v.count;j++) if(v.getY(j)>1) v.setY(j,7.3);
      v.needsUpdate=true;
      door.geometry.computeBoundingBox();
      door.geometry.computeBoundingSphere();
      group.add(door);
    }
    // Solid walkable treads on the courtyard side of the lab. Keep these
    // in the indexed model so the camera and player use the same heights.
    const steps=[],stepFaces=[];
    const stair=(s,h,out)=>{
      const p=window.PixelAvenue.point(T,world,-101-.022*s+out,h,63+s+.022*out);
      steps.push(p.x,p.y,p.z);
    };
    for(let j=0;j<=31;j++) {
      const distance=15.86-j*.42,far=j===31?-.17:distance-.42;
      const height=Math.min(31,j+1)*.141;
      const k=steps.length/3;
      for(const h of [0,height]) for(const [s,d] of [[2.5,distance],[19.1,distance],[19.1,far],[2.5,far]]) stair(s,h,d);
      stepFaces.push(k+4,k+5,k+6,k+4,k+6,k+7);
      for(const side of [0,1,3]) {
        const i=k+side,r=k+(side+1)%4;
        stepFaces.push(i,r,r+4,i,r+4,i+4);
      }
    }
    mesh('逸夫实验楼 · 前庭台阶',steps,stepFaces,
      new T.MeshLambertMaterial({name:'逸夫楼混凝土阶梯',color:0x89959a,side:T.DoubleSide}));
    group.userData.yifu=true;
  }

  // Batch the frames and signs across all sites. One atlas includes both
  // the long shop boards and the upright stone inscriptions.
  function build(T,scene,world,root,textures,sky) {
    const frame=new T.Group();
    frame.name='南部门厅与校园店铺';
    frame.position.copy(window.PixelAvenue.point(T,world,0,0,0));
    frame.rotation.y=world.northAngle;
    scene.add(frame);
    const parts=[],labels=[],uv=[],indices=[];
    const sheet=document.createElement('canvas');
    sheet.width=1024; sheet.height=2048;
    const ink=sheet.getContext('2d');
    ink.textAlign='center'; ink.textBaseline='middle';
    const white=0xe2e3dc,steel=0x657681,pane=0x2d515a,deep=0x20363a;
    // The unused strip beside the three inscriptions holds a backlit
    // window, two menu boards and the display case. All panels share one
    // texture and a single draw call. Keep a gutter for the mip levels.
    function display() {
      ink.save();
      ink.translate(752,1168);
      function rect(x,y,w,h,c) { ink.fillStyle=c; ink.fillRect(x,y,w,h); }
      function oval(x,y,rx,ry,c) {
        ink.fillStyle=c; ink.beginPath(); ink.ellipse(x,y,rx,ry,0,0,Math.PI*2); ink.fill();
      }
      const sky=ink.createLinearGradient(0,0,0,500);
      sky.addColorStop(0,'#54738a'); sky.addColorStop(.32,'#8babbc');
      sky.addColorStop(.51,'#40616b');sky.addColorStop(.98,'#203b45');
      rect(0,0,264,514,sky);
      // Branches and light scattered through the leaves.
      for(let j=0;j<3;j++) {
        rect(38+95*j,178,5,168,'#394e51');
        for(let k=0;k<100;k++) {
          const a=k*2.4+j,r=Math.sqrt(k)*6;
          oval(38+j*95+Math.sin(a)*r,179-j*21+Math.cos(a)*r,11,14,
            ['#394f49','#526451','#596f60','#71835f'][(j+k)%4]);
        }
      }
      // Perspective of the interior seen through the glazing.
      ink.globalAlpha=.68;
      rect(0,0,264,498,'#142b35');
      rect(0,122,264,191,'#a7784f');
      for(let j=0;j<28;j++)rect(j*10,122,4,189,'#624b37');
      for(let j=0;j<3;j++){
        rect(j*85+10,141,76,61,'#3c3430');
        rect(j*85+13,144,70,55,'#fff5cd');
        oval(j*85+36,171,16,14,'#cf703a');
        for(let k=0;k<4;k++)rect(j*85+57,155+k*9,19,3,'#9b543f');
        rect(j*85+23,80,51,5,'#fff5c1');
      }
      rect(0,255,264,68,'#55392a');
      rect(0,252,264,8,'#ffdc97');
      rect(0,263,264,3,'#da8748');
      rect(0,323,264,184,'#344046');
      for(let i=0;i<5;i++)rect(0,329+i*i*8,264,2,'#494e50');
      ink.globalAlpha=1;
      for(let i=0;i<2;i++) {
        const x=70+i*124;
        rect(x,0,3,112,'#312826');
        const halo=ink.createRadialGradient(x,114,0,x,114,62);
        halo.addColorStop(0,'rgba(255,203,111,.66)');
        halo.addColorStop(1,'rgba(252,183,76,0)');
        rect(x-62,52,124,124,halo);
        oval(x,114,17,6,'#ffe9ac');
        oval(x,109,22,8,'#d99a53');
        rect(x-18,113,36,3,'#fff3d5');
      }
      for(const x of [44,170,192]) {
        ink.fillStyle='rgba(192,222,228,.094)';
        ink.beginPath(); ink.moveTo(x,0); ink.lineTo(x+17,0);
        ink.lineTo(x-63,503); ink.lineTo(x-80,503); ink.fill();
      }
      for(let i=0;i<2;i++){
        const x=134*i;
        rect(x,532,130,213,'#fff0cf');
        rect(x+6,538,118,122,i?'#a91e25':'#db5925');
        ink.fillStyle='#fff9f1';ink.font='bold 17px "Microsoft YaHei",sans-serif';
        rect(x+31,554,68,4,'#fff9f1');
        if(i) {
          for(let j=0;j<9;j++)rect(x+32+j*7,575+9*Math.sin(j*13),6,48,j%2?'#ffd261':'#ffb53f');
          rect(x+31,606,69,43,'#ffefe0');
          for(let j=0;j<5;j++)rect(x+33+j*14,606,9,43,'#d73329');
        } else {
          oval(x+65,628,43,14,'#efb154');
          oval(x+65,618,47,10,'#803922');
          oval(x+65,608,49,7,'#82a13c');
          oval(x+65,598,44,17,'#ffc770');
        }
        for(let j=0;j<3;j++)rect(x+19,678+15*j,92-j*12,5,'#9c6a4a');
      }
      rect(0,764,264,96,'#ffe6b5');
      ink.restore();
    }
    display();
    function facade(east,north,u,v) {
      const angle=Math.atan2(v,u);
      const point=(s,y,out)=>[east+u*s+v*out,y,-north-v*s+u*out];
      function box(s,y,out,w,h,d,color) {
        const m=new T.Matrix4().makeRotationY(angle);
        m.scale(new T.Vector3(w,h,d)).setPosition(...point(s,y,out));
        parts.push([m,color]);
      }
      function panel(s,y,out,w,h,x0,y0,x1,y1) {
        const k=labels.length/3;
        for(const [a,b] of [[-1,-1],[1,-1],[1,1],[-1,1]]) {
          labels.push(...point(s+a*w/2,y+b*h/2,out));
          uv.push((a<0?x0:x1)/1024,1-(b<0?y1:y0)/2048);
        }
        indices.push(k,k+1,k+2,k,k+2,k+3);
      }
      return {box,panel};
    }
    for(const [i,store] of world.shops.entries()) {
      const {east,north,u,v,width:w,color,kind}=store.shop;
      const {box,panel}=facade(east,north,u,v);
      const meal=kind==='meal',dark=0x26383d;
      const h=meal?3.85:3.29,head=h-.96,mid=head/2;
      box(0,mid,.31,w,head,.63,dark);
      box(0,.095,.74,w,.19,.61,0x949c9d);
      box(0,h-.48,.55,w,.96,.79,color);
      box(0,h+.014,.7,w+.09,.092,.74,0xc4c6c2);
      box(0,head-.034,.75,w,.075,.72,0xf1e4cc);
      const y=i*128;
      ink.fillStyle='#'+color.toString(16).padStart(6,'0');
      ink.fillRect(0,y,1024,128);
      ink.fillStyle='#fffaf0';
      const title=store.name.split('（')[0];
      if(meal) {
        for(const x of [26,65,104,898,937,976]) ink.fillRect(x,y,19,128);
        ink.font='italic 900 100px Georgia,serif';
        ink.fillText('KFC',345,y+70,310);
        ink.font='900 87px "Microsoft YaHei",sans-serif';
        ink.fillText('肯 德 基',655,y+66,320);
      } else {
        ink.font='700 82px "Microsoft YaHei",sans-serif';
        ink.fillText(title,512,y+67,820);
        for(const x of [38,903]) ink.fillRect(x,y+62,83,5);
      }
      const bw=Math.min(w-.06,meal?9.6:7.05);
      panel(0,h-.48,.957,bw,.92,3,y+2,1021,y+126);
      const margin=(w-2.08)/2,count=Math.ceil(margin/1.42),bay=margin/count;
      for(const side of [-1,1]) {
        // Central double doors, display panes, transoms and pull handles.
        box(side*.51,mid,.65,.94,head-.16,.075,0x31575c);
        const half=side<0?756:884;
        panel(side*.51,mid,.696,.932,head-.17,half,1171,half+126,1666);
        box(side*.115,1.26,.755,.04,.71,.08,white);
        box(side*.51,head-.44,.729,1,.061,.066,steel);
        box(side*(w/2-.076),mid,.7,.155,head,.28,meal?color:white);
        for(let j=0;j<count;j++) {
          const x=side*(1.04+(j+.5)*bay);
          box(x,mid,.637,bay-.074,head-.21,.042,j%2?0x43636a:0x365860);
          if(kind==='market') {
            panel(x,mid+.635,.663,bay-.077,head-1.485,757,1172,1010,1277);
          } else {
            const start=(side<0?j%2:1-j%2)?884:757;
            panel(x,mid,.663,bay-.077,head-.215,start,1172,start+126,1668);
          }
          box(x,head-.415,.682,bay,.059,.081,dark);
          box(x,.81,.695,bay,.075,.055,0xb3c8be);
          if(j===0 && (side===1 || meal)) {
            box(x,1.49,.72,bay*.64,1.1,.049,0xf2e4c8);
            if(meal) {
              const left=752+(side>0?134:0);
              panel(x,1.49,.758,bay*.62,1.07,left+2,1702,left+128,1910);
            } else {
              box(x,1.79,.751,bay*.52,.36,.033,color);
              for(let l=0;l<3;l++) box(x,1.46-l*.106,.75,bay*(.45-.08*l),.041,.037,steel);
            }
          } else if(kind==='market') {
            for(let l=0;l<3;l++) box(x,.42+l*.41,.7,bay-.08,.083,.043,0x8f9e95);
          }
        }
      }
      // Slender lighting strip under the canopy. The tinted upper panes
      // catch sky highlights while the warm shelves sit below the transom.
      panel(0,head-.127,.848,w-.28,.045,765,1945,1001,2014);
      for(const side of [-1,1]) {
        for(let j=0;j<count;j++) {
          const x=side*(1.04+(j+.5)*bay);
          box(x,head-.23,.687,bay-.101,.26,.022,0x657d7d);
          if(kind==='market' && !(j===0 && side===1)) {
            const tins=[0x936e3b,0x8c4334,0x607348,0xc29759,0x6b8786];
            for(let r=0;r<3;r++) for(let t=-3;t<=3;t++) {
              const hue=tins[(t+3+j*3+r*2)%tins.length];
              box(x+t*bay*.123,.57+.41*r,.687,.097,.238+.035*(t%2),.028,hue);
            }
          }
          if(meal && side>0 && j>0) {
            box(x,1.73,.679,bay-.1,.058,.04,0x987b54);
            for(const t of [-1,1]) {
              box(x+t*.28,1.22,.678,.363,.26,.036,0x87563e);
              box(x+t*.28,1.06,.68,.043,.33,.043,deep);
              box(x+t*.28,1.3,.705,.366,.026,.034,0xd0925e);
            }
          }
        }
      }
      if(meal) {
        for(let j=0;j<13;j++) box(-w/2+.19+j*.179,mid,.795,.072,head,.196,0x9e5b35);
        box(w*.32,2.73,1.03,2.96,.146,1.15,color);
      }
    }

    function inscription(i,name,e,n,u,v,width,height,english) {
      const {box,panel}=facade(e,n,u,v);
      const left=i*248,top=1168;
      const h=height*.54;
      box(0,height/2,.48,width,height,1.14,0xd4d5cb);
      ink.fillStyle='#e5e6dc';ink.fillRect(left,top,240,870);
      ink.fillStyle='#175457';
      ink.font='bold 128px KaiTi,"Microsoft YaHei",sans-serif';
      const chars=Array.from(name);
      chars.forEach((c,j)=>ink.fillText(c,left+92,top+52+700*(j+.5)/chars.length,148));
      if(english) {
        ink.save();
        ink.translate(left+193,top+418);ink.rotate(Math.PI*.5);
        ink.font='bold 43px Arial,sans-serif';ink.fillText(english,0,0,745);
        ink.restore();
      }
      panel(0,height-.9-h*.5,1.064,Math.min(width-.2,h*.286),h,left+2,top+2,left+238,top+868);
    }
    // South Teaching Building, west frontage and the vertical glazed stair
    // with a visible diagonal stringer to the left of the building name.
    inscription(0,'南教楼',41.47,254,-.009,-1,5.41,24.8,'South Teaching Building');
    inscription(1,'文理楼',46.55,54,-.062,-.998,8.1,20.5,'Arts & Science Building');
    const west=facade(41.4,259.5,-.009,-1);
    west.box(0,12,.58,5.75,24,.9,pane);
    for(let j=0;j<5;j++) {
      west.box(0,.51+j*4.7,1.07,5.8,.15,.13,steel);
      for(let k=0;k<12;k++) west.box((k-5.5)*.41,1.1+j*4.7+k*.31,1.09,.425,.166,.098,0x8da8a3);
    }
    for(let j=0;j<=5;j++) west.box((j-2.5)*1.12,12,1.16,.079,23.94,.142,steel);
    // Deep white frames around three runs of classroom windows.
    const south=facade(61,234.3,.9997,.025);
    for(const [x,w] of [[14,23.5],[43,28],[75,22]]) {
      for(const side of [-1,1]) south.box(x+w*.5*side,11.8,1,.91,14.5,1.73,white);
      for(const y of [4.58,18.93]) south.box(x,y,1,w+.9,.94,1.74,white);
    }
    const humanities=facade(56.3,41.6,1,-.001);
    for(const h of [4.45,8.61,12.75,16.86,21.02]) {
      humanities.box(36,h,.88,71.65,.45,1.74,white);
      humanities.box(36,h+.68,1.69,71.6,.084,.119,steel);
      for(let j=0;j<33;j++) humanities.box(1+j*2.18,h+.33,1.69,.053,.68,.073,steel);
    }
    for(let i=0;i<=11;i++) humanities.box(1+6.4*i,12.68,1,.48,16.8,1.49,white);

    if(root.children.some(g=>g.userData.yifu)) {
      inscription(2,'逸夫实验楼',-80.46,44.2,-.024,1,4.8,19.55,'');
      // The glass drum follows vertices 21–29 of the surveyed hall. A
      // sloping skylight with a rim and parallel glazing bars closes it.
      const arc=[[-59.1,115.7],[-58.3,112.5],[-55.8,109.4],[-52.9,107.8],
        [-49.5,107.6],[-46.2,109.1],[-43.9,111.9],[-42.3,114.7],[-42.1,117]];
      for(let j=1;j<arc.length;j++) {
        const [x,y]=arc[j-1],[a,b]=arc[j],w=Math.hypot(a-x,b-y);
        const {box}=facade((x+a)/2,(y+b)/2,(a-x)/w,(b-y)/w);
        const h=10.75+(x+a+101.2)*.078;
        box(0,h/2,.37,w+.05,h,.56,0x488280);
        for(const f of [-.5,0,.5]) box(f*w,h/2,.72,.117,h,.16,white);
        for(const level of [1,2.75,4.65,6.22,8.35]) box(0,level,.68,w+.28,.093,.155,steel);
        for(const level of [4.41,9.21]) box(0,level,.71,w+.31,.4,.58,white);
        box(0,h,.686,w+.29,.47,.54,white);
      }
      const glass=new T.Mesh(new T.CylinderGeometry(8.78,8.78,.37,64),
        new T.MeshPhongMaterial({color:0x8dc9bf,shininess:52,specular:0xddecf3}));
      glass.name='逸夫会议中心 · 斜面玻璃顶';
      glass.rotation.z=.155;
      glass.position.set(-50.6,10.76,-116.1);
      const rim=new T.Mesh(new T.TorusGeometry(8.75,.23,8,64),new T.MeshLambertMaterial({color:white}));
      rim.rotation.x=Math.PI/2;
      glass.add(rim);
      frame.add(glass);
      const front=facade(-50.6,116.1,1,0);
      for(let j=-7;j<=7;j++) {
        const s=j*1.12;
        front.box(s,11+s*.156,0,.069,.06,Math.sqrt(8.58**2-s*s)*2,0x6a9a9f);
      }
      for(const x of [-56,-51,-46]) front.box(x+50.6,10, -5.5,.23,1.9,.28,white);
      const lab=facade(-101,63,-.022,1);
      for(let j=0;j<31;j++) {
        // Treads rise from the courtyard to the first raised landing.
        const rise=(j+1)*.141;
        lab.box(10.8,rise,15.79-.42*j,16.6,.044,.096,0xd6d6cd);
        for(const s of [2.4,10.8,19.2]) lab.box(s,rise+.31,15.65-.42*j,.27,.66,.44,white);
      }
      for(const x of [-98,-88]) for(const n of [43.4,60.95]) front.box(x+50.6,3.8,116.1-n,.63,7.6,.63,white);
      // Continuous sunshades on the high portion only.
      const diag=facade(-101.1,87.5,.692,.722);
      for(let j=1;j<5;j++) {
        const y=j*3.8;
        diag.box(19.3,y,1.1,38.6,.47,2.27,white);
        diag.box(19.3,y+.68,2.09,38.6,.064,.105,steel);
        lab.box(12.1,y,1.05,24.4,.48,2.25,white);
        for(let k=0;k<23;k++) diag.box(1+k*1.66,y+.34,2.09,.066,.72,.08,steel);
      }
      // Rectangular roof lantern between the light well and the staircase.
      front.box(-73.4,19.41,49,5.9,.94,17.6,0x567982);
      for(let j=0;j<=12;j++) front.box(-73.4,19.9,40.3+j*1.45,6.02,.12,.095,white);
      const auditorium=facade(-33.5,127.1,0,1);
      for(let j=0;j<3;j++) auditorium.box(6.6,3.12+1.51*j,.52,6.74,.72,.49,deep);
    }

    // The lower end of the tower has a narrow vertical strip of windows,
    // not a second clock. Follow the same four surveyed edges as alignClock.
    const tower=[[-64.918,157.992],[-59.62,157.562],[-59.386,162.627],[-64.552,162.931]];
    for(let j=0;j<4;j++) {
      const [x,y]=tower[j],[a,b]=tower[(j+1)%4],w=Math.hypot(a-x,b-y);
      const {box}=facade((x+a)*.5,(y+b)*.5,(a-x)/w,(b-y)/w);
      box(0,17.17,.034,w-.08,34.28,.15,0xc5c9c3);
      for(let k=0;k<10;k++) box(0,1.19+k*3.42,.128,w-.09,.027,.047,0x959fa3);
      if(j%2===0) {
        box(-.4,18.2,.126,1.56,30.87,.17,0x456573);
        for(let k=0;k<10;k++) box(-.4,2.85+k*3.41,.239,1.68,.166,.162,0xc1c8c7);
        box(-.41,18.17,.231,.071,30.83,.083,steel);
      }
      for(const y of [34.37,40.13]) box(0,y,.08,w+.16,.22,.24,white);
    }

    // One clear sidewalk in front of the west elevation of Yulan. The
    // opposite kerb and junction to Beiyou Road are left untouched.
    const street=facade(-232.3,669.25,-.02033,-.99979);
    street.box(0,.027,1.69,29.46,.112,3.26,0xb3aea1);
    street.box(0,.071,3.34,29.5,.103,.18,0xd6d2c3);
    for(let i=0;i<24;i++) street.box(-14.39+i*1.25,.089,1.71,.018,.009,3.19,0x797c76);
    for(let j=0;j<3;j++) street.box(0,.089,1.04+j*.78,29.41,.009,.017,0x80847f);
    for(const s of [-11.8,2.66,13.63]) {
      for(const x of [-.36,.36]) street.box(s+x,.434,2.81,.058,.67,.058,steel);
      street.box(s,.772,2.81,.775,.065,.068,steel);
    }

    const mesh=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshLambertMaterial(),parts.length);
    parts.forEach(([m,color],i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,new T.Color(color));});
    // Use the size of each instance to give long pillars and narrow stair
    // nosings the same millimetre-scale highlights, in one draw call.
    mesh.material.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,{stoneGrain:{value:textures.stone},wet:sky.wet});
      shader.vertexShader='varying vec3 frameSite,frameSize,frameLocal;\n'+
        shader.vertexShader.replace('#include <begin_vertex>',`
          #include <begin_vertex>
          frameSize=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
          frameLocal=position;
          frameSite=(instanceMatrix*vec4(position,1.)).xyz;
        `);
      shader.fragmentShader='varying vec3 frameSite,frameSize,frameLocal; uniform sampler2D stoneGrain; uniform float wet;\n'+
        shader.fragmentShader.replace('#include <color_fragment>',`
          #include <color_fragment>
          vec3 d=(.5-abs(frameLocal))*frameSize;
          float edge=min(max(d.x,d.y),min(max(d.y,d.z),max(d.x,d.z)));
          float aa=clamp(fwidth(edge),.001,.05);
          float rim=(1.-smoothstep(.001,.007+aa,edge))*min(1.,.009/aa);
          vec2 st=vec2(frameSite.x+frameSite.z,frameSite.y-.47*frameSite.z);
          float grains=texture2D(stoneGrain,st*1.41).r;
          float low=texture2D(stoneGrain,st*.36).r;
          float exposure=smoothstep(-.5,-.08,frameLocal.y);
          float toe=smoothstep(.02,.52,frameSite.y);
          float mineral=smoothstep(.17,.48,diffuseColor.r);
          diffuseColor.rgb*=1.+mineral*((grains-.5)*.29+(low-.5)*.20-.12*(1.-exposure));
          diffuseColor.rgb*=(.73+.27*toe)*(1.+rim*.18)*(1.-wet*.16);
        `);
    };
    mesh.name='门厅、廊柱和街边店面';
    mesh.castShadow=mesh.receiveShadow=true;
    frame.add(mesh);
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(labels,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    g.setIndex(indices);g.computeVertexNormals();
    const map=new T.CanvasTexture(sheet);
    map.colorSpace=T.SRGBColorSpace;
    map.anisotropy=4;
    const mat=new T.MeshLambertMaterial({map,emissiveMap:map,emissive:0x878787});
    const signs=new T.Mesh(g,mat);
    signs.name='店招与楼名';
    frame.add(signs);
    // Let the shop lights pick up as daylight fades.
    return {setDaylight(day) { mat.emissiveIntensity=3.5-2.68*day; }};
  }

  window.PixelFrontages={refit,build};
})();
