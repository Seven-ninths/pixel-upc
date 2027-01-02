// Reproject road surfaces from the playable map onto the model, in metres.
// Use shared geometry and repeating materials to keep close-ups sharp.
(() => {
  'use strict';

  // Rounded strips on Guanghua Avenue. Shared by the ground shader,
  // kerb profiles and grass placement. All dimensions are in metres.
  const medians=[
    {from:56.3,to:136.35,r:8.23,a:3.3,b:2.45,start:56,end:138},
    {from:235.25,to:322.36,r:8.11,a:1,b:.62,start:235,end:323},
  ];
  function centerAt(m,n) {
    const t=Math.min(1,Math.max(0,(n-m.start)/(m.end-m.start)));
    return m.a+(m.b-m.a)*t*t*(3-2*t);
  }
  function vergeAt(m,x,n) {
    return Math.hypot(x-centerAt(m,n),n-Math.max(m.from,Math.min(m.to,n)))-m.r;
  }
  function vergeShader(m) {
    const f=v=>v.toFixed(3);
    return `length(vec2(uv.x-mix(${f(m.a)},${f(m.b)},smoothstep(${f(m.start)},${f(m.end)},uv.y)),
      uv.y-clamp(uv.y,${f(m.from)},${f(m.to)})))-${f(m.r)}`;
  }

  function avenueDetail(T,scene,world,sky,textures,courts) {
    let seed=721;
    const rnd=()=>(seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296;
    const at=(x,y,n)=>window.PixelAvenue.point(T,world,x,y,n);
    const points=[],colors=[],indices=[];
    const patches=new Map();
    for(const m of medians) {
      const side=m.to-m.from,arc=Math.PI*m.r,perimeter=2*(side+arc);
      // Sample both semicircles and both long sides with the same parameter.
      function rim(s,offset,height) {
        let x,y;
        const r=m.r+offset;
        if(s<side) { x=r; y=m.from+s; }
        else if(s<side+arc) {
          const a=(s-side)/m.r;
          x=r*Math.cos(a); y=m.to+r*Math.sin(a);
        } else if(s<2*side+arc) {x=-r; y=m.to-(s-side-arc);}
        else {
          const a=(s-2*side-arc)/m.r;
          x=-r*Math.cos(a); y=m.from-r*Math.sin(a);
        }
        return at(x+centerAt(m,y),height,y);
      }
      const blocks=Math.round(perimeter/.96);
      const profile=[[-.02,-.01,.54],[-.02,.079,.85],[-.003,.094,1.06],
        [.179,.094,1],[.198,.075,.94],[.198,.028,.64],[.198,-.008,.43]];
      for(let i=0;i<blocks;i++) {
        const start=points.length/3,tone=.84+.16*rnd();
        for(const t of [i,i+.019,i+.5,i+.981,i+1]) {
          const bevel=t===i || t===i+1;
          for(const [radius,height,shade] of profile) {
            const p=rim(perimeter*t/blocks,radius,height-(bevel ? .009 : 0));
            points.push(p.x,p.y,p.z);
            const c=tone*shade*(bevel ? .55 : 1);
            colors.push(c,c*.975,c*.915);
          }
        }
        for(let j=0;j<4;j++) for(let k=0;k<profile.length-1;k++) {
          const a=start+j*profile.length+k,b=a+profile.length;
          indices.push(a,a+1,b,b,a+1,b+1);
        }
      }
      // Clip every tuft to its existing lawn. Use small spatial batches to
      // cull offscreen grass without rebuilding buffers when the player moves.
      for(let n=m.from-m.r;n<m.to+m.r;n+=.23) for(let x=-8;x<12;x+=.23) {
        const u=x+.23*rnd(),v=n+.23*rnd();
        if(vergeAt(m,u,v)>-.21) continue;
        const key=Math.floor(u/9)+':'+Math.floor(v/9);
        if(!patches.has(key)) patches.set(key,[]);
        const vigor=.74+.14*Math.sin(u*2+v)+.12*Math.sin(v*3.3-u*.6);
        patches.get(key).push({p:at(u,-.009,v),angle:rnd()*6.283,
          size:(.68+.66*rnd())*vigor,tone:.71+.41*rnd()});
      }
    }
    const border=new T.BufferGeometry();
    border.setAttribute('position',new T.Float32BufferAttribute(points,3));
    border.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    border.setIndex(indices);
    border.computeVertexNormals();
    const stone=new T.MeshLambertMaterial({vertexColors:true,color:0xbdbcb5,side:T.DoubleSide});
    stone.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,{stoneMap:{value:textures.stone},wet:sky.wet});
      shader.vertexShader='varying vec3 site;\n'+shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\nsite=position;');
      shader.fragmentShader='varying vec3 site;uniform sampler2D stoneMap;uniform float wet;\n'+
        shader.fragmentShader.replace('#include <color_fragment>',`
          #include <color_fragment>
          float grain=texture2D(stoneMap,site.xz*.93+site.y).r;
          diffuseColor.rgb*=(.76+.46*grain)*(1.-.26*wet);
        `);
    };
    const kerb=new T.Mesh(border,stone);
    kerb.name='光华大道 · 绿化带边缘';
    kerb.receiveShadow=true;
    scene.add(kerb);

    // The lawn is made of bent blades, with the lower, darker portion
    // inside the tuft. Give each clump several fine low shoots.
    const blades=[],tints=[],bladeIndices=[];
    for(let i=0;i<9;i++) {
      const a=2.4*i,c=Math.cos(a),s=Math.sin(a);
      const y=(.049+.075*rnd())*(i>=6?.59:1),lean=.043+.073*rnd();
      const x=.023*c,z=.023*s,w=.0041+.0029*Math.cos(i*5.6),k=blades.length/3;
      if(i>=6) {
        // Short shoots below the main blades need only one triangle.
        blades.push(x+w*s,0,z-w*c,x-w*s,0,z+w*c,x+c*lean,y,z+s*lean);
        tints.push(.26,.32,.18,.33,.39,.22,.95,1,.73);
        bladeIndices.push(k,k+1,k+2);
        continue;
      }
      for(const [side,h,f,t] of [[-1,0,0,.32],[1,0,0,.46],[-.65,.72,.32,.96],[.64,.68,.39,.72],[0,1,1,1.23]]) {
        blades.push(x+c*lean*f-side*w*s,y*h,z+s*lean*f+side*w*c);
        tints.push(t*(.82+.19*h),t,t*(.57+.21*h));
      }
      bladeIndices.push(k,k+1,k+2,k+2,k+1,k+3,k+2,k+3,k+4);
    }
    const tuft=new T.BufferGeometry();
    tuft.setIndex(bladeIndices);
    tuft.setAttribute('position',new T.Float32BufferAttribute(blades,3));
    tuft.setAttribute('color',new T.Float32BufferAttribute(tints,3));
    tuft.setAttribute('normal',new T.Float32BufferAttribute(blades.map((_,i)=>i%3===1?1:0),3));
    const breeze={value:0},range={value:0};
    const leaf=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
    leaf.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,{grassTime:breeze,grassLimit:range,wet:sky.wet});
      shader.vertexShader='uniform float grassTime,grassLimit;\n'+shader.vertexShader.replace(
        '#include <begin_vertex>',`
          #include <begin_vertex>
          vec3 ground=instanceMatrix[3].xyz;
          float weight=1.-smoothstep(grassLimit*.62,grassLimit,distance(cameraPosition,ground));
          transformed.y*=weight;
          float breeze=sin(grassTime+ground.x*1.92+ground.z*.49);
          transformed.x+=transformed.y*.19*breeze;
          transformed.z+=transformed.y*.094*sin(1.7*grassTime-ground.z*.56);
        `);
      shader.fragmentShader='uniform float wet;\n'+shader.fragmentShader.replace(
        '#include <color_fragment>','#include <color_fragment>\ndiffuseColor.rgb*=1.-.18*wet;').replace(
        '#include <normal_fragment_begin>','#include <normal_fragment_begin>\nnormal=normalize(mat3(viewMatrix)*vec3(0.,1.,0.));');
    };
    const groups=[],matrix=new T.Matrix4(),size=new T.Vector3(),color=new T.Color();
    // A single grass patch behind the stone seat shares the existing
    // tuft geometry and view-distance fade. Keep the path and paving bare.
    if(courts?.eastWalk) {
      const {terrace:b}=courts.eastWalk,strip=[];
      for(let i=0;i<3650;i++) {
        const x=b.x+(2*rnd()-1)*(b.halfWidth-.13),n=b.n+(2*rnd()-1)*(b.halfLength-.13);
        const clump=Math.sin(x*2.14+n)*Math.sin(n*3.7);
        const tall=((x-b.x)/2.18)**2+((n-b.n-.61)/1.08)**2<1+.19*clump;
        const h=tall?2.73+rnd()*.72+.36*clump:.65+rnd()*.48+clump*.33;
        strip.push({p:at(x,b.height-.018,n),angle:6.283*rnd(),size:h,width:tall?.84:1.17,
          tone:.69+.4*rnd()+clump*.12,straw:tall?.16:.09});
      }
      patches.set('seat',strip);
      for(let j=0;j<3;j++) {
        const rough=[],annex=courts.eastWalk.annex;
        // Group short blades around the stems, with straw tips and gaps
        // that expose the soil. Keep each tuft off the cross path.
        for(let i=0;i<(j?940:1560);i++) {
          const x=97.8+j*10.8+rnd()*10.7,n=561.4+rnd()*9.88;
          if(annex && Math.abs(x-annex.x)<annex.halfWidth+.19 && Math.abs(n-annex.n)<annex.halfLength+.19) continue;
          const clump=.48+.28*Math.sin(x*.87+n*.23)+.24*Math.cos(n*1.32)+.13*Math.sin(x*3-n*1.49);
          if(Math.abs(x-114.2)<2.91 || clump<.12) continue;
          rough.push({p:at(x,-.006,n),angle:6.283*rnd(),size:.42+rnd()*.69+clump*.63,
            width:.95+.81*rnd(),tone:.62+.58*rnd(),straw:.103+.16*clump});
        }
        patches.set('edge'+j,rough);
      }
    }
    // Interrupted stretches of dry ground between the two rows of shrubs.
    // Use the same plot boundaries as the paving mask and leave all the
    // cross paths uncovered. Cull tiles with the same reach as the verge.
    for(const {ring} of courts?.sideGardens||[]) {
      const [[west,lo],[east],[,hi]]=ring;
      for(let n=lo+.25;n<hi-.24;n+=.236) for(let x=west+.25;x<east-.24;x+=.236) {
        const u=x+.214*(rnd()-.5),v=n+.214*(rnd()-.5);
        const growth=.53+.34*Math.sin(.91*u+v)*Math.cos(1.69*v)+.23*Math.cos(2.63*u-v*.81);
        if(rnd()>growth+.18) continue;
        const key='garden:'+Math.floor(n/8)+':'+Math.floor(x/8);
        if(!patches.has(key)) patches.set(key,[]);
        patches.get(key).push({p:at(u,-.008,v),angle:6.283*rnd(),
          size:.34+growth*.53+rnd()*.43,width:.68+rnd()*.61,
          tone:.62+.67*rnd(),straw:.037+.093*(1-growth)});
      }
    }
    for(const [key,patch] of patches) {
      const grass=new T.InstancedMesh(tuft,leaf,patch.length);
      patch.forEach(({p,angle,size:h,width=h,tone,straw=0},i)=>{
        grass.setMatrixAt(i,matrix.makeRotationY(angle).scale(size.set(width,h,width)).setPosition(p));
        grass.setColorAt(i,color.setRGB((.19+straw)*tone,(.32+.24*straw)*tone,(.083+.105*straw)*tone));
      });
      grass.name=key==='seat'?'南堂方向 · 座后草丛':
        String(key).startsWith('garden:')?'主楼东侧 · 林下草丛':'校园绿地 · 近景草叶';
      if(key==='seat') {
        // Avoid changing the tint or shader shared by roadside grass.
        grass.material=leaf.clone();
        grass.material.onBeforeCompile=leaf.onBeforeCompile;
      }
      grass.receiveShadow=true;
      grass.computeBoundingSphere();
      scene.add(grass);
      groups.push(grass);
    }
    // The extra 3 m of coverage keeps the update boundary beyond the
    // shader's fade-out. Stable per-tile seeds prevent jitter on re-entry.
    const bed=groups.find(g=>g.material!==leaf);
    let garden,anchorX,anchorZ,previousReach;
    function refreshGarden({x,z},reach) {
      if(!courts?.grass.size) return;
      if(!reach) {
        if(garden) garden.visible=false;
        previousReach=0;
        return;
      }
      if(previousReach===reach && (x-anchorX)**2+(z-anchorZ)**2<9) return;
      anchorX=x;anchorZ=z;previousReach=reach;
      const radius=reach+3;
      let count=0;
      for(const [key,{center,xz}] of courts.grass) {
        if((x-center.x)**2+(z-center.z)**2>(radius+11)**2) continue;
        for(let i=0;i<xz.length;i+=2) {
          const u=xz[i],v=xz[i+1];
          if((x-u)**2+(z-v)**2>radius**2) continue;
          if(!garden) {
            garden=new T.InstancedMesh(tuft,leaf,6144);
            garden.name='楼间绿地 · 近景草叶';
            garden.frustumCulled=false;
            garden.receiveShadow=true;
            garden.instanceMatrix.setUsage(T.DynamicDrawUsage);
            garden.setColorAt(0,color);
            garden.instanceColor.setUsage(T.DynamicDrawUsage);
            scene.add(garden);
          }
          if(count>=garden.instanceMatrix.count) break;
          seed=(Math.imul(key,73856093)^Math.imul(i+1,19349663))>>>0;
          const vigour=1.+.24*Math.sin(u*2.6+v)*Math.cos(v*1.9);
          const h=(.65+.52*rnd())*vigour,tone=.69+.52*rnd();
          garden.setMatrixAt(count,matrix.makeRotationY(rnd()*6.283).scale(size.set(h,h,h)).setPosition(u,-.007,v));
          garden.setColorAt(count++,color.setRGB(.19*tone,.32*tone,.083*tone));
        }
      }
      if(!garden) return;
      garden.count=count;
      garden.visible=count>0;
      if(count) for(const a of [garden.instanceMatrix,garden.instanceColor]) {
        a.clearUpdateRanges();
        a.addUpdateRange(0,count*a.itemSize);
        a.needsUpdate=true;
      }
    }
    return (camera,quality,aerial,dt,weather,season)=>{
      breeze.value+=dt*(weather==='wind'?5:2);
      const reach=range.value=aerial || quality==='low' ? 0 : quality==='high' ? 19 : 12;
      leaf.color.set(season==='autumn'?0xffcb8e:season==='winter'?0xf2c2a3:0xffffff);
      if(bed) bed.material.color.set(season==='winter'?0xdaa57f:season==='autumn'?0xeac17b:0x95cf8d);
      refreshGarden(camera.position,reach);
      for(const patch of groups)
        patch.visible=reach>0 && patch.boundingSphere.distanceToPoint(camera.position)<reach;
    };
  }

  // Use the same projected polygons as the planting pass. Blue/green channels
  // in the baked campus image cannot resolve the narrow walks between halls.
  function gardenMask(T,courts) {
    const canvas=document.createElement('canvas');
    canvas.width=2048; canvas.height=1536;
    const ctx=canvas.getContext('2d',{alpha:false});
    ctx.setTransform(2,0,0,-2,1024,1480);
    ctx.lineJoin=ctx.lineCap='round';
    function trace(ring) {
      ctx.beginPath();
      for(const [x,n] of ring) ctx.lineTo(x,n);
    }
    // Preserve the paving in a thin strip outside the garden. G encodes
    // the extent of the correction, R the part to be covered with grass.
    ctx.strokeStyle='#00ff00';ctx.lineWidth=3.2;
    const plots=courts.zones.concat(courts.sideGardens||[]);
    for(const zone of plots) {trace(zone.ring);ctx.stroke();}
    ctx.fillStyle='#ffff00';
    for(const zone of plots) {trace(zone.ring);ctx.fill();}
    if(courts.pitch) {
      trace(courts.pitch.ring);
      ctx.strokeStyle='#00ff00';ctx.lineWidth=1.35;ctx.stroke();
      ctx.fillStyle='#0000ff';ctx.fill();
    }
    ctx.save();
    // Clear turf and court coverage where paths or walls interrupt a plot.
    ctx.globalCompositeOperation='darken';
    ctx.fillStyle=ctx.strokeStyle='#00ff00';
    for(const path of courts.roads) {
      ctx.lineWidth=2*path.radius+.48;
      trace(path.ring);ctx.stroke();
    }
    ctx.lineWidth=2.4;
    for(const wall of courts.walls) {trace(wall.ring);ctx.fill();ctx.stroke();}
    for(const bike of courts.cycles) {
      ctx.beginPath();ctx.arc(bike.x,bike.n,1.22,0,Math.PI*2);ctx.fill();
    }
    ctx.restore();
    const tex=new T.CanvasTexture(canvas);
    tex.flipY=false;
    return tex;
  }

  // A complete well per instance. The four bevelled sides and the soil
  // share one mesh, with the same outer dimensions as the original insets.
  const wellSize=well=>well.row && !well.yard?.64:1;

  function treeWells(T,wells,angle,textures,sky) {
    const vertices=[],colors=[],indices=[],surface=[];
    const profile=[[.885,.049,.39],[.885,.103,.71],[.897,.115,.99],
      [1.023,.115,1],[1.035,.103,.89],[1.035,.012,.59],[1.035,-.006,.39]];
    const stone=new T.Color(0xbab5a8),earth=new T.Color(0x726045);
    function quad(corners,tint,soil) {
      const i=vertices.length/3;
      for(const [x,y,z,light] of corners) {
        vertices.push(x,y,z);
        colors.push(light*tint.r,light*tint.g,light*tint.b);
        surface.push(soil);
      }
      indices.push(i,i+1,i+2,i,i+2,i+3);
    }
    const r=.885;
    quad([[-r,.066,-r,1],[-r,.066,r,1],[r,.066,r,1],[r,.066,-r,1]],earth,1);
    for(const [c,s] of [[1,0],[0,1],[-1,0],[0,-1]]) {
      function corner(index,side) {
        const [radius,y,light]=profile[index];
        return [(side*c+s)*radius,y,(c-side*s)*radius,light];
      }
      for(let j=0;j+1<profile.length;j++)
        quad([corner(j,-1),corner(j+1,-1),corner(j+1,1),corner(j,1)],stone,0);
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    g.setAttribute('earth',new T.Float32BufferAttribute(surface,1));
    g.setIndex(indices);
    g.computeVertexNormals();
    const mat=new T.MeshLambertMaterial({vertexColors:true});
    mat.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,{stoneMap:{value:textures.stone},soilMap:{value:textures.turf},wet:sky.wet});
      shader.vertexShader='attribute float earth;varying vec3 bed;varying vec2 site;\n'+shader.vertexShader.replace(
        '#include <begin_vertex>',`#include <begin_vertex>
        bed=vec3(position.xz,earth);
        site=(instanceMatrix*vec4(position,1.)).xz+position.y*.81;`);
      shader.fragmentShader='varying vec3 bed;varying vec2 site;uniform sampler2D stoneMap,soilMap;uniform float wet;\n'+
        shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        vec2 q=abs(bed.xy);
        float edge=max(q.x,q.y),along=min(q.x,q.y);
        float grain=texture2D(stoneMap,site*1.14).r;
        float chips=texture2D(soilMap,site*.73).g;
        float seam=min(edge-along,abs(along-.34));
        float width=max(.001,fwidth(seam));
        float joint=1.-smoothstep(.002,.006+width,seam);
        float rim=(.72+.57*grain)*(1.-.53*joint*(1.-smoothstep(.01,.06,width)));
        vec2 granule=site*86.;
        float pebble=fract(52.982*fract(dot(floor(granule),vec2(.06711,.005837))));
        float speckle=(pebble-.5)*(1.-smoothstep(.3,1.7,fwidth(granule.x)+fwidth(granule.y)));
        rim*=.85+.32*chips+.34*speckle;
        float contact=.27+.73*smoothstep(.16,.64,length(q));
        vec2 grit=site*56.;
        float flint=fract(52.982*fract(dot(floor(grit),vec2(.06711,.005837))));
        vec2 local=fract(grit)-.5;
        float pebbleEdge=1.-smoothstep(.045,.194,dot(local,local));
        float gravel=pebbleEdge*smoothstep(.38,.9,flint)*(1.-smoothstep(.49,1.43,fwidth(grit.x)));
        float earthTone=(.18+.94*grain+.87*chips+1.12*speckle+.86*gravel)*contact*(1.-.43*smoothstep(.71,.885,edge));
        diffuseColor.rgb*=mix(rim,earthTone,bed.z)*(1.-wet*mix(.22,.42,bed.z));
        `);
    };
    const mesh=new T.InstancedMesh(g,mat,wells.length);
    mesh.name='广场和公寓步道树池';
    const m=new T.Matrix4(),scale=new T.Vector3();
    wells.forEach(({x,z,base,row,yard},i)=>{
      // The broad square surrounds in the residence yards are about two
      // paving courses wider than the narrow pits in the brick pavement.
      const side=wellSize({row,yard});
      m.makeRotationY(angle).scale(scale.set(side,1,side)).setPosition(x,base,z);
      mesh.setMatrixAt(i,m);
    });
    mesh.receiveShadow=true;
    mesh.castShadow=true;
    return mesh;
  }

  // Sparse grass, exposed soil and curled leaves in the photographed tree
  // pits. Keep the low growth inside the stone lip, even at the corners.
  function understory(T,scene,wells,angle) {
    const blades=[],rgb=[],index=[],color=new T.Color();
    let seed=3037;
    const random=()=>(seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296;
    for(let i=0;i<324;i++) {
      const x=random()*1.61-.805,z=random()*1.61-.805;
      if(x*x+z*z<.098) continue;
      const grass=i>67;
      const count=grass?5:1;
      for(let j=0;j<count;j++) {
        const a=random()*Math.PI*2,u=Math.cos(a),v=Math.sin(a);
        const width=grass?.004+random()*.006:.027+.021*random();
        const h=grass?.036+.072*random():.011+.02*random();
        const bent=grass?.016+.054*random():.066;
        color.set(grass?(i%3?0x7a8744:0xa99e62):(i%2?0x9e6b3c:0xc19058));
        color.multiplyScalar(.52+.54*random());
        const start=blades.length/3;
        for(const [side,rise,len,tint] of [[-1,0,0,.35],[1,0,0,.39],[-.65,.7,.43,.92],[.73,.6,.37,.77],[0,1,1,1.13]]) {
          blades.push(x+side*width*u+bent*len*v,.067+h*rise,z+side*width*v-bent*len*u);
          rgb.push(color.r*tint,color.g*tint,color.b*tint);
        }
        index.push(start,start+1,start+2,start+1,start+3,start+2,start+2,start+3,start+4);
      }
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(blades,3));
    g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
    g.setIndex(index);g.computeVertexNormals();
    const mat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
    const patch=new T.InstancedMesh(g,mat,wells.length);
    patch.name='公寓树池 · 草丛与枯叶';
    patch.count=0;patch.visible=false;
    patch.receiveShadow=true;patch.frustumCulled=false;
    scene.add(patch);
    // Keep the scale origin on the soil plane at 6.6 cm. Scaling in
    // the shader leaves the instance transform anchored to the well.
    mat.onBeforeCompile=shader=>{
      shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        float w=length(instanceMatrix[0].xyz);
        float pattern=sin(dot(instanceMatrix[3].xz,vec2(7.13,2.77)));
        float growth=.91+.21*pattern;
        transformed.y=.067+(transformed.y-.067)*growth*w;
      `);
    };
    patch.instanceMatrix.setUsage(T.DynamicDrawUsage);
    const props=wells.map((well,i)=>{
      const {x,z,base}=well,w=wellSize(well);
      return {x,z,m:new T.Matrix4().makeRotationY(angle+i%4*Math.PI/2)
        .scale(new T.Vector3(w,1,w)).setPosition(x,base,z)};
    });
    const last=new T.Vector3(Infinity,0,0);
    let previous;
    return (eye,quality,aerial,season)=>{
      const reach=aerial || quality==='low'?0:quality==='high'?25:15;
      mat.color.set(season==='winter'?0xf8dcc1:season==='autumn'?0xffebb8:0xbaf7b1);
      if(previous===reach && last.distanceToSquared(eye)<2.25) return;
      last.copy(eye);previous=reach;patch.count=0;
      for(const {x,z,m} of props) if((x-eye.x)**2+(z-eye.z)**2<reach*reach)
        patch.setMatrixAt(patch.count++,m);
      patch.visible=patch.count>0;
      if(patch.visible) {
        patch.instanceMatrix.clearUpdateRanges();
        patch.instanceMatrix.addUpdateRange(0,patch.count*16);
        patch.instanceMatrix.needsUpdate=true;
      }
    };
  }

  // Use the same projected joints on the baked terrain and on the
  // raised, batched footways. The asphalt and tactile strips remain separate.
  const graniteWalk=`
    uniform sampler2D paverGrain;
    // Avoid directional bands when the aggregate is viewed close and
    // obliquely. Work in paving coordinates so the specks stay fixed.
    float mineralGrain(vec2 p) {
      vec3 q=fract(p.xyx*vec3(.1031,.11369,.13787));
      q+=dot(q,q.yzx+33.33);
      return fract((q.x+q.y)*q.z);
    }
    // World metres, shared between the exported floor, footway strips
    // and pedestrian courtyards. Fade hairline joints at grazing angles.
    vec3 pavingBond(vec2 p,float ao,bool clay,bool grid) {
      vec2 size=clay?vec2(.238,.118):vec2(.62,.465);
      vec2 q=p/size;
      vec2 px=max(fwidth(q),vec2(.0002));
      if(clay) q.x+=.5*mod(floor(q.y),2.);
      vec2 id=floor(q);
      vec2 gap=.5-abs(fract(q)-.5);
      float hash=fract(52.982*fract(dot(id,vec2(.06711056,.00583715))));
      float speck=texture2D(paverGrain,p*2.34).r;
      float age=texture2D(paverGrain,p*.268).r;
      float mottling=texture2D(paverGrain,p*.076).r;
      vec2 width=vec2(.0028+.0015*(speck-.5))/size;
      vec2 seam=(1.-smoothstep(.36*width,width+.61*px,gap))*min(vec2(1.),2.7*width/px);
      vec2 chamfer=(1.-smoothstep(width,2.*width+.54*px,gap))*min(vec2(1.),width*3./px);
      float grain=mineralGrain(floor(p*297.));
      float close=1.-smoothstep(.59,3.1,max(px.x*size.x,px.y*size.y)*297.);
      float weather=.61+.51*speck+.236*age+.26*(mottling-.5)+.55*(grain-.5)*close;
      // Fine aggregate and runoff stay at world scale as the player walks.
      vec2 rock=floor(p*112.);
      float mica=mineralGrain(rock);
      float rough=1.-smoothstep(.39,1.61,max(px.x*size.x,px.y*size.y)*112.);
      weather+=rough*(.41*(mica-.5)+.124*(grain-.5));
      weather*=.91+.09*smoothstep(.01,.18,min(gap.x,gap.y)+.14*(age-.47));
      float tint=mix(hash,.5,smoothstep(.29,1.15,max(px.x,px.y)));
      vec3 slab=mix(vec3(.309,.311,.302),vec3(.391,.383,.366),tint);
      if(clay) {
        slab=mix(vec3(.204,.126,.101),vec3(.343,.201,.148),tint);
        // A pair of narrow, aged ochre courses inside the brick walk.
        float course=min(abs(abs(id.y+.5)-12.5),abs(abs(id.y+.5)-24.5));
        if(course<.5) slab=mix(slab,vec3(.575,.418,.164),.62+.23*age);
        slab*=.69+.31*smoothstep(0.,.28,abs(p.y));
      } else if(grid) {
        vec2 band=abs(mod(p+vec2(1.86,1.86),3.72)-1.86);
        if(min(band.x,band.y)<.075) slab*=vec3(.54,.493,.475);
      }
      return slab*ao*weather*(1.+.105*max(chamfer.x,chamfer.y)-.74*max(seam.x,seam.y));
    }
    vec3 graniteWalk(vec2 uv,vec3 original,float ao) {
      float road=uv.x+231.4-.02365*(uv.y-343.22)+.0041*max(0.,uv.y-394.);
      float curb=abs(road)-3.68;
      bool brickPath=false;
      if(uv.y>354. && uv.y<502. && curb>0. && curb<(road<0.?5.76:3.31)) {
        bool entry=road<0. && uv.y>370.2 && uv.y<381.7;
        bool crossing=road>0. && (abs(uv.y-383.4)<2.08 || abs(uv.y-423.)<1.73);
        brickPath=!entry && !crossing;
      }
      if(brickPath) {
        original=pavingBond(vec2(uv.y,curb),ao,true,false);
      } else if(uv.y>362.3 && uv.y<390. && road< -3.68 && uv.x> -248.) {
        original=pavingBond(uv,ao,false,false);
      }
      // Interior yards have a stone grid, interrupted by bicycle aprons.
      if(uv.x>-223.1 && uv.x< -161. && uv.y>377.4 && uv.y<396.4) {
        vec3 floorColor=pavingBond(uv-vec2(-219.93,383.4),ao,false,true);
        vec2 bay=vec2(uv.x+194.,uv.y-393.55);
        if(abs(bay.x)<24.7 && abs(bay.y)<1.49 && abs(bay.x+10.)>4.) {
          vec2 hatch=mod(vec2(bay.x+bay.y,bay.x-bay.y)+.85,1.7)-.85;
          float paint=min(1.49-abs(bay.y),min(abs(hatch.x),abs(hatch.y)));
          float cover=1.-smoothstep(.038,.069+fwidth(uv.x),paint);
          floorColor=mix(floorColor,vec3(.68,.43,.074)*ao,cover*.82);
        }
        original=floorColor;
      }
      if(uv.x> -210.1 && uv.x< -198.04 && uv.y>355.6 && uv.y<358.58)
        original=pavingBond(uv-vec2(-201.52,357.58),ao,false,true);
      vec2 a=mat2(.99906,-.04326,.04326,.99906)*(uv-vec2(-205.85,353.92));
      vec2 b=mat2(-.04332,-.99906,.99906,-.04332)*(uv-vec2(-224.79,321.));
      vec2 court=uv-vec2(9.3,407.94);
      bool plaza=abs(court.x)<6.75 && ((uv.y>404. && uv.y<459.) || (uv.y>489.5 && uv.y<550.5));
      bool east=abs(a.y)<2.04 && abs(a.x)<20.85;
      bool south=abs(b.y)<2.05 && abs(b.x)<18.05;
      vec2 lab=vec2(uv.x-81.7,uv.y-(572.88+(uv.x-50.79)*.02229));
      // The granite courses continue up to the face of the garden seat.
      float southLimit=(uv.x>87.46 && uv.x<95.12)?uv.y-571.74:1.32+lab.y;
      bool sidewalk=southLimit>0. && lab.y<1.32 && uv.x>51. && uv.x<133.9;
      bool landing=uv.x>76.5 && uv.x<86.12 && uv.y>562.4 && lab.y<=-1.28;
      bool link=abs(lab.x)<1.55 && lab.y>1.29 && lab.y<5.6;
      bool shoulder=uv.x>131.45 && uv.x<285.32 && abs(uv.y-579.54-(uv.x-155.33)*.043)<1.25;
      vec2 q=(sidewalk||link||shoulder)?lab:landing?uv-vec2(76.5,562.4):plaza?court:(east?a:b);
      vec2 pitch=plaza?vec2(.5625):vec2(.625,.49);
      if(landing) pitch=vec2(.74,.555);
      if(sidewalk||link||shoulder) pitch=vec2(.62,.43);
      if(plaza && uv.y>480.) q.y-=85.13;
      if(east) pitch=vec2(.136);
      vec2 tile=q/pitch;
      vec2 stamp=max(vec2(.001),fwidth(uv)/pitch);
      if(south) original=pavingBond(b,ao,true,false);
      bool inset=plaza || east || sidewalk || landing || link || shoulder;
      if(inset) {
        vec2 edges=.5-abs(fract(tile)-.5);
        vec2 seam=(1.-smoothstep(vec2(.001),.56*stamp+.007,edges))*min(vec2(1.),.032/stamp);
        float seed=fract(52.982*fract(dot(floor(tile),vec2(.06711056,.00583715))));
        float fleck=texture2D(paverGrain,q*1.67).r;
        float wear=texture2D(paverGrain,q*.107).r;
        vec3 slab=mix(vec3(.29,.289,.28),vec3(.436,.433,.404),seed*.62+.38*wear);
        if(east) {
          float fade=smoothstep(.23,.97,max(stamp.x,stamp.y));
          float tone=mix(seed,.5,fade);
          // Square pavers, dusty red panel borders and the occasional
          // brighter replacement. Keep repairs local to the residence path.
          vec2 squareId=floor(tile);
          float band=abs(squareId.y+.5);
          float along=mod(squareId.x+7.,31.);
          float border=float(band==13.5 || along<1.);
          float repairGroup=mineralGrain(floor((squareId+vec2(1.,3.))/vec2(3.,2.)));
          float fresh=step(.981,repairGroup)+step(.991,seed);
          slab=mix(vec3(.346,.349,.353),vec3(.478,.475,.464),tone);
          slab+=vec3(.171,.172,.159)*min(1.,fresh)*(1.-fade);
          if(seed<.007) slab=mix(slab,vec3(.48,.363,.219),1.-fade);
          if(squareId.y>8. && along>1. && along<30.) slab*=vec3(1.13,.958,.726);
          slab=mix(slab,vec3(.398,.237,.202)*(.86+.24*tone),border*(1.-fade));
          slab*=.76+.24*smoothstep(.0,.52,2.04-abs(q.y));
          seam=(1.-smoothstep(vec2(.005),.024+.54*stamp,edges))*min(vec2(1.),.084/stamp);
        }
        if(plaza) {
          float dark=max(1.-step(.51,abs(mod(tile.y,12.)-6.5)),1.-step(.5,abs(abs(tile.x)-4.5)));
          slab=mix(slab,vec3(.158,.122,.115)*(.82+.37*seed),dark*.88);
          slab*=.76+.24*smoothstep(0.,.64,abs(abs(q.x)-3.05));
        }
        if(landing) {
          // Each alternate column has a narrow granite spacer between
          // light slabs. The middle strips are continuous darker stone.
          float column=mod(floor(tile.x),2.);
          float stripe=smoothstep(.255,.288,abs(fract(tile.y)-.5));
          slab*=mix(.73,1.14,column*(1.-stripe));
          if(q.x<.25 || q.x>9.38 || q.y<.22 || q.y>9.45) slab*=.69;
        }
        if(sidewalk) slab*=.76+.24*smoothstep(0.,.28,min(1.32-lab.y,southLimit));
        if(landing || sidewalk || plaza || shoulder) {
          vec2 grit=floor(mat2(.872,.49,-.49,.872)*q*203.);
          float mica=mineralGrain(grit);
          slab*=(plaza?1.03:1.14)+(mica-.5)*.48*(1.-smoothstep(.32,1.9,203.*max(stamp.x*pitch.x,stamp.y*pitch.y)));
        }
        // Fine aggregate survives a few metres beyond the mica. Attenuate
        // both the sand and the chamfer before they become subpixel.
        float footprint=max(stamp.x*pitch.x,stamp.y*pitch.y);
        // Small mineral flecks have a continuous outline and no
        // alignment with slab courses under the low winter sun.
        vec2 stoneSite=mat2(.607,-.795,.795,.607)*q*92.;
        vec2 cell=floor(stoneSite);
        float seedStone=mineralGrain(cell);
        vec2 crumb=fract(stoneSite)-.5+.31*(vec2(fract(seedStone*13.),fract(seedStone*31.))-.5);
        float sand=(seedStone-.5)*(1.-smoothstep(.04,.27,dot(crumb,crumb)));
        float detail=1.-smoothstep(.005,.021,footprint);
        float bevel=(1.-smoothstep(.004,.013+.45*footprint,min(edges.x*pitch.x,edges.y*pitch.y)));
        slab*=.62+fleck*.57+.193*wear+detail*(.34*sand+.094*bevel);
        if(plaza) slab*=vec3(1.086,1.048,1.027);
        original=slab*ao*(1.-.55*max(seam.x,seam.y));
      }
      return original;
    }
  `;

  function streetEdges(roads) {
    const paths=[],out=[];
    for(const r of roads) for(let j=1;j<r.ring.length;j++) {
      const [x,n]=r.ring[j-1],[u,v]=r.ring[j],dx=u-x,dn=v-n,l=Math.hypot(dx,dn);
      if(l<.1) continue;
      paths.push({x,n,dx:dx/l,dn:dn/l,l,radius:r.radius,street:r.street,
        x0:Math.min(x,u),x1:Math.max(x,u),n0:Math.min(n,v),n1:Math.max(n,v)});
    }
    for(const p of paths) {
      const {x,n,dx,dn,l,radius}=p;
      if(!p.street || radius<2.15 || radius>4.75 || l<9) continue;
      const neighbours=paths.filter(q=>p!==q && q.x0<p.x1+q.radius+8 && q.x1>p.x0-q.radius-8 &&
        q.n0<p.n1+q.radius+8 && q.n1>p.n0-q.radius-8);
      for(const sign of [-1,1]) {
        const off=(radius+.09)*sign;
        const at=d=>[x+dx*d-dn*off,n+dn*d+dx*off];
        const end=l-1.45;
        let start;
        for(let d=1.45;d<=end+.86;d+=.86) {
          const [u,v]=at(d);
          const clear=d<end && v>27 && v<887 && Math.abs(u)>31 && Math.abs(u)<470 &&
            !(u> -272 && u< -177 && v>293 && v<356) &&
            !(v>368 && v<383 && u> -239 && u< -231) &&
            !neighbours.some(q=>{
              const e=u-q.x,h=v-q.n,t=Math.max(0,Math.min(q.l,e*q.dx+h*q.dn));
              return (e-q.dx*t)**2+(h-q.dn*t)**2<(q.radius+1.24)**2;
            });
          if(clear) start??=d;
          else if(start!==undefined) {
            if(d-start>=2.55) out.push({a:at(start),b:at(d-.86)});
            start=undefined;
          }
        }
      }
    }
    return out;
  }

  // One section repeated along the path. The wide stone on the square
  // has a sloping face, while the narrow kerb dips at pedestrian openings.
  const serviceEdges={
    north:[[-223.91,-219.72],[-214.83,-210.4],[-198.05,-185.3]],
    south:[[-222.4,-210.4],[-205,-185.3]]
  };

  function kerbStones(T,scene,world,courts,textures,sky) {
    const profile=[[-.5,0,.36],[-.5,.48,.72],[-.27,.95,.99],[-.2,1,1.05],
      [.43,1,1],[.5,.9,.85],[.5,0,.47]];
    const pos=[],rgb=[],index=[],blocks=[],up=new T.Vector3(0,1,0);
    for(const end of [-.5,-.481,.481,.5]) for(const [k,y,value] of profile) {
      const lip=Math.abs(end)>.49;
      pos.push(end,y*(lip?.92:1),k);
      const c=value*(lip?.49:1);
      rgb.push(c,c,c);
    }
    const stride=profile.length;
    for(let i=0;i<3;i++) for(let j=0;j<stride-1;j++) {
      const a=i*stride+j,b=a+stride;
      index.push(a,a+1,b,b,a+1,b+1);
    }
    for(const i of [0,3*stride]) {
      for(let j=1;j<stride-1;j++) {
        if(!i) index.push(i,i+j+1,i+j);
        else index.push(i,i+j,i+j+1);
      }
    }
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    geometry.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
    geometry.setIndex(index);
    // Split the normals at the bevels and end caps of the shared block.
    // Interpolating through them bends the lighting along the flat sides.
    const stone=geometry.toNonIndexed();
    stone.computeVertexNormals();
    geometry.dispose();
    const ground=(x,n)=>window.PixelAvenue.point(T,world,x,0,n);
    function row(a,b,width,height,raised=false) {
      const delta=b.clone().sub(a),length=delta.length();
      const count=Math.max(1,Math.round(length/.92));
      const angle=Math.atan2(-delta.z,delta.x);
      for(let i=0;i<count;i++) {
        const p=a.clone().lerp(b,(i+.5)/count);
        const h=raised?height:height*Math.min(1,.53+.47*Math.min(i,count-1-i));
        const m=new T.Matrix4().makeRotationAxis(up,angle)
          .scale(new T.Vector3(length/count,h,width)).setPosition(p);
        const tint=new T.Color(raised?0xd2c4b2:0xaaa9a4).multiplyScalar(.945+.056*Math.sin(i*4.37+p.z));
        blocks.push([m,tint]);
      }
    }
    const junction=ground(-231.4,343.22);
    for(const [x,n,end,side] of [[-229.49,299.17,41,1],[-181.51,345.38,46.8,-1],[-181.51,345.38,46.8,1]]) {
      const axis=ground(x,n).sub(junction).normalize();
      const across=new T.Vector3(axis.z,0,-axis.x);
      const at=d=>junction.clone().addScaledVector(axis,d).addScaledVector(across,side*3.69);
      row(at(9.25),at(end),.175,.115);
    }
    const path=(x,k)=>ground(x,352.81+(x+231.4)*.0433+k);
    // Keep the crossing (x=-207.7) and the actual 9th residence lobby
    // (x=-201.52) free of raised kerbs. The station has a separate slab.
    for(const [a,b] of serviceEdges.south) row(path(a,-2.02),path(b,-2.02),.16,.096);
    for(const [a,b] of serviceEdges.north) {
      row(path(a,2.02),path(b,2.02),.148,.092);
      for(const x of [a,b]) row(path(x,2.095),path(x,3.17),.148,.092);
    }
    // The individual roadside stones are streamed around the camera.
    // The base edge strip remains in the road mesh at every distance.
    for(const {ring} of courts?.sideGardens||[]) {
      const [[west,lo],[east],[,hi]]=ring;
      const half=.155/2;
      // Butt the two short runs into the long ones at the corners.
      for(const x of [west,east]) row(ground(x,lo-half),ground(x,hi+half),2*half,.11,true);
      for(const n of [lo,hi]) row(ground(west+half,n),ground(east-half,n),2*half,.11,true);
    }
    const permanent=blocks.length;
    // Follow mapped ground-level roads, cut back from every junction and
    // pedestrian path. Keep the separately modelled avenue and stairs clear.
    for(const {a,b} of streetEdges(courts?.roads||[])) row(ground(...a),ground(...b),.162,.109);
    const streamed=blocks.splice(permanent);
    const beds=courts?.forecourtBeds||[];
    for(const {x,n,halfWidth:w,halfLength:l} of beds) {
      for(const sign of [-1,1]) {
        row(ground(x+sign*(w-.11),n+sign*l),ground(x+sign*(w-.11),n-sign*l),.22,.194,true);
        row(ground(x-sign*(w-.22),n+sign*(l-.11)),ground(x+sign*(w-.22),n+sign*(l-.11)),.22,.194,true);
      }
    }
    const mat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
    mat.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,{paver:{value:textures.stone},wet:sky.wet});
      shader.vertexShader='varying vec3 stonePos;\n'+shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\nstonePos=(instanceMatrix*vec4(position,1.)).xyz;');
      shader.fragmentShader='varying vec3 stonePos; uniform sampler2D paver; uniform float wet;\n'+
        shader.fragmentShader.replace('#include <color_fragment>',`
          #include <color_fragment>
          float grain=texture2D(paver,stonePos.xz*1.17+stonePos.y).r;
          // The pale granite darkens towards the road. Broad stains follow
          // the bottom edge while stone chips stay fixed in world space.
          vec2 face=stonePos.xz+stonePos.y*vec2(.78,-.63);
          float chips=texture2D(paver,face*4.83).r;
          float foot=smoothstep(.013,.097,stonePos.y+(grain-.5)*.045);
          float grime=(1.-foot)*(.18+.36*chips);
          vec2 sand=face*199.;
          float fleck=fract(52.982*fract(dot(floor(sand),vec2(.06711,.005837))));
          float fade=1.-smoothstep(.51,2.4,max(fwidth(sand.x),fwidth(sand.y)));
          float tone=.59+.78*grain+.35*(chips-.5)+.47*fade*(fleck-.5);
          diffuseColor.rgb*=tone*(1.-grime)*(1.-wet*(.17+.17*grime));`);
    };
    const cells=new Map();
    for(const [m,c] of streamed) {
      const x=m.elements[12],z=m.elements[14];
      const key=Math.floor(x/48)*65536+Math.floor(z/48);
      if(!cells.has(key)) cells.set(key,[]);
      cells.get(key).push({x,z,m,c});
    }
    const limit=Math.ceil(113/48);
    const capacity=[...cells.values()].map(tile=>tile.length).sort((a,b)=>b-a)
      .slice(0,(limit*2+1)**2).reduce((a,b)=>a+b,0);
    const mesh=new T.InstancedMesh(stone,mat,blocks.length+capacity);
    mesh.count=blocks.length;
    mesh.name='人行道 · 分段花岗岩路缘';
    blocks.forEach(([m,c],i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,c);});
    mesh.frustumCulled=false;
    const last=new T.Vector3(Infinity,0,0);
    let previous;
    mesh.userData.focus=(eye,quality,aerial)=>{
      const reach=aerial?0:quality==='low'?53:quality==='high'?113:81;
      if(previous===reach && (!reach || last.distanceToSquared(eye)<81)) return;
      last.copy(eye);previous=reach;mesh.count=blocks.length;
      if(!reach) return;
      const x=Math.floor(eye.x/48),z=Math.floor(eye.z/48),span=Math.ceil(reach/48);
      for(let j=x-span;j<=x+span;j++) for(let k=z-span;k<=z+span;k++) {
        const tile=cells.get(j*65536+k);
        if(!tile) continue;
        for(const t of tile) {
          if((eye.x-t.x)**2+(eye.z-t.z)**2>reach*reach) continue;
          mesh.setMatrixAt(mesh.count,t.m);
          mesh.setColorAt(mesh.count++,t.c);
        }
      }
      if(mesh.count>blocks.length) for(const a of [mesh.instanceMatrix,mesh.instanceColor]) {
        a.clearUpdateRanges();
        a.addUpdateRange(blocks.length*a.itemSize,(mesh.count-blocks.length)*a.itemSize);
        a.needsUpdate=true;
      }
    };
    mesh.castShadow=mesh.receiveShadow=true;
    scene.add(mesh);
    if(beds.length) {
      const soil=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshLambertMaterial({color:0x453825}),beds.length);
      soil.name='主楼前 · 树池土层';
      beds.forEach(({x,n,halfWidth:w,halfLength:l},i)=>soil.setMatrixAt(i,
        new T.Matrix4().makeRotationY(world.northAngle).scale(new T.Vector3(w*2-.31,.164,l*2-.31)).setPosition(ground(x,n).setY(.082))));
      soil.receiveShadow=true;scene.add(soil);
    }
    return mesh;
  }

  // On the library–Nantang walk the wall is faced in irregular stones.
  // Clip a jittered grid into individual facets at load time. The joints
  // are recessed to catch the grazing winter light from both directions.
  // Flush service covers are decoration, never raised collision geometry.
  // The cast ribs and the weathered yellow surround share a single texture.
  function utilityCovers(T,scene,world) {
    const c=document.createElement('canvas');
    c.width=c.height=512;
    const g=c.getContext('2d');
    const ring=(r,color,w)=>{
      g.strokeStyle=color;g.lineWidth=w;
      g.beginPath();g.arc(0,0,r,0,Math.PI*2);g.stroke();
    };
    g.translate(256,256);
    const under='#232121',shine='#817668';
    g.fillStyle='#443f3a';g.fillRect(-256,-256,512,512);
    ring(248,'#b59443',15);ring(236,under,10);ring(225,shine,4);
    for(const r of [59,113,163,199,221]) {
      ring(r-3,under,7);
      ring(r,shine,3);
    }
    for(let i=0;i<48;i++) {
      g.rotate(Math.PI/24);
      for(let j=0;j<3;j++) {
        if(j===0 && i%2) continue;
        const r=[67,121,171][j],len=j===2?20:34;
        g.fillStyle='#2a2928';g.fillRect(-6,r,12,len+3);
        g.fillStyle='#776d60';g.fillRect(-6,r,3,len);
        g.fillStyle='#73695e';g.fillRect(-6,r,11,3);
      }
      if(i%12===0) {
        g.fillStyle=under;g.beginPath();g.arc(0,139,11,0,Math.PI*2);g.fill();
        g.strokeStyle=shine;g.lineWidth=3;g.stroke();
      }
    }
    ring(39,under,4);
    ring(34,shine,4);
    let seed=5593;
    const random=()=>(seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296;
    const data=g.getImageData(0,0,512,512);
    for(let k=0;k<data.data.length;k+=4) {
      const f=.65+random()*.7;
      for(let i=0;i<3;i++) data.data[k+i]*=f;
    }
    g.putImageData(data,0,0);
    const map=new T.CanvasTexture(c);
    map.colorSpace=T.SRGBColorSpace;
    map.anisotropy=4;
    const mat=new T.MeshPhongMaterial({map,shininess:12,specular:0x382f28,
      polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
    const disc=new T.CircleGeometry(.356,48).rotateX(-Math.PI/2);
    const sites=[
      // Paved access by the reading garden, residence lanes and gateways.
      [81.1,569.18,.032],[105.7,573.99,.031],[-223.84,353.12,.034],
      [-212.7,354.5,.034],[-223.84,328.05,.033],[-220.1,382.9,.034],
      [-129.7,331.47,.026],[-102.55,387.39,.031],[-165.2,334.72,.031],
      // Road deck sits slightly higher than the pedestrian paving.
      [-230.72,376.4,.041],[-232.95,362.15,.041],[-95.36,384.1,.041]
    ];
    const mesh=new T.InstancedMesh(disc,mat,sites.length);
    mesh.name='校园道路 · 铸铁井盖';
    const centres=sites.map(([x,n,y])=>window.PixelAvenue.point(T,world,x,y,n));
    const matrix=new T.Matrix4();
    mesh.receiveShadow=true;
    mesh.visible=false;
    scene.add(mesh);
    let last=-1;
    return (pos,quality,aerial)=>{
      const r=aerial?0:quality==='low'?14:38;
      let mask=0;
      for(let i=0;i<centres.length;i++) if(pos.distanceToSquared(centres[i])<r*r) mask|=1<<i;
      if(mask===last) return;
      last=mask;
      mesh.visible=!!mask;
      mesh.count=0;
      for(let i=0;i<centres.length;i++) if(mask & (1<<i))
        mesh.setMatrixAt(mesh.count++,matrix.makeRotationY(i*2.4).setPosition(centres[i]));
      if(mask) {
        mesh.instanceMatrix.needsUpdate=true;
        mesh.computeBoundingSphere();
      }
    };
  }

  // All parts use the same local frame as the pedestrian and camera boxes.
  // Batch by profile, including the small hardware on the nearer LOD.
  function streetFurniture(T,scene,world,sites) {
    const groups=[];
    for(const b of sites) {
      const frame=new T.Group(),parts=new Map();
      frame.position.copy(window.PixelAvenue.point(T,world,b.x,0,b.n));
      frame.rotation.y=world.northAngle;
      frame.name=b.kind==='station'?'公寓楼侧 · 不可回收垃圾收集站':'生活区路口 · 地上消防栓';
      scene.add(frame);
      groups.push(frame);
      const detail=new T.Group();
      frame.add(detail);
      frame.userData.focus=(pos,quality,aerial)=>{
        const d=frame.position.distanceToSquared(pos);
        frame.visible=d<(b.kind==='station'?115*115:65*65);
        detail.visible=!aerial && d<(quality==='low'?12*12:36*36);
      };
      const box=(x,y,z,w,h,d,tint,rx=0,rz=0,type='box',fine=false)=>{
        const id=type+(fine?'-detail':'');
        if(!parts.has(id)) parts.set(id,{fine,type,items:[]});
        const m=new T.Matrix4().makeRotationFromEuler(new T.Euler(rx,0,rz));
        m.scale(new T.Vector3(w,h,d)).setPosition(x,y,z);
        parts.get(id).items.push([m,tint]);
      };
      const steel=0xb5bab9,edge=0x858c8e,iron=0x353637;
      if(b.kind==='station') {
        const w=b.halfWidth,l=b.halfLength;
        box(0,.043,0,w*2+.14,.085,l*2+.08,0x918f88);
        box(0,.087,0,w*2,.01,l*2,0x625f58);
        // Follow the angled kerb. Each slab terminates under its lip.
        const course=(w*2+.14)/6;
        for(let j=0;j<6;j++) {
          const x=(j-2.5)*course;
          const depth=b.n-l-(353.92+(b.x+x+205.85)*.0433+1.957);
          box(x,.046,l+depth/2,course-.006,.092,depth,j%2?0x98958e:0xa29f95);
        }
        // Sloped standing-seam roof, gutter, caps and two end frames.
        const tilt=-.116;
        box(0,2.166,0,w*2+.085,.044,l*2+.135,0x969fa1,tilt);
        for(let i=-5;i<=5;i++) {
          box(i*.43,2.116,0,.053,.07,l*2,edge,tilt);
          box(i*.43,2.2,0,.026,.031,l*2+.09,steel,tilt,0,'box',true);
        }
        for(const sign of [-1,1]) {
          const x=sign*(w-.048),z=sign*(l-.052),h=2.145+.091*sign;
          box(0,h,z,2*w,.094,.085,steel);
          box(0,h-.044,z+sign*.047,2*w,.022,.011,edge);
          for(const i of [-1,1]) {
            const u=x*i;
            box(u,h/2,z,.065,h,.065,steel);
            box(u,.157,z,.105,.142,.105,edge);
            box(u,.1,z,.166,.034,.139,steel);
            box(u-.023,h/2,z+.034,.009,h,.003,0xf0f3ed,0,0,'box',true);
          }
          for(const y of [.28,.9,1.32,1.56]) box(x,y,0,.049,.036,l*2,steel);
          for(const [y,d] of [[.59,.59],[1.44,.2]]) box(x,y,0,.025,d,l*2-.132,edge);
          box(sign*.74,1.06,-.758,.041,2.05,.045,steel);
        }
        box(0,.862,-.763,w*2-.08,1.42,.025,0x656c6e);
        box(0,1.798,-.746,w*2-.11,.443,.05,steel);
        box(0,1.79,-.715,w*2-.177,.365,.02,0x207f8f);
        if(typeof document!=='undefined') {
          const c=document.createElement('canvas');
          c.width=1024;c.height=96;
          const ctx=c.getContext('2d'),fill=ctx.createLinearGradient(0,0,1024,0);
          fill.addColorStop(0,'#29895c');fill.addColorStop(.6,'#148f92');fill.addColorStop(1,'#1365aa');
          ctx.fillStyle=fill;ctx.fillRect(0,0,c.width,c.height);
          ctx.fillStyle='#f7fcfc';ctx.textAlign='center';ctx.textBaseline='middle';
          ctx.font='bold 19px "Microsoft YaHei",sans-serif';ctx.fillText('新时代物业',81,47);
          ctx.font='bold 61px "Microsoft YaHei",sans-serif';
          Array.from('不可回收垃圾收集站').forEach((ch,i)=>ctx.fillText(ch,220+i*86,47));
          const tex=new T.CanvasTexture(c);
          tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
          const sign=new T.Mesh(new T.PlaneGeometry(w*2-.168,.373),new T.MeshLambertMaterial({map:tex}));
          sign.position.set(0,1.79,-.701);
          sign.receiveShadow=true;
          frame.add(sign);
        }
        // Rear row is set back. The foreground carts face the walkway.
        for(let row=0;row<2;row++) for(let i=-3;i<=3;i++) {
          const x=i*.602+.013*Math.sin(i*4+row),z=(row?-.357:.317)+.031*Math.sin(i*3.7);
          const color=row?0x394144:[0x4e5458,0x53585a,0x50575d][(i+3)%3];
          const lid=row?[0x2c7964,0x9a4644,0x505559][(i+3)%3]:color;
          const open=!row && i===3;
          box(x,.632,z,.533,.88,.602,color,0,0,'tub');
          box(x,1.062,z,.565,.065,.644,color);
          box(x,1.097,z,.484,.012,.55,0x191d1e);
          box(x,open?.781:1.123,open?z+.382:z,.556,.063,.645,lid,open?1.57:0);
          if(!open) box(x,1.163,z,.443,.035,.45,lid);
          box(x,.153,z-.188,.329,.122,.094,iron,0,0,'box',true);
          box(x,1.042,z+.344,.039,.512,.039,iron,0,Math.PI/2,'round',true);
          for(const side of [-1,1]) {
            const u=x+side*.232;
            box(u,.206,z+.214,.217,.061,.217,0x232327,0,Math.PI/2,'round');
            box(x+side*.266,.206,z+.214,.092,.016,.092,edge,0,Math.PI/2,'round',true);
            box(x+side*.17,1.047,z+.329,.048,.074,.111,color,0,0,'box',true);
            box(x+side*.155,.872,z+.295,.022,.331,.044,color,.068,0,'box',true);
          }
        }
      } else {
        const red=0xb82b21;
        const pipe=(y,d,h,tint)=>box(0,y,0,d,h,d,tint,0,0,'round');
        pipe(.073,.3,.12,iron);
        pipe(.32,.189,.44,red);
        for(const y of [.138,.52,.568]) pipe(y,.249,.033,red);
        pipe(.615,.203,.065,red);
        box(0,.642,0,.199,.107,.199,red,0,0,'dome');
        box(0,.694,0,.062,.052,.062,red);
        for(const side of [-1,1]) {
          box(.127*side,.408,0,.121,.129,.121,red,0,Math.PI/2,'round');
          box(.173*side,.408,0,.153,.049,.153,0xd59823,0,Math.PI/2,'round');
          box(.2*side,.408,0,.11,.034,.11,red,0,Math.PI/2,'round');
          for(let j=0;j<4;j++) {
            const a=j*Math.PI/4;
            box(side*.116*Math.sin(a),.165,.116*side*Math.cos(a),.021,.025,.021,edge,0,0,'round',true);
          }
        }
        box(0,.345,.102,.175,.123,.175,red,1.17,0,'round');
        box(0,.371,.15,.14,.038,.14,iron,1.17,0,'round');
      }
      const finish=new T.MeshPhongMaterial({shininess:29,specular:0x393b3d});
      for(const {items,fine,type} of parts.values()) {
        const g=type==='round'?new T.CylinderGeometry(.5,.5,1,16):type==='dome'?
          new T.SphereGeometry(.5,16,10):new T.BoxGeometry();
        if(type==='tub') {
          const pos=g.attributes.position;
          for(let i=0;i<pos.count;i++) {
            const scale=.92+.16*pos.getY(i);
            pos.setXYZ(i,pos.getX(i)*scale,pos.getY(i),pos.getZ(i)*scale);
          }
          g.computeVertexNormals();
          const tint=[];
          for(let i=0;i<pos.count;i++) {
            const v=pos.getY(i)<0?.38:.97;
            tint.push(v,v,v);
          }
          g.setAttribute('color',new T.Float32BufferAttribute(tint,3));
        }
        const surface=type==='tub'?new T.MeshPhongMaterial({vertexColors:true,shininess:9,specular:0x212327}):finish;
        const mesh=new T.InstancedMesh(g,surface,items.length);
        items.forEach(([m,tint],i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,new T.Color(tint));});
        mesh.receiveShadow=true;
        mesh.castShadow=!fine;
        (fine?detail:frame).add(mesh);
      }
    }
    return groups;
  }

  // The small west-facing facade in the winter reference has a deep grey
  // grille below two projecting fascias. Keep the unseen sides plain.
  // Coordinates are in the same east/north frame as the planted seat.
  function annexPanels({x,n,halfWidth:w,halfLength:d,height:h,eave},boxes) {
    const front=x-w;
    const stone=0xe3d4ba,edge=0xb2a994;
    function part(u,y,v,dx,dy,dz,color,tilt=0) {
      boxes.push([u,y,v,dx,dy,dz,color,tilt]);
    }
    part(x,.104,n,2*w+.29,.23,2*d+.29,0x928572);
    part(x+.092,1.525,n,2*w-.184,2.69,2*d-.046,0x655c51);
    // Flush side panels and their darker return at each corner.
    for(const side of [-1,1]) {
      for(let j=0;j<6;j++) {
        const span=2*w/6;
        part(x-w+span*(j+.5),1.52,n+side*(d-.023),span-.011,2.64,.046,stone);
      }
      part(front+.085,1.52,n+side*(d-.51),.17,2.64,1.00,stone);
      part(front+.058,1.46,n+side*1.594,.15,1.78,.073,0x726c63);
    }
    part(front+.085,.397,n,.17,.38,3.22,edge);
    part(front+.085,2.576,n,.17,.53,3.22,stone);
    part(front+.166,1.453,n,.046,1.734,3.14,0x222a31);
    for(const k of [-1,1]) part(front+.018,1.45+k*.85,n,.21,.063,3.26,0x878783);
    // Each slat slopes back toward the opening. The dark reveal behind
    // the blades remains visible through the gaps from below.
    for(let j=0;j<21;j++) part(front+.071,.65+j*.08,n,.115,.048,3.11,
      j%4===1?0x78828a:0x6a747d,.46);
    part(front-.011,1.451,n,.056,1.69,.033,0x4b5258);
    part(front-.113,2.403,n,.28,.064,3.57,0x918572);
    part(x,2.862,n,w*2+.94,.117,2*d+.84,0x776e60);
    part(x,3.053,n,w*2+1.01,.305,2*d+.88,0x969798);
    part(x,eave.top-.021,n,2*(w+eave.x),.042,2*(d+eave.n),0xc3beb2);
    part(x+.42,(h+3.21)*.5,n-.19,2*w-.72,h-3.21,2*d-.78,stone);
    part(x+.42,h,n-.19,2*w-.62,.053,2*d-.68,0xbdb4a7);
  }

  function seatWall(T,scene,world,plan,textures) {
    const {wall,seat,terrace}=plan,frame=new T.Group();
    frame.name='图书馆往南堂 · 拼石矮墙与木座';
    frame.position.copy(window.PixelAvenue.point(T,world,0,0,0));
    frame.rotation.y=world.northAngle;
    scene.add(frame);
    let seed=450;
    const rand=()=>(seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296;
    const points=[],rgb=[],faces=[];
    function facing(width,height,loc) {
      const nx=Math.ceil(width/.41),ny=Math.ceil(height/.37),sites=[];
      for(let y=0;y<ny;y++) for(let x=0;x<nx;x++)
        sites.push([(x+.12+.76*rand())*width/nx,(y+.14+.72*rand())*height/ny]);
      for(const a of sites) {
        let ring=[[0,0],[width,0],[width,height],[0,height]];
        for(const b of sites) {
          if(a===b) continue;
          const dx=b[0]-a[0],dy=b[1]-a[1];
          if(dx*dx+dy*dy>1.6) continue;
          const cut=([x,y])=>dx*(x-(a[0]+b[0])*.5)+dy*(y-(a[1]+b[1])*.5);
          const next=[];
          for(let j=0;j<ring.length;j++) {
            const p=ring[j],q=ring[(j+1)%ring.length],f=cut(p),g=cut(q);
            if(f<=0) next.push(p);
            if((f<=0)!==(g<=0)) next.push([p[0]+(q[0]-p[0])*f/(f-g),p[1]+(q[1]-p[1])*f/(f-g)]);
          }
          ring=next;
        }
        const color=new T.Color([0xceae84,0xafa597,0xd0b897,0xc3a781,0xaea997,0xddc6a5][Math.floor(rand()*6)]);
        const k=points.length/3,h=.013+rand()*.012;
        for(const [x,y] of ring) for(const r of [1,.956]) {
          points.push(...loc(a[0]+r*(x-a[0]),a[1]+r*(y-a[1]),r===1?0:h));
          const v=(r===1?.36:1)*(.92+.14*rand());
          rgb.push(v*color.r,v*color.g,v*color.b);
        }
        for(let j=0;j<ring.length;j++) {
          const i=k+2*j,m=k+2*((j+1)%ring.length);
          faces.push(i,m,i+1,m,m+1,i+1);
          if(j>0 && j<ring.length-1) faces.push(k+1,i+1,m+1);
        }
      }
    }
    const boxes=[];
    for(const b of [wall,seat,terrace]) {
      const {x,n,halfWidth:w,halfLength:l}=b,top=b.height-(b===seat?.069:b===terrace?.03:0);
      boxes.push([x,top*.5,n,2*w,top,2*l,0x756956]);
      for(const sign of [1,-1]) {
        facing(2*l,top,(q,y,h)=>[x+sign*(w+h),y,-n+sign*(l-q)]);
        if(b===terrace && sign===1) continue;
        facing(2*w,top,(q,y,h)=>[x+sign*(q-w),y,-n+sign*(l+h)]);
      }
      if(b===terrace) boxes.push([x,top*.5,n+l-.009,w*2,top,.031,0xb49d7d]);
      if(b===wall) boxes.push([x,top,n,2*w+.03,.028,2*l+.02,0xc5b092]);
      else if(b===seat) for(let j=0;j<5;j++) for(let k=0;k<3;k++)
        boxes.push([x+(k-1)*2*w/3,top+.033,n+(j-2)*.127,2*w/3-.009,.066,.12,j%2?0x704033:0x824834]);
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(points,3));
    g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
    g.setIndex(faces);g.computeVertexNormals();g.computeBoundingBox();
    const mat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
    mat.onBeforeCompile=shader=>{
      shader.uniforms.grain={value:textures.stone};
      shader.vertexShader='varying vec3 rock;\n'+shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\nrock=position;');
      shader.fragmentShader='varying vec3 rock;uniform sampler2D grain;\n'+shader.fragmentShader.replace(
        '#include <color_fragment>',`
        #include <color_fragment>
        vec2 st=vec2(rock.x+rock.z,rock.y);
        diffuseColor.rgb*=(.48+.7*texture2D(grain,st*1.76).r+.36*texture2D(grain,st*.49).r)
          *(.53+.47*smoothstep(.0,.36,rock.y));`);
    };
    const facets=new T.Mesh(g,mat);
    const annexFirst=boxes.length;
    if(plan.annex) annexPanels(plan.annex,boxes);
    const core=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshLambertMaterial(),boxes.length);
    boxes.forEach(([x,y,n,w,h,d,tint,tilt=0],i)=>{
      core.setMatrixAt(i,new T.Matrix4().makeRotationZ(tilt).scale(new T.Vector3(w,h,d)).setPosition(x,y,-n));
      core.setColorAt(i,new T.Color(tint));
    });
    core.material.onBeforeCompile=shader=>{
      shader.uniforms.fibre={value:textures.stone};
      shader.uniforms.annexFirst={value:annexFirst};
      shader.vertexShader='uniform float annexFirst;varying float isAnnex;varying vec3 plank;\n'+shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\nisAnnex=step(annexFirst,float(gl_InstanceID));plank=(instanceMatrix * vec4(position,1.)).xyz;');
      shader.fragmentShader='varying float isAnnex;varying vec3 plank;uniform sampler2D fibre;\n'+shader.fragmentShader.replace(
        '#include <color_fragment>',`
        #include <color_fragment>
        if(isAnnex>.5) {
          vec2 wall=vec2(plank.x+plank.z,plank.y);
          float flecks=texture2D(fibre,wall*1.3).r;
          float wash=texture2D(fibre,wall*vec2(.87,.08)).r;
          float soffit=smoothstep(2.24,2.97,plank.y)*(1.-step(2.89,plank.y));
          float damp=1.-smoothstep(.08,.83,plank.y+.16*(wash-.5));
          float stone=step(.54,diffuseColor.r)*step(.23,plank.y)*step(plank.y,2.81);
          vec2 gap=abs(fract(wall*vec2(1.17,1.15)+vec2(.38,.30)+.5)-.5);
          vec2 pixel=max(fwidth(wall),vec2(.002));
          vec2 joint=(1.-smoothstep(vec2(.003),vec2(.008)+pixel,gap))*min(vec2(1.),.016/pixel);
          diffuseColor.rgb*=.81+.29*flecks+.103*wash-.4*soffit-.25*damp-.42*stone*max(joint.x,joint.y);
        } else if(plank.y>.412 && plank.y<.49 && plank.x>88.2) {
          vec2 st=vec2(plank.x,plank.z+plank.y);
          float grain=texture2D(fibre,st*vec2(.41,7.33)).r;
          float patina=texture2D(fibre,st*vec2(.15,1.39)).r;
          diffuseColor.rgb*=.46+.81*grain+.42*patina;
          diffuseColor.rgb+=.046*smoothstep(.57,.81,patina);
        }`);
    };
    core.castShadow=core.receiveShadow=facets.receiveShadow=true;
    frame.add(core,facets);
    const wood=new T.InstancedMesh(new T.CylinderGeometry(.008,.008,.003,8),
      new T.MeshPhongMaterial({color:0x685344,shininess:25}),30);
    let screw=0;
    for(let j=-2;j<=2;j++) for(let k=-1;k<=1;k++) for(const side of [-1,1])
      wood.setMatrixAt(screw++,new T.Matrix4().makeTranslation(
        seat.x+k*2*seat.halfWidth/3+side*(seat.halfWidth/3-.085),seat.height-.002,-seat.n+j*.127));
    wood.receiveShadow=true;
    const {x,n,halfWidth:w,halfLength:l,height}=terrace;
    const soil=new T.Mesh(new T.BoxGeometry(2*w,.03,2*l),new T.MeshLambertMaterial());
    soil.position.set(x,height-.015,-n);
    soil.receiveShadow=true;
    soil.material.onBeforeCompile=shader=>{
      shader.uniforms.mulch={value:textures.stone};
      shader.vertexShader='varying vec2 bedUV;\n'+shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\nbedUV=position.xz;');
      shader.fragmentShader='varying vec2 bedUV;uniform sampler2D mulch;\n'+shader.fragmentShader.replace(
        '#include <color_fragment>',`
        #include <color_fragment>
        float hummock=texture2D(mulch,bedUV*.46).r;
        float stems=texture2D(mulch,bedUV*4.58).r;
        float cut=length((bedUV+vec2(0.,.61))*vec2(.46,.92));
        diffuseColor.rgb*=(.15+.92*stems+.78*hummock)*(.51+.49*smoothstep(.76,1.18,cut+.34*(hummock-.5)));`);
    };
    frame.add(soil,wood);
    const centre=window.PixelAvenue.point(T,world,x,0,n);
    frame.userData.focus=(pos,quality,aerial,season)=>{
      const d=centre.distanceToSquared(pos);
      frame.visible=d<190*190;
      wood.visible=!aerial && quality!=='low' && d<24*24;
      soil.material.color.set(season==='winter'?0xa28b67:season==='autumn'?0x988143:0x6f7d3b);
    };
    frame.userData.focus(centre,'high',false,'winter');
    return frame;
  }

  // Pack each opening as its centre and half span in the paving grid.
  // Keeping the column returns out of this interval breaks up the pool
  // of light as the observer walks around the curved entrance.
  function lobbyOpenings(T,{columns,front,setback,columnRadius}) {
    return columns.slice(1).map((x,i)=>{
      const a=columns[i]+columnRadius,b=x-columnRadius;
      const na=front(a)-setback,nb=front(b)-setback;
      return new T.Vector4((a+b)/2,(na+nb)/2,(b-a)/2,(nb-na)/2);
    });
  }

  function build(T, scene, root, geo, world, textures, trees=[],sky,courts) {
    const gardenMap=textures.gardens=gardenMask(T,courts);
    const scale = world.geo.unitsPerMeter;
    const c = Math.cos(world.northAngle), s = Math.sin(world.northAngle);
    const cos = (x,z) => x*c-z*s;
    const sin = (x,z) => x*s+z*c;
    const styles = {};
    let seed = 2378;
    const rnd = () => (seed = Math.imul(seed,1664525)+1013904223>>>0)/4294967296;
    function tiles() {
      const size = 512;
      const pixels = new Uint8Array(size * size * 4);
      for (let i=0; i<size*size; i++) {
        const row = Math.floor(i/size);
        const x = i%size, y = row%32;
        const seam = y===0 || (x+(row&32))%64===0;
        const value = Math.round(seam ? 161+rnd()*15 : 211 + 42*rnd());
        pixels.set([value,value,value,255],i*4);
      }
      const map = new T.DataTexture(pixels,size,size);
      map.wrapS = map.wrapT = T.RepeatWrapping;
      map.magFilter = T.LinearFilter;
      map.minFilter = T.LinearMipMapLinearFilter;
      map.generateMipmaps = true;
      map.anisotropy = 4;
      map.needsUpdate = true;
      return map;
    }
    const asphalt=textures.road, brick=tiles();
    // Ground contact around building footprints persists outside the moving
    // shadow camera. Bake in map coordinates once, independent of time of day.
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=1536;
    const ctx=canvas.getContext('2d');
    ctx.fillStyle='white';
    ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.scale(canvas.width/world.width,canvas.height/world.height);
    ctx.lineJoin='round';
    for (const b of world.buildings) {
      if (b.kind==='gate' || b.walkable) continue;
      ctx.beginPath();
      for (const [x,y] of b.points) ctx.lineTo(x,y);
      ctx.closePath();
      ctx.strokeStyle='rgba(0,0,0,.103)';
      for (const w of [14,10,7,4,2,1]) {
        ctx.lineWidth=w*scale;
        ctx.stroke();
      }
    }
    // Static contact under planted areas remains visible at dusk and beyond
    // the moving directional light's shadow map.
    const stamp=document.createElement('canvas');
    stamp.width=stamp.height=64;
    const ink=stamp.getContext('2d');
    const fade=ink.createRadialGradient(32,32,0,32,32,32);
    fade.addColorStop(0,'rgba(0,0,0,.47)');
    fade.addColorStop(.5,'rgba(0,0,0,.22)');
    fade.addColorStop(1,'rgba(0,0,0,0)');
    ink.fillStyle=fade;
    ink.fillRect(0,0,64,64);
    for (const tree of trees) {
      const pos=geo.toMap(tree.x,tree.z);
      if (pos.x<0 || pos.y<0 || pos.x>world.width || pos.y>world.height) continue;
      const r=scale*Math.max(1.52,tree.length*1.32);
      const contact=scale*Math.min(1.42,.48+tree.length*.31);
      ctx.drawImage(stamp,pos.x-contact,pos.y-contact,contact*2,contact*2);
      ctx.drawImage(stamp,pos.x-r,pos.y-r,r*2,r*2);
    }
    const garden=courts?.eastWalk;
    const solids=garden?[garden.wall,garden.seat,garden.terrace]:[];
    if(garden?.annex) solids.push(garden.annex);
    // Foot contact for solid fixtures at noon and in low light. The AO
    // canvas is in map axes, so project all four corners independently.
    for(const b of [...(courts?.furniture||[]),...solids]) {
      ctx.beginPath();
      for(const [u,v] of [[-1,1],[1,1],[1,-1],[-1,-1]]) {
        const p=window.PixelAvenue.point(T,world,b.x+u*b.halfWidth,0,b.n+v*b.halfLength);
        const q=geo.toMap(p.x,p.z);
        ctx.lineTo(q.x,q.y);
      }
      ctx.closePath();
      ctx.fillStyle='rgba(0,0,0,.25)';
      ctx.fill();
      ctx.strokeStyle='rgba(0,0,0,.15)';
      for(const m of [.82,.38,.19]) {
        ctx.lineWidth=m*scale;
        ctx.stroke();
      }
    }
    const ao=textures.footprints=new T.CanvasTexture(canvas);
    ao.flipY=false;
    const origin=geo.toMap(0,0),east=geo.toMap(1,0),south=geo.toMap(0,1);
    const mapUV=new T.Matrix3().set(
      (east.x-origin.x)/world.width,(south.x-origin.x)/world.width,origin.x/world.width,
      (east.y-origin.y)/world.height,(south.y-origin.y)/world.height,origin.y/world.height,
      0,0,1);
    const gate=geo.toMap(235.5,435);
    // Add small-scale detail to the original baked ground, including the
    // courtyards, without replacing its route markings and field lines.
    const openings=lobbyOpenings(T,window.PixelAvenue.lobby);
    root.traverse(mesh => {
      if (!mesh.isMesh || !mesh.material.name.includes('校内道路')) return;
      const mat=mesh.material;
      mat.onBeforeCompile=shader=>{
        shader.uniforms.winterSky=sky.winterSky;
        shader.uniforms.libraryDay=sky.day;
        shader.uniforms.lobbySpans={value:openings};
        shader.uniforms.libraryRain=sky.wet;
        shader.uniforms.paverGrain={value:textures.stone};
        shader.uniforms.gardenMap={value:gardenMap};
        shader.uniforms.gateXZ={value:new T.Vector2(cos(235.5,435),sin(235.5,435))};
        shader.uniforms.grain={value:textures.turf};
        shader.uniforms.tiles={value:brick};
        shader.uniforms.contact={value:ao};
        shader.uniforms.mapUV={value:mapUV};
        shader.vertexShader = 'uniform mat3 mapUV; varying vec2 groundUV, contactUV;\n'+shader.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\ncontactUV=(mapUV*vec3(position.xz,1.)).xy; groundUV = mat2('+[c,s,-s,c].join(',')+') * position.xz;');
        shader.fragmentShader = graniteWalk+`varying vec2 groundUV, contactUV;
          uniform sampler2D grain,tiles,contact,gardenMap;
          uniform vec2 gateXZ;
          uniform float winterSky,libraryDay,libraryRain;
          uniform vec4 lobbySpans[${openings.length}];\n`+shader.fragmentShader.replace(
          '#include <map_fragment>',`
          #include <map_fragment>
          vec3 rgb=diffuseColor.rgb;
          float grass=smoothstep(.01,.10,rgb.g-max(rgb.r,rgb.b));
          float noiseValue=texture2D(grain,groundUV*.20).r;
          float lawn=texture2D(grain,groundUV*.043).r;
          float stone=texture2D(tiles,groundUV*.16).r;
          float contactAO=texture2D(contact,contactUV).r;
          diffuseColor.rgb*=contactAO;
          diffuseColor.rgb*=mix(.93+(stone-.90)*.92,.71+(noiseValue-.5)*1.1+(lawn-.5)*.42,grass);
          diffuseColor.rgb*=mix(vec3(1.),vec3(.78,1.01,.68),grass);
          // Local coordinates aligned to the map's two carriageways.
          vec2 uv=vec2(groundUV.x-gateXZ.x,gateXZ.y-groundUV.y);
          vec2 fw=max(fwidth(uv),vec2(.002));
          vec2 plazaUV=uv-vec2(-18.,437.);
          float radius=length(plazaUV);
          float block=fract(sin(dot(floor(uv/vec2(1.25,.78)),vec2(117.03,16.38)))*1741.);
          vec2 joints=abs(fract(uv/vec2(1.25,.78))-.5);
          float grout=smoothstep(.476,.5,max(joints.x,joints.y))*(1.-smoothstep(.016,.14,max(fw.x,fw.y)));
          float mottling=texture2D(grain,groundUV*.058).r;
          vec3 limestone=vec3(.457,.445,.406)*(.76+.175*block+.185*noiseValue+.097*mottling-.36*grout);
          limestone*=.87+.128*stone;
          // Replace broad, repeated paving with the smaller units visible in
          // the teaching courts. Retain all mapped sports and route markings.
          limestone=mix(limestone,pavingBond(uv,1.,false,false),.82);
          vec3 lawnColor=mix(vec3(.084,.192,.041),vec3(.205,.284,.083),smoothstep(.16,.73,mottling));
          lawnColor*=.42+.53*lawn+.54*noiseValue;
          float green=smoothstep(.014,.082,rgb.g-max(rgb.r,rgb.b));
          lawnColor=mix(lawnColor,vec3(.244,.17,.094)*(.63+.92*noiseValue+.42*(lawn-.5)),.68*winterSky);
          vec3 land=mix(limestone,lawnColor,green);
          float square=(1.-smoothstep(48.,49.,abs(uv.x+1.)))*smoothstep(397.,407.,uv.y)*(1.-smoothstep(568.,579.,uv.y));
          float rings=abs(fract((radius-2.)/4.)-.5)*4.;
          float line=(1.-smoothstep(.095,.19+fwidth(radius),rings))*(1.-smoothstep(20.4,20.7,radius));
          vec3 tiles=mix(limestone,vec3(.19,.134,.094),line);
          tiles*=mix(.72,1.,smoothstep(1.65,3.,radius));
          // The median ends in a planted oval. Two recessed lawns frame
          // the paved approach to the entrance north of the flag.
          float oval=length((uv-vec2(-1.9,476.2))*vec2(1.,1.26))-9.57;
          vec2 court=abs(vec2(abs(uv.x+1.5)-28.,uv.y-519.))-vec2(7.8,21.);
          float border=min(oval,length(max(court,0.))+min(max(court.x,court.y),0.)-1.1);
          tiles=mix(tiles,limestone*.63,1.-smoothstep(.33,.46,border));
          tiles=mix(tiles,lawnColor*(.76+.24*smoothstep(0.,1.,-border)),1.-smoothstep(-.06,.06,border));
          // Rounded ends from OSM 924354545 and 924354544. The forecourt
          // of the sculpture and the east-west crossing stay paved.
          float verge=min(${vergeShader(medians[0])},${vergeShader(medians[1])});
          float field=1.-smoothstep(-.05,.05,verge);
          float kerb=1.-smoothstep(.17,.26,abs(verge-.13));
          float axis=(1.-smoothstep(47.,51.,abs(uv.x-1.7)))*smoothstep(3.,7.,uv.y)*(1.-smoothstep(392.,401.,uv.y));
          // The baked lawn colour extends beyond the curved kerb at the ends.
          float margin=(1.-smoothstep(6.,7.,verge))*(1.-smoothstep(11.6,12.8,abs(uv.x-1.7)));
          vec3 avenue=mix(mix(land,limestone,margin),lawnColor,field);
          avenue=mix(avenue,limestone*.85,kerb);
          avenue*=.65+.35*smoothstep(.0,.135,abs(verge-.105)-.084);
          float walkX=abs(uv.x>0. ? uv.x-22.1 : uv.x+17.56);
          float footpath=(1.-smoothstep(1.04,1.11,walkX))*smoothstep(31.,32.,uv.y)*(1.-smoothstep(316.,317.,uv.y));
          avenue=mix(avenue,limestone,footpath);
          float band=abs(abs(uv.x-1.7)-22.15);
          float hedge=1.-smoothstep(.4,1.8,band);
          avenue*=1.-.41*hedge;
          float steps=step(563.,uv.y)*step(uv.y,577.)*(1.-step(38.,abs(uv.x)));
          float lip=1.-smoothstep(.06,.1+fw.y,fract(uv.y/.73));
          tiles*=1.-steps*(.12+.28*lip);
          // Courtyard paving and planted strips follow the actual footpaths.
          float offset1=abs(uv.y-(542.-(uv.x+152.)*3./83.));
          float offset2=abs(uv.y-(464.+(uv.x+151.)*3./78.));
          float offset3=abs(uv.y-(342.-(uv.x+139.)/78.));
          float offset=min(min(offset1,offset2),offset3);
          float garden=(1.-smoothstep(7.2,8.3,offset))*(1.-smoothstep(35.,37.,abs(uv.x+(offset3<8.?178.:192.))));
          vec3 path=mix(limestone*.75,lawnColor*.8,smoothstep(2.85,3.,offset));
          path*=mix(.71,1.,smoothstep(0.,1.7,abs(offset-5.4)));
          float softness=max(axis,square);
          diffuseColor.rgb=mix(diffuseColor.rgb,mix(avenue,tiles,square)*contactAO,softness);
          diffuseColor.rgb=mix(diffuseColor.rgb,path*contactAO,garden);
          vec3 plot=texture2D(gardenMap,clamp((vec2(512.,740.)+uv*vec2(1.,-1.))/vec2(1024.,768.),0.,1.)).rgb;
          // An irregular line of exposed soil softens the lawn edge at eye level.
          float turf=smoothstep(.39,.61,plot.r+.095*(noiseValue-.5));
          float edge=1.-smoothstep(.05,.4,abs(plot.r-.5));
          // The grass and its litter share the same garden mask. Break up
          // patches of exposed soil and straw without colouring the paths.
          float thatch=texture2D(grain,groundUV*1.67).r;
          float coverage=smoothstep(.22,.72,noiseValue*.61+thatch*.39);
          vec3 lawnBed=lawnColor*(.77+.39*thatch+.16*(noiseValue-.45));
          vec3 mulch=vec3(.122,.077,.04)*(.61+.84*thatch);
          lawnBed=mix(lawnBed,mulch,(.21+.47*winterSky)*(1.-coverage));
          vec3 yard=mix(limestone*.87,lawnBed,turf);
          yard=mix(yard,vec3(.115,.083,.045)*(.66+.62*noiseValue),edge*.56);
          diffuseColor.rgb=mix(diffuseColor.rgb,yard*contactAO*(1.-.19*edge),smoothstep(.05,.96,plot.g));
          // Unmarked resilient surface between the graduate residences and
          // Xueyuan. No unverified lines, equipment, signs or colliders.
          vec3 track=vec3(.295,.134,.084)*(.76+.32*noiseValue+.15*lawn);
          diffuseColor.rgb=mix(diffuseColor.rgb,track*contactAO,smoothstep(.35,.65,plot.b));
          // Flecks of dry blades and darker humus break up the winter turf
          // at walking height. Reuse the existing close and distant samples.
          float dryTips=smoothstep(.36,.68,thatch+.32*(mottling-.5));
          vec3 straw=mix(vec3(.164,.109,.063),vec3(.328,.25,.134),dryTips)
            *(.53+1.04*noiseValue+.69*(lawn-.5));
          float district=(1.-smoothstep(55.,87.,abs(uv.x+230.)))*(1.-smoothstep(62.,84.,abs(uv.y-354.)));
          float onLawn=green*(1.-square)*(1.-plot.b)*(1.-axis)*(1.-garden);
          diffuseColor.rgb=mix(diffuseColor.rgb,straw*contactAO,winterSky*max(green*district*.81,onLawn*.61));
          vec2 winterBed=abs(uv-vec2(93.,567.));
          float dry=(1.-smoothstep(37.,60.,winterBed.x))*(1.-smoothstep(10.,28.,winterBed.y));
          dry=max(dry,green*(1.-smoothstep(126.,168.,abs(uv.x-160.)))*(1.-smoothstep(16.,39.,abs(uv.y-569.))));
          // The grass behind the seat is straw coloured even under the
          // cool blue winter skylight. Use the same extent as the tufts.
          vec2 patchDist=abs(uv-vec2(92.78,568.27));
          float seatGrass=(1.-smoothstep(4.44,4.84,patchDist.x))*(1.-smoothstep(2.7,3.13,patchDist.y));
          float leafBed=uv.y-(572.88+(uv.x-50.79)*.02229);
          if(uv.x>55. && uv.x<132. && leafBed>1.32 && leafBed<3.16) {
            float crumbs=texture2D(paverGrain,uv*3.3).r;
            straw*=vec3(.84,.72,.71)*(.52+1.19*crumbs+.33*noiseValue)*(.64+.4*smoothstep(.22,.85,abs(leafBed-2.34)));
          }
          vec2 clearing=abs(uv-vec2(103.8,566.));
          float bank=(1.-smoothstep(4.,7.6,clearing.x))*(1.-smoothstep(3.2,6.2,clearing.y));
          straw*=1.+seatGrass*(.41+.47*noiseValue)+bank*(.09+.43*coverage);
          diffuseColor.rgb=mix(diffuseColor.rgb,straw*contactAO,winterSky*dry*.88);
          diffuseColor.rgb=graniteWalk(uv,diffuseColor.rgb,contactAO);
        `).replace('#include <opaque_fragment>',`
          // Broken highlights on dry polished granite. Reflections move with
          // the eye. The broad diffuse spill stays fixed at the glazing.
          if(libraryDay<.999 && uv.y>392. && uv.y<576. && abs(uv.x+11.)<57.) {
            vec2 eyeUV=mat2(${[c,s,-s,c].join(',')})*cameraPosition.xz-gateXZ;
            eyeUV.y=-eyeUV.y;
            vec2 sight=uv-eyeUV;
            float range=max(.1,length(sight));
            vec2 dir=sight/range;
            float scatter=texture2D(paverGrain,uv*.91).r;
            float grainHi=texture2D(paverGrain,uv*3.12).r;
            float grit=.41+.51*scatter+.41*grainHi+.18*block;
            float nightZone=smoothstep(392.,410.,uv.y)*(1.-smoothstep(561.,576.,uv.y))
              *(1.-smoothstep(42.,57.,abs(uv.x+11.)))*(1.-green);
            float nWall=555.12+5.36*smoothstep(-44.,-26.,uv.x)+3.02*smoothstep(-17.,-8.,uv.x);
            float dist=length(vec2(uv.x-clamp(uv.x,-43.,-8.),uv.y-nWall));
            float wash=1./(1.+.071*dist*dist);
            // Project the visible width of each opening perpendicular to
            // the reflected ray. Dry granite scatters the light over a
            // larger angle than wet stone. Keep the overcast sky dark.
            float sheen=0.;
            if(dist<34.) {
              vec2 sideways=vec2(dir.y,-dir.x);
              float slope=max(.5,cameraPosition.y)/range;
              float rough=mix(.136,.059,libraryRain)*(.78+.44*scatter);
              for(int j=0;j<${openings.length};j++) {
                vec4 bay=lobbySpans[j];
                vec2 span=bay.xy-uv;
                float along=dot(dir,span);
                float halfSpan=abs(dot(sideways,bay.zw));
                float blur=.25+rough*max(0.,along);
                float spread=abs(dot(sideways,span));
                float profile=1.-smoothstep(halfSpan-blur,halfSpan+blur,spread);
                float height=along*slope;
                float glass=smoothstep(.34,2.64,height)*(1.-smoothstep(5.2,9.6,height));
                sheen+=glass*profile*min(1.,halfSpan/blur);
              }
              sheen*=1.-smoothstep(13.,34.,dist);
            }
            float depth=1.-smoothstep(.0,1.1,abs(uv.y-nWall+2.64));
            vec3 pool=vec3(.13,.112,.095)*smoothstep(471.,510.,uv.y)*(.29+.71*wash);
            pool+=vec3(.98,.965,.958)*(.77*wash+min(sheen,1.)*(.76+.65*libraryRain)*grit)*(1.-.52*depth);
            // Project the two rows of globe lights back along the view ray.
            for(int j=0;j<12;j++) {
              float n=(j<4?413.16:498.29)+13.5*mod(float(j),4.);
              vec2 dl=vec2(j<8?12.77:-20.88,n)-uv;
              float across=dot(dl,vec2(dir.y,-dir.x));
              float along=dot(dir,dl);
              float spot=1./(1.+.035*dot(dl,dl));
              float stretch=along-range*5.6/max(.7,cameraPosition.y);
              float shine=exp(-across*across*.24-stretch*stretch*.0027);
              pool+=vec3(1.,.901,.74)*(.37*spot+.29*shine);
            }
            float band=max(step(.963,fract(uv.x/10.)),step(.94,fract(uv.y/7.8)));
            float slabRoughness=.74+.47*scatter+.16*(grainHi-.5);
            pool*=grit*slabRoughness*(1.-.16*band-.24*grout);
            outgoingLight+=pool*diffuseColor.rgb*(1.-libraryDay)*nightZone;
          }
          #include <opaque_fragment>
`);
        window.PixelLandscape.streetLight(shader,sky,true);
      };
    });
    function layer(key,tint,texture,rise) {
      styles[key]={tint,texture,rise,vertices:[],uv:[]};
    }
    layer('walk','#dfd0b5',brick,.015);
    layer('edge','#d7d6c8',brick,.021);
    layer('service','#b5b7ae',brick,.028);
    layer('street','#666c77',asphalt,.037);
    layer('paint','#faf8eb',null,.058);
    function vertex(style,x,z,y) {
      style.vertices.push(x,y+style.rise,z);
      const repeat = style.texture===brick ? .18 : .14;
      style.uv.push(cos(x,z)*repeat,sin(x,z)*repeat);
    }
    function strip(key,a,b,width) {
      const style=styles[key], distance=Math.hypot(b.x-a.x,b.z-a.z);
      if (distance<.001) return;
      const x=(b.z-a.z)*width/distance,z=(a.x-b.x)*width/distance;
      for (const [p,side] of [[a,1],[a,-1],[b,1],[a,-1],[b,-1],[b,1]])
        vertex(style,p.x+x*side,p.z+z*side,p.y);
    }
    function cap(key,p,r) {
      const style=styles[key];
      for (let i=0;i<14;i++) {
        const a=i*Math.PI/7, b=(i+1)*Math.PI/7;
        vertex(style,p.x,p.z,p.y);
        vertex(style,p.x+Math.cos(b)*r,p.z+Math.sin(b)*r,p.y);
        vertex(style,p.x+Math.cos(a)*r,p.z+Math.sin(a)*r,p.y);
      }
    }
    // Replace blurry baked parking stripes using the same stone and paint
    // batches as the adjoining walks. Leave access aisles free of markings.
    for(const {ring,bays} of courts?.lots || []) {
      const corners=ring.map(([e,n])=>window.PixelAvenue.point(T,world,e,0,n));
      for(const face of T.ShapeUtils.triangulateShape(corners.map(p=>new T.Vector2(p.x,-p.z)),[]))
        for(const k of face) vertex(styles.service,corners[k].x,corners[k].z,0);
      let lastEdge;
      for(const [a,b,c,d] of bays) {
        strip('paint',a,b,.055);
        if(!lastEdge || a.distanceToSquared(lastEdge)>1e-6) strip('paint',a,d,.048);
        lastEdge=b;
        strip('paint',b,c,.048);
        strip('paint',d,d.clone().lerp(c,.17),.048);
        strip('paint',c,c.clone().lerp(d,.17),.048);
      }
    }
    const localPoint=(x,n)=>window.PixelAvenue.point(T,world,x,0,n);
    const junction=localPoint(-231.4,343.22);
    // Huicui Road at Huadong Road. Project each crossing separately to
    // retain the kink between the two halves of the mapped carriageway.
    for(const [x,n] of [[-229.49,299.17],[-230.43,383.4],[-265.39,343.72],[-181.51,345.38]]) {
      const axis=localPoint(x,n).sub(junction).normalize();
      const across=new T.Vector3(axis.z,0,-axis.x);
      const at=(d,k)=>junction.clone().addScaledVector(axis,d).addScaledVector(across,k);
      for(let i=-4;i<=4;i++) strip('paint',at(5.68,i*.802),at(8.72,i*.802),.193);
      strip('paint',at(10.4,.08),at(10.4,3.47),.102);
      for(const k of [-3.51,3.51]) strip('paint',at(5,k),at(26,k),.052);
      if(n<300) {
        strip('paint',at(16.82,1.79),at(13.56,1.79),.126);
        const a=at(12.41,1.79),b=at(14.13,1.29),c=at(14.13,2.29);
        for(const p of [a,b,c]) vertex(styles.paint,p.x,p.z,0);
      }
      if(n<300 || (x>-200 && n<350)) {
        const side=n<300?1:-1,len=n<300?41:46.9;
        strip('service',at(4.28,side*5.64),at(len,side*5.64),2.03);
        strip('edge',at(4.26,side*7.8),at(len,side*7.8),.18);
      }
    }
    strip('service',localPoint(-241,347.8),localPoint(-241,358),5.93);
    const path=(e,k=0)=>localPoint(e,352.81+(e+231.4)*.0433+k);
    strip('service',path(-226.7),path(-185),1.91);
    strip('service',localPoint(-207.7,353),localPoint(-207.7,358.62),2.4);
    strip('service',localPoint(-201.52,355.77),localPoint(-201.52,358.52),3.48);
    for(const k of [-2.02,2.02]) {
      for(const [a,b] of k<0?serviceEdges.south:serviceEdges.north) strip('edge',path(a,k),path(b,k),.12);
    }
    const inCourt=point=>{
      const north=sin(235.5,435)-sin(point.x,point.z);
      return north>487 && north<579 && Math.abs(cos(point.x,point.z)-cos(235.5,435))<43;
    };
    for (const road of world.roads) {
      if (road.bridge || road.tunnel || road.layer<0 || road.layer>0 ||
        /primary|secondary|motorway|trunk/.test(road.highway) || road.vehicleRamp) continue;
      // Keep the pedestrian square continuous across the mapped centreline.
      // Navigation still follows the original graph underneath.
      if (road.points.every(([x,y])=>Math.abs(x-gate.x)<24*scale && (gate.y-y)>342*scale && (gate.y-y)<482*scale)) continue;
      const type = road.kind==='road' ? 'street' : road.kind==='service' ? 'service' : 'walk';
      const width = road.width / (2*scale);
      const points = road.points.map(([x,y])=>geo.to3D({x,y}));
      if (points.length<2 || width<=0) continue;
      const hasLine = type==='street' && road.width>=3.1 && !road.highway?.includes('link');
      for (let i=0; i<points.length; i++) {
        const a = points[i], b = points[i+1];
        if (a.y>.15 || a.y<-.1) continue;
        if (inCourt(a) && (!b || inCourt(b))) continue;
        if (type==='street') cap('edge',a,width+.22);
        cap(type,a,width);
        if (!b || b.y>.15 || b.y<-.1) continue;
        const length=a.distanceTo(b);
        if (length<.03) continue;
        if (type==='street') strip('edge',a,b,width+.22);
        strip(type,a,b,width);
        if (hasLine) {
          for (let d=5;d<length-5;d+=8) {
            const start=a.clone().lerp(b,d/length),end=a.clone().lerp(b,Math.min(d+3.6,length-3)/length);
            if(start.distanceToSquared(junction)>9**2 && end.distanceToSquared(junction)>9**2)
              strip('paint',start,end,.08);
          }
        }
      }
    }
    if(courts?.eastWalk) {
      const line=courts.eastWalk.shoulder.map(([x,n])=>localPoint(x,n));
      for(let i=1;i<line.length;i++) {
        strip('service',line[i-1],line[i],.907);
        cap('service',line[i],.906);
      }
    }
    // Keep openings around existing trunks where the courtyard is paved.
    const wells=[];
    for (const tree of trees) {
      if (tree.inBed) continue;
      if(tree.length>1 && !tree.row && !tree.paved) {
        const e=c*(tree.x-235.5)-s*(tree.z-435);
        const n=-s*(tree.x-235.5)-c*(tree.z-435);
        const setback=Math.abs(e+231.4-.02365*(n-343.22)+.0041*Math.max(0,n-394.));
        if(n>355 && n<501 && setback>4.49 && setback<7.03 && Math.abs(geo.height(tree.x,tree.z,0))<.08) {
          wells.push({x:tree.x,z:tree.z,base:geo.height(tree.x,tree.z,0),row:true});
          continue;
        }
      }
      if (tree.row || tree.paved) {
        wells.push({x:tree.x,z:tree.z,base:geo.height(tree.x,tree.z,0),row:true,yard:tree.yard});
        continue;
      }
      if (tree.kind==='blossom') {
        // Only the paved gap between the two rounded medians. A tree in
        // a grass island, lawn or kerb transition needs no stone surround.
        const u=c*(tree.x-235.5)-s*(tree.z-435);
        const n=-s*(tree.x-235.5)-c*(tree.z-435);
        if(Math.abs(u)<9 && n>140 && n<235 && medians.every(m=>vergeAt(m,u,n)>1.65))
          wells.push({x:tree.x,z:tree.z,base:geo.height(tree.x,tree.z,0),row:true});
        continue;
      }
      if (tree.kind) continue;
      const {x,y}=geo.toMap(tree.x,tree.z);
      const u=(x-gate.x)/scale,v=(gate.y-y)/scale;
      // Trunks already in the GLB extend past the beds outside engineering E.
      // Inset the bases on the paved gaps only, never in the lawn itself.
      if (v>80 && v<87 &&
          ((u>240 && u<258.5) || (u>303 && u<340.5))) {
        const base=geo.height(tree.x,tree.z,tree.base);
        if(Math.abs(base)<.09) wells.push({x:tree.x,z:tree.z,base,row:true});
        continue;
      }
      if (Math.abs(u+1)>47 || v<408 || v>563) continue;
      if (Math.hypot(u+1.9,(v-476.2)*1.26)<10 ||
          (Math.abs(Math.abs(u+1.5)-28)<9 && Math.abs(v-519)<23)) continue;
      // The exported trunks extend 12 cm below grade. Seat the edging
      // on the walkable surface, not at the bottom of the trunk.
      const base=geo.height(tree.x,tree.z,tree.base);
      if (Math.abs(base)<.15) wells.push({x:tree.x,z:tree.z,base});
    }
    if (wells.length) scene.add(treeWells(T,wells,world.northAngle,textures,sky));
    const yards=understory(T,scene,wells,world.northAngle);
    // Paint crosswalks inside the two long avenue carriageways only.
    for (const road of world.roads) {
      if (road.name!=='光华大道' || road.width<4.8) continue;
      const points=road.points.map(([x,y])=>geo.to3D({x,y}));
      for (let i=1;i<points.length;i++) {
        const a=points[i-1], b=points[i];
        const length=Math.hypot(b.x-a.x,b.z-a.z);
        if (length<42) continue;
        const nx=(b.z-a.z)/length, nz=(a.x-b.x)/length;
        for (const end of (i===1 ? [8,length-8] : [length-8])) {
          for (let mark=-4;mark<=4;mark++) {
            const at=d=>{
              const p=a.clone().lerp(b,d/length);
              p.x+=nx*mark; p.z+=nz*mark;
              return p;
            };
            strip('paint',at(end-1.8),at(end+1.8),.245);
          }
        }
      }
    }
    for (const style of Object.values(styles)) {
      if (!style.vertices.length) continue;
      const shape = new T.BufferGeometry();
      shape.setAttribute('position',new T.Float32BufferAttribute(style.vertices,3));
      shape.setAttribute('uv',new T.Float32BufferAttribute(style.uv,2));
      shape.computeVertexNormals();
      const surface = new T.Mesh(shape,new T.MeshLambertMaterial({
        color:style.tint,map:style.texture,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-.6,
      }));
      if(style===styles.street || style===styles.paint) {
        const isPaint=style===styles.paint;
        surface.material.customProgramCacheKey=()=>isPaint?'road-paint':'asphalt';
        surface.material.onBeforeCompile=shader=>{
          Object.assign(shader.uniforms,{gravel:{value:asphalt},mineral:{value:textures.stone},contact:{value:ao},
            mapUV:{value:mapUV},wet:sky.wet,rainTime:sky.rainTime,skyTone:sky.horizon,sunDir:sky.sunDir,day:sky.day});
          shader.vertexShader='uniform mat3 mapUV; varying vec3 streetPos; varying vec2 roadUV,contactUV;\n'+
            shader.vertexShader.replace('#include <begin_vertex>',`
              #include <begin_vertex>
              streetPos=position; roadUV=uv*7.142857;
              contactUV=(mapUV*vec3(position.xz,1.)).xy;
            `);
          shader.fragmentShader='varying vec3 streetPos; varying vec2 roadUV,contactUV; uniform sampler2D gravel,mineral,contact; uniform vec3 skyTone,sunDir; uniform float wet,day,rainTime;\n'+shader.fragmentShader.replace(
            '#include <map_fragment>',`
              vec2 st=roadUV;
              vec2 grainUV=mat2(.88,-.475,.475,.88)*st;
              float fines=texture2D(mineral,grainUV*.94).r;
              float chips=texture2D(gravel,st*.51).r;
              float stone=texture2D(gravel,st*.132+vec2(.11,.29)).r;
              float wide=texture2D(mineral,grainUV*.047).r;
              float aggregate=texture2D(gravel,st*.031+wide*.02).r;
              float pores=smoothstep(.19,.63,fines*.62+chips*.38);
              float contactAO=texture2D(contact,contactUV).r;
              ${isPaint?`
              float loss=smoothstep(.24,.56,.34*wide+.36*chips+.30*fines);
              diffuseColor.rgb*=.26+.36*pores+.30*loss+.12*stone;
              diffuseColor.rgb*=mix(vec3(.76,.75,.69),vec3(.99,.99,.97),loss);
              `:`
              float lift=.81+.72*(stone-.5)+.25*(aggregate-.5)+.20*(wide-.5)+.21*(chips-.5)+.18*(fines-.5);
              diffuseColor.rgb*=max(.16,lift)*(.89+.15*pores);
              diffuseColor.rgb*=mix(vec3(.95,.97,1.016),vec3(1.086,1.03,.93),smoothstep(.27,.69,wide));
              `}
              diffuseColor.rgb*=mix(.38,1.,contactAO);
              diffuseColor.rgb*=1.-.39*wet;
            `).replace('#include <opaque_fragment>',`
              // Fine aggregate reflects the sky at shallow angles. Rain
              // reveals a stronger, broken reflection on the same surface.
              vec3 eye=normalize(cameraPosition-streetPos);
              float edge=pow(1.-clamp(eye.y,0.,1.),5.);
              float film=wet*smoothstep(.32,.59,aggregate*.61+wide*.39);
              float sheen=edge*(.028*day+film*.39)*contactAO;
              // Let small ripples catch the sky only on nearby patches of water.
              // Road paint and asphalt use the same metre coordinates and time.
              float reach=length(cameraPosition-streetPos);
              float footprint=length(fwidth(st));
              if (rainTime>=0. && reach<13. && film>.01) {
                vec2 cells=grainUV*1.8;
                vec2 cell=floor(cells);
                float seed=fract(52.982*fract(dot(cell,vec2(.06711,.00584))));
                float t=rainTime*(1.16+.59*seed)+seed*81.;
                vec3 hash=fract(vec3(cell,floor(t))*vec3(.1031,.11369,.13787));
                hash+=dot(hash,hash.yzx+19.19);
                vec2 centre=.26+.48*fract((hash.xx+hash.yz)*hash.zy);
                float age=fract(t);
                float radius=length(fract(cells)-centre);
                float band=.012+min(.048,footprint*.49);
                float wave=1.-smoothstep(0.,band,abs(radius-.014-.29*age));
                float pulse=(1.-smoothstep(.05,.63,age))*(1.-smoothstep(7.,13.,reach));
                sheen+=film*contactAO*pulse*wave*(.16+.25*edge);
              }
              vec3 reflected=reflect(-eye,vec3(0.,1.,0.));
              float glint=pow(max(0.,dot(reflected,sunDir)),32.);
              outgoingLight=mix(outgoingLight,skyTone,sheen);
              outgoingLight+=vec3(.94,.77,.58)*glint*(.028+.21*film)*day*pores;
              #include <opaque_fragment>
            `);
          window.PixelLandscape.streetLight(shader,sky,true);
        };
      }
      if (style.texture===brick) {
        surface.material.customProgramCacheKey=()=>'stoneWalk';
        surface.material.onBeforeCompile=shader=>{
          Object.assign(shader.uniforms,{contact:{value:ao},mapUV:{value:mapUV},wet:sky.wet,
            walkPavers:{value:style===styles.walk?1:0},gateXZ:{value:new T.Vector2(cos(235.5,435),sin(235.5,435))},paverGrain:{value:textures.stone}});
          shader.vertexShader='uniform mat3 mapUV; varying vec2 contactUV;\n'+shader.vertexShader.replace(
            '#include <begin_vertex>', '#include <begin_vertex>\ncontactUV=(mapUV*vec3(position.xz,1.)).xy;');
          shader.fragmentShader=graniteWalk+'varying vec2 contactUV; uniform vec2 gateXZ; uniform float wet,walkPavers; uniform sampler2D contact;\n'+shader.fragmentShader.replace(
            '#include <map_fragment>', `
            #include <map_fragment>
            float grain=texture2D(paverGrain,vMapUv*1.92).r;
            float weathering=texture2D(paverGrain,vMapUv*.21).r;
            float occlusion=texture2D(contact,contactUV).r;
            diffuseColor.rgb*=occlusion*(.54+.29*grain+.275*weathering);
            vec2 en=(vMapUv/.18-gateXZ)*vec2(1.,-1.);
            if(walkPavers>.5) diffuseColor.rgb=pavingBond(en,occlusion,false,false);
            diffuseColor.rgb=graniteWalk(en,diffuseColor.rgb,occlusion)*(1.-.23*wet);
            `);
          window.PixelLandscape.streetLight(shader,sky,true);
        };
      }
      surface.receiveShadow = true;
      scene.add(surface);
    }
    const covers=utilityCovers(T,scene,world);
    const fixtures=streetFurniture(T,scene,world,courts?.furniture||[]);
    const seating=courts?.eastWalk && seatWall(T,scene,world,courts.eastWalk,textures);
    const kerbs=kerbStones(T,scene,world,courts,textures,sky);
    const verge=avenueDetail(T,scene,world,sky,textures,courts);
    return (camera,quality,aerial,dt,weather,season)=>{
      covers(camera.position,quality,aerial);
      for(const prop of fixtures) prop.userData.focus(camera.position,quality,aerial);
      seating?.userData.focus(camera.position,quality,aerial,season);
      kerbs.userData.focus(camera.position,quality,aerial);
      yards(camera.position,quality,aerial,season);
      verge(camera,quality,aerial,dt,weather,season);
    };
  }
  window.PixelPaving3D = {build,avenueDetail,seatWall,streetFurniture,kerbStones,streetEdges,treeWells,understory,medians,vergeAt,lobbyOpenings};
})();
