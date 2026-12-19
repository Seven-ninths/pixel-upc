// Near-field student meshes. Sizes are in metres and +Z faces forward.
// Each sculpt is shared by all students. The outlines stay three-dimensional
// as the camera moves from the shoulder to the side of the face.
(() => {
  'use strict';
  const circle=Math.PI*2;
  const bell=x=>Math.exp(-x*x);
  function rings(T,levels,segments,sample) {
    const p=[],rgb=[],idx=[];
    for(let i=0;i<=levels;i++) {
      for(let j=0;j<segments;j++) {
        const [x,y,z,tint]=sample(i/levels,j*circle/segments);
        p.push(x,y,z);
        rgb.push(...tint);
        if (!i) continue;
        const a=(i-1)*segments+j,b=(i-1)*segments+(j+1)%segments;
        idx.push(a,b,a+segments,b,b+segments,a+segments);
      }
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(p,3));
    g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }

  // Interpolate cross-sections of the jaw, zygoma, forehead and back of
  // the cranium. A flatter anterior arc gives the nose and eyes room.
  function sculpt(T) {
    const profile=[
      [-109,3,63,60],[-105,23,82,27],[-97,36,89,0],[-87,49,92,-24],
      [-73,59,92,-45],[-57,65,94,-62],[-41,70,94,-79],[-25,76,93,-93],
      [-10,78,92,-99],[2,77,93,-103],[13,77,96,-105],[33,79,95,-104],
      [51,78,90,-100],[74,70,77,-87],[96,53,55,-65],[112,27,29,-39],[117,2,-3,-5],
    ];
    return rings(T,54,56,(v,a)=>{
      const y=v*226-109;
      let i=1;
      while(i<profile.length-1 && profile[i][0]<y) i++;
      const l=profile[i-1],r=profile[i],t=(y-l[0])/(r[0]-l[0]);
      const mix=k=>l[k]+(r[k]-l[k])*t;
      const x=Math.sin(a)*mix(1),n=Math.cos(a),u=Math.abs(x);
      const front=mix(2),back=mix(3);
      let z=(front+back)*.5+(front-back)*.5*(n>0 ? Math.pow(n,.72) : n);
      let tint=.96+.04*Math.cos(a);
      if (n>0) {
        const socket=bell((u-31)/19)*bell((y-1)/10);
        const ridge=bell((u-31)/25)*bell((y-14)/7);
        const cheek=bell((u-39)/19)*bell((y+22)/15);
        const nose=bell(x/11)*bell((y+22)/25);
        const tip=bell(x/13)*bell((y+31)/8);
        const mouth=bell(x/24)*bell((y+60)/8);
        z+=-6.9*socket+2.4*ridge+4.5*cheek+15*nose+9.1*tip+2.8*mouth;
        tint-=.27*socket+.26*bell((y+40)/4)*bell(x/15)+.12*bell((y+72)/4)*bell(x/21);
        tint+=.095*ridge+.075*cheek;
        tint*=1-.26*bell((u-11)/5)*bell((y+21)/15)+.19*bell(x/5)*bell((y+17)/18);
        tint*=1-.22*bell((y-42)/15)*front/96;
      }
      tint*=.66+.34*Math.min(1,(y+110)/20);
      return [x*.001,y*.001,z*.001,[tint,tint,tint]];
    });
  }

  // Eyelids, brows, lip edges and soft skin gradients follow the curved
  // surface in head space. Nothing faces the screen or tracks the camera.
  function skinMaterial(T,clock) {
    const skin=new T.MeshStandardMaterial({roughness:.63,vertexColors:true});
    skin.onBeforeCompile=shader=>{
      shader.uniforms.faceTime=clock;
      shader.vertexShader='varying vec3 portrait; varying float delay;\n'+shader.vertexShader.replace(
        '#include <begin_vertex>','#include <begin_vertex>\nportrait=position*1000.; delay=instanceColor.r*11.;');
      shader.fragmentShader=`
        varying vec3 portrait;
        varying float delay;
        uniform float faceTime;
        float oval(vec2 p,vec2 radii,float blur) {
          return 1.-smoothstep(1.-blur,1.+blur,length(p/radii));
        }
        `+shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        float x=abs(portrait.x), y=portrait.y;
        float aa=clamp(.38*fwidth(y),.48,3.5);
        if(portrait.z>34.) {
          vec3 tone=diffuseColor.rgb;
          float cheek=oval(vec2(x-40.,y+24.),vec2(24.,17.),.74);
          tone*=mix(vec3(1.),vec3(1.045,.84,.83),cheek*.64);
          tone*=1.-.13*oval(vec2(x-31.,y+5.),vec2(19.,5.8),.96);
          tone*=1.-.16*oval(vec2(x-14.,y+33.),vec2(3.6,5.),.81);
          tone*=1.+.16*oval(vec2(x,y+30.),vec2(6.8,3.8),.93);
          tone*=1.-.14*oval(vec2(x,y+48.),vec2(4.,6.),.85);
          float u=(x-31.)/15.1;
          float arc=max(0.,1.-u*u);
          float brow=17.6+2.8*arc-1.9*u;
          float browLine=1.-smoothstep(2.15-aa,2.9+aa,abs(y-brow)+max(u,0.)*1.32);
          browLine*=1.-smoothstep(.98,1.32,abs(u));
          tone=mix(tone,vec3(.026,.017,.016),browLine*.92);
          float blink=smoothstep(.0,.091,abs(mod(faceTime+delay,4.18)-.14));
          float h=blink*pow(arc,.71);
          float v=y-.4-u*1.45;
          float lid=5.1*h;
          float eye=(1.-smoothstep(lid-aa,lid+aa,abs(v-.64*h)))*step(abs(u),1.);
          float pupil=length(vec2((x-30.)*.95,v-.44));
          vec3 iris=mix(vec3(.028,.016,.011),vec3(.48,.445,.413),smoothstep(5.1-aa,5.8+aa,pupil));
          iris*=.5+.5*smoothstep(0.,3.6,pupil);
          iris+=vec3(.58)*oval(vec2(x-28.,v-1.8),vec2(1.2),.76);
          tone=mix(tone,iris,eye);
          float lidLine=1.-smoothstep(.72-aa,1.03+aa,abs(v-lid-.56*h));
          tone=mix(tone,vec3(.052,.026,.022),lidLine*(1.-smoothstep(.82,1.12,abs(u))));
          tone*=1.-.17*(1.-smoothstep(.0,1.+aa,abs(v-lid-3.7)))*arc;
          tone*=1.-.72*oval(vec2(x-8.,y+37.),vec2(3.3,1.6),.56);
          float lip=y+60.-.0042*x*x;
          float lips=oval(vec2(x,lip),vec2(21.,5.1),.32);
          tone=mix(tone,tone*vec3(.84,.48,.56),lips);
          tone*=1.-.58*(1.-smoothstep(.35,1.4+aa,abs(lip)))*(1.-smoothstep(17.,23.,x));
          tone*=1.-.12*oval(vec2(x-21.,lip+.35),vec2(2.7,2.),.66);
          diffuseColor.rgb=tone;
        }`);
      shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
        float broad=dot(normal,normalize(vec3(-.54,.67,.48)));
        outgoingLight*=.79+.33*broad;
        outgoingLight+=diffuseColor.rgb*(.042+.19*max(0.,broad));
        #include <opaque_fragment>`);
    };
    return skin;
  }

  // Layered short hair with a swept part, a tapered nape and relief across
  // the locks. Longer styles share the scalp and attach behind the ears.
  function hair(T) {
    return rings(T,27,112,(v,a)=>{
      const front=(Math.cos(a)+1)*.5;
      const fringe=Math.pow(front,5);
      const phase=a+(.49+.56*front)*v+.128*Math.sin(a*2+v*3.2);
      const wave=Math.sin(phase*14)+.48*Math.sin(phase*31+.4);
      const edge=-.061+.061*front+.042*fringe+.0054*wave+.014*Math.sin(a*4)*fringe;
      const angle=Math.asin(edge/.132)*(1-v)+1.569*v;
      const rad=Math.cos(angle);
      const volume=(1+.031*wave+.086*Math.sin(2.9*v)*front)*(1-.102*Math.pow(1-v,6)*(1-front));
      const x=.093*rad*Math.sin(a)*volume-.011*v*v;
      const z=.118*rad*Math.cos(a)*volume-.004-.004*(1-v)*(1-front);
      const y=.134*Math.sin(angle)+(.0037*Math.sin(phase*17)+.007*Math.cos(a+1.3))*Math.sin(v*Math.PI);
      const light=(1.09+.38*wave+.27*Math.sin(phase*39))*(.72+.62*v);
      return [x,y,z,[light,light*.985,light*.96]];
    });
  }

  // Shoulder webbing follows the chest, turns over the collar and ends in
  // the top seam of the pack. Both ends remain attached during the gait.
  function strap(T,side) {
    const spine=new T.CatmullRomCurve3([
      [.136,.148,-.155],[.171,.122,-.053],[.178,.121,.071],
      [.145,.177,.112],[.126,.279,.129],[.112,.379,.137],[.118,.45,.123],
      [.129,.495,.082],[.133,.506,.018],[.126,.494,-.086],[.107,.419,-.16]
    ].map(([x,y,z])=>new T.Vector3(x*side,y,z)));
    const axis=new T.Vector3(),across=new T.Vector3(),normal=new T.Vector3();
    return rings(T,34,12,(t,a)=>{
      const center=spine.getPoint(t);
      spine.getTangent(t,axis);
      const top=Math.max(0,1-Math.abs(t-.791)*7.5);
      const out=Math.max(0,1-t*2.6);
      normal.set(side*(.21+.81*out),top*1.49,Math.max(-1,Math.min(1,(.78-t)*9))*(1-out));
      across.crossVectors(axis,normal).normalize();
      normal.crossVectors(across,axis);
      const u=Math.sin(a);
      const x=Math.sign(u)*Math.pow(Math.abs(u),.55);
      const z=Math.cos(a);
      center.addScaledVector(across,(t<.32 ? .012:.023)*x);
      center.addScaledVector(normal,.009*Math.sign(z)*Math.pow(Math.abs(z),.58));
      const light=Math.abs(x)>.88 ? .4 : t<.3 ? .55 : .97;
      return [center.x,center.y,center.z,[light,light,light]];
    });
  }

  function textile(T) {
    const cloth=new T.MeshStandardMaterial({roughness:.9,vertexColors:true});
    cloth.onBeforeCompile=shader=>{
      // Normal response from the sky and a soft edge highlight. The weave is
      // attenuated with distance to avoid aliasing on moving students.
      shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
        float skyLight=dot(normal,normalize(vec3(-.51,.75,.41)));
        float rim=pow(1.-abs(dot(normal,normalize(vViewPosition))),3.);
        float fiber=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5;
        outgoingLight*=.825+.29*skyLight+.112*fiber*(1.-smoothstep(1.5,5.,length(vViewPosition)));
        outgoingLight+=diffuseColor.rgb*(.065+.28*rim);
        #include <opaque_fragment>`);
    };
    return cloth;
  }

  // A bent textile tube connects each pair of bones, eliminating visible
  // seams at the elbows and knees. Limit this pass to close students.
  const leg=[
    [-.065,.47,.48],[.02,.94,.98],[.23,1,.99],[.48,.94,.93],[.74,.85,.79],
    [.81,.88,.83],[.87,.81,.79],[.94,.86,.81],[1,.81,.76],[1.08,.8,.73],
    [1.14,.75,.69],[1.28,.82,.78],[1.48,.8,.73],[1.68,.71,.68],
    [1.77,.73,.7],[1.81,.69,.66],[1.87,.76,.71],[1.93,.69,.66],[1.966,.69,.65],[1.969,.48,.45]
  ];
  const arm=[
    [-.187,.24,.24],[-.145,.68,.68],[-.07,.95,.94],[.08,1,.99],[.32,.96,.96],
    [.59,.91,.91],[.77,.87,.87],[.84,.91,.9],[.91,.83,.84],[1,.86,.84],
    [1.09,.8,.79],[1.15,.87,.85],[1.25,.81,.83],[1.51,.75,.78],
    [1.62,.78,.76],[1.68,.73,.74],[1.74,.79,.78],[1.78,.63,.61],[1.84,.62,.61],[1.844,.39,.36]
  ];
  function clothing(T,root,material) {
    const count=14, rows=leg.length, capacity=40;
    const g=new T.BufferGeometry(),idx=[];
    const pos=new T.BufferAttribute(new Float32Array(rows*count*capacity*3),3);
    const color=new T.BufferAttribute(new Float32Array(pos.array.length),3);
    const normal=new T.BufferAttribute(new Float32Array(pos.array.length),3);
    for (const [key,attr] of [['position',pos],['normal',normal],['color',color]]) {
      g.setAttribute(key,attr.setUsage(T.DynamicDrawUsage));
    }
    const cos=[],sin=[];
    for(let j=0;j<count;j++) {
      cos.push(Math.cos(circle*j/count));sin.push(Math.sin(circle*j/count));
    }
    for(let n=0;n<capacity;n++) for(let r=1;r<rows;r++) for(let j=0;j<count;j++) {
      const first=(n*rows+r-1)*count,a=first+j,b=first+(j+1)%count;
      idx.push(a,a+count,b,b,a+count,b+count);
    }
    g.setIndex(idx);
    const mesh=new T.Mesh(g,material);
    mesh.castShadow=mesh.receiveShadow=true;
    mesh.frustumCulled=false;
    mesh.name='连贯的衣袖与裤管';
    root.add(mesh);
    let used=0;
    const point=new T.Vector3(),u=new T.Vector3(),v=new T.Vector3(),w=new T.Vector3();
    const tint=new T.Color();
    function limb(matrix,isArm,side,paint,x,y,z,my,mz,ey,ez) {
      if(used>=capacity) return false;
      const profile=isArm?arm:leg;
      const start=used++*count*rows;
      const a=Math.atan2(z-mz,y-my),b=Math.atan2(mz-ez,my-ey);
      const bend=Math.atan2(Math.sin(b-a),Math.cos(b-a));
      const radius=isArm ? .076:.09,depth=isArm ? .08:.099;
      tint.set(paint);
      for(let r=0;r<rows;r++) {
        const [t,wide,deep]=profile[r];
        const roll=a+bend*Math.max(0,Math.min(1,(t-.79)/.42));
        const c=Math.cos(roll),s=Math.sin(roll);
        const cy=t<=1?y+t*(my-y):my+(t-1)*(ey-my);
        const cz=t<=1?z+t*(mz-z):mz+(t-1)*(ez-mz);
        const cx=x+side*(isArm?-.019*Math.max(0,1-t*2):-.009*(1-t*.5));
        const fold=Math.abs(t-1)<.24 || t>1.56 ? 1 : .46;
        for (let j=0;j<count;j++) {
          const id=start+r*count+j;
          const ripple=Math.sin(j*1.35+r*.92+side)*fold;
          const inside=cos[j]*Math.sign(bend);
          const pinch=1-.27*Math.max(0,inside)*Math.abs(bend)*Math.max(0,1-Math.abs(t-1)*3.5);
          const dz=cos[j]*depth*deep*(1+.049*ripple)*pinch;
          const offset=.0041*ripple;
          point.set(cx+sin[j]*radius*wide*(1+.036*ripple),cy-s*dz+c*offset,cz+c*dz+s*offset).applyMatrix4(matrix);
          pos.setXYZ(id,point.x,point.y,point.z);
          const light=(.91+.11*ripple)*(r>16 ? .77:1)*(1-.19*Math.max(0,-side*sin[j]))*(r===0 ? .73:1);
          color.setXYZ(id,tint.r*light,tint.g*light,tint.b*light);
        }
      }
      for(let r=0;r<rows;r++) for(let j=0;j<count;j++) {
        const row=start+r*count,i=row+j;
        u.fromBufferAttribute(pos,i+(r<rows-1?count:0)).sub(w.fromBufferAttribute(pos,i-(r?count:0)));
        v.fromBufferAttribute(pos,row+(j+1)%count).sub(w.fromBufferAttribute(pos,row+(j+count-1)%count));
        u.cross(v).normalize();
        normal.setXYZ(i,u.x,u.y,u.z);
      }
      return true;
    }
    function finish() {
      mesh.visible=used>0;
      g.setDrawRange(0,used*count*(rows-1)*6);
      if (!used) return;
      for (const attr of [pos,color,normal]) {
        attr.clearUpdateRanges();
        attr.addUpdateRange(0,used*rows*count*3);
        attr.needsUpdate=true;
      }
      used=0;
    }
    return {limb,finish,dispose(){g.dispose();}};
  }
  window.PixelPortrait={sculpt,skinMaterial,hair,clothing,textile,strap};
})();
