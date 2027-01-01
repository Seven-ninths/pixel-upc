(() => {
  'use strict';

  // One batch per primitive, shared by all actors. Feet are on y=0, forward is +Z.
  const TAU = Math.PI * 2;
  const sides = [-1, 1];
  const clamp = x => Math.min(1, Math.max(0, x));
  const skinTones = [0xf1c4a1, 0xe7ad7e, 0xc5815d, 0xf4c6a9, 0xd89a70];
  const hairTones = [0x29202b, 0x332834, 0x502e23, 0x263243, 0x472d30, 0x201e25];
  const pantsTones = [0x2d415d, 0x394e68, 0x454453, 0x384554, 0x78675c];
  const bagTones = [0x2b4357, 0xd19b55, 0x4b695d, 0x885166, 0x535778, 0x723f37];
  const ink = 0x202839, cream = 0xfff5df, gold = 0xffc445;

  function seedFor(id) {
    const text = String(id);
    let hash = 2166136261;
    for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
    return hash >>> 0;
  }

  function create(T, scene) {
    const root = new T.Group();
    root.name = '校园生活 · 同学、猫与车辆';
    scene.add(root);
    const poses = new Map(), colors = new Map(), batches = [];
    const matte = new T.MeshStandardMaterial({ roughness: 0.86, metalness: 0.02 });
    const bright = new T.MeshBasicMaterial();
    // The depth pass uses Three's own depth material. In the colour pass
    // these parts must neither hide the view nor write into its depth buffer.
    const caster=new T.MeshBasicMaterial({colorWrite:false,depthWrite:false,depthFunc:T.NeverDepth});
    const faceClock={value:0};
    const portraits=window.PixelPortrait;
    const skinMat=portraits.skinMaterial(T,faceClock);
    const weave=portraits.textile(T);
    const cloth=portraits.clothing(T,root,weave);
    const hairMat=new T.MeshStandardMaterial({roughness:.64,vertexColors:true});
    const tint = new T.Color();
    const shadowPixels = new Uint8Array(32 * 32 * 4);
    for (let i = 0; i < 32 * 32; i++) {
      const r2 = ((i % 32 - 15.5) ** 2 + ((i >> 5) - 15.5) ** 2) / 248;
      shadowPixels.set([255, 255, 255, Math.round(225 * clamp(1 - r2) ** 1.5)], 4 * i);
    }
    const shadowMap = new T.DataTexture(shadowPixels, 32, 32);
    shadowMap.magFilter = T.LinearFilter;
    shadowMap.minFilter = T.LinearFilter;
    shadowMap.needsUpdate = true;
    const shadowMat = new T.MeshBasicMaterial({
      transparent: true, opacity: 0.54, depthWrite: false, map: shadowMap,
      polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    });

    // Bevel the silhouettes without loading an external character or texture.
    function blockGeometry(cabin = false) {
      const base = new T.BoxGeometry(1, 1, 1, 3, 3, 3);
      const p = base.attributes.position;
      const edge = v => Math.sign(v) * (Math.abs(v) > 0.4 ? 0.5 : 0.37);
      for (let i = 0; i < p.count; i++) {
        const x = edge(p.getX(i)), y = edge(p.getY(i)), z = edge(p.getZ(i));
        const factor = Math.sqrt((Math.abs(x) === 0.5) + (Math.abs(y) === 0.5) + (Math.abs(z) === 0.5));
        const cut = v => Math.abs(v) < 0.5 ? v : Math.sign(v) * (0.37 + 0.13 / factor);
        const top = cabin ? cut(y) + 0.5 : 0;
        p.setXYZ(i, cut(x) * (1 - 0.14 * top), cut(y), cut(z) * (1 - 0.36 * top) - top * 0.04);
      }
      const flat = base.toNonIndexed();
      base.dispose();
      flat.computeVertexNormals();
      return flat;
    }

    function resize(batch, size) {
      const old = batch.mesh;
      const mesh = new T.InstancedMesh(batch.geometry, batch.material, size);
      mesh.name = batch.name;
      mesh.castShadow = mesh.receiveShadow = batch.material.isMeshStandardMaterial===true;
      if(batch.material===caster) mesh.castShadow=true;
      mesh.frustumCulled = false; // The caller culls actors before submitting them.
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      mesh.setColorAt(0, tint);
      mesh.instanceColor.setUsage(T.DynamicDrawUsage);
      mesh.count = 0;
      if (old) {
        mesh.instanceMatrix.array.set(old.instanceMatrix.array);
        mesh.instanceColor.array.set(old.instanceColor.array);
        mesh.count = old.count;
        root.remove(old);
        old.dispose();
      }
      root.add(mesh);
      batch.mesh = mesh;
    }

    function batch(name, geometry, capacity, material = matte) {
      const result = { name, geometry, material };
      resize(result, capacity);
      batches.push(result);
      return result;
    }
    // Longitudinal sections, in metres. The wheel arches use the same
    // axle spacing and radius as the tyres below. One shell per car.
    function bodyGeometry() {
      const positions=[];
      const quad=(a,b,c,d)=>positions.push(...a,...b,...c,...a,...c,...d);
      const sections=[[-2.014,.37,.754,.86],[-1.898,.28,.883,.931]];
      for(const axle of [-1.267,1.267]) {
        for(let i=0;i<=8;i++) {
          const t=i*Math.PI/8,z=axle-.374*Math.cos(t);
          sections.push([z,.291+.409*Math.sin(t),.896,z<0?.966:.965-.126*(z-.88)]);
        }
      }
      sections.push([1.885,.28,.877,.823],[2.014,.353,.756,.738]);
      let last;
      for(const [z,low,w,h] of sections) {
        const mid=low+.52*(h-low);
        const row=[[-w+.045,low,z],[w-.045,low,z],[w,mid,z],[w-.012,h-.063,z],
          [w-.125,h,z],[-w+.125,h,z],[-w+.012,h-.063,z],[-w,mid,z]];
        if(last) {
          for(let j=0;j<8;j++) {
            const k=(j+1)%8;
            quad(last[j],last[k],row[k],row[j]);
          }
        } else for(let j=1;j<7;j++) positions.push(...row[0],...row[j+1],...row[j]);
        last=row;
      }
      for(let j=1;j<7;j++) positions.push(...last[0],...last[j],...last[j+1]);
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
      g.computeVertexNormals();
      return g;
    }
    const body=batch('车辆外壳',bodyGeometry(),48);
    const block = batch('轮廓', blockGeometry(), 512);
    const box = batch('衣饰与细节', new T.BoxGeometry(), 512);
    const wheel = batch('车轮', new T.CylinderGeometry(0.5, 0.5, 1, 20), 192);
    const cabin = batch('车窗', blockGeometry(true), 48);
    const tire = batch('自行车胎', new T.TorusGeometry(0.294, 0.027, 6, 28), 2);
    const ear = batch('猫耳', new T.ConeGeometry(0.5, 1, 4, 1, false, Math.PI / 4), 24);
    const contacts = batch('接触阴影', new T.PlaneGeometry(), 96, shadowMat);
    const ring = batch('附近互动', new T.RingGeometry(0.46, 0.5, 48), 4, bright);
    const lamp = batch('反光片', new T.BoxGeometry(), 192, bright);

    const euler = new T.Euler(), rotation = new T.Quaternion(), scale = new T.Vector3();
    const point = new T.Vector3(), temp = new T.Matrix4(), bones = [];
    const silhouette=batch('第一人称 · 人影',new T.SphereGeometry(.5,10,7),64,caster);
    const rims=batch('第一人称 · 骑行轮影',tire.geometry.clone(),2,caster);
    let cursor, detailed, close, shadowOnly;
    function transform(out, parent, x, y, z, rx, ry, rz, w, h, d) {
      rotation.setFromEuler(euler.set(rx, ry, rz, 'YXZ'));
      out.compose(point.set(x, y, z), rotation, scale.set(w, h, d));
      return parent ? out.premultiply(parent) : out;
    }
    function bone(parent, x, y, z, rx = 0, ry = 0, rz = 0, size = 1) {
      const matrix = bones[cursor++] ?? (bones[cursor - 1] = new T.Matrix4());
      return transform(matrix, parent, x, y, z, rx, ry, rz, size, size, size);
    }
    function shape(batch, parent, color, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0, shade = 1) {
      if(shadowOnly) {
        if(batch===contacts || batch===lamp || batch===ring) return;
        batch=batch===tire?rims:silhouette;
      } else if (batch === block && !detailed) batch = box;
      const size = batch.mesh.instanceMatrix.count;
      if (batch.mesh.count >= size) resize(batch, size * 2);
      const mesh = batch.mesh, index = mesh.count++;
      if (!colors.has(color)) colors.set(color, new T.Color(color));
      mesh.setColorAt(index, tint.copy(colors.get(color)).multiplyScalar(shade));
      mesh.setMatrixAt(index, transform(temp, parent, x, y, z, rx, ry, rz, w, h, d));
    }
    function bar(parent, color, x, y, z, endY, endZ, width, depth = width, type = block) {
      const dy = endY - y, dz = endZ - z;
      shape(type, parent, color, x, y + dy / 2, z + dz / 2, width, Math.hypot(dy, dz) + 0.009, depth, Math.atan2(dz, dy));
    }
    function shadow(parent, width, depth, offset = 0) {
      // The zebra paint is 58 mm above the ground collision surface.
      shape(contacts, parent, 0x151b26, 0, .064, offset, width, depth, 1, -Math.PI / 2);
    }

    function bicycle(base, pose) {
      const paint = 0xf3ab3b, metal = 0xb6cfce;
      for (const end of sides) {
        const axle = bone(base, 0, 0.321, end * 0.53, pose.roll);
        shape(tire, axle, ink, 0, 0, 0, 1, 1, 1, 0, Math.PI / 2);
        for (let i = 0; i < 6; i++) shape(box, axle, metal, 0, 0, 0, 0.012, 0.56, 0.009, i * Math.PI / 6);
        shape(wheel, axle, ink, 0, 0, 0, 0.08, 0.13, 0.08, 0, 0, Math.PI / 2);
      }
      bar(base, paint, 0, 0.32, -0.53, 0.31, 0, 0.046);
      bar(base, paint, 0, 0.32, -0.53, 0.72, -0.13, 0.04);
      bar(base, paint, 0, 0.31, 0, 0.79, -0.15, 0.053);
      bar(base, paint, 0, 0.31, 0, 0.69, 0.43, 0.068);
      bar(base, paint, 0, 0.69, 0.43, 0.64, -0.12, 0.042);
      bar(base, metal, 0, 0.32, 0.53, 1.04, 0.395, 0.048);
      shape(block, base, ink, 0, 0.794, -0.145, 0.18, 0.06, 0.245);
      shape(block, base, metal, 0, 1.04, 0.395, 0.575, 0.035, 0.035);
      shape(lamp, base, cream, 0, 0.85, 0.448, 0.076, 0.052, 0.053);
      shape(lamp, base, 0xff6641, 0, 0.721, -0.205, 0.074, 0.054, 0.04);
      for (const side of sides) {
        shape(block, base, ink, side * 0.242, 1.04, 0.395, 0.116, 0.052, 0.054);
        const y = 0.31 + side * 0.128 * Math.sin(pose.phase);
        const z = side * 0.128 * Math.cos(pose.phase);
        bar(base, ink, side * 0.067, 0.31, 0, y, z, 0.027);
        shape(box, base, ink, side * 0.124, y, z, 0.133, 0.03, 0.083);
      }
    }

    // Reusable cross sections, in local metres after scaling. Cloth narrows
    // towards a cuff, whereas the face narrows towards the chin.
    function profile(name, rows, count=12, power=1, fabric=false) {
      const verts=[],indices=[],shades=[];
      const curve=v=>Math.sign(v)*Math.pow(Math.abs(v),power);
      rows.forEach(([y,width,depth,forward=0],r)=>{
        for (let j=0;j<count;j++) {
          const a=TAU*j/count;
          const fold=fabric ? Math.sin(7*a+y*8)+.55*Math.sin(12*a-y*5) : 0;
          const drape=.011*fold*(.32+Math.abs(y));
          const light=(.909+.078*fold)*(1-.28*Math.abs(Math.sin(a))**5)
            *(1-.22*Math.max(0,(-y-.36)*8))*(1-.18*Math.max(0,(y-.32)*5));
          if (fabric) shades.push(light,light,light);
          verts.push(.5*width*curve(Math.sin(a))*(1+drape),y+drape,.5*depth*curve(Math.cos(a))*(1+drape)+forward);
          if (r===0) continue;
          const i=(r-1)*count+j, k=(r-1)*count+(j+1)%count;
          indices.push(i,k,i+count,k,k+count,i+count);
        }
      });
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(verts,3));
      g.setIndex(indices);
      g.computeVertexNormals();
      if(fabric) g.setAttribute('color',new T.Float32BufferAttribute(shades,3));
      return batch(name,g,64,fabric ? weave : matte);
    }
    const oval=batch('人体轮廓',new T.SphereGeometry(.5,12,9),160);
    const far=batch('远景行人',new T.SphereGeometry(.5,7,5),384);
    const coat=profile('外套',[
      [-.50,.02,.02],[-.495,.855,.95],[-.446,.858,.96],[-.427,.90,.98],[-.395,.94,1],
      [-.36,.90,.95],[-.33,.938,.975],[-.26,.895,.932],[-.166,.882,.925],[-.05,.885,.96,.014],
      [.06,.917,.998,.016],[.21,.961,1,.012],[.3,1,.968],[.37,.991,.89],[.422,.887,.77],
      [.463,.707,.64],[.50,.4,.58],[.51,.01,.01]
    ],32,.84,true);
    const cap=profile('冬季针织帽',[
      [-.48,.45,.52],[-.46,1.02,.99],[-.414,1.054,1.023],[-.188,1.031,1.014],
      [-.161,1,.991],[-.157,.963,.94],[-.098,.985,.968],[.13,.926,.921],
      [.32,.787,.784],[.433,.593,.595],[.49,.35,.36],[.5,.03,.03]
    ],28,.99,true);
    const quilt=batch('冬季绗缝外套',portraits.puffer(T),24,weave);
    const hood=profile('连帽衫帽兜',[
      [-.49,.18,.22],[-.37,.76,.76],[-.19,.97,.94],[-.1,.968,.95],[.12,1,1],
      [.29,.922,.97],[.4,.71,.77],[.42,.32,.4],[.4,.02,.04]
    ],24,.89,true);
    const tapered=profile('衣袖与裤腿',[
      [-.50,.05,.05],[-.467,.69,.7],[-.41,.74,.73],[-.38,.82,.81],
      [-.34,.76,.8],[-.29,.86,.89,.012],[-.25,.82,.86,-.008],[-.10,.92,.92],
      [.06,.96,.94,.016],[.17,.94,.96],[.22,1,1,-.011],[.39,.97,.96],[.47,.71,.76],[.5,.04,.04]
    ],10,.84);
    const skull=profile('下颌与额头',[
      [-.50,.24,.28,.23],[-.44,.55,.55,.15],[-.31,.76,.76,.095],[-.13,.95,.92,.035],
      [.06,1,1],[.25,.97,.95,-.01],[.42,.71,.75,-.04],[.5,.03,.03]
    ],18,.89);
    const straps=sides.map(side=>batch('背包肩带',portraits.strap(T,side),16,weave));
    const portrait=batch('面部轮廓',portraits.sculpt(T),12,skinMat);
    const hairstyle=batch('发丝与鬓角',portraits.hair(T),12,hairMat);
    const swept=batch('侧分短发',portraits.swept(T),1,hairMat);
    const satchel=profile('书包与前袋',[
      [-.5,.03,.04],[-.486,.78,.76],[-.435,.97,.96],[-.24,1,1],[.18,.96,.92],
      [.36,.91,.84],[.46,.73,.64],[.5,.32,.45],[.51,.01,.02]
    ],24,.58,true);
    const trainer=profile('运动鞋',[
      [-.5,.01,.02],[-.45,.96,.97],[-.31,1,1],[.05,.96,.95],[.23,.88,.7,-.13],
      [.48,.69,.49,-.21],[.5,.01,.02,-.2]
    ],12,.7);
    const rim=batch('眼镜与提环',new T.TorusGeometry(.5,.049,5,20),12);
    function round(p,c,x,y,z,w,h,d,rx=0,ry=0,rz=0,shade=1) {
      shape(detailed?oval:far,p,c,x,y,z,w,h,d,rx,ry,rz,shade);
    }
    function section(p,c,x,y,z,endY,endZ,w,d) {
      const length=Math.hypot(endY-y,endZ-z);
      shape(detailed?tapered:far,p,c,x,(y+endY)*.5,(z+endZ)*.5,w,length+w*.57,d,
        Math.atan2(z-endZ,y-endY));
    }
    function backpack(anchor, cloth, bob, sway, bottle, player, padded, compact) {
      const parent=bone(anchor,0,bob,padded?-.035:0,0,0,sway);
      const shoulder=padded?bone(anchor,0,bob,0,0,0,sway):parent;
      const spread=padded?1.077:1,depth=padded?1.23:1;
      const webbing=0x15202c, leather=player?0xdc7b34:0xa96639;
      shape(satchel,parent,webbing,0,.275,-.14,.315,compact?.356:.435,.12);
      shape(satchel,parent,cloth,0,.271,-.201,.30,compact?.354:.428,.159);
      if (!detailed) return;
      for (const s of sides) {
        shape(straps[s===1?1:0],shoulder,compact?cloth:0x394957,0,0,0,spread,padded?1.017:1,depth);
        shape(block,shoulder,0x6c767a,s*.131*spread,.261,.139*depth,.054,.021,.013,0,s*.21,s*.173);
        shape(block,shoulder,webbing,s*.131*spread,.261,.147*depth,.036,.009,.007,0,s*.21,s*.173);
        round(parent,webbing,s*.135,.196,-.2,.047,.149,.139,-.1);
        shape(block,parent,leather,s*.115,.252,-.277,.012,.056,.012,0,0,s*.11);
      }
      if (bottle) {
        // A bottle sits inside the elastic side pocket, below the shoulder.
        shape(wheel,parent,0x688797,.16,.257,-.214,.073,.187,.073,-.07);
        shape(wheel,parent,0xd3d8d7,.16,.35,-.22,.071,.014,.071,-.07);
        shape(wheel,parent,webbing,.16,.368,-.221,.057,.024,.057,-.07);
        shape(satchel,parent,webbing,.15,.185,-.205,.105,.156,.133);
        shape(wheel,parent,cloth,.16,.252,-.21,.097,.014,.116);
      }
      shape(rim,parent,webbing,0,compact?.438:.473,-.154,.103,.1,.109);
      if(compact) {
        // Shorter daypack, rounded front pocket and a second zip pull.
        shape(satchel,parent,webbing,0,.209,-.263,.261,.177,.055);
        shape(satchel,parent,cloth,0,.201,-.276,.255,.17,.073);
        for(const side of sides) {
          shape(block,parent,0xa5a8a7,.077+.013*side,.273,-.301,.008,.032,.007,.35,0,.17*side);
          shape(block,parent,cloth,.122*side,.302,-.254,.027,.159,.027,.179,0,.124*side);
        }
        shape(block,parent,webbing,0,.195,-.313,.044,.029,.006);
        return;
      }
      shape(satchel,parent,webbing,0,.168,-.267,.262,.167,.063);
      shape(satchel,parent,cloth,0,.162,-.28,.256,.15,.07,0,0,0,.79);
      shape(block,parent,webbing,0,.206,-.312,.21,.008,.009);
      shape(block,parent,leather,-.074,.19,-.32,.013,.033,.012,0,0,-.15);
      // Flap binding, straps and the stitched leather patch.
      for (const side of sides) {
        shape(block,parent,webbing,side*.124,.261,-.271,.018,.149,.019,.18,0,side*.072);
        shape(block,parent,0x667071,side*.125,.251,-.282,.026,.026,.016);
        for(let i=0;i<6;i++) shape(box,parent,0xd29d6b,(i-2.5)*.01,.352+side*.019,-.28,.006,.002,.002);
      }
      shape(block,parent,leather,0,.352,-.272,.067,.049,.009);
      shape(box,parent,0x57341f,0,.352,-.278,.034,.009,.004);
      if(player) {
        for(const s of sides) shape(block,parent,0x819096,s*.101,.145,-.313,.009,.069,.008,0,0,-s*.28);
        shape(block,parent,0xbec8c9,0,.151,-.317,.083,.01,.005);
      }
      round(parent,cloth,0,.083,-.22,.293,.066,.147,0,0,0,.65);
    }

    function face(head,skin,hair,style,glasses,player,knit) {
      if (close) {
        shape(portrait,head,skin,0,0,0,1,1,1);
        round(head,hair,0,.047,-.018,.173,.158,.199);
        if(player) shape(swept,head,hair,0,0,0,1,1,1,0,0,0,1.54);
        else if(!knit) shape(hairstyle,head,hair,0,0,0,1,1,1,-.012,style===2?-.18:.028,0,1.16);
      } else {
        shape(detailed?skull:far,head,skin,0,0,0,.164,.224,.198);
        round(head,hair,0,.061,-.017,.189,.146,.219);
        round(head,hair,0,.008,-.055,.169,.172,.133);
      }
      if(knit && detailed) {
        shape(cap,head,knit,0,.091,-.022,.204,.154,.243,-.293,.092,-.048);
        shape(block,head,0x484a4e,.051,.067,.092,.024,.013,.008,-.22,.55,0);
      }
      if (style===1 || style===3) {
        round(head,hair,0,-.042,-.084,.193,.248,.11,-.12);
        if (style===3) {
          round(head,hair,0,.069,-.105,.112,.111,.121);
          round(head,hair,0,-.093,-.135,.084,.266,.079,.27);
        }
      }
      if (!detailed) return;
      for (const s of sides) {
        round(head,skin,s*.077,-.018,-.002,.026,.057,.031,.19,0,.12*s);
        round(head,skin,s*.087,-.016,.002,.008,.032,.019,.21,0,0,.58);
        if (!close) round(head,ink,s*.031,-.003,.093,.023,.008,.007);
        if (glasses) {
          shape(rim,head,ink,s*.033,-.004,.103,.059,.046,.032,0,s*.18);
          shape(box,head,ink,s*.074,.002,.05,.003,.004,.103,0,-s*.22);
        }
      }
      if (glasses) shape(box,head,ink,0,-.004,.109,.013,.003,.004);
    }

    const winterShells=[0x303848,0x575451,0xd3d6d6,0x424952,0x9b887a,0x232731];
    const winterBags=[0x544747,0x1f2937,0xd4cfd0,0x344764,0x39363a,0xcb8d98];
    function person(base,a,pose,time,winter) {
      const entity=a.entity || a, player=a.kind==='player', bike=!!a.cycling;
      const {seed,phase,weight,sprint}=pose;
      const skin=entity.skin || (player ? 0xe5b492 : skinTones[seed%skinTones.length]);
      const hair=entity.hair || (player ? 0x241e20 : hairTones[(seed>>>3)%hairTones.length]);
      const coatIndex=(seed>>>4)%winterShells.length;
      const passer=winter && a.kind==='passerby';
      const padded=passer && coatIndex!==0 && coatIndex!==4;
      const shirt=padded?winterShells[coatIndex]:entity.color || entity.shirt || (player?0x21456b:0x50859a);
      const pants=player?0x243049:pantsTones[(passer?seed>>>14:seed>>>6)%pantsTones.length];
      const bag=player?0x202f40:passer?winterBags[(seed>>>22)%winterBags.length]:bagTones[(seed>>>11)%bagTones.length];
      const clock=time+seed%31;
      const {air=0,compress=0,offset=0,bodyLift=0,grade=0}=pose;
      const beat=window.PixelMotion.rhythm(pose);
      const transfer=bike?0:beat.transfer;
      const lean=bike ? .32 : weight*(.05+.145*sprint+.31*Math.max(0,grade))+.12*air+.205*compress;
      const hipY=bike ? .906 : .913-weight*(.017+.017*sprint)+beat.bounce-.125*compress-.055*air+bodyLift;
      const hipZ=bike?-.149:-.037*compress;
      const breath=Math.sin(clock*2.64)*.003*(1-weight);
      const rest=bike?0:(1-weight)*(1-air);
      const shift=rest*Math.sin(clock*.87);
      const sway=.015*shift+(.033-.015*sprint)*transfer;
      const pitch=lean+(padded && !bike?.018+.036*(seed%5)/4:0)+.01*rest+(bike?0:(.011+.018*sprint)*beat.recoil);
      const twist=bike?0:beat.chestYaw;
      const roll=bike?0:.037*transfer-.027*shift+beat.bank;
      const pelvis=bike?base:bone(base,sway,hipY,hipZ,0,beat.hipYaw,.064*transfer);
      const torso=bone(base,sway,hipY,hipZ,pitch,twist+.034*shift,roll);
      shadow(bone(base,0,-offset,0),bike?1.05:.78-.18*air,bike?2.36:.77-.16*air);
      if (bike) bicycle(base,pose);
      round(bike?torso:pelvis,pants,0,.007,0,.347,.199,.243);
      if(padded) {
        const h=bike?.56:.592+(seed%5)*.009;
        if(detailed) shape(quilt,torso,shirt,0,.528-h+breath,0,1,h,1);
        else shape(far,torso,shirt,0,.528-h*.5,0,.469,h,.322);
      } else shape(detailed?coat:far,torso,shirt,0,.243+breath,0,.427,.568,.272);
      round(torso,skin,0,.567,.025,.114,.173,.111,lean*-.3,0,0,.73);
      if(shadowOnly) {
        // Bridge the upper arms to the jacket with one continuous shoulder
        // line. The winter collar covers the base of the neck.
        round(torso,shirt,0,.42+breath,0,.54,.222,.269);
        if(winter) round(torso,shirt,0,.509+breath,-.025,.32,.191,.271);
      }
      if(detailed && padded) {
        // Raised collar and a folded hood nested above the shoulder straps.
        shape(hood,torso,shirt,0,.506,-.049,.339,.17,.327,.23,0,0,.65);
        if(coatIndex!==1 && coatIndex!==5)
          shape(hood,torso,shirt,0,.519,-.105,.344,.133,.254,.37,0,.031,.96);
        for(const s of sides) {
          round(torso,shirt,s*.074,.524,.047,.119,.096,.221,.31,0,-s*.36,.92);
          shape(block,torso,shirt,s*.135,.069,.144,.023,.163,.017,.08,s*.46,-s*.48,.59);
        }
        shape(block,torso,0x91979a,0,.454,.159,.013,.046,.009,-.19);
      } else if (detailed) {
        if (player) {
          // Raised varsity collar, fine piping and ribbed waistband.
          shape(hood,torso,shirt,0,.513,-.024,.245,.109,.218,.19,0,0,.61);
          shape(wheel,torso,ink,0,.518,.015,.164,.055,.158);
          shape(wheel,torso,cream,0,.533,.015,.168,.006,.162);
          shape(wheel,torso,ink,0,-.013,0,.394,.061,.267);
          for(const s of sides) {
            bar(torso,cream,s*.018,.48,.107,.425,.138,.004,.006,wheel);
            shape(block,torso,cream,s*.097,.39,.13,.074,.006,.005,0,s*.19,.12*s);
          }
        } else if (seed%3===1) {
          shape(hood,torso,shirt,0,.491,-.083,.30,.165,.212,.37,0,0,.88);
          shape(hood,torso,shirt,0,.459,-.101,.306,.128,.215,.32,0,0,.66);
          for (const side of sides) {
            round(torso,shirt,side*.075,.494,.032,.103,.08,.244,.52,0,-.38*side,.76);
            shape(wheel,torso,0x3f515c,side*.051,.467,.139,.018,.009,.018,1.57);
            shape(wheel,torso,0xabafa6,side*.051,.467,.144,.012,.009,.012,1.57);
            bar(torso,cream,side*.051,.468,.144,.338+side*.021,.15,.005,.006,wheel);
            shape(wheel,torso,ink,side*.051,.339+side*.021,.15,.007,.021,.007);
          }
        }
        shape(block,torso,0x29424e,0,.243,.137,.012,.46,.009);
        shape(block,torso,0x95a2a6,0,.263,.144,.004,.395,.005);
        shape(block,torso,0x859091,0,.435,.148,.011,.038,.008,-.11);
        shape(block,torso,ink,.083,.306,.14,.049,.018,.008);
        shape(box,torso,0x9dafab,.083,.308,.145,.035,.004,.003);
        for(const side of sides) {
          shape(block,torso,shirt,side*.105,.098,.116,.019,.145,.016,.033,.37*side,-.53*side,.56);
          shape(block,torso,shirt,side*.105,.098,.121,.012,.139,.014,.033,.37*side,-.53*side,.85);
        }
      }
      if (player || seed%4!==0) {
        const bob=bike?.003*weight*Math.cos(phase*2-.92):-.18*beat.bounce-.009*beat.recoil;
        backpack(torso,bag,bob,bike?0:-.03*transfer+.014*beat.follow,player || seed%3===0,player,padded,passer && (seed&1)===1);
      }
      const glance=Math.sin(clock*.87)*Math.sin(clock*.41);
      const head=bone(torso,0,.682+breath-(bike?0:.23*beat.bounce),.042,-pitch*.88-.009+.041*glance*rest,
        -.84*twist+glance*rest*.235,-.74*roll+.011*shift);
      if(shadowOnly) round(head,hair,0,.022,0,.207,.253,.227);
      else face(head,skin,hair,player?0:(seed>>>14)%4,!player && seed%5===1,player,
        passer && (seed>>>22)%6===5 ? 0x777f8a : null);
      for (const s of sides) {
        const foot=window.PixelMotion.foot(pose,s);
        const footZ=bike?s*.128*Math.cos(phase)-.035:foot.z;
        const ankleY=bike? .411+s*.128*Math.sin(phase):foot.y;
        const x=s*(bike? .127:.081+.02*rest);
        // The hip on the advancing side rotates forward as the shoulder
        // rotates back. Keep a little knee flexion at full extension.
        const socketY=hipY+.006*s*transfer,socketZ=hipZ-(bike?0:s*.144*beat.hipYaw);
        const dy=socketY-ankleY,dz=footZ-socketZ;
        const bend=Math.sqrt(Math.max(.0016,.431**2/(dy*dy+dz*dz)-.25));
        const ky=(socketY+ankleY)/2+dz*bend,kz=(socketZ+footZ)/2+dy*bend;
        if (!close || !cloth.limb(base,false,s,pants,x,socketY,socketZ,ky,kz,ankleY,footZ,null,padded)) {
          section(base,pants,x,socketY,socketZ,ky,kz,.168,.19);
          section(base,pants,x,ky,kz,ankleY,footZ,.141,.145);
          if (detailed) round(base,pants,x,ky,kz,.135,.14,.137);
        } else {
          shape(wheel,base,pants,x,ankleY+.017,footZ,.119,.034,.119,Math.atan2(kz-footZ,ky-ankleY),0,0,.76);
        }
        const shoe=bone(base,x,ankleY,footZ,bike?0:foot.angle,s*rest*.115);
        shape(detailed?trainer:far,shoe,player || (passer && seed%3===0)?0xe5e3dc:ink,0,-.021,.054,.117,.119,.269);
        if (detailed) {
          shape(trainer,shoe,cream,0,-.069,.054,.12,.048,.274);
          if(player) {
            for (const side of sides) {
              round(shoe,ink,side*.054,-.019,.033,.009,.024,.104,-.27);
              round(shoe,0xda7737,side*.055,-.02,-.014,.011,.034,.028);
            }
          }
          round(shoe,0x475460,0,-.026,-.068,.092,.04,.041);
          for (let i=0;i<3;i++) round(shoe,cream,0,.022-i*.007,.075+.021*i,.085,.009,.011);
          if (!bike && !pose.airborne) shadow(bone(base,x,foot.ground,footZ),.235,.45,.05);
        }
        let arm=base,gesture,ax=s*(player?.219:padded?.223:.209);
        let ay=.436,az=.006,ey,ez,hy,hz;
        if (bike) {
          ay=hipY+Math.cos(lean)*.436;
          az=hipZ+Math.sin(lean)*.436;
          hy=1.04;hz=.395;
          const elbow=Math.sqrt(Math.max(0,.314**2/((hy-ay)**2+(hz-az)**2)-.25));
          ey=(ay+hy)/2-(hz-az)*elbow;
          ez=(az+hz)/2+(hy-ay)*elbow;
        } else {
          gesture=window.PixelMotion.armSwing(pose,beat,-s,clock);
          const {upper,lower,run,drive,lag,lift}=gesture;
          // Move the clavicle with the arm. The elbow opens outward behind
          // the body and the hand comes slightly inward across the chest.
          const shrug=.008*lift+.009*run*drive-.006*lag+.003*gesture.breathing;
          const flare=.046+.032*run+.031*Math.max(0,-drive);
          const inward=.066+.064*run+.035*drive;
          arm=bone(torso,ax,ay+shrug,az+.017*drive-.008*lag,0,-s*inward,s*flare);
          ax=ay=az=0;
          ey=-.295*Math.cos(upper);
          ez=.295*Math.sin(upper);
          hy=ey-.302*Math.cos(lower);
          hz=ez+.302*Math.sin(lower);
        }
        const sleeve=player ? 0xe2e5df : (winter || seed%3) ? shirt : skin;
        const seamless=close && sleeve!==skin && cloth.limb(arm,true,s,sleeve,ax,ay,az,ey,ez,hy,hz,player?shirt:null,padded,padded && coatIndex===2);
        if (!seamless) {
          section(arm,player ? sleeve : shirt,ax,ay,az,ey,ez,padded?.167:.13,padded?.181:.146);
          section(arm,sleeve,ax,ey,ez,hy*.86+ey*.14,hz*.86+ez*.14,padded?.146:.111,padded?.151:.12);
        }
        const angle=Math.atan2(ez-hz,ey-hy)-(gesture?.wrist||0);
        const grip=gesture?.grip??.8;
        round(arm,skin,ax,hy+.009,hz,.069,.11,.083,angle);
        if (detailed) {
          if (seamless && bike) round(arm,sleeve,ax*.936,ay-.018,az,.141,.156,.154);
          if (!seamless) {
            round(arm,player ? sleeve : shirt,ax-s*.012,ay-.023,az,.142,.149,.156,0,0,s*.4);
            round(arm,sleeve,ax,ey,ez,.111,.119,.119);
          }
          if (sleeve!==skin) shape(wheel,arm,shirt,ax,hy*.8+ey*.2,hz*.8+ez*.2,.093,.044,.094,angle,0,0,.76);
          const palm=bone(arm,ax,hy,hz,angle,s*.22*grip,s*(gesture?.deviation||0));
          round(palm,skin,-s*.026,.012,.025,.036,.075,.034,-.31);
          for (let j=0;j<4;j++) {
            const curl=grip*(.83+.056*j);
            round(palm,skin,-s*(.007+.014*curl),-.044+.004*Math.abs(j-2)+.011*curl,.026-j*.017,
              .029,.069-.006*Math.abs(j-2),.022,-.09,0,-s*(.18+curl));
          }
          if (player && s===1) {
            shape(wheel,palm,ink,0,.031,0,.075,.021,.084);
            shape(block,palm,0x596a74,.033,.031,0,.012,.035,.035);
          }
        }
      }
    }

    function cat(base, a, pose, time) {
      const fur = a.entity?.color || 0xe39c5c;
      const clock = time + pose.seed % 13;
      const bob = 0.012 * pose.weight * Math.cos(2 * pose.phase);
      const body = bone(base, 0, 0.232 + bob, 0);
      shadow(base, 0.59, 0.92);
      shape(block, body, fur, 0, 0, 0, 0.236, 0.217, 0.452);
      shape(block, body, cream, 0, -0.024, 0.185, 0.194, 0.184, 0.107);
      if (a.entity?.found) {
        shape(block, body, 0x2697a0, 0, 0.065, 0.187, 0.241, 0.046, 0.155);
        shape(block, body, gold, 0, 0.036, 0.267, 0.038, 0.039, 0.024);
      }
      for (const side of sides) {
        for (const end of sides) {
          const cycle = pose.phase + (side === end ? Math.PI : 0);
          const step = Math.sin(cycle) * pose.weight;
          const lift = Math.max(0, Math.cos(cycle)) * 0.065 * pose.weight;
          const z = end * 0.147, foot = z + step * 0.074;
          bar(base, fur, side * 0.072, 0.184 + bob, z, 0.045 + lift, foot, 0.078, 0.089);
          shape(block, base, cream, side * 0.072, 0.03 + lift, foot + 0.01, 0.084, 0.06, 0.105);
        }
      }
      const head = bone(body, 0, 0.146, 0.205, 0.04 * Math.sin(clock * 2.4), Math.sin(clock * 1.23) * (1 - pose.weight) * 0.46);
      shape(block, head, fur, 0, 0, 0, 0.283, 0.226, 0.224);
      for (const s of sides) {
        shape(ear, head, fur, s * 0.089, 0.133, -0.009, 0.143, 0.126, 0.161, -0.12, 0, -s * 0.22);
        if (detailed) {
          shape(ear, head, 0xe18e83, s * 0.089, 0.126, 0.027, 0.085, 0.086, 0.099, -0.12, 0, -s * 0.22);
          shape(block, head, ink, s * 0.073, -0.003, 0.111, 0.031, clock % 3.84 < 0.1 ? 0.009 : 0.039, 0.013);
          shape(block, head, cream, s * 0.027, -0.048, 0.116, 0.071, 0.051, 0.041);
          shape(box, head, fur, s * 0.035, 0.082, 0.11, 0.014, 0.041, 0.009, 0, 0, s * 0.1, 0.53);
          for (const n of sides) shape(box, head, 0x654e44, s * 0.118, -0.055 + n * 0.011, 0.117,
            0.117, 0.004, 0.005, 0, 0, s * n * 0.13);
          shape(block, body, fur, 0, 0.085, -0.06 + s * 0.063, 0.21, 0.057, 0.044, 0, 0, 0, 0.62);
        }
      }
      shape(block, head, 0xb45852, 0, -0.027, 0.139, 0.035, 0.021, 0.012);
      let tail = bone(body, 0, 0.029, -0.19, -0.93 - pose.weight * 0.22, 0.46 * Math.sin(clock * 2.6));
      for (let i = 0; i < 5; i++) {
        shape(block, tail, i === 4 ? cream : fur, 0, 0.04, 0, 0.065, 0.103, 0.065, 0, 0, 0, i % 2 ? 0.62 : 1);
        tail = bone(tail, 0, 0.081, 0, i === 3 ? -0.67 : 0.385, 0, Math.sin(clock * 2.6 - i * 0.38) * 0.142);
      }
    }

    function car(base, a, pose) {
      const paint = a.entity?.color || 0x7998a6;
      const hatch = pose.seed % 2 === 1;
      const roof = hatch ? 1.511 : 1.397;
      shadow(base, 3.02, 5.92);
      shape(box,base,ink,0,.406,0,1.49,.34,3.96);
      shape(body,base,paint,0,0,0,1,1,1);
      shape(cabin, base, 0x304e64, 0, (roof + 0.92) / 2, -0.155, 1.705, roof - 0.92, hatch ? 2.85 : 2.65);
      shape(block, base, paint, 0, roof, -0.264, 1.493, 0.106, hatch ? 1.89 : 1.757);
      shape(box,base,ink,0,.538,2.015,.977,.212,.03);
      if(detailed) {
        shape(box,base,ink,0,.383,2.022,1.26,.057,.033);
        shape(box,base,ink,0,.755,-2.019,.83,.061,.023);
        shape(box,base,0xb1b7b6,0,.656,2.028,.94,.027,.024);
        shape(box,base,0x394247,0,.346,-2.013,1.38,.108,.024);
      }
      for (const side of sides) {
        // Parked cars reflect ambient light without glowing at night.
        const light=a.moving?lamp:box;
        shape(light,base,a.moving?0xffefba:0xbfcad0,side*.593,.672,1.982,.368,.081,.111,0,side*.063);
        shape(light,base,a.moving?0xe64a3d:0xa22d33,side*.593,.742,-1.961,.396,.122,.141,0,-side*.09);
        for (const end of sides) {
          shape(wheel, base, 0x232838, side * 0.822, 0.321, end * 1.267, 0.644, 0.238, 0.644, 0, 0, Math.PI / 2);
          if (detailed) {
            shape(wheel, base, 0xc4d0cf, side * 0.822, 0.321, end * 1.267, 0.409, 0.257, 0.409, 0, 0, Math.PI / 2);
            shape(wheel,base,0x343e48,side*.945,.321,end*1.267,.337,.024,.337,0,0,Math.PI/2);
            if(close) {
              for(let i=0;i<3;i++) shape(box,base,0xc0c6c9,side*.963,.321,end*1.267,.019,.038,.35,pose.roll+i*Math.PI/3);
            }
            shape(wheel,base,0x828c94,side*.972,.321,end*1.267,.108,.028,.108,0,0,Math.PI/2);
            shape(block, base, ink, side * 0.894, 0.834, end * 0.521 - 0.362, 0.029, 0.047, 0.166);
          }
        }
        if (detailed) {
          shape(block, base, paint, side * 0.939, 1.026, 0.778, 0.217, 0.119, 0.179);
          shape(box,base,0x255b90,0,.548,side*2.042,.422,.109,.026);
          shape(box,base,0x171e25,side*.797,(roof+.918)/2,-.19,.049,roof-.9,.094,0,0,side*.21);
          shape(box,base,0x39434c,side*.865,.314,0,.033,.092,1.79);
          if(close) {
            shape(box,base,0x344455,side*.896,.616,-.19,.011,.546,.011);
            shape(box,base,0x87979d,side*.848,.953,-.191,.023,.024,hatch?2.54:2.36);
          }
          shape(box, base, paint, side * 0.786, (roof + 0.94) / 2, -0.239,
            0.076, roof - 0.906, 0.129, 0, 0, side * 0.223);
        }
      }
    }

    const bounds = new T.Sphere();
    function update({ actors, dt, time, camera, frustum, season }) {
      faceClock.value=time;
      for (const b of batches) b.mesh.count = 0;
      const delta = Math.max(0, Math.min(0.1, dt || 0));
      const blend = 1 - Math.exp(-delta * 14);
      for (const a of actors) {
        const key = a.id;
        let pose = poses.get(key);
        if (!pose) {
          const seed = seedFor(key);
          pose = { seed, phase: a.kind === 'player' ? 0 : (seed % 97) * TAU / 97,
            weight: 0, speed: 0, stride: 1.4, roll: 0, detailed: true };
          poses.set(key, pose);
        }
        const isCar = a.kind === 'car', isCat = a.kind === 'cat', player = a.kind === 'player';
        const size = player || isCar || isCat || a.cycling ? 1 : 0.928 + (pose.seed % 12) * 0.011;
        const limit = (isCar ? 48 : isCat ? 17 : 23) + (pose.detailed ? 3 : 0);
        const rangeSq = camera ? camera.position.distanceToSquared(a) : 0;
        detailed = pose.detailed = player || a.highlight || rangeSq <= limit * limit;
        close=player || rangeSq<10*10;
        // Reuse the actual pose, backpack, gait, jumps and pedal strokes.
        // Keep cloth and face detail out of the first-person render pass.
        shadowOnly=player && a.shadowOnly;
        if(shadowOnly) close=detailed=false;
        const speed = a.moving ? Math.abs(a.speed ?? (isCar ? 8 : 1.4)) : 0;
        if (isCar || isCat) {
          pose.speed += (speed - pose.speed) * blend;
          pose.weight += ((speed > .025 ? 1 : 0) - pose.weight) * blend;
          pose.phase=(pose.phase+TAU*delta*Math.min(3.6,pose.speed/.32))%TAU;
        } else if (a.gait) {
          // The first-person camera and audio advance the very same stride
          // even while the player's third-person body is outside the view.
          Object.assign(pose,a.gait);
        } else {
          // Stride lengths are in rig metres. A shorter pedestrian covers
          // less ground per step at a given phase rate.
          window.PixelMotion.gait(pose,delta,speed/size,a.cycling);
        }
        const rollingSpeed = a.cycling ? window.PixelMotion.cadence(speed,true)*3.7 : speed;
        pose.roll = (pose.roll + delta * rollingSpeed / 0.321) % TAU;
        // Advance poses even when the actor is offscreen, without building its parts.
        if (frustum && !player) {
          bounds.center.set(a.x, a.y + 1, a.z);
          bounds.radius = isCar ? 4 : 2.5;
          if (!frustum.intersectsSphere(bounds)) continue;
        }
        cursor = 0;
        const base = bone(null, a.x, a.y, a.z, 0, a.yaw || 0, 0, size);
        if (isCar) car(base, a, pose);
        else if (isCat) cat(base, a, pose, time);
        else person(base, a, pose, time, season==='winter');
        if (a.highlight) {
          const span = (isCat ? 0.9 : 1.32) + 0.04 * Math.sin(time * 4);
          shape(ring, base, gold, 0, 0.048, 0, span, span, 1, -Math.PI / 2);
        }
      }
      cloth.finish();
      for (const { mesh } of batches) {
        mesh.visible = mesh.count > 0;
        if (!mesh.visible) continue;
        for (const attr of [mesh.instanceMatrix, mesh.instanceColor]) {
          attr.clearUpdateRanges();
          attr.addUpdateRange(0, mesh.count * attr.itemSize);
          attr.needsUpdate = true;
        }
      }
    }

    function dispose() {
      scene.remove(root);
      for (const b of batches) {
        b.mesh.dispose();
        b.geometry.dispose();
      }
      cloth.dispose();
      for (const material of [matte, bright, shadowMat, skinMat, weave, hairMat, caster]) material.dispose();
      shadowMap.dispose();
      colors.clear();
      poses.clear();
    }
    return { update, dispose };
  }

  window.PixelActors3D = { create };
})();
