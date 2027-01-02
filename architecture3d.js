// Metric surface grids for the campus model. The four vertices of each wall
// are ordered lower left, lower right, upper right, upper left. Preserve
// footprint corners, measured storey counts and the original entrance panels.
(() => {
  'use strict';
  const walls=/^(实景立面|学生公寓实景)/;
  const roofs=/^航拍屋顶/;
  // Widths refer to the material samples embedded in the campus GLB.
  // The shade on an E-block window occupies its own half bay.
  const schools={
    southteach:{pitch:3.9,glass:.625,height:.76,tint:0xc6d0d3},
    eng_abc:{pitch:3.55,glass:.636,height:.6,tint:0xb5c4cf},
    eng_e:{pitch:3.95,glass:.827,height:.81,tint:0xe0dad0},
    foundation:{pitch:4.1,glass:.68,height:.49,tint:0x9fa9b0},
    training:{pitch:3.7,glass:.92,height:.91,tint:0x81939e},
    lab:{pitch:3.96,glass:.973,height:.938,tint:0x6f889e},
  };
  function teachingFace(kind,profile,band,trim,width,bays,top,bottom,rows,unit) {
    const delta=top-bottom,level=delta/rows,span=width/bays;
    const south=kind==='southteach',wing=kind==='eng_abc';
    const labs=kind==='lab' || kind==='training',gallery=kind==='foundation',screen=kind==='eng_e';
    const pale=0xd6dfe1,shadow=0x344b5c,frame=0x435962;
    const mid=(bottom+top)*.5;
    // White side returns and dark, recessed strips under the cantilever.
    if(!gallery || rows>1) {
      band(top+.27,width+.29,.53,south?1.74:.89,.5,.26,pale);
      band(top-.12,width+.14,.19,.74,.5,.27,shadow);
    }
    if(south) {
      band(top-.61,width+.23,.8,1.04,.5,.37,0xc0cbd1);
      band(top+.58,width+.32,.11,1.96,.5,.29,pale);
    }
    for(let row=0;row<rows;row++) {
      const floor=bottom+row*level;
      const y=floor+.525*level;
      if(!gallery && width>6) {
        // Drip edge over the ribbon, plus the shadow gap below the sill.
        // Use the measured floor pitch even on truncated top storeys.
        const sill=y-level*profile.height*.5;
        trim(sill-.088,width,.038,labs?.36:.31,.5,.144,0x38434a);
        if(labs || wing || south) {
          const head=y+level*profile.height*.5;
          trim(head-.026,width,.054,labs?.49:.41,.5,.195,0x85939a);
          trim(head-.077,width,.044,.066,.5,labs?.397:.348,0x404e56);
        }
      }
      if(labs) {
        band(y,width,.088,.151,.5,.065,shadow);
        band(floor+.038,width,.19,.28,.5,.091,frame);
      } else if(gallery) {
        // The field image shows a deep gallery with a solid parapet.
        if(row || bottom>5) {
          band(floor-.06,width,.28,1.58,.5,.69,pale);
          trim(floor-.244,width,.09,1.34,.5,.61,0x5e6c70);
          trim(floor+.26,width,.36,.21,.5,1.36,0xa3b0b4);
          band(floor+.41,width,.96,.19,.5,1.37,0xb7c2c8);
          band(floor+.92,width,.092,.248,.5,1.37,pale);
        }
      } else if(south) {
        band(floor+.23,width+.09,.84,.83,.5,.32,0xd2dbdf);
        band(floor+.69,width,.078,.87,.5,.335,shadow);
        band(floor-.25,width,.104,.52,.5,.22,0x718894);
      } else {
        band(floor+.11,width+.06,screen ? .35:.28,.42,.5,.135,screen?0xdad3c8:0xcfd9e0);
      }
      for(let j=0;j<bays;j++) {
        const pos=(j+.5)/bays;
        const w=span*profile.glass,h=level*profile.height;
        if(kind==='training' && j%3===1) {
          band(y,span*.28,level,.189,pos,.074,0x4b5960);
          for(let l=0;l<9;l++) trim(y+(l-4)*level/9,span*.29,.101,.128,pos,.211,0x909c9f);
        }
        if(screen) {
          // A solid panel behind the slats also masks the room light.
          band(y,w*.5,h,.17,pos+.247*profile.glass/bays,.091,frame);
          for(let l=0;l<12;l++) trim(y+h*((l+.5)/12-.5),w*.51,.101,.218,
            pos+.247*profile.glass/bays,.205,0xa5b1b7);
        }
        if(!labs) {
          trim(y-h*.5-.04,w+.114,.091,.37,pos,.168,pale);
          trim(y+h*.5+.047,w+.107,.11,.296,pos,.124,shadow);
        }
        trim(y+h*.225,w,.072,.129,pos,.056,frame);
        if(!screen) trim(y,.054,h,.115,pos,.052,frame);
        if(wing||south||gallery) {
          // Deep side lining. Unlike a painted frame, the reveal changes
          // width as the viewer walks along the wall.
          for(const sign of [-1,1]) trim(y,.078,h,.248,
            pos+sign*(w+.074)*.5/width,.091,0x879699);
        }
        if(labs || south || wing) {
          for(const side of [-1,1]) trim(y,.057,h,.16,pos+side*profile.glass*.264/bays,.048,frame);
        }
        if(gallery && !row && bottom<1) {
          for(const side of [-1,1]) trim(y,.066,h+.17,.19,pos+side*profile.glass*.5/bays,.075,frame);
          trim(y,w,.048,.125,pos,.08,frame);
          trim(y,.054,h,.12,pos,.071,frame);
        }
        if(gallery && (row || bottom>5) && j%2===0) {
          unit(y+.47,.83,.58,.5,pos+.43/bays,.32,0xd5d8ce);
        }
      }
    }
    for(let j=0;j<=bays;j++) {
      if(labs) {
        band(mid,j%4===0 ? .246:.09,delta,.37,j/bays,.164,frame);
      } else if(gallery) {
        if(j%2===0 || j===bays) band(mid,.32,delta,1.53,j/bays,.66,pale);
      } else if(south || screen || j%3===0 || j===bays) {
        const edge=j===0 || j===bays;
        const w=south?(edge ? .87:.49):screen ? .23:.32;
        band(mid,w,delta,south ? .91:.54,j/bays,.26,edge || wing?pale:profile.tint);
      }
    }
    if(south && width>=30) {
      // The white envelope wraps around the recessed classroom bays.
      for(const side of [0,1]) {
        const pos=side?1-.5/bays:.5/bays;
        band(mid,span*.96,delta,1.18,pos,.45,0xd4dcdc);
        band(mid,.28,delta,1.22,pos,.48,0xb9c6ca);
      }
    }
  }

  // The south end of each engineering block has a broad pale return,
  // a dark stair slit and several small square lights on the side wall.
  function engineeringEnd(band,trim,width,bottom,top,level,side) {
    const panel=0xc9d2d6,glass=0x293b4b;
    const mid=(bottom+top)*.5,delta=top-bottom;
    const w=width*(side ? .87:.36);
    const centre=side ? .44:1-w/(2*width);
    band(mid,w,delta,.67,centre,.51,panel);
    const slit=side ? .67:.875;
    band(mid,1.57,delta-3.3,.13,slit,.87,glass);
    for(let j=0;j<7;j++) {
      const h=bottom+level*(j+.54);
      if(side) band(h,1.24,1.31,.119,.35,.85,glass);
      else if(j<6) band(h,3.93,2.08,.125,.721,.87,glass);
      trim(h-level*.47,1.61,.18,.18,slit,.95,0x9caeb2);
    }
    for(let j=1;j<6;j++) trim(mid,.038,delta,.04,centre+(j/6-.5)*w/width,.86,0xa6b2b6);
  }

  // Model each opening in the red frame as a recessed loggia. The upper
  // wall quads are already split into actual room widths, not whole slabs.
  function residenceFace({band,trim,hang,unit,core,grad,terrace,rows,width,top,bottom,level,seed,south,side,graphite,street}) {
    const pale=0xe5e2d7,rail=0x35545b,trimGreen=0x397866,brick=0xc66643;
    const delta=top-bottom,mid=bottom+delta*.5;
    if(core) {
      // Glazed stair tower with a contrasting cap that rises above the eave.
      for(const s of [.029,.971]) band(mid+.68,.19,delta+1.55,.89,s,.37,pale);
      for(let row=0;row<rows;row++) {
        band(bottom+row*level+.09,width,.173,.23,.5,.1,rail);
        trim(bottom+(row+.47)*level,width,.084,.186,.5,.093,rail);
      }
      band(mid,.066,delta,.182,.5,.088,rail);
      band(top+.86,width,1.82,2.94,.5,-.76,0x41616d);
      for(let j=0;j<4;j++) band(top+.88,.089,1.86,.112,j/3,.738,rail);
      band(top+1.84,width+.15,.15,3.28,.5,-.72,rail);
      band(bottom-.039,width+.07,.22,2.21,.5,1.03,pale);
      trim(bottom-.18,width-.22,.049,.123,.5,2.04,0xf7cf97);
      return;
    }
    // Return walls are predominantly pale panels with a vertical reveal.
    const frame=grad ? 0xe4dfd1 : brick;
    const fascia=grad || street ? pale : trimGreen;
    band(top+.34,width+.014,.73,.47,.5,.123,pale);
    band(top+.71,width+.021,.12,.61,.5,.173,0xc0c9c4);
    if(!side) {
      band(top-.31,width+.012,.46,.55,.5,.19,fascia);
      const glazed=terrace && !grad;
      band(top-.54,width+.034,glazed?.064:.115,terrace?2.16:.97,.5,terrace ? .83:.33,glazed?0x347468:fascia);
      const lip=terrace?1.91:.815;
      trim(top-.58,width,.092,.081,.5,lip,rail);
      const ribs=glazed?Math.max(3,Math.round(width/1.04)):3;
      for(let k=0;k<ribs;k++) trim(top-.619,.043,.067,lip,(k+.5)/ribs,lip*.5,rail);
      if(glazed) {
        trim(top-.62,width,.061,.054,.5,lip*.5,rail);
        trim(top-.62,width,.062,.052,.5,.126,rail);
      }
    }
    if(!grad && !side && Math.abs(seed)%4===1) {
      // Tie a narrow rain leader to a solid pier, terminating at the
      // first-floor ledge rather than crossing a shop or passage below.
      const out=terrace?1.57:.313;
      trim(mid-.265,.092,delta-.53,.092,.043,out,0xbcbcb4);
      for(let j=0;j<rows;j++) trim(bottom+j*level+.34,.137,.057,.154,.043,out-.017,rail);
    }
    if(terrace) {
      // Open balconies above and below the central terracotta frame.
      const z=1.32;
      for(let row=0;row<rows;row++) {
        const y=bottom+row*level;
        const framed=graphite && row>0 && row<rows-1;
        const red=!grad && !street && row>0 && row<rows-1;
        const lintel=framed ? 0x616267 : red ? brick:pale;
        band(y-.046,width+.01,.18,1.56,.5,.707,0xb6b6ad);
        band(y+.084,width+.013,framed ? .73 : red ? .61:.286,.31,.5,z+.035,lintel);
        band(y+.56,width-.04,.075,.078,.5,z-.036,rail);
        trim(y+.78,width-.04,.033,.044,.5,z-.036,rail);
        trim(y-.154,width,.037,.068,.5,z+.108,0x655f56);
        band(y+1.013,width-.04,.058,.083,.5,z-.036,grad?0x839e9c:rail);
        if(red || framed) {
          band(y+level-.21,width+.013,.43,.29,.5,z+.06,lintel);
          // Recessed drip groove below the slab, and a metal cap at
          // the exposed sill. Neither crosses the flanking piers.
          trim(y+level-.432,width-.42,.019,.042,.5,z+.115,0x72483b);
          trim(y+(framed?.458:.403),width-.42,.032,.322,.5,z+.038,framed?0x8e9294:0xb26b53);
        }
        if(street) {
          band(y+level*.5,width*.27,level,1.41,.14,.7,0xbb6a4c);
          unit(y+.63,.7,.47,.52,.16,1.41,0xe2e2dc);
        }
        // Opaque returns preserve the visual depth at oblique angles.
        const pier=framed ? .49:red ? .388:.132;
        for(const s of [0,1]) band(y+level*.5,pier,level,1.54,s,.724,lintel);
        const posts=grad?9:Math.max(4,Math.round(width/.78));
        for(let j=1;j<posts;j++) trim(y+.64,.037,.736,.054,j/posts,z-.048,rail);
        if(!grad && !red) trim(y+.335,width-.04,.033,.043,.5,z-.036,rail);
        // A minority of occupied balconies have a rack and hanging textiles.
        const serial=Math.abs(seed*17+row*31);
        if(serial%5<=1) {
          trim(y+2.16,width*.78,.039,.043,.5,.891,rail);
          // Short braces carry the rail back to the soffit. Clothes sit
          // behind the railing even on the narrowest balcony.
          for(const end of [.116,.884]) trim(y+(2.15+level)*.5,.026,level-2.15,.029,end,.89,rail);
          const colors=[0x44596a,0xd3cabb,0x63717a,0x2f3947,0xb0b6bb,0x774344];
          for(let j=0;j<1+serial%3;j++) {
            const h=.73+((serial+j*13)%6)*.075;
            const at=.32+.166*j,shade=colors[(serial+j)%colors.length];
            const style=(serial*7+j)%4;
            trim(y+2.109,.016,.115,.023,at,.891,0x5a5d59);
            hang(at,y+2.063,.891,h,style,serial+3*j,shade);
          }
        }
      }
      band(top-level,width+.025,.446,.348,.5,1.382,graphite?0x616267:street?pale:frame);
    } else {
      if(!side && south) {
        // Smaller halls on Huicui Road have paired, flush windows.
        band(mid,.275,delta,.46,.01,.169,frame);
      }
      for(let row=0;row<rows;row++) {
        const y=bottom+row*level;
        band(y+.01,width+.009,.182,.23,.5,.108,side?pale:frame);
        trim(y+level*.232,width*(side ? .29:.72),.11,.361,.5,.146,0xc3c3be);
        trim(y+level*.832,width*(side ? .29:.72),.092,.183,.5,.075,rail);
        const pane=width*(side?.21:.636);
        for(const sign of [-1,1]) trim(y+level*.525,.074,level*.59,.221,.5+sign*(pane+.062)*.5/width,.087,rail);
        if(!side) trim(y+level*.525,.064,level*.59,.144,.5,.063,rail);
        if(!side && (Math.abs(seed)+row)%3===0) {
          unit(y+.48,.76,.552,.443,.79,.284,0xd8d7cb);
        }
      }
    }
  }

  // The two adjacent stair bays at the east end of each wing define
  // the bridge axis. Missing/changed geometry must not leave a floating span.
  function crossings(T,landings,box,detail,fronts) {
    const links=[];
    for(let id=10;id<=16;id+=2) {
      function end(n) {
        const bays=landings.get(n);
        if(!bays || bays.length<2) return;
        bays.sort((a,b)=>(b.x-a.x)*.805-(b.z-a.z)*.593);
        const [a,b]=bays;
        if(Math.hypot(a.x-b.x,a.z-b.z)>4.8) return;
        return {x:(a.x+b.x)/2,z:(a.z+b.z)/2,y:a.y};
      }
      const a=end(id),b=end(id+1);
      if(!a || !b || Math.abs(a.y-b.y)>.05) continue;
      const dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz);
      if(len<20 || len>36) continue;
      const yaw=Math.atan2(-dz,dx),ux=dx/len,uz=dz/len;
      const deck=a.y,w=3.38;
      function beam(t,y,out,l,h,d,color,add=box) {
        add(a.x+t*dx-uz*out,deck+y,a.z+t*dz+ux*out,l,h,d,yaw,color);
      }
      beam(.5,-.23,0,len+.52,.51,w,0xb6b7b1);
      beam(.5,2.92,0,len+.55,.23,w+.22,0xcbd4d1);
      for(const side of [-1,1]) {
        beam(.5,.26,side*1.58,len+.46,.69,.18,0xb05536);
        beam(.5,1.06,side*1.58,len+.46,.076,.11,0x405457);
        beam(.5,2.73,side*1.58,len+.46,.19,.19,0x3a7066);
        for(let j=0;j<=12;j++) beam(j/12,1.42,side*1.58,.148,2.88,.14,0x50686a);
        for(let j=0;j<48;j++) beam(j/48,.82,side*1.58,.046,.48,.043,0x43555a,detail);
      }
      fronts.push({x:a.x,z:a.z,ux,uz,nx:-uz,nz:ux,bounds:new T.Box3(
        new T.Vector3(-.35,deck-.65,-1.92),
        new T.Vector3(len+.35,deck+3.22,1.92))});
      links.push({id,a,b});
    }
    return links;
  }

  // One texture and one draw for entrance signs and blue number plates.
  // Pick adjacent south-facing stair bays, away from bridges.
  function entrances(T,scene,doors,plates,box,detail,panes) {
    const vertices=[],uvs=[],indices=[],names=[];
    const slots=doors.size+plates.size;
    for(const [label,bays] of doors) {
      let pair;
      for(let i=0;i<bays.length && !pair;i++) {
        const a=bays[i],b=bays.slice(i+1).find(o=>Math.hypot(o.x-a.x,o.z-a.z)<4.4 &&
          a.nx*o.nx+a.nz*o.nz>.99);
        if(b) pair=[a,b];
      }
      if(!pair) continue;
      const [a,b]=pair,x=(a.x+b.x)/2,z=(a.z+b.z)/2,{nx,nz}=a;
      const yaw=Math.atan2(nx,nz);
      function piece(offset,y,out,width,h,d,color,add=box) {
        add(x+nz*offset+nx*out,y,z-nx*offset+nz*out,width,h,d,yaw,color);
      }
      // Use the same glass shader as the adjacent street windows. Save
      // world-space transforms until the common frontage batch is built.
      const pane=(x,y,z,w,h,d,yaw,tint)=>{
        const m=new T.Matrix4().makeRotationY(yaw).scale(new T.Vector3(w,h,d)).setPosition(x,y,z);
        panes.push([m,tint,3.72]);
      };
      piece(0,1.57,.35,5.78,3.11,.59,0x22343e);
      // Keep the inset doors and the cantilever at the existing entrance;
      // the fascia needs real support when seen from below and from the side.
      piece(0,2.789,.694,4.138,.234,.084,0x243e49,pane);
      piece(0,2.922,.756,4.21,.055,.107,0x58656a,detail);
      piece(0,3.071,1.2,6.14,.164,1.93,0xa8acaa);
      piece(0,2.961,1.23,5.78,.053,1.84,0x506466,detail);
      piece(0,2.919,1.465,2.52,.027,.163,0xeee5cc,detail);
      for(let j=-2;j<=2;j++) piece(j*1.32,2.938,1.38,.064,.082,1.57,0x819095,detail);
      piece(0,.114,.822,4.36,.19,.3,0x767973,detail);
      piece(0,.236,.757,4.15,.072,.075,0x627277,detail);
      piece(0,1.07,.763,4.16,.068,.052,0x7b9096,detail);
      for(const side of [-1,1]) {
        piece(side*2.31,1.57,.708,.428,2.58,.121,0x506971,detail);
        piece(side*.64,1.44,.729,1.243,2.347,.043,0x2c4451,pane);
        piece(side*1.618,1.44,.701,.616,2.347,.053,0x294350,pane);
        piece(side*1.287,1.436,.725,.057,2.38,.093,0x64777a,detail);
        piece(side*.643,.335,.765,1.24,.119,.041,0x697574,detail);
        for(const y of [1.1,1.7]) piece(side*.1,y,.824,.044,.045,.137,0x9e9e8d,detail);
      }
      for(const s of [-1,1]) {
        piece(s*2.68,1.62,.49,.51,3.25,1.15,0xd6d4ca);
        piece(s*.1,1.4,.89,.048,.64,.048,0xd8d4c2,detail);
        piece(s*1.94,1.5,.76,.075,2.8,.07,0x8f9b9d);
      }
      piece(0,1.49,.756,.061,2.88,.044,0x84959b);
      piece(0,2.65,.764,4.4,.091,.11,0x76868d);
      piece(0,3.35,2.147,6.28,1.025,.206,0x324e52);
      if(typeof document==='undefined') continue;
      const k=names.length,i=vertices.length/3;
      names.push(label);
      for(const [dx,dy] of [[-3,-.47],[3,-.47],[3,.47],[-3,.47]]) {
        vertices.push(x+nz*dx+nx*2.26,3.35+dy,z-nx*dx+nz*2.26);
        uvs.push(dx<0?0:1,1-(k+(dy<0?1:0))/slots);
      }
      indices.push(i,i+1,i+2,i,i+2,i+3);
    }
    if(typeof document==='undefined' || !slots) return;
    const sheet=document.createElement('canvas');
    // Increase close-up sign clarity while staying within a 4k atlas.
    const density=slots*120<=4096?2:1;
    sheet.width=384*density;sheet.height=slots*60*density;
    const ctx=sheet.getContext('2d');
    ctx.scale(density,density);
    ctx.fillStyle='#244749';
    ctx.fillRect(0,0,sheet.width,sheet.height);
    ctx.font='600 38px "Microsoft YaHei",sans-serif';
    ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.fillStyle='#fff9e6';
    names.forEach((s,j)=>ctx.fillText(s,192,j*60+31,350));
    for(const {number,x,y,z,nx,nz} of plates.values()) {
      const k=names.length,i=vertices.length/3;
      names.push(number);
      ctx.fillStyle='#1b5774';
      ctx.fillRect(132,k*60,120,60);
      ctx.font='bold 43px Arial,sans-serif';
      ctx.fillStyle='#f4f8ef';
      ctx.fillText(number,192,k*60+32);
      for(const [dx,dy] of [[-1.3,-.71],[1.3,-.71],[1.3,.71],[-1.3,.71]]) {
        vertices.push(x+nz*dx,y+dy,z-nx*dx);
        uvs.push((dx<0?139:245)/384,1-(k+(dy<0 ? .96:.04))/slots);
      }
      indices.push(i,i+1,i+2,i,i+2,i+3);
    }
    const map=new T.CanvasTexture(sheet);
    map.colorSpace=T.SRGBColorSpace;
    map.anisotropy=4;
    const geom=new T.BufferGeometry();
    geom.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    geom.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));
    geom.setIndex(indices);
    geom.computeVertexNormals();
    const signs=new T.Mesh(geom,new T.MeshLambertMaterial({map,emissiveMap:map,emissive:0x555555}));
    signs.name='公寓入口楼号';
    scene.add(signs);
  }

  function drape(T,{pos,rgb,faces},x,y,z,nx,nz,h,style,phase,tint) {
    const color=new T.Color(tint);
    const lean=.052*Math.cos(phase),twist=.23*Math.sin(1.3*phase);
    // Profile rows give drop, centre and half-width in metres.
    function strip(columns,rows) {
      for(let j=0;j<rows.length;j++) {
        const [drop,centre,r]=rows[j];
        for(let i=0;i<=columns;i++) {
          const u=i/columns*2-1,t=drop/h;
          const s=centre+r*u,fold=Math.sin(phase+32*s+1.1*t);
          const k=pos.length/3,dx=s+lean*t;
          const dz=twist*s+(.012+.018*t)*fold+.038*t*t;
          pos.push(x+nz*dx+nx*dz,y-drop+.018*t*fold,z-nx*dx+nz*dz);
          const lit=(.87+.1*fold)*(.75+.27*t);
          rgb.push(color.r*lit,color.g*lit,color.b*lit);
          if(i && j) faces.push(k-columns-2,k-1,k,k-columns-2,k,k-columns-1);
        }
      }
    }
    if(style===0) {
      strip(6,[[0,0,.178],[.183,0,.19]]);
      for(const side of [-1,1]) strip(3,[[.167,.093*side,.094],[.55,.114*side,.082],[.94,.129*side,.074]]);
    } else if(style===1) {
      strip(8,[[0,0,.204],[.39,0,.217],[h,0,.231]]);
    } else {
      strip(8,[[0,0,.073],[.087,0,.211],[h*.64,0,.191],[h,0,.207]]);
      for(const side of [-1,1]) strip(3,[[.079,.177*side,.034],[.2,.215*side,.064],
        [style===2?.36:h*.83,.241*side,.049]]);
    }
  }

  function textileMesh(T,{pos,rgb,faces},material) {
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
    g.setIndex(faces);
    g.computeVertexNormals();
    g.computeBoundingSphere();
    const mesh=new T.Mesh(g,material);
    mesh.castShadow=mesh.receiveShadow=true;
    return mesh;
  }

  // Soft pools from the lowest rows of glazing. Store cool and warm light
  // separately, in the same two-metre cells as the roof field. Only the
  // component spilling out in front of each wall reaches the pavement.
  function windowSpill(T) {
    const n=1024,pixels=new Uint8Array(n*n*2);
    const map=new T.DataTexture(pixels,n,n,T.RGFormat);
    map.magFilter=map.minFilter=T.LinearFilter;
    map.needsUpdate=true;
    // Match the material's bay and floor seed, including negative bay ids.
    const fract=x=>x-Math.floor(x);
    function occupancy(id,row) {
      const x=fract(id*.1031),y=fract(row*.103),z=fract(id*.0973);
      const d=x*(y+33.33)+y*(z+33.33)+z*(x+33.33);
      return fract((x+y+2*d)*(z+d));
    }
    function row(x,z,nx,nz,width,height,id,level,dining,residence) {
      const light=occupancy(id,level);
      if(!dining && light<.38) return;
      const power=(dining?1.28:residence?.87:.62)*(.65+.35*light)*Math.min(1,width/3.2)*Math.min(1,3.6/height);
      const reach=height*.8+10;
      const left=Math.max(0,Math.floor((x-reach+n)/2)),right=Math.min(n-1,(x+reach+n)/2);
      const top=Math.max(0,Math.floor((z-reach+n)/2)),bottom=Math.min(n-1,(z+reach+n)/2);
      for(let j=top;j<=bottom;j++) for(let i=left;i<=right;i++) {
        const a=i*2+1-n-x,b=j*2+1-n-z;
        const out=a*nx+b*nz;
        if(out<0) continue;
        const across=Math.max(0,Math.abs(a*nz-b*nx)-width*.33);
        const fan=1.6+.42*height+.21*out;
        const d=out-.59*height;
        const weight=1/(1+across*across/(fan*fan)+d*d/(9+height*height*.48));
        const energy=Math.round(136*power*Math.max(0,weight-.13));
        const k=2*(j*n+i)+(residence?0:1);
        pixels[k]=Math.min(255,pixels[k]+energy);
      }
    }
    return {map,row};
  }

  // The metal face and wire guard sit in front of a recessed fan. Filter
  // the rings into a single grey disc as their spacing becomes subpixel.
  function compressorFinish(T,sky) {
    const mat=new T.MeshLambertMaterial();
    mat.onBeforeCompile=shader=>{
      const fields='varying vec3 unitLocal,unitFace,unitEye;\n';
      shader.vertexShader=fields+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        unitLocal=position;
        unitFace=normal;
        vec3 eye=cameraPosition-(instanceMatrix*vec4(position,1.)).xyz;
        unitEye=eye*mat3(normalize(instanceMatrix[0].xyz),normalize(instanceMatrix[1].xyz),normalize(instanceMatrix[2].xyz));
      `);
      shader.fragmentShader=fields+shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        vec2 p=unitLocal.xy;
        float px=max(.001,length(fwidth(p)));
        vec2 fan=vec2((p.x+.126)*1.43,p.y);
        float r=length(fan),width=max(fwidth(r),.002);
        float fade=1.-smoothstep(.018,.089,px);
        float lid=1.-smoothstep(.004,.013+px,abs(p.y-.437));
        diffuseColor.rgb*=(.824+.29*p.y)*(1.-.47*lid*fade);
        if(unitFace.z>.5) {
          vec2 rotor=fan-.055*unitEye.xy/max(.32*length(unitEye),unitEye.z);
          float blades=smoothstep(.11,.21,cos(3.*atan(rotor.y,rotor.x)-6.*length(rotor)));
          float hub=1.-smoothstep(.066,.09+px,r);
          float mesh=1.-smoothstep(.14,.22+width*24.,abs(fract(24.*r)-.5));
          float bars=1.-smoothstep(.003,.011+px,min(abs(fan.x),abs(fan.y)));
          float grille=mix(.29,max(hub,max(mesh,bars)),1.-smoothstep(.008,.041,width));
          float rim=1.-smoothstep(.009,.022+width,abs(r-.414));
          float vent=1.-smoothstep(.39-width,.408+width,r);
          float hatch=1.-smoothstep(.003,.008+px,abs(p.x-.214));
          diffuseColor.rgb*=1.-fade*(.42*hatch+.43*rim);
          vec3 cavity=vec3(.043,.051,.052)*(.54+.66*blades*fade);
          diffuseColor.rgb=mix(diffuseColor.rgb,mix(cavity,diffuseColor.rgb*.72,grille),vent);
        } else if(abs(unitFace.x)>.5) {
          float slat=smoothstep(.27,.38,abs(fract(p.y*14.)-.5));
          if(abs(p.y)<.366 && abs(unitLocal.z)<.36) diffuseColor.rgb*=.67+fade*(slat-.39)*.68;
        }
      `);
      window.PixelLandscape.streetLight(shader,sky);
    };
    return mat;
  }

  function prepare(T,scene,root,geo,sky) {
    const spill=sky?.obstruction?windowSpill(T):null;
    if(spill) sky.windowSpill={value:spill.map};
    const landings=new Map(),doors=new Map(),plates=new Map();
    const chunks=new Map(), close=new Map(), fronts=[], piers=[];
    // Folded cloth shares one indexed surface per residential block. Keep
    // it separate from the painted trim so a red shirt never gets mortar.
    const laundry=new Map(),units=new Map();
    // Keep small trim separate from the skyline. Dorm floors are split into
    // one quad per bay, while the ground floor runs the length of each wing.
    function detail(x,y,z,w,h,d,yaw,color,key=Math.floor(x/68)+','+Math.floor(z/68)) {
      if (!close.has(key)) close.set(key,[]);
      close.get(key).push([x,y,z,w,h,d,yaw,color]);
    }
    function box(x,y,z,w,h,d,yaw,color) {
      const key=Math.floor(x/165)+','+Math.floor(z/165);
      if (!chunks.has(key)) chunks.set(key,[]);
      chunks.get(key).push([x,y,z,w,h,d,yaw,color]);
    }
    root.traverse(node=>{
      if (!node.isMesh) return;
      const name=node.material.name;
      const g=node.geometry;
      const p=g.attributes.position;
      if (roofs.test(name) && !name.includes('central-canopy')) {
        // The E-block podium has a real upper block, with its own rooftop plant.
        if(node.parent?.userData.crown || node.parent?.name==='特种实验楼') return;
        // Place low ventilation housings well inside large roof triangles.
        const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3();
        let count=0;
        for(let i=0;i<(g.index?.count ?? p.count)-2 && count<4;i+=3) {
          [a,b,c].forEach((v,k)=>v.fromBufferAttribute(p,g.index?g.index.getX(i+k):i+k));
          if (a.y<11 || Math.abs(a.y-b.y)+Math.abs(a.y-c.y)>.02) continue;
          const t=new T.Triangle(a,b,c);
          if(t.getArea()<155) continue;
          const mid=t.getMidpoint(new T.Vector3());
          if ([[a,b],[b,c],[c,a]].some(([v,u])=>new T.Line3(v,u)
            .closestPointToPoint(mid,true,new T.Vector3()).distanceTo(mid)<3.4)) continue;
          const {x,y,z}=mid, angle=Math.atan2(a.z-b.z,b.x-a.x);
          box(x,y+.63,z,4.2,1.26,2.2,angle,0x969b9c);
          box(x,y+1.3,z,4.45,.14,2.45,angle,0xc7cdca);
          for (const j of [-1,1]) box(x+Math.cos(angle)*j,y+1.4,z-Math.sin(angle)*j,1.32,.09,1.38,angle,0x5a6367);
          count++;
        }
      }
      if (/实景入口/.test(name) && p.count===4) {
        const dx=p.getX(1)-p.getX(0), dz=p.getZ(1)-p.getZ(0);
        const x=(p.getX(0)+p.getX(1))*.5, z=(p.getZ(0)+p.getZ(1))*.5;
        const w=Math.hypot(dx,dz), h=Math.min(p.getY(2)-.22,4.2);
        const yaw=Math.atan2(-dz,dx);
        const nx=g.attributes.normal.getX(0),nz=g.attributes.normal.getZ(0);
        box(x+nx*1.08,h,z+nz*1.08,w+.58,.29,2.65,yaw,0xd5d6d3);
        box(x+nx*2.38,h-.105,z+nz*2.38,w+.56,.088,.105,yaw,0x252f37);
        for (const sign of [-1,1]) {
          box(x+dx*sign*.497,h*.51,z+dz*sign*.497,.26,h,.29,yaw,0xa0a3a0);
        }
      }
      if (!walls.test(name) || !g.attributes.uv || p.count%4) return;
      const uv=g.attributes.uv;
      const attr=new T.BufferAttribute(new Float32Array(p.count*3),3);
      const booth=/gatehouse/.test(name);
      const ribbon=/wenli|yifu$/.test(name) || booth;
      const hall=/lecture/.test(name) && node.parent?.name==='讲堂群';
      const curtain=/mainlibrary|admin/.test(name);
      const dorm=/公寓|dorm|grad/.test(name);
      const hallNo=Number(node.parent?.name.match(/^(\d+)号学生公寓/)?.[1]);
      const smallHall=hallNo>=4 && hallNo<=9;
      const grad=/grad/.test(name) || node.parent?.name.startsWith('研究生公寓');
      const grad3=node.parent?.name==='研究生公寓3号楼';
      const kind=name.split(' · ')[1];
      const profile=kind==='training' && !node.parent?.userData.academic ? null : schools[kind];
      for (let i=0;i<(node.userData.baseVertices ?? p.count);i+=4) {
        const x=p.getX(i),z=p.getZ(i),bottom=p.getY(i),top=p.getY(i+2);
        const dx=p.getX(i+1)-x,dz=p.getZ(i+1)-z;
        const width=Math.hypot(dx,dz);
        const floors=Math.max(1,Math.round(Math.abs(uv.getY(i)-uv.getY(i+2))));
        const bays=Math.max(1,Math.round(width/(profile?.pitch ?? (curtain?6.35:dorm?3.64:3.85))));
        const key=width<1.65 ? 300 : (Math.round(x*3)+Math.round(z*7)*37)%197;
        for (let k=0;k<4;k++) attr.setXYZ(i+k,k===1||k===2?bays:0,k<2?0:floors,key);
        if (width<3 || top-bottom<2.65) continue;
        const yaw=Math.atan2(-dz,dx);
        const nx=g.attributes.normal.getX(i),nz=g.attributes.normal.getZ(i);
        const band=(y,w,h,d,along,out,color)=>box(x+dx*along+nx*out,y,z+dz*along+nz*out,w,h,d,yaw,color);
        const trim=(y,w,h,d,along,out,tint)=>detail(x+dx*along+nx*out,y,z+dz*along+nz*out,w,h,d,yaw,tint);
        const unit=(y,w,h,d,along,out,tint)=>{
          const px=x+dx*along+nx*out,pz=z+dz*along+nz*out;
          const tile=Math.floor(px/68)+','+Math.floor(pz/68);
          if(!units.has(tile)) units.set(tile,[]);
          units.get(tile).push([px,y,pz,w,h,d,Math.atan2(nx,nz),tint]);
          // Both feet return to the wall, including on the balcony pier.
          for(const side of [-1,1]) detail(px+side*.33*w*dx/width-.047*nx,y-.5*h-.019,pz+side*.33*w*dz/width-.047*nz,
            .051,.043,d+.113,yaw,0x778086,tile);
        };
        const level=(top-bottom)/floors;
        const span=width/bays;
        // The library has its own calibrated pools at the curved lobby.
        if(spill && !curtain && !booth && bottom<7.) {
          for(let r=0;r<Math.min(floors,2);r++) {
            const h=bottom+level*(r+.525);
            if(h>8.5) break;
            for(let j=0;j<bays;j++) {
              const t=(j+.5)/bays;
              spill.row(x+dx*t,z+dz*t,nx,nz,span,h,j+key,r,/dining_/.test(name),dorm);
            }
          }
        }
        const lintel=0xbbb8ae, steel=0x36414a, edge=0xd2cdc1;
        const east=nx*.805-nz*.593;
        const side=Math.abs(east)>.8;
        const south=nx*.593+nz*.805>.72;
        const street=hallNo>=1 && hallNo<=3 && east>.8;
        const core=!street && /公寓实景 · core/.test(name);
        const u=grad3 ? (x+dx/2-235.5)*.805-(z+dz/2-435)*.593 : 0;
        const end=grad3 && !south && !side && u<304;
        const westEnd=hallNo>=10 && hallNo<=19 && east<-.8;
        if(node.parent?.userData.arcade || (street && floors===1)) {
          band(top+.08,width+.12,.6,.76,.5,.29,0x387063);
          band(top+.44,width+.09,.15,.81,.5,.3,0xd9ddd4);
          if(east>.8) {
            // The arcade starts on the 25 cm wall plinth. The projecting
            // part of each pier has to reach the paving in front of it.
            const w=.29,d=1.07,out=.46,ux=dx/width,uz=dz/width;
            const bounds=new T.Box3(new T.Vector3(-w/2,0,-d/2),new T.Vector3(w/2,top,d/2));
            for(let j=0;j<=bays;j++) {
              const along=j/bays,px=x+dx*along+nx*out,pz=z+dz*along+nz*out;
              // Neighbouring wings describe the same end post within 15 mm.
              if(piers.some(p=>(p.x-px)**2+(p.z-pz)**2<.04**2)) continue;
              piers.push({x:px,z:pz});
              const ground=geo?.height(px,pz,0)??0;
              band((bottom+top)/2,w,top-bottom,d,along,out,0xd7d9cf);
              if(bottom>ground) {
                band((bottom+ground)/2-.01,w+.014,bottom-ground+.02,d+.014,along,out,0x716e67);
              }
              geo?.indexPier(px,pz,nx,nz,ground,top,w,d);
              fronts.push({x:px,z:pz,ux,uz,nx,nz,bounds});
            }
          }
          continue;
        }
        if((westEnd || end) && floors===1 && width>10) {
          const roof=end ? 29.16 : hallNo>=18 ? 25.1 : 22;
          // Broad brick end walls on the western halls. Leave the vertical
          // slit visible between two panels and put the number on the pier.
          const color=end || hallNo>=18 ? 0xe5e5de : 0xb65f41;
          band((roof+top)/2,width,roof-top,.42,.5,.25,color);
          band((roof+top)/2,width*.17,roof-top,.14,.5,.52,0xe6e4db);
          const n=end ? 8 : hallNo>=18 ? 7:6;
          for(let j=0;j<n;j++) band(top+(j+.54)*(roof-top)/n,1.06,1.8,.14,.5,.62,0x344f5c);
          const at=end ? .78:.19;
          const label=node.parent.name;
          if(!plates.has(label)) plates.set(label,{number:end?'3':String(hallNo),
            x:x+dx*at+nx*.49,y:roof*.78,z:z+dz*at+nz*.49,nx,nz});
          continue;
        }
        if((end || westEnd) && floors>=3) continue;
        const graphite=grad3 && (side || (u>310 && u<345) || (u>379 && u<425));
        const terrace=dorm && (street || south || grad3 && (!side || east<-.8)) &&
          !core && floors>=3 && (!smallHall || /salmon/.test(name));
        if (dorm && floors>=3) {
          fronts.push({x,z,nx,nz,ux:dx/width,uz:dz/width,
            bounds:new T.Box3(new T.Vector3(-.24,bottom-.24,-.22),
              new T.Vector3(width+.24,top+(core?2:.86),(terrace?1.54:core?1.12:.54)+.85))});
          if(core && south && (hallNo || grad)) {
            const label=node.parent.name;
            if(!doors.has(label)) doors.set(label,[]);
            doors.get(label).push({x:x+dx*.5,z:z+dz*.5,nx,nz});
          }
          if(core && hallNo>=10 && hallNo<=17 && (hallNo%2===0 ? south : nx*.593+nz*.805<-.72)) {
            if(!landings.has(hallNo)) landings.set(hallNo,[]);
            landings.get(hallNo).push({x:x+dx*.5,z:z+dz*.5,y:bottom+level*2});
          }
          // Bespoke corner bays replace this repeated balcony kit. Keep the
          // original camera bounds, wall geometry and entrance indices.
          const eastMid=(x+dx*.5-235.5)*.805-(z+dz*.5-435)*.593;
          if(south && !core && ((hallNo===18 && eastMid<-204.91) || (hallNo===9 && eastMid<-205.29))) continue;
          const hang=(at,y,out,h,style,phase,tint)=>{
            const u=x+dx*at+nx*out,v=z+dz*at+nz*out;
            const tile=Math.floor(u/135)+','+Math.floor(v/135);
            if(!laundry.has(tile)) laundry.set(tile,{pos:[],rgb:[],faces:[]});
            drape(T,laundry.get(tile),u,y,v,nx,nz,h,style,phase,tint);
          };
          residenceFace({band,trim,hang,unit,core,grad,terrace,rows:floors,width,top,bottom,level,seed:key,south,side,graphite,street});
          continue;
        }
        if(profile) {
          teachingFace(kind,profile,band,trim,width,bays,top,bottom,floors,unit);
          if(kind==='foundation' && node.parent.name==='基础实验楼群D区' && south && width>60 && floors>1) {
            // Paired white returns and inset green sun screens seen across
            // the library walk. Align with the existing upper gallery bays.
            for(let j=2;j<bays-1;j+=4) {
              const pos=j/bays,steel=0x406259,white=0xeeeae0;
              const lo=bottom-2.41,hi=top+.88;
              for(const sign of [-1,1]) {
                band((lo+hi)*.5,.21,hi-lo,.52,pos+sign*.72/width,1.55,white);
                band(hi-.1,.21,.2,1.72,pos+sign*.72/width,.73,white);
              }
              for(const y of [lo,hi]) band(y,1.66,.23,.52,pos,1.55,white);
              for(let row=0;row<=floors;row++) {
                const y=bottom+row*level-1.46;
                band(y,1.25,1.37,.12,pos,1.43,0x304346);
                for(let k=-2;k<=2;k++) trim(y+k*.278,1.26,.13,.25,pos,1.61,steel);
              }
            }
          }
          if(kind==='eng_abc' && ((south && width>38 && width<46) ||
            (east>.8 && width>20 && width<25))) {
            engineeringEnd(band,trim,width,bottom,top,level,side);
          }
          continue;
        }
        if(kind==='dining_huicui' && node.parent?.name==='荟萃苑餐厅' && east>.92 && width>25) {
          // The long street elevation has a pale upper screen in front of
          // dark glazing. Keep the southern stair and the existing door free.
          const h=top-bottom-3.78;
          band(top+.17,width,.39,.93,.5,.318,0xdadcd6);
          band(bottom+3.87,width,.38,.87,.5,.31,0x65747a);
          for(let j=0;j<=bays;j++) {
            const at=j/bays;
            band(top-h*.5,.24,h,.78,at,.36,0xe5e5dc);
            trim(top-h*.5,.064,h,.15,at-.108/width,.757,0x839496);
            if(j===bays) break;
            const middle=(j+.5)/bays;
            for(let r=1;r<floors;r++) {
              const sill=bottom+r*level;
              trim(sill+.59,span,.075,.442,middle,.221,0x55676c);
              trim(sill+level*.72,span,.082,.261,middle,.16,0x445d61);
              for(const sign of [-1,1]) trim(sill+.52*level,.054,level*.68,.148,
                middle+sign*.156/bays,.07,0x4b6064);
            }
            for(let r=0;r<4;r++) trim(top-.32-r*.22,span,.063,.185,middle,.565,0xa3ada8);
          }
          continue;
        }
        if (ribbon) {
          // The gatehouses have a dark continuous glazed frontage. Along
          // Wenli and Yifu the pale bands continue past the window jambs.
          const pale=booth?0x89989e:0xd9e0e1;
          band(top+.19,width+.18,.49,.65,.5,.106,pale);
          band(top-.13,width+.1,.11,.47,.5,.134,0x39444f);
          for(let row=0;row<floors;row++) {
            const y=bottom+level*row;
            band(y+level*.195,width+.045,.25,.42,.5,.143,pale);
            band(y+level*.843,width+.045,.19,.47,.5,.16,pale);
            band(y+level*.801,width,.075,.27,.5,.096,0x4b595e);
            for(let j=0;j<bays;j++){
              const middle=(j+.5)/bays;
              trim(y+.503*level,.064,.575*level,.129,middle,.044,0x9faeaf);
              trim(y+.63*level,span*.96,.059,.105,middle,.039,0x465155);
            }
          }
          // Wider end walls frame the two strips separated by the stair
          // tower on the street elevation of the humanities building.
          for(const side of [0,1]) band((top+bottom)/2,.55,top-bottom,.58,side,.18,pale);
          if(!booth && south && /wenli/.test(name) && width>35) {
            for(let j=0;j<bays;j+=2) {
              band(bottom+level*.5,.48,level,.83,(j+.5)/bays,.41,pale);
            }
            band(bottom+level,width+.27,.43,1.55,.5,.64,0xbcc7cc);
            const side=width>60 ? 1:0;
            band((bottom+top)/2,3.28,top-bottom,1.1,side,.5,0x394d5a);
            band((bottom+top)/2,.32,top-bottom,1.17,side,.61,0xb7c7ce);
            band(top+1.11,3.49,2.38,2.4,side,-.57,0xb2c1ca);
          }
          continue;
        }
        if ((curtain || kind==='lecture') && width>6) {
          // Silver cover caps and spandrels follow the existing wall chords.
          for(let j=1;j<bays;j++) trim((bottom+top)*.5,.086,top-bottom,.175,j/bays,.081,0x9eaeb2);
          for(let row=0;row<floors;row++) {
            const y=bottom+(row+.75)*level;
            trim(y,width,.048,.195,.5,.084,0x53616a);
            trim(y+.21*level,width,.098,.348,.5,.14,0xc4ced0);
          }
        }
        if (hall && width>6) {
          // Each chord of the lecture crescent carries its own fins and
          // horizontal screens, including the returns around the courtyards.
          const rhythm=Math.max(1,Math.round(width/8.5));
          for(let j=0;j<=rhythm;j++) {
            band((top+bottom)/2,.43,top-bottom,.81,j/rhythm,.24,0xc9d2d2);
          }
          for(let j=1;j<floors;j++) {
            band(bottom+level*j,width+.1,.34,.88,.5,.31,0xc9d1d0);
          }
          band(top+.12,width+.12,.48,1.26,.5,.42,0xdbdeda);
        }
        if (!curtain && span>1.75 && level>2.25) {
          // Individual sills, jambs, drip edges and expansion joints. Use
          // the same window bounds as the fragment shader.
          const masonry=/salmon|ochre|grad|dorm/.test(name);
          const dining=/dining_/.test(name);
          const opening=span*(dining?.966:masonry ? .636:.728);
          const sill=level*(dining?.156:masonry ? .234:.222);
          const head=level*(dining?.894:masonry ? .816:.828);
          for(let row=0;row<floors;row++) {
            const floor=bottom+row*level;
            for(let j=0;j<bays;j++) {
              const centre=(j+.5)/bays;
              trim(floor+sill-.04,opening+.23,.11,.38,centre,.151,lintel);
              trim(floor+head+.052,opening+.15,.112,.21,centre,.082,masonry?0x8e7769:edge);
              for (const sign of [-1,1]) {
                trim(floor+(head+sill)*.5,.074,head-sill,.145,
                  centre+sign*(opening-.052)*.5/width,.059,steel);
              }
            }
          }
        }
        // Continuous shadow gaps, a coping and projecting fins. The GLB
        // already supplies most slab edges and the main library's uprights.
        band(top+.27,width+.16,.22,.63,.5,.075,0xdadcd7);
        band(top-.15,width,.1,.24,.5,.075,0x50575b);
        if (curtain || dorm) {
          for(let row=1;row<floors;row++) {
            band(bottom+(top-bottom)*row/floors,width,.122,curtain ? .39:.23,.5,.089,curtain?0xbcc5c9:0xb1a99e);
          }
        }
        if (width>7 && !curtain && !hall && (!dorm || /core/.test(name))) {
          for (let j=0;j<=bays;j+=dorm?2:3) {
            band((bottom+top)*.5,.29,top-bottom,.37,j/bays,.1,0xd5d4cb);
          }
        }
      }
      g.setAttribute('bayGrid',attr);
    });
    const entranceGlass=[];
    entrances(T,scene,doors,plates,box,detail,entranceGlass);
    const links=crossings(T,landings,box,detail,fronts);
    const shape=new T.BoxGeometry(),paint=new T.MeshLambertMaterial();
    // Subtle brick and mortar on the deep balcony returns. The effect
    // fades before the coursing becomes smaller than a screen pixel.
    paint.onBeforeCompile=shader=>{
      shader.vertexShader='varying vec3 trimPoint; varying float lipShade; varying float fired; varying vec2 soffit;\n'+
        shader.vertexShader.replace('#include <begin_vertex>',`
          #include <begin_vertex>
          trimPoint=(instanceMatrix*vec4(transformed,1.)).xyz;
          lipShade=position.y;
          trimPoint.x=dot(trimPoint.xz,normalize(abs(normal.x)>.5?instanceMatrix[2].xz:instanceMatrix[0].xz));
          trimPoint.z=normal.y;
          fired=step(instanceColor.g*2.7,instanceColor.r);
          // Depth and height relative to the actual balcony returns. The
          // front edge sees daylight while the upper rear corner sees little.
          float deep=step(1.28,length(instanceMatrix[2].xyz));
          float pier=step(2.08,length(instanceMatrix[1].xyz))*abs(normal.x);
          soffit=vec2(deep*pier,(.5-position.z)*(.7+.6*position.y));
        `);
      shader.fragmentShader='varying vec3 trimPoint; varying float lipShade; varying float fired; varying vec2 soffit;\n'+
        shader.fragmentShader.replace('#include <color_fragment>',`
          #include <color_fragment>
          // Filter the axes independently. At grazing angles the vertical
          // joints disappear much sooner than the horizontal courses.
          vec2 st=trimPoint.xy*vec2(3.75,12.);
          vec2 span=max(fwidth(st),vec2(.0001));
          float fade=1.-smoothstep(.14,.87,span.y);
          st.x+=.5*mod(floor(st.y),2.);
          vec2 tile=.5-abs(fract(st)-.5);
          vec2 grout=(1.-smoothstep(vec2(.0),vec2(.037,.089)+.52*span,tile))*
            min(vec2(1.),vec2(.064,.137)/span);
          float joint=max(grout.x,grout.y);
          vec2 cell=fract(floor(st)*vec2(.1741,.7183));
          float shade=fract((cell.x+.37)*(cell.y+.54)*8.371);
          float grain=fract(sin(dot(floor(trimPoint.xy*94.),vec2(14.78,68.51)))*14353.);
          float grit=(grain-.5)*.164*(1.-smoothstep(.001,.014,max(span.x/3.75,span.y/12.)));
          float scale=trimPoint.x*.89+trimPoint.y*.08;
          float wash=.55*sin(scale+sin(3.9*scale))+.45*sin(2.9*scale+.19*trimPoint.y);
          float oxide=.073*wash+.034*sin(trimPoint.x*12.+.27*sin(trimPoint.y*2.));
          vec2 cladding=trimPoint.xy*vec2(.82,1.66);
          vec2 fw=max(fwidth(cladding),vec2(.001));
          vec2 seam=(1.-smoothstep(vec2(0.),.005+.55*fw,.5-abs(fract(cladding)-.5)))*min(vec2(1.),.021/fw);
          float stone=(1.-fired)*smoothstep(.21,.56,diffuseColor.r)*(1.-abs(trimPoint.z));
          float jointDark=max(seam.x,seam.y);
          float panel=fract(dot(floor(cladding),vec2(.5867,.3531)));
          float base=mix(.55,1.,smoothstep(.075,.81,trimPoint.y));
          float grime=.055*(.5+.5*sin(trimPoint.x*19.+3.*sin(trimPoint.x*5.)))*fade;
          float wear=grit-.058+oxide;
          diffuseColor.rgb*=base*(1.+stone*(.072*(panel-.5)-.24*jointDark-grime+.46*wear)
            +fired*(wear+fade*(.22*(shade-.5)-.245*joint)));
          diffuseColor.rgb*=1.+.106*lipShade-.15*max(0.,-trimPoint.z);
          diffuseColor.rgb*=1.-.58*soffit.x*smoothstep(.06,.88,soffit.y);
        `);
      window.PixelLandscape.streetLight(shader,sky);
    };
    const matrix=new T.Matrix4(),color=new T.Color();
    const nearby=[];
    const enamel=compressorFinish(T,sky),supports=new Map();
    for (const groups of [chunks,close,units]) for (const [tile,items] of groups) {
      const mesh=new T.InstancedMesh(shape,groups===units?enamel:paint,items.length);
      mesh.name=groups===units?'窗外机组 · 金属网罩与风扇':groups===close?'近景窗套、栏杆与空调':'窗檐、压顶与屋面设备';
      mesh.castShadow=mesh.receiveShadow=true;
      items.forEach(([x,y,z,w,h,d,yaw,tint],i)=>{
        mesh.setMatrixAt(i,matrix.makeRotationY(yaw).scale(new T.Vector3(w,h,d)).setPosition(x,y,z));
        mesh.setColorAt(i,color.set(tint));
      });
      if(groups===units) supports.get(tile).add(mesh);
      else if (groups===close) {
        mesh.computeBoundingSphere();
        nearby.push(mesh);
        supports.set(tile,mesh);
      }
      if(groups!==units) scene.add(mesh);
    }
    const cloth=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
    for(const block of laundry.values()) {
      const mesh=textileMesh(T,block,cloth);
      mesh.name='公寓阳台 · 晾晒织物';
      nearby.push(mesh);
      scene.add(mesh);
    }
    const probe=new T.Ray(),hit=new T.Vector3();
    function shotLimit(origin,direction,range) {
      for(const {x,z,nx,nz,ux,uz,bounds} of fronts) {
        const dx=origin.x-x,dz=origin.z-z;
        if (dx*dx+dz*dz>(range+bounds.max.x+4)**2) continue;
        probe.origin.set(dx*ux+dz*uz,origin.y,dx*nx+dz*nz);
        probe.direction.set(direction.x*ux+direction.z*uz,direction.y,direction.x*nx+direction.z*nz);
        if (!bounds.containsPoint(probe.origin) && probe.intersectBox(bounds,hit)) {
          range=Math.min(range,Math.max(.3,hit.distanceTo(probe.origin)-.38));
        }
      }
      return range;
    }
    function updateTrim(camera,quality) {
      const reach=quality==='low' ? 57 : quality==='high' ? 159 : 111;
      for (const mesh of nearby) {
        const bounds=mesh.boundingSphere||mesh.geometry.boundingSphere;
        const limit=mesh.material===cloth?reach*.5:reach;
        mesh.visible=bounds.center.distanceToSquared(camera.position)<(bounds.radius+limit+(mesh.visible?10:0))**2;
      }
    }
    return {updateTrim,shotLimit,links,entranceGlass};
  }

  // The reference flight places the flag on the central axis in front
  // of the library. Keep the hoist fixed and preserve the free edge length.
  function plaza(T,scene,geo,world,wind,strength) {
    const gate=geo.toMap(235.5,435);
    // Offset into the paving west of the drive to keep the through route open.
    const unit=world.geo.unitsPerMeter;
    const anchor=geo.to3D({x:gate.x-18*unit,y:gate.y-437*unit});
    const base=new T.Group();
    base.position.copy(anchor);
    base.rotation.y=world.northAngle;
    scene.add(base);
    const steel=new T.MeshLambertMaterial({color:0xc3c8c8});
    const stone=new T.MeshLambertMaterial({color:0xa49e94});
    for (const [radius,top,h,y,material] of [[1.72,1.72,.19,.095,stone],[1.29,1.29,.19,.285,stone],
      [.85,.85,.19,.475,stone],[.144,.078,28.45,14.775,steel]]) {
      const mesh=new T.Mesh(new T.CylinderGeometry(top,radius,h,16),material);
      mesh.position.y=y;
      mesh.castShadow=mesh.receiveShadow=true;
      base.add(mesh);
    }
    const cloth=document.createElement('canvas');
    cloth.width=768;cloth.height=512;
    const ctx=cloth.getContext('2d');
    ctx.scale(25.6,25.6);
    ctx.fillStyle='#dc1822';
    ctx.fillRect(0,0,30,20);
    ctx.fillStyle='#ffdb44';
    for (const [x,y,r] of [[5,5,3],[10,2,1],[12,4,1],[12,7,1],[10,9,1]]) {
      const angle=r===3 ? -Math.PI/2 : Math.atan2(5-y,5-x);
      ctx.beginPath();
      for(let i=0;i<10;i++) {
        const a=angle+i*Math.PI/5,length=r*(i%2 ? .382 : 1);
        ctx.lineTo(x+length*Math.cos(a),y+length*Math.sin(a));
      }
      ctx.closePath();
      ctx.fill();
    }
    const texture=new T.CanvasTexture(cloth);
    texture.colorSpace=T.SRGBColorSpace;
    const fabric=new T.PlaneGeometry(6,4,36,14);
    const flag=new T.Mesh(fabric,new T.MeshLambertMaterial({map:texture,side:T.DoubleSide,color:0xf0eded}));
    flag.material.onBeforeCompile=shader=>{
      shader.vertexShader='varying float fold;\n'+shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\nfold=normal.x;');
      shader.fragmentShader='varying float fold;\n'+shader.fragmentShader.replace('#include <map_fragment>',
        '#include <map_fragment>\ndiffuseColor.rgb*=.86+.29*fold;');
    };
    flag.position.set(.08,26.75,0);
    flag.castShadow=true;
    flag.frustumCulled=false;
    base.add(flag);
    const p=fabric.attributes.position;
    function update(camera) {
      const distance=camera.position.distanceTo(anchor);
      base.visible=distance<850;
      if (!base.visible) return;
      const t=wind.value*2.5;
      for(let j=0;j<=14;j++) {
        let x=0,z=0;
        for(let i=0;i<=36;i++) {
          const u=i/36, v=j/14, phase=u*7.8-t+v*.52;
          if (i) {
            const a=.58*Math.sin(phase)+.26*Math.sin(2.4*phase+t*.37)+.24*Math.sin(t*.43+u);
            x+=Math.cos(a)/6;
            z+=Math.sin(a)/6;
          }
          p.setXYZ(j*37+i,x,2-4*v+u*(.14*Math.sin(phase+v)-.42+strength.value*.56),z);
        }
      }
      p.needsUpdate=true;
      fabric.computeVertexNormals();
      fabric.computeBoundingSphere();
    }
    return {anchor,update};
  }

  // Adapted from the original Tangdaowan flight renderer. Intersect a
  // shallow room in window-local space only for sufficiently large panes.
  const roomCode=`
    float panel(vec2 st,vec2 lo,vec2 hi,float feather){
     vec2 q=min(st-lo,hi-st);
     return smoothstep(-feather,feather,min(q.x,q.y));
    }
    // Common rooms have sight lines along the tables. Project the
    // foreground and far rows at different depths through the window.
    vec3 diningRoom(vec2 uv,vec2 ray,float seed,float g,float dayLight) {
      vec2 farWall=uv+ray*.73;
      float tile=fract(farWall.x*2.+g*.22);
      float divider=1.-smoothstep(.008,.034,abs(tile-.5));
      float high=smoothstep(.42,.87,farWall.y);
      vec3 room=mix(vec3(.124,.142,.123),vec3(.51,.532,.492),high);
      room*=1.-.39*divider;
      float beam=panel(farWall,vec2(-6.,.58),vec2(6.,.636),.013);
      room*=1.-.52*beam;
      vec2 nearLight=uv+.29*ray;
      float fixture=panel(vec2(fract(nearLight.x+.18*g),nearLight.y),
        vec2(.21,.813),vec2(.77,.851),.012);
      fixture+=panel(vec2(tile,farWall.y),vec2(.23,.709),vec2(.79,.735),.01);
      room+=fixture*vec3(1.96,1.94,1.87);
      for(int i=0;i<2;i++){
        vec2 table=uv+ray*(.43-.29*float(i));
        vec2 st=vec2(fract(table.x*(1.44+.23*seed)+.76*float(i)),table.y+.085*float(i));
        float top=panel(st,vec2(.07,.307),vec2(.93,.342),.008);
        float leg=panel(vec2(abs(st.x-.5),st.y),vec2(.272,-.1),vec2(.308,.31),.008);
        float seat=panel(vec2(abs(st.x-.5),st.y),vec2(.24,.152),vec2(.442,.286),.016);
        room=mix(room,vec3(.041,.058,.061),leg);
        room=mix(room,mix(vec3(.185,.119,.079),vec3(.063,.118,.133),g),seat);
        room=mix(room,vec3(.37,.321,.261),top);
      }
      return room*mix(vec3(.87,.836,.759),vec3(.71,.818,.841),g)*(.54+.29*seed)*(1.-.81*dayLight);
    }
    // Local room space. The ray intersects the four walls, ceiling and floor
    // behind the glazing. Furniture and curtains have independent depth planes.
    vec3 roomLight(vec2 uvRoom, vec2 ray, float seed,float g,float mood){
     vec2 hitStep=(step(vec2(.0),ray)-uvRoom)/(ray+vec2(.000001));
     float depth=min(min(hitStep.x,hitStep.y),1.21);
     vec2 pt=uvRoom+ray*depth;
     bool side=hitStep.x<=depth+.0001;
     bool floorHit=hitStep.y<=depth+.0001 && ray.y<0.;
     bool ceiling=hitStep.y<=depth+.0001 && ray.y>0.;
     float h=clamp(pt.y,.0,1.);
     float direct=1.-min(1.,abs(pt.x-.5)*1.57);
     float lum=(.42+.37*h+.095*direct)*(.96-.175*depth);
     if(side)lum*=.84+.21*depth;
     if(floorHit)lum=.22+.13*direct;
     if(ceiling)lum=.78+.15*direct;
     vec3 warm=mix(vec3(1.,.52,.255),vec3(.992,.748,.494),seed);
     warm=mix(warm,vec3(.709,.844,1.),smoothstep(.78,.96,g));
     vec3 col=warm*lum;
     // Ceiling strips and pendants
     if(ceiling){
        float d=abs(pt.x-.5);
        float strip=(1.-smoothstep(.021,.045,abs(depth-.53)))*(1.-smoothstep(.18,.245,d));
        col+=strip*vec3(1.0,.93,.76);
     }
     if(depth>=1.2){
        vec2 st=pt;
        float door=panel(st,vec2(.07,.0),vec2(.32,.74),.017);
        float shelf=panel(st,vec2(.62,.14),vec2(.95,.76),.012);
        float gaps=smoothstep(.065,.12,fract(st.y*6.));
        col*=1.-.46*door-.38*shelf*(.75+.25*gaps);
     }
     // Cabinet, desktop, monitor, chair and study lamp
     vec2 shelf=uvRoom+ray*.59;
     if(depth>.59){
        if(seed>.42){
            col*=1.-.61*panel(shelf,vec2(.73,.0),vec2(1.,.78),.013);
            col*=1.-.28*panel(shelf,vec2(.86,.0),vec2(.885,.78),.009);
        }else{
            col*=1.-.53*panel(shelf,vec2(.0,.045),vec2(.45,.35),.018);
            col*=1.-.34*panel(shelf,vec2(.0,.33),vec2(.44,.385),.009);
        }
     }
     vec2 desk=uvRoom+ray*.235;
     if(depth>.235 && g>.19){
       float x=mix(.32,.63,g);
       float furniture=panel(desk,vec2(.04,.218),vec2(.915,.263),.017);
       float computer=step(.46,g);
       furniture=max(furniture,computer*panel(desk,vec2(x-.094,.27),vec2(x+.094,.449),.012));
       if(g<.46) {
         float book=fract((desk.x+.5*seed)*21.);
         float height=.303+.12*roomHash(vec2(floor((desk.x+.5*seed)*21.),seed));
         furniture=max(furniture,panel(desk,vec2(.13,.25),vec2(.39,height),.008)*(.44+.4*book));
       }
       furniture=max(furniture,panel(desk,vec2(x+.092,.024),vec2(x+.245,.43),.021));
       col*=1.-.81*furniture;
       col+=computer*vec3(.12,.23,.37)*panel(desk,vec2(x-.083,.30),vec2(x+.083,.439),.012)*step(.52,seed);
       float spot=exp(-length((desk-vec2(.73-.48*step(.53,g),.395))*vec2(9.,8.)));
       col+=spot*warm*(.13+.64*smoothstep(.46,.67,seed));
     }
     vec2 shade=uvRoom+ray*.056;
     float edge=min(shade.x,1.-shade.x);
     float width=.046+seed*.12+.23*smoothstep(.81,.988,seed);
     float pleat=.62+.12*cos(70.*shade.x)+.045*sin(103.*shade.x);
     float curtain=1.-smoothstep(width-.008,width+.008,edge);
     col=mix(col,warm*pleat*.77,curtain);
     float blind=smoothstep(.74,.75,g)*smoothstep(.85-.38*seed,.86-.38*seed,shade.y);
     col=mix(col,warm*(.57+.062*cos(108.*shade.y)),blind);
     return col*mood;
    }
  `;
  const wallCode=`
    // Centre the pane inside each structural bay. Filtering the masks by
    // pixel footprint avoids shimmering mullions when viewed from across campus.
    vec2 grid=archCell.xy;
    vec2 f=fract(grid);
    vec2 aa=clamp(fwidth(grid)*.57,.0006,.28);
    vec2 id=floor(grid)+vec2(archCell.z,0.);
    float room=roomHash(id);
    float highDetail=1.-smoothstep(.09,.44,max(aa.x,aa.y));
    vec2 halfPane=vec2(mix(.364,.465,curtain),mix(.303,.428,curtain));
    halfPane-=vec2(.046,.012)*brick;
    halfPane=mix(halfPane,vec2(.503,.299),ribbon);
    halfPane=mix(halfPane,vec2(.483,.369),dining);
    halfPane=mix(halfPane,vec2(.492,.385),booth);
    halfPane=mix(halfPane,bayPanel.xy,bayPanel.z);
    halfPane=mix(halfPane,vec2(.484,.493),stair);
    float endWall=housing*step(.80,abs(dot(n.xz,vec2(.805,-.593))));
    halfPane.x*=1.-.68*endWall*(1.-stair);
    if (archCell.z>299.) halfPane.x=.0;
    vec2 rel=f-vec2(.5,.525);
    vec2 edge=abs(rel)-halfPane;
    vec2 mask=1.-smoothstep(-aa,aa,edge);
    float opening=mask.x*mask.y;
    vec2 reveal=1.-smoothstep(-aa-.022,aa-.022,edge);
    float pane=reveal.x*reveal.y;
    // Use the constant survey normal for the tangent. Reconstructing it
    // from adjacent world positions amplifies tiny rounding errors by
    // hundreds of metres when projecting the wall coursing near the eye.
    vec3 tangentWall=vec3(n.z,0.,-n.x);
    vec2 facadeUV=vec2(dot(site,tangentWall),site.y);
    float grain=texture2D(stoneMap,facadeUV*.191).r;
    vec3 cladding=mix(vec3(.65,.636,.583),vec3(.59,.62,.628),curtain);
    cladding=mix(cladding,vec3(.727,.761,.774),ribbon);
    cladding=mix(cladding,vec3(.28,.33,.365),booth);
    cladding=mix(cladding,vec3(.239,.288,.31),dining);
    vec2 brickUV=facadeUV*vec2(3.75,12.);
    vec2 brickAA=max(fwidth(brickUV),vec2(.0001));
    brickUV.x+=mod(floor(brickUV.y),2.)*.5;
    vec2 joint=.5-abs(fract(brickUV)-.5);
    vec2 gap=vec2(.016,.051);
    vec2 pointing=(1.-smoothstep(vec2(.0),gap*1.31+.58*brickAA,joint))*min(vec2(1.),gap*1.67/brickAA);
    float mortar=max(pointing.x,pointing.y)*(1.-smoothstep(.35,.96,brickAA.y));
    float variation=mix(roomHash(floor(brickUV)),.5,smoothstep(.32,1.06,max(brickAA.x,brickAA.y)));
    vec3 masonry=mix(vec3(.192,.049,.031),vec3(.439,.147,.072),variation*.56+grain*.44);
    masonry*=mix(vec3(.91,.839,.78),vec3(1.08,1.1,1.14),grain);
    cladding=mix(cladding,mix(masonry,vec3(.337,.233,.173),mortar*.72),brick);
    cladding=mix(cladding,vec3(.77,.76,.69),endWall);
    cladding=mix(cladding,bayTone,bayPanel.z);
    cladding=mix(cladding,vec3(.195,.307,.309),plinth*.86);
    cladding*=1.-.21*plinth*smoothstep(.8,1.,f.y);
    vec2 tiles=abs(fract(facadeUV*vec2(.79,1.62))-.5);
    vec2 panelAA=max(fwidth(facadeUV)*vec2(.79,1.62),vec2(.0002));
    vec2 seam=(1.-smoothstep(vec2(.002),.007+.52*panelAA,.5-tiles))*min(vec2(1.),.016/panelAA);
    // Large rainscreen joints do not run through the brick courses.
    float lines=max(seam.x,seam.y)*(1.-brick*(1.-endWall));
    float age=texture2D(stoneMap,facadeUV*.031).r;
    float panelNoise=roomHash(floor(facadeUV*vec2(.79,1.62)));
    cladding*=.716+.247*grain+.135*age+.083*panelNoise-.36*lines;
    cladding*=1.-.16*smoothstep(.85,1.,f.y)-.075*(1.-smoothstep(.0,.09,f.y));
    cladding*=mix(vec3(1.),vec3(.78,.84,.94),curtain);
    cladding*=mix(.57,1.,smoothstep(.25,2.35,site.y));
    // Shadows from lintels and projecting masonry, still present on low settings.
    cladding*=1.-.26*smoothstep(.82,.99,f.y)*highDetail;
    cladding*=1.-.24*(1.-smoothstep(.0,.064,abs(edge.y)))*mask.x*highDetail;
    float jamb=1.-smoothstep(.006,.024+aa.x,abs(edge.x));
    cladding*=1.-.12*jamb*mask.y*highDetail;
    // Sills shelter the wall immediately below a window. Streaks run
    // downwards at its corners rather than repeating across whole floors.
    float drip=1.-smoothstep(.004,.058+aa.x,abs(edge.x+.028));
    float below=(1.-smoothstep(-.05,.014,rel.y+halfPane.y))*smoothstep(.02,.16,f.y);
    float runoff=texture2D(stoneMap,facadeUV*vec2(1.83,.068)).r;
    cladding*=1.-.41*drip*below*(.42+runoff)*highDetail;
    // Pale weathering gathers at panel joints and exposed brick edges.
    float mineral=texture2D(stoneMap,facadeUV*1.48).r;
    float closeWall=1.-smoothstep(.018,.095,fwidth(facadeUV.y));
    cladding*=.93+.142*runoff+closeWall*(.28*(mineral-.5)+.109*(age-.5));
    cladding*=1.-.26*brick*mortar*(1.-smoothstep(.04,.21,fwidth(brickUV.y)));
    cladding*=mix(vec3(1.),vec3(.92,.967,1.),(1.-highDetail*.31)*smoothstep(.78,.97,f.y));
    // Dust settles on the bottom course. On raised sunlit mortar edges
    // the thin rim points towards the same sun as the balcony shadows.
    float splash=1.-smoothstep(.06,.49,site.y+.155*(mineral-.5)+.23*(runoff-.5));
    cladding*=mix(vec3(1.),vec3(.73,.69,.65),splash);
    float fired=brick*(1.-endWall)*(1.-plinth*.94);
    vec2 bevel=mix(seam*sign(fract(facadeUV*vec2(.79,1.62))-.5)*.36,
      pointing*sign(fract(brickUV)-.5)*.64,fired);
    float roughness=mix(.16,.29,fired);
    vec2 pores=mat2(2.31,1.62,-1.62,2.31)*facadeUV+
      .32*vec2(grain,age)+.026*vec2(mineral,runoff);
    vec2 pitting=texture2D(stoneMap,pores).rg;
    float weather=clamp(2.12*(.52-age)+1.39*(.53-runoff),0.,1.);
    float porous=1.-smoothstep(.284,.409,pitting.x*.75+mineral*.25);
    float dripLine=(.24+.76*weather)*smoothstep(.45,.63,runoff);
    cladding*=1.-.16*dripLine*(.48+below)+closeWall*(.42*(pitting.y-.5)-.165*porous);
    cladding+=vec3(.026,.021,.016)*weather*fired*(.39+mortar);
    // The slopes on the lower and upper lips face opposite directions.
    // Perturb the diffuse lighting only on the mineral surface, leaving
    // the glass and the geometry that casts the shadow flat.
    vec2 relief=(bevel+(vec2(pitting.x,mineral)-.5)*roughness)*closeWall*(1.-opening);
    normal=normalize(normal+mat3(viewMatrix)*(tangentWall*relief.x+vec3(0.,relief.y,0.)));
    vec3 stone=mix(cladding,diffuseColor.rgb,.085);
    vec3 eye=normalize(cameraPosition-site);
    // Each pane has a very slight bow and its own mounting angle. It
    // bends reflected branches without displacing the mullions or blinds.
    vec2 paneLocal=fract(vec2(grid.x*mix(2.,4.,curtain),grid.y))-.5;
    vec2 ripple=paneLocal*(.008+.014*room)+.007*vec2(room-.5,roomHash(id.yx)-.5);
    vec3 glazing=normalize(n+(tangentWall*ripple.x+vec3(0.,ripple.y,0.))*highDetail);
    vec3 ray=reflect(-eye,glazing);
    vec2 slope=vec2(dot(eye.xz,vec2(n.z,-n.x)),eye.y)/max(.24,dot(n,eye));
    vec2 uv=rel-.038*slope;
    float variant=roomHash(id+vec2(123.,11.));
    float skyHeight=smoothstep(-.24,.48,ray.y+.045*(room-.5));
    float fresnel=pow(1.-clamp(dot(n,eye),0.,1.),3.);
    float az=atan(-ray.z,ray.x)*.15915494;
    vec2 skyUV=vec2(.42-az,asin(clamp(ray.y+.012*(room-.5),0.,1.))*.63662);
    vec3 reflection=mix(texture2D(dayMap,skyUV).rgb,texture2D(eveMap,skyUV+vec2(.26,0.)).rgb,dusk);
    reflection=reflection*reflection*vec3(.36,.51,.77);
    float skyline=.018+.118*roomHash(vec2(floor(az*174.),1.));
    vec3 silhouette=vec3(.015,.029,.054)*(.68+.55*roomHash(floor(vec2(az*660.,ray.y*66.))));
    vec3 reflected=mix(silhouette,reflection,smoothstep(skyline-.025,skyline+.038,ray.y));
    reflected+=vec3(.021,.045,.085)*skyHeight;
    // Trace the actual near canopy height field along the reflected ray.
    // A coarse ground bounce takes over below the foliage and at a distance.
    float leaves=0.,opposite=0.,storeys=0.,twigs=0.;
    float winterGlass=winterSky*day*(1.-smoothstep(23.,56.,distance(cameraPosition,site)));
    if(pane>.01 && site.y<39. && day>.025 && ray.y<.78 && highDetail>.05) {
      for(int k=0;k<5;k++) {
        float t=3.5+float(k)*(2.9+float(k)*.72);
        vec3 hit=site+t*ray;
        vec2 heights=textureLod(crownsXZ,hit.xz/2048.+.5,0.).rg*vec2(25.5,127.5);
        float top=heights.x;
        // A winter reflection crosses a vertical slice at the tree, not
        // at the wall. Reproject the sampled trunk onto the reflected ray.
        if(winterGlass>.02 && k<4 && hit.y<21. && opposite<.95) {
          vec2 cell=floor((hit.xz+1024.)*.25);
          vec4 stem=textureLod(stemsXZ,(cell+.5)/512.,0.)*255.;
          if(stem.b>1.) {
            vec2 centre=cell*4.-1022.+(stem.rg-128.)/12.;
            vec2 delta=centre-site.xz;
            float distanceAlong=dot(delta,ray.xz)/max(.28,dot(ray.xz,ray.xz));
            float lateral=dot(delta,normalize(vec2(ray.z,-ray.x)));
            float code=floor(stem.a+.5);
            float kind=mod(code,8.);
            float base=(floor(code/8.)-8.)*.5;
            vec2 local=vec2(lateral,site.y+distanceAlong*ray.y-base)*(24./stem.b);
            vec2 tile=vec2(mod(kind,4.),floor(kind*.25));
            vec2 pt=(vec2(96.,4.)+local*56.)/192.;
            if(distanceAlong>1. && min(pt.x,pt.y)>.01 && max(pt.x,pt.y)<.99) {
              float lod=clamp(log2(1.+.041*(distanceAlong+distance(site,cameraPosition))),0.,2.6);
              float ink=textureLod(reflectedTwigs,(tile+pt)/vec2(4.,2.),lod).r;
              twigs=max(twigs,ink*(1.-opposite)*(1.-smoothstep(12.,21.,distanceAlong)));
            }
          }
        }
        // Sample the first opposite roof, skipping grazing rays that
        // are still inside the facade's own two-metre map cell.
        float mass=smoothstep(1.7,3.4,t*dot(ray,n))*smoothstep(.25,1.7,hit.y)*
          smoothstep(-.85,.85,heights.y-hit.y)*smoothstep(1.,4.,heights.y);
        float windowBand=smoothstep(.12,.27,abs(fract(hit.y/3.45)-.5));
        storeys+=(1.-opposite)*mass*windowBand;
        opposite+=(1.-opposite)*mass;
        float inside=smoothstep(1.4,3.1,top)*smoothstep(-.68,.55,top-hit.y);
        leaves=max(leaves,(1.-opposite)*inside*smoothstep(.26,.55,hit.y/max(1.,top)));
      }
      leaves*=highDetail*(.84+.16*grain);
      vec3 wing=vec3(.043,.059,.073)+storeys*vec3(.072,.061,.052);
      reflected=mix(reflected,wing*(.76+.43*grain),opposite*highDetail*.87);
    }
    vec3 leafReflection=mix(vec3(.023,.048,.032),vec3(.091,.131,.065),skyHeight);
    reflected=mix(reflected,leafReflection,leaves*.84);
    reflected=mix(reflected,vec3(.016,.018,.021),.84*twigs*winterGlass);
    reflected=mix(reflected,vec3(dot(reflected,vec3(.25,.61,.14)))*vec3(.87,.96,1.08),cloudCover*.63);
    float spec=pow(max(0.,dot(ray,solar)),185.);
    reflected+=vec3(1.,.81,.59)*spec*(1.-cloudCover)*(1.-leaves)*(1.-opposite)*.59;
    float topShade=1.-.5*smoothstep(.61,.97,f.y);
    float sideShade=smoothstep(.0,.142,min(f.x,1.-f.x));
    float surround=topShade*(.55+.45*sideShade);
    reflected*=mix(.77+variant*.2,surround,curtain);
    float shade=smoothstep(.25,.28,abs(uv.x)+.11*room);
    float blind=step(.62,variant)*smoothstep(.31,.32,uv.y+.29*room);
    float on=smoothstep(.37,.49,room)*(1.-day+.57*dusk*day);
    vec3 indoors=mix(vec3(1.,.63,.32),vec3(.62,.79,1.),smoothstep(.73,.94,variant))*.43;
    // The hall shares a bank of lights along a storey. At midday the
    // room is dimly visible behind the stronger exterior reflection.
    if(dining>.5) {
      float rowLight=roomHash(vec2(id.y,archCell.z));
      float lamps=.39+.56*smoothstep(.18,.64,rowLight+.18*room);
      on=mix(lamps,.29,day);
    }
    // Skylight reaches some depth into unlit rooms. Use the same parallax
    // as at night, with no self-lit fixtures in a daytime residence.
    float ambientRoom=day*(1.-dining)*(1.-curtain)*(1.-stair)*(1.-booth)
      *(1.-smoothstep(14.,37.,distance(site,cameraPosition)))*(1.-fresnel)*highDetail;
    if (on+ambientRoom>.006 && pane>.01 && highDetail>.08) {
      vec2 windowPoint=.5+.5*uv/max(halfPane,vec2(.04));
      vec2 rayRoom=-slope*vec2(.89,1.09);
      vec3 lit=dining>.5 ? diningRoom(windowPoint,rayRoom,room,variant,day)
        :roomLight(windowPoint,rayRoom,room,variant,.5+.72*variant);
      indoors=mix(indoors,lit,highDetail);
    }
    float wallLight=dot(indoors,vec3(.24,.67,.09));
    vec3 bounce=vec3(.047,.063,.075)*min(.85,wallLight)*ambientRoom*(.29+.91*variant);
    // Most occupied residence rooms in the night views have cool white tubes.
    float whiteTube=housing*smoothstep(.13,.22,variant);
    float luminance=dot(indoors,vec3(.28,.59,.13));
    vec3 fluorescent=mix(vec3(.29,.68,1.39),vec3(.89,1.,1.08),roomHash(id.yx+4.));
    indoors=mix(indoors,fluorescent*luminance*(.47+.71*room),whiteTube);
    indoors*=1.-.62*curtain;
    vec2 windowUV=abs(uv);
    float mullion=1.-smoothstep(.005-aa.x,.008+aa.x,windowUV.x);
    float transom=1.-smoothstep(.004-aa.y,.009+aa.y,abs(uv.y-.153));
    float post=1.-smoothstep(.003-aa.x,.006+aa.x,abs(windowUV.x-.228));
    float metal=max(max(mullion,transom),post*curtain)*highDetail;
    float recess=mix(.44,1.,smoothstep(-.03,.034,min(halfPane.x-windowUV.x,halfPane.y-windowUV.y)));
    vec3 glass=vec3(.014,.026,.048)*(.52+room*.71)+.021*shade+vec3(.032,.04,.046)*blind;
    glass*=mix(1.,.76*surround,curtain);
    glass=mix(glass,vec3(.036,.098,.117),booth*.86);
    glass+=vec3(.009,.035,.049)*(stair+bayPanel.z);
    glass+=vec3(.008,.038,.032)*housing;
    glass+=vec3(.008,.019,.033)*curtain*surround*(1.-abs(uv.y));
    vec3 metalTone=mix(vec3(.046,.055,.060),vec3(.136,.161,.19),curtain);
    diffuseColor.rgb=mix(stone,metalTone,opening);
    diffuseColor.rgb=mix(diffuseColor.rgb,mix(glass,metalTone,metal),pane);
    float paneShade=roomHash(floor(vec2(grid.x*4.,grid.y))+archCell.z);
    vec3 light=reflected*(.221+paneShade*.168+fresnel*.54+bayPanel.w)*day+indoors*on+bounce;
    // Recess the fabric behind the glass. Real jambs occlude the folds
    // when looking obliquely along a corridor or across a balcony.
    if(pane>.01 && highDetail>.01 && stair+curtain+booth+dining<.5) {
      vec2 interior=(uv-.047*slope)/max(halfPane,vec2(.035));
      float screen=roomHash(id.yx+vec2(8.43,51.));
      float folds=interior.x*(24.+16.*screen)+variant*4.+.76*sin(10.*interior.x+room)
        +(.19+.65*room)*interior.y;
      float detail=1.-smoothstep(.62,3.8,fwidth(folds));
      float fabric=.77+detail*(.23*sin(folds)+.066*sin(2.*folds-.47));
      float openingWidth=abs(interior.x+.32*(room-.5)+.035*sin(interior.y*4.+room*7.));
      float draw=smoothstep(.16,.22,screen)*smoothstep(.94-.87*screen,1.-.87*screen,openingWidth);
      draw*=1.-smoothstep(.79,.88,interior.y);
      vec3 cotton=mix(vec3(.134,.123,.103),vec3(.061,.085,.103),variant);
      cotton*=.56+.64*room;
      light=mix(light,light*.56+cotton*fabric*(day+.39*on),draw*highDetail);
      float header=smoothstep(.79,.98,interior.y);
      light*=1.-.42*header*highDetail;
    }
    // Keep the head, side reveals and seals fixed to the outer pane.
    // Only interior silhouettes shift with the eye.
    vec2 rimUV=halfPane-abs(rel)-.022;
    vec2 nearRim=1.-smoothstep(vec2(.0),vec2(.043,.061)+aa,rimUV);
    float edgeShade=max(nearRim.x,nearRim.y*(rel.y>0.?1.:.41));
    light*=1.-.38*edgeShade*highDetail;
    float sillDust=exp(-max(0.,rimUV.y)*25.)*step(rel.y,0.);
    float streaks=dripLine*(.38+.62*weather);
    light*=1.-highDetail*(.113*streaks+.27*sillDust);
    light+=day*highDetail*vec3(.018,.017,.014)*streaks*(.54+.87*sillDust);
    light=mix(light,reflected*.53*day+mix(vec3(.22,.202,.143),vec3(.21,.365,.49),housing)*(.7-.63*day),stair);
    light*=mix(1.,.85+.15*surround,curtain);
    light+=vec3(.037,.078,.097)*booth*day;
    light+=vec3(.022,.037,.051)*curtain*day*surround;
    light+=vec3(.022,.03,.043)*curtain*day*surround*step(.76,paneShade);
    if(gallery>.5) {
      float crease=(1.-smoothstep(.01,.19,1.-f.y))*.33;
      diffuseColor.rgb*=1.-crease;
      if(site.y<6.35 && pane>.0) {
        float wave=sin(uv.x*168.+.91*sin(uv.x*40.+room*7.));
        float drawn=smoothstep(.11,.14,abs(uv.x+.04)+.22*variant);
        vec3 linen=vec3(.115,.129,.116)*(.85+.33*wave+.14*room);
        light=mix(light,light*.43+linen*day,drawn*highDetail);
      }
    }
    if(library>.5 && site.y<28.) {
      // Reading room bays have repeated overhead battens, while the return
      // and unoccupied rooms stay dark. Recede the strips behind the glass.
      vec2 ceilUV=uv+vec2(slope.x*.113,-slope.y*.08);
      ceilUV.x+=variant*.084;
      ceilUV.y+=.058*(room-.5)+.072*abs(ceilUV.x);
      float strip=abs(fract(ceilUV.x*6.+.5)-.5);
      float row=abs(fract(ceilUV.y*4.1+.28)-.5);
      float lamp=(1.-smoothstep(.19,.27+aa.x*4.,strip))*(1.-smoothstep(.037,.073+aa.y*3.,row))
        *smoothstep(-.09,.17,ceilUV.y);
      float occupancy=step(.26,roomHash(id+vec2(floor(ceilUV.x*6.),0.)));
      vec3 tube=vec3(1.,.955,.83)*lamp*(1.29+.5*room)*(.31+.69*occupancy);
      light*=.51+.55*room;
      light+=on*(tube+vec3(.089,.113,.13)*(.25+variant));
      light=mix(light,vec3(dot(light,vec3(.28,.59,.13)))*vec3(1.,.975,.918),.79*(1.-day));
    }
    // Trace the sunlight back to the outer edge of the recessed opening.
    // Unlike room parallax, the penumbra moves with the sun, not the eye.
    float incidence=dot(solar,n);
    vec2 sunPlane=vec2(dot(solar.xz,vec2(n.z,-n.x)),solar.y);
    vec2 jambDepth=vec2(.046,.058)*(1.-.63*curtain);
    vec2 clearPane=halfPane-abs(rel+jambDepth*sunPlane/max(.28,incidence));
    vec2 through=smoothstep(-aa-.007,aa+.012,clearPane);
    float direct=smoothstep(.03,.29,incidence)*highDetail*day*(1.-cloudCover);
    float shadow=(1.-through.x*through.y)*direct;
    light*=1.-.51*shadow;
    diffuseColor.rgb*=1.-.38*shadow*opening;
    // Thin warm reflections on the sunward edges of the horizontal bars.
    float lipGlint=1.-smoothstep(.001,.004+aa.y,abs(uv.y-.16));
    light+=vec3(.19,.155,.118)*direct*lipGlint*min(1.,.009/aa.y);
    if(curtain>.5) {
      // Shallow parallel fins in the upper part of the library bays.
      // Filter both the bright leading edge and its longer cast shadow.
      float phase=abs(fract((f.y-.63)*10.+.5)-.5);
      float fade=(1.-smoothstep(.012,.067,aa.y))*smoothstep(.57,.63,f.y)*highDetail;
      float lip=(1.-smoothstep(.041,.093+aa.y*6.,phase))*fade;
      float shelter=(1.-smoothstep(.05,.30+aa.y*5.,phase))*fade;
      light*=1.-.36*direct*shelter;
      float tint=day*(1.-.47*cloudCover);
      light*=mix(vec3(1.),vec3(.52,.62,.72),tint);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.18,.21,.23),lip*pane);
      light=mix(light,vec3(.047,.055,.063)*day+.102*direct,lip);
    }
    totalEmissiveRadiance+=light*pane*(1.-.9*metal)*recess;
  `;
  function apply(mat,sky,textures) {
    const name=mat.name;
    const roof=roofs.test(name);
    if (!roof && !walls.test(name)) return false;
    const curtain=/mainlibrary|admin/.test(name);
    const brick=/salmon|ochre|dorm/.test(name);
    const profile=schools[name.split(' · ')[1]];
    const stair=/公寓实景 · core/.test(name);
    const housing=/公寓实景|grad/.test(name);
    mat.customProgramCacheKey=()=>roof?'roofTiles':'bayWindows';
    mat.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,{day:sky.day,dusk:sky.dusk,dayMap:sky.clearSky,eveMap:sky.eveningSky,
        gallery:{value:Number(/foundation/.test(name))},library:{value:Number(/mainlibrary/.test(name))},
        ribbon:{value:Number(/wenli|yifu$|gatehouse/.test(name))},booth:{value:Number(/gatehouse/.test(name))},
        dining:{value:Number(/dining_/.test(name))},plinth:{value:Number(housing && / · base$/.test(name))},housing:{value:Number(housing)},stair:{value:Number(stair)},
        bayPanel:{value:profile?[profile.glass/2,profile.height/2,1,/lab$/.test(name) ? .3:.081]:[0,0,0,0]},
        solar:sky.sunDir,cloudCover:sky.cloudCover,crownsXZ:sky.crownsXZ,
        winterSky:sky.winterSky,stemsXZ:{value:textures.stemsXZ},reflectedTwigs:{value:textures.reflectedTwigs},
        bayTone:{value:profile ? [16,8,0].map(shift=>((profile.tint>>shift)&255)**2/65025):[0,0,0]},
        stoneMap:{value:textures.stone},curtain:{value:Number(curtain)},brick:{value:Number(brick)}});
      shader.vertexShader='varying vec3 site; '+(roof?'':'attribute vec3 bayGrid; varying vec3 archCell,wallFace;')+'\n'+
        shader.vertexShader.replace('#include <project_vertex>',
          'site=(modelMatrix*vec4(transformed,1.)).xyz;'+(roof?'':'archCell=bayGrid;wallFace=mat3(modelMatrix)*normal;')+'\n#include <project_vertex>');
      shader.fragmentShader=`
        varying vec3 site;
        uniform sampler2D stoneMap;
        uniform float day,dusk,curtain,brick,ribbon,booth,stair,housing,gallery,library,plinth,dining;
        uniform vec4 bayPanel;
        uniform vec3 bayTone;
        uniform sampler2D dayMap,eveMap,crownsXZ,stemsXZ,reflectedTwigs;
        uniform float winterSky;
        uniform vec3 solar; uniform float cloudCover;
        float roomHash(vec2 p) {
          vec3 a=fract(p.xyx*vec3(.1031,.1030,.0973));
          a+=dot(a,a.yzx+33.33);
          return fract((a.x+a.y)*a.z);
        }
      `+(roof?'':'varying vec3 archCell,wallFace;'+roomCode)+'\n'+shader.fragmentShader.replace('#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\n'+(roof?`
          vec2 uvRoof=mat2(.805,.593,-.593,.805)*site.xz;
          float rough=texture2D(stoneMap,uvRoof*.153).r;
          vec2 seam=abs(fract(uvRoof*vec2(.33,.17))-.5);
          float gap=smoothstep(.476,.5,max(seam.x,seam.y));
          diffuseColor.rgb=mix(vec3(.352,.363,.358)*(.87+.22*rough-.088*gap),diffuseColor.rgb,.135);
        `:'vec3 n=normalize(wallFace); if(dot(n,cameraPosition-site)<0.) n=-n;\n'+wallCode));
      if(!roof) window.PixelLandscape.streetLight(shader,sky);
    };
    return true;
  }
  window.PixelArchitecture={prepare,apply,plaza,drape,textileMesh,windowSpill};
})();
