// Movement in metres and seconds. Ground sampling stays independent of the
// airborne height, including below bridges and on the exterior steps.
(() => {
  'use strict';
  const TAU=2*Math.PI;
  const clamp=x=>Math.max(0,Math.min(1,x));
  function cadence(speed,cycling) {
    if(cycling) return Math.min(1.55,speed*.095);
    // Full left/right cycles per second. Only accelerated travel caps out.
    return Math.min(speed/1.17,.71+speed*.21,1.17+speed*.083,1.85);
  }
  function gait(pose,dt,speed,cycling) {
    const blend=1-Math.exp(-dt*16);
    pose.speed+=(speed-pose.speed)*blend;
    pose.weight+=((speed>.025?1:0)-pose.weight)*blend;
    pose.sprint=clamp((pose.speed-1.95)/1.47);
    const baseRate=cadence(speed,cycling);
    const rate=baseRate+(Math.min(1.76,speed/.84)-baseRate)*(cycling?0:pose.stairs||0);
    if(speed>.025) pose.stride=cycling?3.7:Math.min(3.8,speed/rate);
    const prior=pose.phase;
    if(!pose.airborne) pose.phase=(prior+TAU*dt*rate)%TAU;
    pose.step=!pose.airborne && (pose.phase<prior || (prior<Math.PI && pose.phase>=Math.PI));
    if(!cycling && !speed && pose.weight<.02) pose.phase=0;
  }
  // Transform foot coordinates with the same +Z-forward convention as
  // the avatar. Only the player needs detailed tread samples.
  function fitGround(pose,geo,pos,yaw,dt,cycling) {
    const sn=Math.sin(yaw),cs=Math.cos(yaw);
    const sample=(x,z)=>{
      const h=geo.height(pos.x+cs*x+sn*z,pos.z-sn*x+cs*z,pos.y)-pos.y;
      // An adjacent drop must not pull a planted leg through a deck.
      return Math.abs(h)<.38?h:0;
    };
    const front=sample(0,.36),rear=sample(0,-.36);
    const grade=(front-rear)/.72;
    const airborne=pose.airborne;
    const stairs=!cycling && Math.abs(grade)>.10;
    const blend=1-Math.exp(-dt*15);
    pose.grade+=(grade-pose.grade)*blend;
    pose.stairs+=((stairs?1:0)-pose.stairs)*blend;
    // Average a footprint about a tread long so crossing a riser does
    // not move pelvis, eyes and both shoes in one frame.
    let level=pos.y;
    if(front || rear || pose.stairs>.01) {
      level+=(front+rear+sample(0,.18)+sample(0,-.18))/5;
    }
    const previous=pose.level??level;
    pose.level=airborne || cycling || Math.abs(previous-level)>.45 ? pos.y :
      previous+(level-previous)*blend;
    pose.bodyLift=Math.max(-.148,Math.min(.148,pose.level-pos.y));
    for (const side of [-1,1]) {
      const key=side<0?'minusFoot':'plusFoot';
      if (cycling) {pose[key]=0;continue;}
      const {z,angle}=foot(pose,side);
      const x=side*(.081+.02*(1-pose.weight));
      const heel=sample(x,z-.064),toe=sample(x,z+.169);
      // During heel strike or toe-off the raised end already has clearance.
      const floor=Math.max(heel-.23*Math.max(0,Math.sin(angle)),
        toe+.23*Math.min(0,Math.sin(angle)),sample(x,z+.035));
      pose[key]=airborne ? Math.max(0,floor-pose.offset) : floor;
    }
  }

  function create() {
    const state={};
    let velocity,age,landingTime,ground;
    // Ground acceleration and braking are in m/s². Steering can trim an
    // airborne trajectory but releasing W cannot stop it in mid-air.
    let vx=0,vy=0;
    function brake() {vx=vy=0;}
    function drive(x,y,dt) {
      const target=Math.hypot(x,y);
      const scale=1-.36*state.stairs;
      const dx=x*scale-vx,dy=y*scale-vy;
      const gap=Math.hypot(dx,dy);
      const acceleration=state.airborne ? (target?4.2:.55) :
        (target===0 || vx*dx+vy*dy<0 ? 24 : 14);
      const blend=gap ? Math.min(1,dt*acceleration/gap) : 1;
      vx+=dx*blend;
      vy+=dy*blend;
      return [vx,vy];
    }
    function reset() {
      brake();
      Object.assign(state,{phase:0,speed:0,weight:0,sprint:0,stride:1.4,airborne:false,
        air:0,offset:0,compress:0,grade:0,stairs:0,level:null,bodyLift:0,minusFoot:0,plusFoot:0,step:false,landed:false,lead:1});
      velocity=age=0;
      landingTime=1;
      ground=undefined;
    }
    reset();
    function jump() {
      if(state.airborne || landingTime<.13 || ground===undefined) return false;
      state.airborne=true;
      state.lead=Math.cos(state.phase)>0?1:-1;
      velocity=3.52;
      age=0;
      landingTime=1;
      return true;
    }
    function advance(dt,speed,cycling,y,blockedAbove) {
      state.landed=false;
      if(cycling && state.airborne) reset();
      const g=10.8;
      if(state.airborne) {
        age+=dt;
        // Absolute ballistic arc. Intersect the surface under the new X/Z,
        // rather than adding the same jump height to every stair.
        const start=state.offset+ground-y;
        let height=start+velocity*dt-.5*g*dt*dt;
        velocity-=g*dt;
        if(height>0 && blockedAbove(height)) {
          let lo=0,hi=height;
          for(let k=0;k<6;k++) {
            const probe=(lo+hi)*.5;
            if(blockedAbove(probe)) hi=probe;
            else lo=probe;
          }
          height=lo;
          velocity=Math.min(velocity,0);
        }
        state.offset=Math.max(0,height);
        if(height<=0) {
          state.airborne=false;
          state.landed=true;
          landingTime=0;
        }
      }
      ground=y;
      state.air=state.airborne ? Math.sin(Math.PI/2*clamp(age/.24))*clamp(state.offset/.31) : 0;
      state.compress=landingTime<.27 ? Math.sin(Math.PI*landingTime/.27)*(1-landingTime/.3) : 0;
      landingTime+=dt;
      gait(state,dt,speed,cycling);
      return state;
    }
    return {state,reset,jump,advance,drive,brake};
  }

  // Stance travels backwards at ground speed. During recovery the toe
  // lifts first, clears the floor and leads into the next heel strike.
  function foot(pose,side) {
    const {phase,sprint,weight,stride,air=0,lead=1}=pose;
    const u=(phase/TAU+(side<0 ? .5 : 0))%1;
    // Accelerate toe-off for a longer stride without stretching the leg.
    const contact=Math.min(.575-.292*sprint,.87/stride);
    const t=clamp((u-contact)/(1-contact));
    const lift=Math.sin(t*Math.PI);
    const reach=contact*stride*.5;
    const z=reach*(u<contact?1-2*u/contact:2*t*t*(3-2*t)-1);
    const angle=(u<contact ? -.16*clamp(1-u/.085)+.36*clamp((u-contact+.09)/.09) :
      .36-.52*t+(.42+.58*sprint)*Math.sin(TAU*t)*lift)*weight;
    const roll=Math.sin(angle)*(angle>0 ? .185 : -.076)+.093*(Math.cos(angle)-1);
    const height=.093+roll+lift*(.082+.196*sprint+.108*(pose.stairs||0))*weight;
    const ground=(side<0?pose.minusFoot:pose.plusFoot)||0;
    const forward=side===lead;
    return {
      z:(side*.048*(1-weight)+weight*z)*(1-air)+air*(forward ? .19 : -.32),
      y:height*(1-air)+air*(forward ? .31 : .245)+ground,ground,
      angle:angle*(1-air)+air*(forward ? .06 : .74)
    };
  }
  window.PixelMotion={create,cadence,gait,foot,fitGround};
})();
