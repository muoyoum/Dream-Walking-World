// 背景 BGM：单首 MP3 循环播放（HTMLAudio，可调音量/静音）；穿环/纹章/发现仍用 Web Audio 程序化音效
const BGM_URL = './assets/bgm-night-flight.mp3';

export function buildAudio() {
  let ctx = null, sfxBus, bgm = null;
  let started = false, enabled = true;
  let volume = 0.6; // 0..1，音量滑杆与 BGM 元素同源

  function pluck(freq, t, { dur = 0.5, type = 'triangle', gain = 0.16 } = {}) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o.connect(g).connect(sfxBus);
    o.start(t); o.stop(t + dur + 0.05);
  }

  function applyVolume() {
    if (bgm) {
      bgm.volume = enabled ? volume : 0;
      // 取消静音/调音量都是用户手势，若被自动播放策略暂停则在此恢复
      if (enabled && bgm.paused) bgm.play().catch(() => {});
    }
    if (sfxBus) sfxBus.gain.value = enabled ? 0.9 : 0.0001;
  }

  return {
    init() {
      if (started) return;
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      sfxBus = ctx.createGain();
      sfxBus.gain.value = enabled ? 0.9 : 0.0001;
      sfxBus.connect(ctx.destination);
      // BGM：单曲循环，音量/静音走元素 volume
      bgm = new Audio(BGM_URL);
      bgm.loop = true;
      bgm.preload = 'auto';
      bgm.volume = enabled ? volume : 0;
      // init 由点击启程的用户手势触发；自动播放策略拒绝时静默，不产生未捕获异常
      bgm.play().catch(() => {});
      // 保险：浏览器要求真实用户交互才放行播放，首次任意点击/按键时再确保起播一次
      const unlock = () => { if (!enabled) return; bgm.play().catch(() => {}); };
      window.addEventListener('pointerdown', unlock, { once: true });
      window.addEventListener('keydown', unlock, { once: true });
      started = true;
    },
    // 全区域统一一首 BGM，区域切换不再换曲
    setRegion() {},
    chime(kind) {
      if (!started || !enabled) return;
      const t = ctx.currentTime;
      if (kind === 'ring') {
        pluck(880, t, { dur: 0.5, gain: 0.12 });
        pluck(1318.5, t + 0.08, { dur: 0.5, gain: 0.1 });
      } else if (kind === 'crest') {
        [523, 659, 784, 1047].forEach((f, i) => pluck(f, t + i * 0.09, { dur: 0.6, gain: 0.11 }));
      } else if (kind === 'discover') {
        pluck(392, t, { dur: 1.2, gain: 0.12 });
        pluck(587, t + 0.2, { dur: 1.2, gain: 0.1 });
      }
    },
    setVolume(v) {
      volume = Math.min(1, Math.max(0, Number(v) || 0));
      if (volume > 0) enabled = true; // 调高音量即解除静音
      applyVolume();
    },
    get volume() { return volume; },
    get muted() { return !enabled; },
    get bgm() { return bgm; },
    toggle() {
      enabled = !enabled;
      applyVolume();
      return enabled;
    },
    get started() { return started; },
  };
}
