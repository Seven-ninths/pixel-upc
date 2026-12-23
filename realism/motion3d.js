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
    const rate=cadence(speed,cycling);
    if(speed>.025) pose.stride=cycling?3.7:Math.min(3.8,speed/rate);
    const prior=pose.phase;
    if(!pose.airborne) pose.phase=(prior+TAU*dt*rate)%TAU;
    pose.step=!pose.airborne && (pose.phase<prior || (prior<Math.PI && pose.phase>=Math.PI));
    if(!cycling && !speed && pose.weight<.02) pose.phase=0;
  }
  function create() {
    const state={};
    let velocity,age,landingTime,ground;
    function reset() {
      Object.assign(state,{phase:0,speed:0,weight:0,sprint:0,stride:1.4,airborne:false,
        air:0,offset:0,compress:0,step:false,landed:false,lead:1});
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
    return {state,reset,jump,advance};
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
    const height=.093+roll+lift*(.082+.196*sprint)*weight;
    const forward=side===lead;
    return {
      z:(side*.048*(1-weight)+weight*z)*(1-air)+air*(forward ? .19 : -.32),
      y:height*(1-air)+air*(forward ? .31 : .245),
      angle:angle*(1-air)+air*(forward ? .06 : .74)
    };
  }
  window.PixelMotion={create,cadence,gait,foot};
})();
