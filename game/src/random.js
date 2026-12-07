// random.js — one seeded generator for the whole match. No Math.random anywhere
// in the sim: the same seed replays the same match, tick for tick.

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Range helper: rngRange(rng, min, max) in [min, max).
export function rngRange(rng, min, max) {
  return min + rng() * (max - min);
}

// Pick one element of an array with the seeded generator.
export function rngPick(rng, arr) {
  return arr[Math.floor(rng() * arr.length)];
}

// Clamp a value into [min, max]; NaN in means min out, never a crash.
export function clamp(v, min, max) {
  if (!Number.isFinite(v)) return min;
  return v < min ? min : v > max ? max : v;
}

// Distance between two points.
export function dist(ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  return Math.sqrt(dx * dx + dy * dy);
}
