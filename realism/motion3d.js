// Movement in metres and seconds. Ground sampling stays independent of the
// airborne height, including below bridges and on the exterior steps.
(() => {
  'use strict';
  const TAU=2*Math.PI;
  const clamp=x=>Math.max(0,Math.min(1,x));
  function cadence(speed,cycling) {
    if(cycling) return Math.min(1.55,speed*.095);
    // Full left/right cycles per second. Only accelerated travel caps out.
    return Math.min(speed/.48,.48+speed*.405,.71+speed*.21,1.17+speed*.083,1.85);
  }
  function gait(pose,dt,speed,cycling) {
    const blend=1-Math.exp(-dt*16);
    pose.speed+=(speed-pose.speed)*blend;
    pose.weight+=((speed>.025?1:0)-pose.weight)*blend;
    pose.sprint=smooth(clamp((pose.speed-1.95)/1.47));
    // The arms settle a little later than the change in foot speed.
    const effort=pose.armEffort??pose.sprint;
    pose.armEffort=cycling?0:effort+(pose.sprint-effort)*(1-Math.exp(-dt*(pose.sprint>effort?12:9)));
    const baseRate=cadence(speed,cycling);
    let rate=baseRate+(Math.min(1.76,speed/.84)-baseRate)*(cycling?0:pose.stairs||0);
    if(cycling) pose.stride=3.7;
    else if(speed>.025) {
      // Ease into longer steps when Shift is held. Integrate the phase
      // from distance, even during the transition and on the analogue stick.
      const length=Math.min(3.8,speed/rate);
      pose.stride+=(length-pose.stride)*(pose.weight<.15?1:blend);
      rate=Math.min(1.85,speed/pose.stride);
    }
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
    // The third-person camera follows only part of a jump. Smooth its
    // ground reference so a deck edge cannot jerk the view mid-flight.
    const floorY=pos.y+pose.bodyLift;
    const from=pose.followLevel??floorY;
    pose.followLevel=Math.abs(from-floorY)>1.1 ? floorY : from+(floorY-from)*(1-Math.exp(-dt*12));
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
    const gravity=10.8, recovery=.13, inputWindow=.105;
    let velocity,age,landingTime,ground,takeoff,flightY;
    let pending=0;
    function cancelJump() {pending=0;}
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
    function reset(surface) {
      brake();
      cancelJump();
      Object.assign(state,{phase:0,speed:0,weight:0,sprint:0,stride:1.4,airborne:false,
        air:0,offset:0,compress:0,grade:0,stairs:0,level:null,bodyLift:0,minusFoot:0,plusFoot:0,step:false,landed:false,lead:1});
      state.armEffort=undefined;
      state.followLevel=undefined;
      state.turn=0;
      velocity=age=0;
      landingTime=1;
      ground=surface;
    }
    reset();
    function jump() {
      if(state.airborne || landingTime<recovery || ground===undefined) return false;
      cancelJump();
      flightY=takeoff=ground;
      state.airborne=true;
      state.lead=Math.cos(state.phase)>0?1:-1;
      velocity=3.52;
      age=0;
      landingTime=1;
      return true;
    }
    // Accept one fresh press just before touchdown. Held keys and presses
    // around the apex cannot create another jump. The normal recovery stays.
    function requestJump() {
      if(jump()) return true;
      if(ground===undefined) return false;
      if(state.airborne && (velocity>=0 || state.offset>-velocity*inputWindow+.5*gravity*inputWindow**2))
        return false;
      pending=inputWindow;
      return true;
    }
    function clearsRise(y) {
      // A stair is walkable. For a higher ledge, the front of the
      // character cannot move onto its top until both feet have risen.
      // Crossing the takeoff lip is allowed, but the second tread of a
      // steep flight must wait for the feet. Otherwise two consecutive
      // small rises can cancel the jump within its first two frames.
      const step=y<=ground+.18 && (velocity<=0 || y<=takeoff+.18);
      return !state.airborne || step || y<=flightY+.008;
    }
    function advance(dt,speed,cycling,y,blockedAbove) {
      state.landed=false;
      if(cycling) {
        cancelJump();
        if(state.airborne) reset();
      }
      if(pending && !state.airborne && landingTime>=recovery) jump();
      if(!cycling && !state.airborne && ground!==undefined && ground-y>.33) {
        // Walking off a raised apron starts a fall, without an upward kick.
        cancelJump();
        state.airborne=true;
        flightY=takeoff=ground;
        velocity=age=0;
        landingTime=1;
      }
      if(state.airborne) {
        age+=dt;
        // Integrate in world space. The front foot can meet the next
        // 14.1 cm Yifu tread before the body has risen past its lip.
        // Keep the foot above that tread without adding height to the arc.
        const start=flightY-y, initial=velocity;
        flightY+=velocity*dt-.5*gravity*dt*dt;
        velocity-=gravity*dt;
        let height=flightY-y;
        if(height>0 && blockedAbove(height)) {
          let lo=0,hi=height;
          for(let k=0;k<8;k++) {
            const probe=(lo+hi)*.5;
            if(blockedAbove(probe)) hi=probe;
            else lo=probe;
          }
          flightY=y+lo;
          height=lo;
          velocity=Math.min(velocity,0);
        }
        state.offset=Math.max(0,height);
        const risingAtLip=velocity>0 && age<=.08 && y-takeoff<=.18;
        if(height<=0 && !risingAtLip) {
          state.airborne=false;
          state.landed=true;
          // Account for the fraction of a long frame spent on the ground.
          const impact=Math.max(0,Math.min(dt,(initial+Math.sqrt(Math.max(0,initial**2+2*gravity*start)))/gravity));
          if(pending<impact) cancelJump();
          landingTime=-impact;
        } else pending=Math.max(0,pending-dt);
      }
      ground=y;
      state.air=state.airborne ? Math.sin(Math.PI/2*clamp(age/.24))*clamp(state.offset/.31) : 0;
      state.compress=landingTime>0 && landingTime<.27 ? Math.sin(Math.PI*landingTime/.27)*(1-landingTime/.3) : 0;
      landingTime+=dt;
      gait(state,dt,speed,cycling);
      return state;
    }
    return {state,reset,jump,requestJump,cancelJump,clearsRise,advance,drive,brake};
  }

  const smooth=t=>t*t*(3-2*t);
  function ease(t,a,b) {return smooth(clamp((t-a)/(b-a)));}

  // Opposite sides of the pelvis and rib cage lead the stride in turn.
  // Keep the camera, the player's body and nearby walkers on one clock.
  function rhythm({phase,weight,sprint,speed=1.5,air=0,lead=1,turn=0}) {
    const travel=weight*(1-air);
    const passing=phase-.09+.19*sprint;
    const amplitude=travel*(.38+.62*clamp(speed/1.35));
    const swing=amplitude*(.977*Math.cos(passing)+.023*Math.cos(3*passing))+lead*air;
    const follow=amplitude*Math.sin(passing-.19);
    const transfer=travel*Math.sin(phase-.15+.62*sprint);
    const compression=phase*2-.1-1.49*sprint;
    const bounce=-travel*(.024+.019*sprint)*Math.cos(compression);
    const recoil=travel*Math.sin(compression-.45);
    const hipYaw=-.107*swing-.033*follow;
    const chestYaw=(.122+.052*sprint)*swing+.032*follow;
    const bank=turn*travel*(.039+.089*sprint);
    return {swing,follow,transfer,bounce,recoil,hipYaw,chestYaw,bank};
  }

  // Positive side is the actor's right. In body space +X is their left.
  // Upper arm, elbow, wrist and fingertips reach each reversal in sequence.
  function armSwing(pose,beat,side,seconds) {
    const {weight,sprint,air=0,compress=0,phase}=pose;
    const run=pose.armEffort??sprint;
    const moving=weight*(1-air);
    const breathing=Math.sin(seconds*2.24+.22*side);
    const drive=beat.swing*side,lag=beat.follow*side;
    const sweep=drive-.155*lag;
    const forward=.955*drive+(.21+.09*run)*lag;
    const relaxed=1-moving-air;
    const impact=moving*Math.cos(2*phase-.35-1.33*run);
    const lift=moving*(.21+.79*(1+drive)*.5);
    const asymmetry=.018*side*moving+.013*breathing;
    const upper=-.133-.244*run+(.376+.335*run+.32*air)*sweep
      +.185*air+.147*compress+.03*impact+asymmetry;
    const bend=.307+1.034*run+.39*air+(.145+.116*run)*forward+
      (.13+.124*run)*lag-.036*impact+.02*relaxed*breathing;
    const lower=upper+bend;
    const wrist=.121*lag-.074*drive-.031*impact+.035*breathing+.043*run+.103*air-.127*compress;
    const deviation=.078*drive-.086*lag+.039*run-.054*beat.bank;
    const grip=clamp((.151+.635*run+.037*forward+.019*lag+.023*impact+
      .009*breathing+.097*compress)*(1-air));
    return {run,drive,lag,forward,upper,lower,wrist,deviation,grip,impact,lift,breathing};
  }

  // Roll about the heel, plant the sole and push off the ball of the foot.
  // The pivot's ground speed stays zero through the contact interval.
  function foot(pose,side) {
    const {phase,sprint,weight,stride,air=0,lead=1}=pose;
    const u=(phase/TAU+(side<0 ? .5 : 0))%1;
    const contact=Math.min(.58-.302*sprint,.87/stride);
    const t=clamp((u-contact)/(1-contact));
    const reach=contact*stride*.5;
    const heel=-(.18-.086*sprint)*weight;
    const toe=(.49+.36*sprint)*weight;
    const pivotZ=(angle,pivot)=>.093*Math.sin(angle)+pivot*(1-Math.cos(angle));
    let z=reach-.096*sprint,angle;
    if(u<=contact) {
      angle=heel*(1-ease(u,0,.08)) + toe*ease(u/contact,.64,1);
      z+=pivotZ(angle,angle<0?-.083:.191)-u*stride;
    } else {
      // Hermite endpoints match the backwards ankle velocity on both
      // sides of contact. The heel comes up before the knee drives through.
      const back=-2*reach+pivotZ(toe,.191),front=pivotZ(heel,-.083);
      z+=back+(front-back)*smooth(t)-stride*(1-contact)*t*(1-t)*(1-2*t);
      const peak=(.66+.57*sprint)*weight;
      angle=toe+(peak-toe)*ease(t,0,.23)
        -peak*ease(t,.23,.73)+heel*ease(t,.7,.92);
    }
    const roll=Math.sin(angle)*(angle>0 ? .191 : -.083)+.093*(Math.cos(angle)-1);
    const lift=16*t*t*(1-t)*(1-t)*(1+.7*(.5-t));
    const height=.093+roll+lift*(.073+.166*sprint+.119*(pose.stairs||0))*weight;
    const ground=(side<0?pose.minusFoot:pose.plusFoot)||0;
    const forward=side===lead;
    return {
      z:(side*.048*(1-weight)+weight*z)*(1-air)+air*(forward ? .19 : -.32),
      y:height*(1-air)+air*(forward ? .31 : .245)+ground,ground,
      angle:angle*(1-air)+air*(forward ? .06 : .74)
    };
  }
  window.PixelMotion={create,cadence,gait,foot,fitGround,rhythm,armSwing};
})();
