// East library. The three embedded terrace surveys share the same 688 × 1004
// plan. Read height from the actual sloping deck, never from a flat bounding box.
(() => {
  'use strict';

  function deckSampler(T,geometry) {
    const {position,uv}=geometry.attributes;
    const index=geometry.index, triangles=[];
    for(let k=0;k<index.count;k+=3) {
      const [a,b,c]=[0,1,2].map(j=>{
        const i=index.getX(k+j);
        return new T.Vector3(uv.getX(i)*688,uv.getY(i)*1004,0);
      });
      const minX=Math.min(a.x,b.x,c.x),maxX=Math.max(a.x,b.x,c.x);
      const minY=Math.min(a.y,b.y,c.y),maxY=Math.max(a.y,b.y,c.y);
      triangles.push({a,b,c,k,minX,maxX,minY,maxY});
    }
    const pixel=new T.Vector3(),weights=new T.Vector3(),v=new T.Vector3();
    return (x,y,rise=0)=>{
      pixel.set(x,y,0);
      for(const f of triangles) {
        if(x<f.minX || x>f.maxX || y<f.minY || y>f.maxY) continue;
        if(!T.Triangle.getBarycoord(pixel,f.a,f.b,f.c,weights) ||
           Math.min(weights.x,weights.y,weights.z)<-1e-6) continue;
        const point=new T.Vector3(0,rise,0);
        for(let j=0;j<3;j++) {
          v.fromBufferAttribute(position,index.getX(f.k+j));
          point.addScaledVector(v,weights.getComponent(j));
        }
        return point;
      }
      return null;
    };
  }

  function finish(material,sky,textures) {
    const roof=/^东馆第[123]台地/.test(material.name);
    const facade=material.name==='东馆 · 连续蓝灰玻璃';
    if(!roof && !facade) return;
    material.customProgramCacheKey=()=>roof?'library-garden':'library-ribbon';
    material.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,{day:sky.day,dusk:sky.dusk,turf:{value:textures.turf}});
      shader.vertexShader='varying vec3 site;\n'+shader.vertexShader.replace(
        '#include <begin_vertex>','#include <begin_vertex>\nsite=position;');
      const surface=roof?`
        // Retain the survey's footprints of planting beds and paths.
        vec3 base=diffuseColor.rgb;
        float grass=smoothstep(.004,.044,base.g-max(base.b,base.r)*.93);
        float sandy=smoothstep(.033,.14,base.r-base.b)*(1.-grass);
        float grain=texture2D(turf,site.xz*.24).r;
        vec2 paving=site.xz*vec2(.86,1.34);
        vec2 edge=abs(fract(paving)-.5);
        vec2 aa=max(fwidth(paving),vec2(.002));
        vec2 seam=smoothstep(vec2(.473)-aa*.42,vec2(.486)+aa*.42,edge);
        float cut=max(seam.x,seam.y)*(1.-smoothstep(.23,.8,max(aa.x,aa.y)));
        vec3 path=mix(base,vec3(.57,.46,.32),.62)*(.89+.23*grain-.24*cut);
        vec3 planted=mix(base,vec3(.085,.18,.033),.39)*(.67+.68*grain);
        diffuseColor.rgb=mix(mix(base,path,sandy),planted,grass);
      `:`
        vec3 worldNormal=inverseTransformDirection(normal,viewMatrix);
        vec3 eye=normalize(cameraPosition-site);
        vec3 reflection=reflect(-eye,worldNormal);
        float grazing=pow(1.-abs(dot(eye,worldNormal)),3.);
        float skyMix=smoothstep(-.37,.25,reflection.y);
        float trees=texture2D(turf,reflection.xz*2.5+site.xz*.005).r;
        vec3 reflected=mix(vec3(.07,.15,.13)*(.3+trees),vec3(.29,.47,.63),skyMix);
        reflected=mix(reflected,vec3(.8,.38,.23),dusk*.35);
        vec2 panels=vec2(dot(site.xz,vec2(.81,-.59))/2.1,site.y/4.3);
        float shade=.89+.11*fract(sin(dot(floor(panels),vec2(31.1,73.3)))*4379.);
        float rail=smoothstep(.477,.5,abs(fract(panels.y)-.5));
        diffuseColor.rgb=mix(vec3(.049,.113,.16)*shade,vec3(.32,.40,.41),rail);
        totalEmissiveRadiance+=reflected*day*(.39+.54*grazing);
        totalEmissiveRadiance+=vec3(.94,.56,.24)*smoothstep(.938,.957,shade)*(1.-day)*.38;
      `;
      shader.fragmentShader='varying vec3 site; uniform float day,dusk; uniform sampler2D turf;\n'+
        shader.fragmentShader.replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n'+surface);
    };
  }

  function build(T,scene,root,sky,textures) {
    const decks=[];
    root.traverse(mesh=>{
      if(mesh.material) finish(mesh.material,sky,textures);
      const id=mesh.material?.name.match(/^东馆第([123])台地/);
      if(id) decks[Number(id[1])]=deckSampler(T,mesh.geometry);
    });
    if(!decks[1] || !decks[2] || !decks[3]) return ()=>{};
    const group=new T.Group();
    group.name='东馆 · 退台花园与采光天窗';
    scene.add(group);
    const glass=[],trim=[],leaf=[];
    const frame=new T.Object3D(),direction=new T.Vector3(),axis=new T.Vector3(1,0,0);
    let seed=117;
    const rand=()=>(seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296;

    function strut(a,b,width,height,tint=0xe3e6df) {
      frame.position.lerpVectors(a,b,.5);
      direction.subVectors(b,a);
      frame.scale.set(direction.length()+width*.4,height,width);
      frame.quaternion.setFromUnitVectors(axis,direction.normalize());
      frame.updateMatrix();
      trim.push([frame.matrix.clone(),tint]);
    }

    // The blue wells on the first terrace and the smaller triangular lights
    // on the top garden follow outlines traced in the existing roof survey.
    function light(level,ring,rise) {
      const edge=ring.map(([u,v])=>decks[level](u,v,.26));
      if(edge.some(p=>!p)) return;
      const mid=new T.Vector3();
      for(const p of edge) mid.add(p);
      mid.multiplyScalar(1/edge.length);
      mid.y+=rise;
      const small=level===3;
      for(let i=0;i<edge.length;i++) {
        const a=edge[i],b=edge[(i+1)%edge.length];
        glass.push(...a.toArray(),...b.toArray(),...mid.toArray());
        strut(a,b,small ? .24:.38,.52);
        strut(a,mid,small ? .065:.105,.13,0xa6babf);
        if(!small) for(const f of [.25,.5,.75])
          strut(a.clone().lerp(mid,f),b.clone().lerp(mid,f),.085,.13,0xc8d2d4);
      }
    }
    light(1,[[190,594],[201,580],[233,561],[241,610],[253,646],[275,673],[267,682],[224,648],[197,618]],1.45);
    light(1,[[298,690],[332,697],[373,696],[400,689],[387,725],[370,730],[327,715],[291,701]],1.1);
    for (const ring of [
      [[264,486],[286,478],[290,502]], [[267,514],[297,528],[272,552]],
      [[276,587],[303,592],[284,612]], [[353,657],[366,640],[380,655]],
      [[391,640],[419,636],[414,650]], [[431,638],[440,610],[464,625]],
      [[477,615],[506,595],[510,625]],
    ]) light(3,ring,.54);

    // Plant only the green strips on the terrace. Leave the two paths,
    // openings and the crossing between the glazed wells clear.
    function row(level,points,radius) {
      const curve=new T.CatmullRomCurve3(points.map(([x,y])=>new T.Vector3(x,y,0)));
      const count=Math.ceil(curve.getLength()/(radius*4.6));
      for(let j=0;j<=count;j++) {
        const q=curve.getPointAt(j/count);
        const p=decks[level](q.x+rand()*1.2,q.y+rand()*1.2,.19);
        if(!p) continue;
        frame.position.copy(p);
        frame.rotation.set(0,rand()*Math.PI,0);
        const size=radius*(.83+rand()*.31);
        frame.scale.set(size,.66*size,size*.93);
        frame.updateMatrix();
        leaf.push([frame.matrix.clone(),[0x3c6537,0x5b8135,0x617a2a,0x467041][Math.floor(rand()*4)]]);
      }
    }
    row(1,[[91,811],[104,770],[121,744],[145,771],[161,816],[202,865],[253,874],[228,915]],1.02);
    row(1,[[340,922],[420,902],[493,871],[532,827],[545,761],[558,698]],.89);
    row(2,[[102,621],[122,656],[156,679]],1.06);
    row(2,[[135,691],[176,704],[251,760],[353,796],[404,786],[440,754]],1.04);
    row(2,[[228,734],[289,772],[373,811],[449,786],[481,722]],.86);
    row(3,[[357,379],[319,389],[307,438],[325,465]],.92);
    row(3,[[289,445],[304,525],[329,579],[372,602],[433,594]],.73);
    row(3,[[390,339],[432,377],[479,401],[544,451],[571,489]],.87);
    row(3,[[260,283],[307,316],[352,301],[366,251],[357,213]],.85);
    row(3,[[473,577],[520,552],[542,524]],.84);

    function instances(geometry,parts,name) {
      const mesh=new T.InstancedMesh(geometry,new T.MeshLambertMaterial(),parts.length);
      const color=new T.Color();
      parts.forEach(([matrix,tint],i)=>{
        mesh.setMatrixAt(i,matrix);
        mesh.setColorAt(i,color.setHex(tint));
      });
      mesh.name=name;
      mesh.castShadow=mesh.receiveShadow=true;
      group.add(mesh);
      return mesh;
    }
    instances(new T.BoxGeometry(),trim,'东馆 · 采光顶铝框');
    const shrubs=instances(new T.DodecahedronGeometry(.94,0),leaf,'东馆 · 屋顶绿篱');
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(glass,3));
    g.computeVertexNormals();
    const panes=new T.Mesh(g,new T.MeshLambertMaterial({color:0x6697b1,side:T.DoubleSide}));
    panes.name='东馆 · 玻璃天窗';
    group.add(panes);
    const center=new T.Box3().setFromObject(group).getCenter(new T.Vector3());
    return (camera,quality)=>{
      const distance=camera.position.distanceToSquared(center);
      group.visible=distance<(quality==='low'?230:520)**2;
      shrubs.visible=quality!=='low' || distance<135**2;
      panes.material.emissive.set(0xffc685).multiplyScalar((1-sky.day.value)*.52);
    };
  }
  window.PixelTerraces={build,deckSampler};
})();
