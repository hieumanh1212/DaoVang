// Âm thanh nhỏ tạo bằng WebAudio (không cần file âm thanh)
const KEY = 'dao-vang:muted';
let ctx: AudioContext | null = null;
let muted = (() => {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
})();

export const isMuted = () => muted;
export function setMuted(v: boolean) {
  muted = v;
  try {
    localStorage.setItem(KEY, v ? '1' : '0');
  } catch {
    /* bỏ qua */
  }
}

/** Mở khóa âm thanh trên điện thoại (gọi trong sự kiện chạm) */
export function unlockAudio() {
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
  } catch {
    /* trình duyệt không hỗ trợ */
  }
}

function audio(): AudioContext | null {
  if (muted) return null;
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function tone(freq: number, dur: number, type: OscillatorType = 'sine', delay = 0, vol = 0.08, slideTo?: number) {
  const ac = audio();
  if (!ac) return;
  const t = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  gain.gain.setValueAtTime(vol, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(gain).connect(ac.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

/** Tiếng nổ: nhiễu trắng tắt dần */
function noise(dur: number, vol = 0.25) {
  const ac = audio();
  if (!ac) return;
  const len = Math.floor(ac.sampleRate * dur);
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2;
  const src = ac.createBufferSource();
  const gain = ac.createGain();
  const filter = ac.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 900;
  gain.gain.value = vol;
  src.buffer = buf;
  src.connect(filter).connect(gain).connect(ac.destination);
  src.start();
}

export const sfx = {
  fire: () => tone(500, 0.18, 'triangle', 0, 0.05, 260),
  clank: () => tone(180, 0.09, 'square', 0, 0.05),
  reel: () => tone(140, 0.05, 'sawtooth', 0, 0.02),
  cash: (big: boolean) => {
    const notes = big ? [784, 988, 1175, 1568] : [880, 1175];
    notes.forEach((f, i) => tone(f, 0.12, 'triangle', i * 0.07, 0.07));
  },
  meh: () => tone(220, 0.2, 'triangle', 0, 0.05, 160),
  boom: () => { noise(0.6); tone(90, 0.4, 'sine', 0, 0.15, 40); },
  start: () => [523, 659, 784].forEach((f, i) => tone(f, 0.14, 'triangle', i * 0.09)),
  tick: () => tone(1000, 0.04, 'square', 0, 0.025),
  pop: () => tone(900, 0.05, 'sine', 0, 0.04),
  banner: () => [660, 880, 1320].forEach((f, i) => tone(f, 0.1, 'triangle', i * 0.06, 0.05)),
  buy: () => { tone(660, 0.08, 'square', 0, 0.04); tone(990, 0.12, 'square', 0.08, 0.04); },
  win: () => [523, 659, 784, 1046, 784, 1046].forEach((f, i) => tone(f, 0.18, 'triangle', i * 0.11)),
  lose: () => [392, 330, 262, 196].forEach((f, i) => tone(f, 0.22, 'sawtooth', i * 0.16, 0.04)),
};
