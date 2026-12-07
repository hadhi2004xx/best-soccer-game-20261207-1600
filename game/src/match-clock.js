// match-clock.js — the match clock: compressed match minutes, halves, halftime,
// full time. The clock is the match's spine: everything else reads its phase.

import { SECONDS_PER_MINUTE, HALF_MINUTES, HALFTIME_SECONDS } from './config.js';

export function createClock() {
  return {
    minute: 0, // float, 0..90
    half: 1,
    phase: 'play', // play | halftime | fulltime
    phaseTime: 0, // real seconds spent in the current phase
  };
}

// Advance the clock by dt real seconds. Returns an event name when a phase
// boundary is crossed: 'halftime' | 'fulltime' | null.
export function stepClock(clock, dt) {
  if (clock.phase === 'play') {
    clock.minute += dt / SECONDS_PER_MINUTE;
    if (clock.minute >= HALF_MINUTES * 2) {
      clock.minute = HALF_MINUTES * 2;
      clock.phase = 'fulltime';
      clock.phaseTime = 0;
      return 'fulltime';
    }
    if (clock.half === 1 && clock.minute >= HALF_MINUTES) {
      clock.minute = HALF_MINUTES;
      clock.phase = 'halftime';
      clock.phaseTime = 0;
      return 'halftime';
    }
    return null;
  }
  clock.phaseTime += dt;
  if (clock.phase === 'halftime' && clock.phaseTime >= HALFTIME_SECONDS) {
    clock.half = 2;
    clock.phase = 'play';
    clock.phaseTime = 0;
    return 'second-half';
  }
  return null;
}

export function clockLabel(clock) {
  if (clock.phase === 'fulltime') return '90:00';
  const total = Math.floor(clock.minute * 60);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
