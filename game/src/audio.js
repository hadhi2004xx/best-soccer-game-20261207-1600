// audio.js — tiny synthesised sound, no audio files: a referee whistle and a
// crowd cheer made from oscillators and filtered noise. Silent until the
// player first interacts, so the page never autoplays sound.

let ctx = null;

function ensureCtx() {
  if (ctx) return ctx;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  } catch {
    return null;
  }
  return ctx;
}

export function unlockAudio() {
  const ac = ensureCtx();
  if (ac && ac.state === 'suspended') ac.resume().catch(() => {});
}

// Two short whistle blasts: kick-off, half time, full time.
export function playWhistle(blasts = 2) {
  const ac = ensureCtx();
  if (!ac) return;
  try {
    for (let i = 0; i < blasts; i++) {
      const t = ac.currentTime + i * 0.28;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(2350, t);
      osc.frequency.setValueAtTime(2150, t + 0.12);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.08, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
      osc.connect(gain).connect(ac.destination);
      osc.start(t);
      osc.stop(t + 0.24);
    }
  } catch {
    // Sound is garnish; a failure here never stops the match.
  }
}

// A swell of filtered noise: the crowd rising after a goal.
export function playCheer() {
  const ac = ensureCtx();
  if (!ac) return;
  try {
    const dur = 1.6;
    const buffer = ac.createBuffer(1, ac.sampleRate * dur, ac.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    }
    const src = ac.createBufferSource();
    src.buffer = buffer;
    const filter = ac.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 900;
    filter.Q.value = 0.6;
    const gain = ac.createGain();
    gain.gain.setValueAtTime(0.0001, ac.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.16, ac.currentTime + 0.15);
    gain.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
    src.connect(filter).connect(gain).connect(ac.destination);
    src.start();
  } catch {
    // Sound is garnish; a failure here never stops the match.
  }
}
