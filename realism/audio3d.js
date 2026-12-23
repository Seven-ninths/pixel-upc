(() => {
  'use strict';

  // Optional outdoor ambience. All waveforms are generated locally on first use.
  function create() {
    let ctx, master, wind, leaves, rain, step, chain;
    let enabled = false, audible = false, disposed = false;
    let lastMix = -Infinity, stride = 0, alternate = false, rolling = false;
    const muteDelay = 0.019;

    function waveform(seconds, sample) {
      const buffer = ctx.createBuffer(1, Math.ceil(seconds * ctx.sampleRate), ctx.sampleRate);
      const values = buffer.getChannelData(0);
      for (let i = 0; i < values.length; i++) values[i] = sample(i / ctx.sampleRate);
      return buffer;
    }
    function makeLayer(source, type, hz, q) {
      const filter = ctx.createBiquadFilter();
      filter.type = type;
      filter.frequency.value = hz;
      filter.Q.value = q;
      const volume = ctx.createGain();
      volume.gain.value = 0;
      source.connect(filter).connect(volume).connect(master);
      return volume.gain;
    }

    function initialize() {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) return false;
      ctx = new Audio();
      master = ctx.createGain();
      master.gain.value = 0;
      master.connect(ctx.destination);
      const noise = ctx.createBufferSource();
      noise.buffer = waveform(4.16, () => Math.random() * 2 - 1);
      noise.loop = true;
      wind = makeLayer(noise, 'bandpass', 224, 0.77);
      leaves = makeLayer(noise, 'bandpass', 1830, 0.95);
      rain = makeLayer(noise, 'bandpass', 5100, 0.88);
      noise.start();

      // Cache a soft heel strike, shoe scrape and short metallic pedal click.
      let low = 0;
      step = waveform(0.205, t => {
        low += 0.2 * (Math.random() * 2 - 1 - low);
        const scrape = t > 0.034 ? 0.33 * Math.exp(-34 * (t - 0.034)) : 0;
        const heel = 0.65 * Math.sin(6.283 * (133 - 195 * t) * t) * Math.exp(-36 * t);
        return Math.min(1, 700 * t) * (heel + low * (Math.exp(-48 * t) + scrape));
      });
      chain = waveform(0.063, t => {
        const ratchet = Math.sin(7650 * t) + Math.sin(10400 * t) + 2 * Math.random() - 1;
        return Math.min(1, 1200 * t) * ratchet * 0.28 * Math.exp(-103 * t);
      });
      return true;
    }

    function mute() {
      if (!master || !audible) return;
      const now = ctx.currentTime;
      master.gain.cancelScheduledValues(now);
      master.gain.setTargetAtTime(0, now, muteDelay);
      audible = false;
      stride = 0;
    }

    function onVisibility() {
      if (document.hidden) mute();
    }
    document.addEventListener('visibilitychange', onVisibility);

    function sound(value) {
      if (disposed) return false;
      enabled = !!value;
      if (!enabled) { mute(); return false; }
      try {
        if (!ctx && !initialize()) return false;
        ctx.resume().catch(mute);
        return true;
      } catch {
        enabled = false;
        return false;
      }
    }

    function update({ speed = 0, cycling, gait, weather, minutes = 720, dt, nearby, paused }) {
      if (!enabled || !ctx || disposed) return;
      if (paused || document.hidden || !(dt > 0)) { mute(); return; }
      const now = ctx.currentTime;
      if (!audible || now - lastMix > 0.115) {
        const breeze = 0.9 + 0.18 * Math.sin(now * 0.67) + 0.13 * Math.cos(now * 1.99);
        const coast = /南门|唐岛湾海/.test(nearby?.name || nearby || '');
        const daylight = minutes >= 360 && minutes < 1110;
        const windy = weather === 'wind';
        wind.setTargetAtTime((windy ? 0.104 : coast ? 0.07 : 0.044) * breeze, now, 0.28);
        leaves.setTargetAtTime((windy ? 0.033 : daylight ? 0.014 : 0.008) * breeze, now, 0.28);
        rain.setTargetAtTime(weather === 'rain' ? 0.048 : 0, now, 0.26);
        // Fade even if a dialog or a switch to 2D stops rendering altogether.
        master.gain.cancelScheduledValues(now);
        master.gain.setTargetAtTime(0.81, now, 0.045);
        master.gain.setTargetAtTime(0, now + 0.48, 0.04);
        lastMix = now;
        audible = true;
      }
      if (gait?.airborne) return;
      if ((!gait?.landed && speed < 0.1) || rolling !== !!cycling) {
        rolling = !!cycling;
        stride = 0;
        return;
      }
      const sprint = gait?.sprint || 0;
      if (cycling) {
        stride += dt * window.PixelMotion.cadence(speed,true) * 6;
        if (stride < 1) return;
        stride %= 1;
      } else if (!gait?.step && !gait?.landed) return;
      alternate = !alternate;
      const source = ctx.createBufferSource(), gain = ctx.createGain();
      source.buffer = cycling ? chain : step;
      source.playbackRate.value = (alternate ? 0.96 : 1.04) + Math.random() * 0.055;
      gain.gain.value = cycling ? 0.031 : gait?.landed ? 0.103 : 0.061 + sprint * 0.018;
      source.connect(gain).connect(master);
      source.start();
    }

    function dispose() {
      if (disposed) return;
      disposed = true;
      document.removeEventListener('visibilitychange', onVisibility);
      mute();
      if (ctx) ctx.close().catch(() => {});
    }
    return { sound, update, dispose };
  }

  window.PixelAudio3D = { create };
})();
