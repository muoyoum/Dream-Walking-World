// 纯 Web Audio 程序化音乐：五大陆各一主题 + 环海 + 穿环/纹章/发现音效，无外部音频文件
const SCALES = {
  human: [0, 3, 5, 7, 10, 12],            // 大调五声
  dwarf: [0, 2, 3, 7, 8, 12],             // 小调矿坑
  elf:   [0, 4, 7, 11, 12, 16],           // 大七空灵
  demon: [0, 1, 6, 7, 12],                // 三全音阴暗
  dragon:[0, 3, 5, 7, 10, 12],            // 小调五声行进
  sea:   [0, 2, 5, 7, 9, 12],
};
const ROOT = { human: 261.63, dwarf: 174.61, elf: 392.0, demon: 110.0, dragon: 196.0, sea: 329.63 };

export function buildAudio() {
  let ctx = null, master, musicBus, sfxBus, noiseBuf;
  const themes = new Map();
  let enabled = true, started = false;

  function makeNoise() {
    const len = ctx.sampleRate * 2;
    noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;           // 棕噪
      d[i] = last * 3.5;
    }
  }

  function pluck(freq, t, { dur = 0.5, type = 'triangle', gain = 0.16, bus } = {}) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o.connect(g).connect(bus);
    o.start(t); o.stop(t + dur + 0.05);
  }

  function drone(freq, t, { dur, type = 'sine', gain = 0.1, bus, cutoff = 500 } = {}) {
    const o = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter();
    o.type = type; o.frequency.value = freq;
    f.type = 'lowpass'; f.frequency.value = cutoff;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.4);
    g.gain.linearRampToValueAtTime(gain * 0.7, t + dur * 0.6);
    g.gain.linearRampToValueAtTime(0.0001, t + dur);
    o.connect(f).connect(g).connect(bus);
    o.start(t); o.stop(t + dur + 0.1);
  }

  function noiseHit(t, { dur = 0.2, freq = 800, q = 2, gain = 0.12, type = 'bandpass', bus }) {
    const src = ctx.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f).connect(g).connect(bus);
    src.start(t); src.stop(t + dur + 0.05);
  }

  // 每个主题：调度函数按小节发声
  function scheduleTheme(id, t, beat, beatLen) {
    const bus = themes.get(id).gain;
    const root = ROOT[id], scale = SCALES[id];
    const note = (deg, oct = 0) => root * Math.pow(2, (scale[((deg % scale.length) + scale.length) % scale.length] + 12 * (oct + Math.floor(deg / scale.length))) / 12);
    switch (id) {
      case 'human':
        if (beat % 2 === 0) pluck(note(beat, beat % 4 === 0 ? 0 : 1), t, { dur: 0.7, bus, gain: 0.13 });
        if (beat % 4 === 0) { drone(root / 2, t, { dur: beatLen * 4, type: 'sawtooth', gain: 0.05, bus, cutoff: 380 }); }
        if (beat % 8 === 6) pluck(note(3, 1), t + beatLen * 0.5, { dur: 0.4, bus, gain: 0.08 });
        break;
      case 'dwarf':
        if (beat % 2 === 0) drone(root, t, { dur: beatLen * 2, gain: 0.12, bus });
        if (beat % 4 === 0) { pluck(note(beat % 8, -1), t, { dur: 0.6, type: 'square', gain: 0.07, bus }); noiseHit(t, { dur: 0.12, freq: 900, q: 4, gain: 0.1, bus }); }
        if (beat % 4 === 2) noiseHit(t, { dur: 0.1, freq: 600, q: 4, gain: 0.07, bus });
        break;
      case 'elf':
        pluck(note(beat * 2, 1), t, { dur: 1.1, type: 'sine', gain: 0.1, bus });
        if (beat % 4 === 0) pluck(note(5, 2), t + beatLen * 0.7, { dur: 0.5, gain: 0.05, bus });
        if (beat % 2 === 0) drone(root * 2, t, { dur: beatLen * 2, type: 'triangle', gain: 0.04, bus, cutoff: 1400 });
        break;
      case 'demon':
        if (beat % 4 === 0) {
          drone(root, t, { dur: beatLen * 4, type: 'sawtooth', gain: 0.09, bus, cutoff: 240 });
          drone(root * Math.pow(2, 6 / 12) * 0.99, t, { dur: beatLen * 4, type: 'sawtooth', gain: 0.07, bus, cutoff: 220 });
          noiseHit(t, { dur: beatLen * 3.5, freq: 70, q: 0.7, gain: 0.1, type: 'lowpass', bus });
        }
        if (beat % 8 === 5) pluck(root * 3, t, { dur: 0.8, type: 'sine', gain: 0.06, bus });
        break;
      case 'dragon':
        if (beat % 2 === 0) pluck(note(beat, -1), t, { dur: 0.55, type: 'sawtooth', gain: 0.08, bus });
        if (beat % 4 === 0) {
          const o = ctx.createOscillator(), g = ctx.createGain();
          o.type = 'sine'; o.frequency.setValueAtTime(120, t);
          o.frequency.exponentialRampToValueAtTime(45, t + 0.25);
          g.gain.setValueAtTime(0.22, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
          o.connect(g).connect(bus); o.start(t); o.stop(t + 0.35);
          noiseHit(t, { dur: 1.2, freq: 300, q: 0.5, gain: 0.05, type: 'lowpass', bus });
        }
        break;
      case 'sea':
        noiseHit(t, { dur: beatLen * 3, freq: 400 + (beat % 3) * 120, q: 0.6, gain: 0.05, type: 'lowpass', bus });
        if (beat % 3 === 0) pluck(note(beat, 1), t, { dur: 0.9, gain: 0.07, bus });
        break;
    }
  }

  function ensureTheme(id) {
    if (themes.has(id)) return themes.get(id);
    const gain = ctx.createGain();
    gain.gain.value = 0;
    gain.connect(musicBus);
    themes.set(id, { gain, nextBeat: 0, beat: 0 });
    return themes.get(id);
  }

  return {
    init() {
      if (started) return;
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain(); master.gain.value = 0.55; master.connect(ctx.destination);
      musicBus = ctx.createGain(); musicBus.gain.value = 0.8; musicBus.connect(master);
      sfxBus = ctx.createGain(); sfxBus.gain.value = 0.9; sfxBus.connect(master);
      makeNoise();
      started = true;
      // 全局节拍调度器
      const tempo = 96, beatLen = 60 / tempo;
      let nextT = ctx.currentTime + 0.1;
      setInterval(() => {
        if (!started) return;
        while (nextT < ctx.currentTime + 0.35) {
          for (const [id, th] of themes) scheduleTheme(id, nextT, th.beat, beatLen);
          for (const th of themes) th.beat++;
          nextT += beatLen;
        }
      }, 100);
    },
    setRegion(id) {
      if (!started) return;
      const key = SCALES[id] ? id : 'sea';
      const now = ctx.currentTime;
      for (const [tid, th] of themes) {
        th.gain.gain.cancelScheduledValues(now);
        th.gain.gain.linearRampToValueAtTime(tid === key ? 0.9 : 0.0001, now + 2.2);
      }
      ensureTheme(key);
      const th = themes.get(key);
      th.gain.gain.cancelScheduledValues(now);
      th.gain.gain.setValueAtTime(Math.max(th.gain.gain.value, 0.0001), now);
      th.gain.gain.linearRampToValueAtTime(0.9, now + 1.6);
    },
    chime(kind) {
      if (!started || !enabled) return;
      const t = ctx.currentTime;
      if (kind === 'ring') {
        pluck(880, t, { dur: 0.5, gain: 0.12, bus: sfxBus });
        pluck(1318.5, t + 0.08, { dur: 0.5, gain: 0.1, bus: sfxBus });
      } else if (kind === 'crest') {
        [523, 659, 784, 1047].forEach((f, i) => pluck(f, t + i * 0.09, { dur: 0.6, gain: 0.11, bus: sfxBus }));
      } else if (kind === 'discover') {
        pluck(392, t, { dur: 1.2, gain: 0.12, bus: sfxBus });
        pluck(587, t + 0.2, { dur: 1.2, gain: 0.1, bus: sfxBus });
      }
    },
    toggle() {
      enabled = !enabled;
      if (started) master.gain.linearRampToValueAtTime(enabled ? 0.55 : 0.0001, ctx.currentTime + 0.3);
      return enabled;
    },
    get started() { return started; },
  };
}
