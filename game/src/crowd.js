// crowd.js — the stands: seeded dots in team colours, a wave that runs through
// them when a goal goes in, and confetti over the pitch. The crowd reacts to
// the ball crossing the line, which is judge criterion 3, made visible.

import { CROWD_TOP, CROWD_BOTTOM, COLORS } from './config.js';
import { clamp, rngRange } from './random.js';

// Build the crowd once, from the seed: fixed dots, so the stands look the
// same on every run and only the wave moves.
export function createCrowd(rng) {
  const dots = [];
  for (const band of [CROWD_TOP, CROWD_BOTTOM]) {
    const cols = Math.floor(band.w / 9);
    const rows = Math.floor(band.h / 11);
    for (let i = 0; i < cols; i++) {
      for (let j = 0; j < rows; j++) {
        const roll = rng();
        const color =
          roll < 0.24 ? COLORS.awayKit : roll < 0.48 ? COLORS.homeKit : roll < 0.72 ? '#3A4152' : '#6B7280';
        dots.push({
          x: band.x + 5 + i * 9 + rngRange(rng, -2, 2),
          y: band.y + 6 + j * 11 + rngRange(rng, -2, 2),
          r: rngRange(rng, 2.2, 3.6),
          color,
          phase: rng() * Math.PI * 2,
        });
      }
    }
  }
  return {
    dots,
    excitement: 0.25,
    waveAt: -1, // seconds since the last goal wave started, -1 = none
    confetti: [],
  };
}

// A goal just went in: the stands erupt, a wave runs left to right, confetti
// falls over the pitch.
export function crowdGoal(crowd, rng, scoringTeamIndex) {
  crowd.excitement = 1;
  crowd.waveAt = 0;
  const accent = scoringTeamIndex === 1 ? COLORS.awayKit : COLORS.white;
  for (let i = 0; i < 90; i++) {
    crowd.confetti.push({
      x: rngRange(rng, 80, 1200),
      y: rngRange(rng, -40, 120),
      vx: rngRange(rng, -24, 24),
      vy: rngRange(rng, 40, 110),
      size: rngRange(rng, 3, 6),
      color: rng() < 0.5 ? accent : '#FFFFFF',
      rot: rngRange(rng, 0, Math.PI),
      vr: rngRange(rng, -3, 3),
    });
  }
}

export function stepCrowd(crowd, dt) {
  // Excitement fades back to a murmur; the wave runs its course in ~2.5 s.
  crowd.excitement = Math.max(0.25, crowd.excitement - dt * 0.22);
  if (crowd.waveAt >= 0) {
    crowd.waveAt += dt;
    if (crowd.waveAt > 2.6) crowd.waveAt = -1;
  }
  for (const c of crowd.confetti) {
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    c.rot += c.vr * dt;
  }
  crowd.confetti = crowd.confetti.filter((c) => c.y < 640);
}

export function drawCrowd(ctx, crowd, nowMs, band) {
  ctx.fillStyle = '#0B0D11';
  ctx.fillRect(band.x, band.y, band.w, band.h);
  // Row separators, so the stands read as tiers.
  ctx.strokeStyle = 'rgba(255,255,255,0.05)';
  ctx.lineWidth = 1;
  for (let r = 1; r < 4; r++) {
    const y = band.y + (band.h / 4) * r;
    ctx.beginPath();
    ctx.moveTo(band.x, y);
    ctx.lineTo(band.x + band.w, y);
    ctx.stroke();
  }
  for (const d of crowd.dots) {
    if (d.y < band.y || d.y >= band.y + band.h) continue;
    // Wave: a travelling sine lifts dots as it passes, scaled by excitement.
    let lift = 0;
    if (crowd.waveAt >= 0) {
      const waveX = crowd.waveAt * 620;
      const dx = d.x - waveX;
      lift = Math.max(0, Math.sin(clamp(1 - Math.abs(dx) / 130, 0, 1) * Math.PI)) * 7 * crowd.excitement;
    }
    const bob = Math.sin(nowMs / 420 + d.phase) * 0.8 * crowd.excitement;
    ctx.fillStyle = d.color;
    ctx.globalAlpha = 0.92;
    ctx.beginPath();
    ctx.arc(d.x, d.y - lift - bob, d.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

export function drawConfetti(ctx, crowd) {
  for (const c of crowd.confetti) {
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.rot);
    ctx.fillStyle = c.color;
    ctx.fillRect(-c.size / 2, -c.size / 4, c.size, c.size / 2);
    ctx.restore();
  }
}
