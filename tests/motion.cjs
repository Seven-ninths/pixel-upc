'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
global.window={};
for (const file of ['assets3d/engine','motion3d','sleeves3d']) require('../'+file+'.js');
const T=window.PixelEngine.THREE;
const {create,foot}=window.PixelMotion;
const free=()=>false;

test('落脚期间鞋底与路面同速反向移动，步态每周期两次着地',()=>{
  const dt=1/120;
  for(const v of [1.12,1.55,2.12,3.1,4.35,6.2]) {
    const motor=create();
    let planted=0,steps=0;
    for(let i=0;i<720;i++) {
      const s=motor.advance(dt,v,false,0,free);
      if (s.step) steps++;
      const phase=s.phase/(2*Math.PI);
      if (i<120 || phase<.09 || phase>.13) continue;
      const here=foot(s,1);
      const prev=foot({...s,phase:s.phase-2*Math.PI*dt*window.PixelMotion.cadence(v,false)},1);
      assert.ok(Math.abs(here.z-prev.z+dt*v)<.00015,'speed '+v);
      assert.ok(Math.abs(here.y-.093)<.002);
      planted++;
    }
    assert.ok(planted>=18);
    assert.ok(Math.abs(steps-window.PixelMotion.cadence(v,false)*12)<1.01);
  }
});

test('空格起跳受重力影响，空中不连跳，不产生脚步，落地后恢复',()=>{
  for(const dt of [1/120,1/30,.12]) {
    const m=create();
    m.advance(dt,1.55,false,2,free);
    assert.equal(m.jump(),true);
    let peak=0,touch=0;
    for(let i=0;i<1.2/dt;i++) {
      const s=m.advance(dt,1.55,false,2,free);
      if(s.airborne) {
        assert.equal(m.jump(),false);
        assert.equal(s.step,false);
      }
      if(s.landed)touch++;
      assert.ok(s.offset>=0);
      peak=Math.max(peak,s.offset);
    }
    assert.ok(peak>.56 && peak<.58);
    assert.equal(touch,1);
    assert.ok(m.jump());
    m.reset();
    assert.equal(m.state.offset,0);
    assert.equal(m.state.airborne,false);
  }
});

test('跳上台阶、跳下台阶、低顶净空、切换骑车',()=>{
  for(const step of [.141,-.282,0]) {
    const m=create();
    m.advance(.01,0,false,0,free);
    m.jump();
    let peak=0;
    for(let i=0;i<100;i++) {
      const y=i>=22?step:0;
      const s=m.advance(.01,0,false,y,h=>step===0 && h>.19);
      peak=Math.max(peak,s.offset+y);
      if(i===26 && step) assert.ok(Math.abs(s.offset+y-(3.52*.27-5.4*.27**2))<.001);
    }
    assert.equal(m.state.offset,0);
    if(!step) assert.ok(peak<=.19 && peak>.18);
    m.jump();
    m.advance(.1,5,true,0,free);
    assert.equal(m.state.airborne,false);
  }
});

test('第一人称双臂交替前摆，竖屏可见，渲染后恢复主场景设置',()=>{
  const arms=window.PixelSleeves.create(T),pose=create().state;
  const renderer={autoClear:true,clearDepth(){},render(scene,camera){
    assert.equal(this.autoClear,false);
    const left=scene.getObjectByName('左臂与手表'),right=scene.getObjectByName('右臂');
    assert.equal(left.position.y>right.position.y,pose.phase>0);
    for(const arm of [left,right]){
      assert.ok(arm.geometry.attributes.position.array.every(Number.isFinite));
      assert.ok(Math.abs(arm.position.clone().project(camera).x)<1);
    }
  }};
  for(const aspect of [.5,1.78]) for(const phase of [0,Math.PI]){
    Object.assign(pose,{weight:1,phase});
    arms.update(aspect,pose,{},0,780);
    arms.draw(renderer);
    assert.ok(renderer.autoClear);
  }
  arms.dispose();
});

test('步行起步和制动渐变，空中松键保留惯性，打开菜单可刹停',()=>{
  const m=create();
  m.advance(.016,0,false,0,free);
  const first=m.drive(4.35,0,.02)[0];
  assert.ok(first>0 && first<1);
  for(let i=0;i<20;i++) m.drive(4.35,0,.02);
  assert.ok(m.jump());
  const [vx]=m.drive(0,0,.1);
  assert.ok(vx>4);
  for(let i=0;i<50;i++) m.advance(.02,4,false,0,free);
  const slow=m.drive(0,0,.02)[0];
  assert.ok(slow>0 && slow<vx);
  m.brake();
  assert.deepEqual(m.drive(0,0,.02),[0,0]);
});

test('跑步握拳、起跳舒指，腕表按游戏分钟更新',()=>{
  const rig=window.PixelSleeves.create(T),state=create().state;
  let arm;
  const renderer={autoClear:true,clearDepth(){},render(scene){arm=scene.getObjectByName('左臂与手表')}};
  function sample(sprint,air,minute) {
    Object.assign(state,{weight:1,phase:0,sprint,air});
    rig.update(1.6,state,{},0,minute);
    rig.draw(renderer);
    return [arm.morphTargetInfluences[0],arm.geometry.attributes.position.version];
  }
  const [walk,v]=sample(0,0,515),[run,r]=sample(1,0,515.5),[jump,j]=sample(1,1,516);
  assert.ok(run>walk && walk>jump);
  assert.equal(r,v);
  assert.ok(j>r);
  assert.ok(arm.geometry.morphAttributes.position[0].array.every(Number.isFinite));
  rig.dispose();
});

test('从后跟到前掌的接地点不滑，脚离地和落地时前后速度连续',()=>{
  for(const [speed,sprint] of [[1.55,0],[4.35,1]]) {
    const stride=speed/window.PixelMotion.cadence(speed,false);
    const pose={...create().state,stride,weight:1,sprint,speed};
    const at=u=>foot({...pose,phase:u*Math.PI*2},1);
    const contact=Math.min(.58-.302*sprint,.87/stride);
    for(const u of [.03,contact*.82]) {
      const pivot=u<.08?-.083:.191;
      const worldZ=t=>{
        const f=at(t);
        return t*stride+f.z+pivot*Math.cos(f.angle)-.093*Math.sin(f.angle);
      };
      assert.ok(Math.abs(worldZ(u+.001)-worldZ(u))<1e-7);
    }
    for(const u of [contact,1]) {
      const h=.00001;
      const left=(at(u).z-at(u-h).z)/h;
      const right=(at(u+h).z-at(u).z)/h;
      assert.ok(Math.abs(left-right)<.004,'ankle speed at '+u);
    }
  }
});

test('轻推摇杆缩短步幅，加速时抬腿和摆臂逐渐过渡',()=>{
  const m=create();
  const move=speed=>m.advance(1/60,speed,false,0,free);
  for(let i=0;i<100;i++) move(.24);
  const slow=m.state.stride;
  for(let i=0;i<100;i++) move(1.55);
  const walk=m.state.stride;
  const first=move(4.35).stride;
  assert.ok(slow<walk*.6 && first>walk && first<walk+.36);
  for(let i=0;i<100;i++) move(4.35);
  assert.ok(m.state.stride>first+.5);
  const beat=phase=>window.PixelMotion.rhythm({...m.state,phase});
  assert.ok(beat(0).swing>.9 && beat(Math.PI).swing<-.9);
  assert.ok(beat(Math.PI*.25).bounce<beat(Math.PI*.75).bounce);
});

test('手腕独立于表带转动，手指在走跑和起跳之间连续弯曲',()=>{
  const rig=window.PixelSleeves.create(T),pose={...create().state,weight:1,speed:1.55};
  const turns=[],grips=[];
  let wrist;
  const renderer={autoClear:true,clearDepth(){},render(scene){
    const arm=scene.getObjectByName('左臂与手表');
    assert.ok(arm.isSkinnedMesh);
    const [forearm,hand]=arm.skeleton.bones;
    assert.equal(forearm.rotation.x,0);
    turns.push(hand.rotation.x);
    const values=arm.morphTargetInfluences;
    assert.ok(values.every(v=>v>=0 && v<=1));
    grips.push(values.reduce((sum,v)=>sum+v,0)/values.length);
    wrist=arm;
  }};
  for(const [phase,sprint,air] of [[0,0,0],[1.6,0,0],[3,1,0],[3,1,1]]) {
    rig.update(1.7,{...pose,phase,sprint,air},{},0,555);
    rig.draw(renderer);
  }
  assert.ok(Math.abs(turns[1]-turns[0])>.06);
  assert.ok(grips[2]>.7 && grips[0]<.25 && grips[3]===0);
  const g=wrist.geometry;
  for(const attr of [...g.morphAttributes.position,...g.morphAttributes.normal]) {
    assert.equal(attr.count,g.attributes.position.count);
    assert.ok(attr.array.every(Number.isFinite));
  }
  for(let i=0;i<g.attributes.position.count;i++){
    const weights=g.attributes.skinWeight;
    assert.ok(Math.abs(weights.getX(i)+weights.getY(i)-1)<1e-6);
    if(g.attributes.position.getZ(i)>.005) assert.equal(weights.getY(i),0);
  }
  rig.dispose();
});

test('胸廓与髋部反向转动，换步时上臂先于手腕换向，停步后恢复',()=>{
  const m=create();
  for(let i=0;i<120;i++) m.advance(1/60,4.35,false,0,free);
  let upperPeak=-Infinity,handPeak=-Infinity,upperFrame,handFrame;
  for(let i=-30;i<=30;i++){
    const pose={...m.state,phase:i*Math.PI/90};
    const beat=window.PixelMotion.rhythm(pose);
    const right=window.PixelMotion.armSwing(pose,beat,1,0);
    if(i===0){
      assert.ok(beat.hipYaw*beat.chestYaw<0);
      assert.ok(right.forward>.8);
      assert.ok(window.PixelMotion.armSwing(pose,beat,-1,0).forward<-.8);
    }
    if(right.upper>upperPeak) {upperPeak=right.upper;upperFrame=i;}
    if(right.forward>handPeak) {handPeak=right.forward;handFrame=i;}
  }
  assert.ok(handFrame>upperFrame+3);
  for(let i=0;i<120;i++) m.advance(1/60,0,false,0,free);
  assert.ok(m.state.armEffort<.001);
  assert.ok(Math.abs(window.PixelMotion.rhythm(m.state).swing)<.001);
});

test('五指分别屈伸，三种帧率下腕部转向一致，手指各节长度固定',()=>{
  const rig=window.PixelSleeves.create(T);
  const sample=fps=>{
    let hand;
    const renderer={autoClear:true,clearDepth(){},render(scene){
      scene.updateMatrixWorld(true);
      hand=scene.getObjectByName('右臂');
    }};
    const p={...create().state,weight:1,speed:1.55};
    let delta=0,prev,firstLength;
    for(let i=0;i<=fps;i++){
      const time=i/fps;
      Object.assign(p,{phase:time*Math.PI*2,sprint:time});
      rig.update(1.76,p,{},time,780);
      rig.draw(renderer);
      const bone=name=>hand.skeleton.getBoneByName(name);
      assert.ok(bone('thumb-ip').rotation.y!==bone('middle-dip').rotation.x);
      const diff=bone('little-pip').rotation.x-bone('index-pip').rotation.x;
      if(prev!==undefined) delta+=Math.abs(diff-prev);
      prev=diff;
      const length=bone('index-pip').getWorldPosition(new T.Vector3()).distanceTo(bone('index-dip').getWorldPosition(new T.Vector3()));
      firstLength??=length;
      assert.ok(Math.abs(length-firstLength)<1e-6);
      assert.ok(hand.morphTargetInfluences.every(v=>v>=0 && v<=1));
    }
    assert.ok(delta>.04);
    return hand.skeleton.getBoneByName('wrist').rotation.x;
  };
  const reference=sample(120);
  for(const fps of [30,60]) assert.ok(Math.abs(sample(fps)-reference)<.005);
  rig.dispose();
});

test('起跳第一帧跨过逸夫楼第一级时不误落地，也不把级高加到跳跃高度上',()=>{
  for (const dt of [1/120,1/60,1/30,.12]) {
    const m=create();
    m.advance(dt,4,false,0,free);
    assert.ok(m.requestJump());
    let peak=0,touches=0;
    for(let t=dt;t<1;t+=dt) {
      const state=m.advance(dt,4,false,.141,free);
      if(t<.5) assert.ok(state.airborne && !state.landed);
      if(state.landed) touches++;
      assert.ok(state.offset>=0);
      peak=Math.max(peak,state.offset+.141);
    }
    assert.ok(peak>.56 && peak<.58);
    assert.equal(touches,1);
  }
});

test('落地前的一次新按键在恢复后生效，不能在空中连跳，清除输入后不会补跳',()=>{
  for (const action of ['repeat','cancel','mount','reset','stepDown']) {
    const m=create();
    m.advance(.01,0,false,0,free);
    assert.ok(m.requestJump());
    for(let j=0;j<60;j++) {
      m.advance(.01,0,false,0,free);
      if(j===25) assert.equal(m.requestJump(),false);
    }
    assert.ok(m.requestJump());
    assert.ok(m.state.airborne && !m.state.landed);
    if(action==='cancel') m.cancelJump();
    if(action==='reset') m.reset();
    const land=[];
    for(let j=0;j<150;j++) {
      const state=m.advance(.01,0,action==='mount',action==='stepDown'?-.5:0,free);
      if(state.landed) land.push(j);
      if(state.airborne) assert.ok(!state.step);
    }
    if(action==='repeat') {
      assert.equal(land.length,2);
      assert.ok(land[1]-land[0]>=78);
    } else assert.equal(land.length,['cancel','stepDown'].includes(action)?1:0);
  }
});

test('桥沿高差只能在跳到足够高度后通过，直接走下桥沿时会自然下落',()=>{
  const m=create();
  m.advance(.01,0,false,0,free);
  assert.ok(m.jump());
  m.advance(.03,3,false,0,free);
  assert.ok(m.clearsRise(.141));
  assert.equal(m.clearsRise(.4),false);
  m.advance(.15,3,false,0,free);
  assert.ok(m.clearsRise(.4));
  assert.ok(!m.clearsRise(.68));
  const s=m.advance(.02,3,false,.4,free);
  assert.ok(s.airborne && s.offset>.07 && s.offset<.11);
  m.reset();
  m.advance(.016,0,false,.4,free);
  const geo={height:()=>0},pos=new T.Vector3();
  window.PixelMotion.fitGround(m.state,{height:()=>.4},new T.Vector3(0,.4,0),0,.016,false);
  let previous=.4,landings=0;
  for(let i=0;i<50;i++) {
    const state=m.advance(.016,2,false,0,free);
    window.PixelMotion.fitGround(state,geo,pos,0,.016,false);
    if(i===0) assert.ok(state.airborne && state.offset>.39 && state.followLevel>.32);
    assert.ok(state.offset<=previous && state.offset>=0);
    if(state.landed) landings++;
    previous=state.offset;
  }
  assert.equal(landings,1);
});

test('传送后第一帧前可以按空格，使用目的地高度，清除旧位置的惯性和接跳',()=>{
  const m=create();
  for(const y of [0,1.41,.735,0,.4017]) {
    m.reset(y);
    assert.equal(m.requestJump(),true);
    assert.equal(m.requestJump(),false);
    assert.ok(!m.clearsRise(y+.4));
    let peak=0,touch=0;
    for(let i=0;i<78;i++) {
      const s=m.advance(.01,0,false,y,free);
      if(s.landed) touch++;
      peak=Math.max(peak,s.offset);
    }
    assert.ok(peak>.57 && peak<.58);
    assert.equal(touch,1);
    m.drive(3,1,.4);
    m.requestJump();
    m.advance(.60,0,false,y,free);
    m.requestJump();
    m.reset(y+2);
    assert.deepEqual(m.drive(0,0,.01),[0,0]);
    assert.ok(!m.advance(.04,0,false,y+2,free).airborne);
  }
  m.reset();
  assert.equal(m.requestJump(),false);
});

test('荟萃苑连续两级上跳，第二级不能在起跳前几帧抵消整个抛物线',()=>{
  const m=create();
  m.reset(1.58);
  assert.ok(m.requestJump());
  assert.ok(m.clearsRise(1.738));
  for(const dt of [.016,.016,.06]) {
    assert.ok(!m.clearsRise(1.896));
    const s=m.advance(dt,4.35,false,1.738,free);
    assert.ok(s.airborne && !s.landed);
  }
  assert.ok(m.state.offset>.09);
  m.advance(.04,4.35,false,1.738,free);
  assert.ok(m.clearsRise(1.896));
  let touches=0;
  for(let i=0;i<80;i++) if(m.advance(.01,4.35,false,1.896,free).landed) touches++;
  assert.equal(touches,1);
});
