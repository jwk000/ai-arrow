// ============================================================
// audio.js — Web Audio API 音效合成（无需外部文件）
// ============================================================

let _ctx = null;

/** 获取或创建 AudioContext（延迟初始化，兼容浏览器自动播放策略） */
function ctx() {
  if (!_ctx) {
    _ctx = new (window.AudioContext || window.webkitAudioContext)();
  }
  if (_ctx.state === 'suspended') _ctx.resume();
  return _ctx;
}

/** 主音量节点 */
let _master = null;
function master() {
  if (!_master) {
    _master = ctx().createGain();
    _master.gain.value = 0.6;
    _master.connect(ctx().destination);
  }
  return _master;
}

// ================================================================
// 音效
// ================================================================

/** 点击音效：清脆短促的 tap */
export function playClick() {
  const c = ctx();
  const now = c.currentTime;

  // 高频短脉冲
  const osc = c.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(800, now);
  osc.frequency.exponentialRampToValueAtTime(1200, now + 0.02);
  osc.frequency.exponentialRampToValueAtTime(400, now + 0.06);

  const gain = c.createGain();
  gain.gain.setValueAtTime(0.3, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);

  osc.connect(gain);
  gain.connect(master());
  osc.start(now);
  osc.stop(now + 0.08);
}

/** 阻挡弹回音效：低沉闷响 */
export function playBlock() {
  const c = ctx();
  const now = c.currentTime;

  const osc = c.createOscillator();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(150, now);
  osc.frequency.exponentialRampToValueAtTime(60, now + 0.25);

  const gain = c.createGain();
  gain.gain.setValueAtTime(0.4, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.30);

  // 加一层噪声模拟撞击感
  const noise = c.createBufferSource();
  const buf = c.createBuffer(1, c.sampleRate * 0.15, c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * 0.3;
  noise.buffer = buf;

  const noiseGain = c.createGain();
  noiseGain.gain.setValueAtTime(0.15, now);
  noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

  osc.connect(gain);
  gain.connect(master());
  noise.connect(noiseGain);
  noiseGain.connect(master());

  osc.start(now);
  osc.stop(now + 0.30);
  noise.start(now);
  noise.stop(now + 0.15);
}

/** 消除飞出音效：滑音上升 */
export function playEliminate() {
  const c = ctx();
  const now = c.currentTime;

  const osc = c.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(300, now);
  osc.frequency.exponentialRampToValueAtTime(900, now + 0.2);

  const gain = c.createGain();
  gain.gain.setValueAtTime(0.25, now);
  gain.gain.linearRampToValueAtTime(0.15, now + 0.1);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);

  osc.connect(gain);
  gain.connect(master());
  osc.start(now);
  osc.stop(now + 0.35);
}

/** 过关音效：上升琶音 */
export function playLevelComplete() {
  const c = ctx();
  const now = c.currentTime;

  const notes = [523, 659, 784, 1047]; // C5 E5 G5 C6
  notes.forEach((freq, i) => {
    const osc = c.createOscillator();
    osc.type = i === 3 ? 'triangle' : 'sine';
    osc.frequency.value = freq;

    const gain = c.createGain();
    const t = now + i * 0.12;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(0.25, t + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.5);

    osc.connect(gain);
    gain.connect(master());
    osc.start(t);
    osc.stop(t + 0.5);
  });
}

// ================================================================
// 背景音乐（可选，轻量环境音）
// ================================================================

let _bgmOscs = null;

export function startBGM() {
  stopBGM();
  const c = ctx();
  _bgmOscs = [];

  // 两个低频正弦波产生舒缓的 ambient 氛围
  const notes = [130.81, 164.81]; // C3 E3
  notes.forEach((freq) => {
    const osc = c.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = freq;

    const gain = c.createGain();
    gain.gain.value = 0.04; // 很轻

    // 轻微颤音
    const lfo = c.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 0.3;
    const lfoGain = c.createGain();
    lfoGain.gain.value = 3;
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);
    lfo.start();

    osc.connect(gain);
    gain.connect(master());
    osc.start();
    _bgmOscs.push(osc, lfo);
  });
}

export function stopBGM() {
  if (_bgmOscs) {
    _bgmOscs.forEach(o => { try { o.stop(); } catch(e) {} });
    _bgmOscs = null;
  }
}

/** 用户首次交互后初始化音频上下文 */
export function initAudio() {
  ctx(); // 触发创建和 resume
}
