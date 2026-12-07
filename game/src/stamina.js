// stamina.js — one stamina model for every player: sprinting drains it, standing
// still recovers it, and running on empty costs speed and shot power. The HUD
// reads the same numbers, so what the player sees is what the sim uses.

import { STAMINA } from './config.js';
import { clamp } from './random.js';

export function createStamina() {
  return 100;
}

// moving: the player ran this step. sprinting: they ran at sprint speed.
export function stepStamina(value, dt, moving, sprinting) {
  if (sprinting) return clamp(value - STAMINA.sprintDrain * dt, 0, 100);
  if (moving) return clamp(value - STAMINA.moveDrain * dt, 0, 100);
  return clamp(value + STAMINA.recover * dt, 0, 100);
}

// Speed multiplier: full pace above the low line, down to -35% on empty legs.
export function staminaSpeedFactor(value) {
  if (value >= STAMINA.lowLine) return 1;
  return 1 - STAMINA.lowSpeedCut * (1 - value / STAMINA.lowLine);
}

// Shot power multiplier: tired legs lose up to 20% of their power.
export function staminaShotFactor(value) {
  if (value >= STAMINA.lowLine) return 1;
  return 1 - STAMINA.lowShotCut * (1 - value / STAMINA.lowLine);
}

export function isWinded(value) {
  return value < STAMINA.lowLine;
}

// Team average stamina, for the HUD's team bar.
export function teamStamina(players) {
  if (players.length === 0) return 0;
  return players.reduce((sum, p) => sum + p.stamina, 0) / players.length;
}

// A horizontal stamina bar: green above the line, amber then red below it.
export function drawStaminaBar(ctx, x, y, w, h, value) {
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fillRect(x, y, w, h);
  const color = value >= 60 ? '#2FBF71' : value >= STAMINA.lowLine ? '#E8A13A' : '#E5484D';
  ctx.fillStyle = color;
  ctx.fillRect(x, y, (w * clamp(value, 0, 100)) / 100, h);
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  // The low line, so a glance shows who is about to run out of legs.
  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.beginPath();
  ctx.moveTo(x + (w * STAMINA.lowLine) / 100, y - 1);
  ctx.lineTo(x + (w * STAMINA.lowLine) / 100, y + h + 1);
  ctx.stroke();
}
