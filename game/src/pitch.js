// pitch.js — pitch geometry and drawing: stripes, marked areas, goals, nets.
// Geometry helpers here are the single source of truth for every other file.

import { PITCH, GOAL, COLORS } from './config.js';

export const pitchCenterX = PITCH.x + PITCH.w / 2;
export const pitchCenterY = PITCH.y + PITCH.h / 2;
export const goalMouthTop = pitchCenterY - GOAL.mouth / 2;
export const goalMouthBottom = pitchCenterY + GOAL.mouth / 2;

export function goalCenter(teamAttackDir) {
  // The goal a team attacks: +1 attacks the right goal, -1 the left.
  return teamAttackDir > 0
    ? { x: PITCH.x + PITCH.w, y: pitchCenterY }
    : { x: PITCH.x, y: pitchCenterY };
}

export function ownGoalCenter(teamAttackDir) {
  return goalCenter(-teamAttackDir);
}

export function clampToPitch(x, y, margin = 0) {
  return {
    x: Math.max(PITCH.x + margin, Math.min(PITCH.x + PITCH.w - margin, x)),
    y: Math.max(PITCH.y + margin, Math.min(PITCH.y + PITCH.h - margin, y)),
  };
}

export function inGoalMouth(y) {
  return y >= goalMouthTop && y <= goalMouthBottom;
}

// Convert a normalised formation anchor (0..1, attacking right) to pitch px.
export function anchorToPitch(anchor, attackDir) {
  const nx = attackDir > 0 ? anchor.x : 1 - anchor.x;
  return {
    x: PITCH.x + nx * PITCH.w,
    y: PITCH.y + anchor.y * PITCH.h,
  };
}

export function drawPitch(ctx) {
  const { x, y, w, h } = PITCH;

  // Mowing stripes: 12 alternating bands, darker toward the touchlines.
  const bands = 12;
  for (let i = 0; i < bands; i++) {
    ctx.fillStyle = i % 2 === 0 ? COLORS.grassA : COLORS.grassB;
    ctx.fillRect(x + (w / bands) * i, y, w / bands + 1, h);
  }

  ctx.strokeStyle = COLORS.line;
  ctx.fillStyle = COLORS.line;
  ctx.lineWidth = 2;

  // Boundary.
  ctx.strokeRect(x, y, w, h);
  // Halfway line.
  ctx.beginPath();
  ctx.moveTo(pitchCenterX, y);
  ctx.lineTo(pitchCenterX, y + h);
  ctx.stroke();
  // Centre circle and spot.
  ctx.beginPath();
  ctx.arc(pitchCenterX, pitchCenterY, 74, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(pitchCenterX, pitchCenterY, 3, 0, Math.PI * 2);
  ctx.fill();

  // Penalty areas, six-yard boxes, arcs, spots — both ends, mirrored.
  for (const dir of [1, -1]) {
    const gx = dir > 0 ? x + w : x;
    const s = dir > 0 ? -1 : 1; // draw inward
    // Penalty box: 150 deep, 300 tall.
    ctx.strokeRect(dir > 0 ? gx - 150 : gx, pitchCenterY - 150, 150, 300);
    // Six-yard box: 62 deep, 170 tall.
    ctx.strokeRect(dir > 0 ? gx - 62 : gx, pitchCenterY - 85, 62, 170);
    // Penalty spot.
    ctx.beginPath();
    ctx.arc(gx + s * 108, pitchCenterY, 3, 0, Math.PI * 2);
    ctx.fill();
    // Penalty arc.
    ctx.beginPath();
    ctx.arc(gx + s * 108, pitchCenterY, 62, dir > 0 ? Math.PI * 0.62 : -Math.PI * 0.38, dir > 0 ? Math.PI * 1.38 : Math.PI * 0.38);
    ctx.stroke();
    // Corner arcs.
    for (const cy of [y, y + h]) {
      ctx.beginPath();
      ctx.arc(gx, cy, 12, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  drawGoal(ctx, 1);
  drawGoal(ctx, -1);
}

function drawGoal(ctx, dir) {
  // dir +1: right goal; -1: left goal. Net box drawn outside the pitch.
  const gx = dir > 0 ? PITCH.x + PITCH.w : PITCH.x;
  const nx = dir > 0 ? gx : gx - GOAL.depth;
  ctx.fillStyle = 'rgba(255,255,255,0.10)';
  ctx.fillRect(nx, goalMouthTop, GOAL.depth, GOAL.mouth);
  // Net mesh.
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1;
  for (let i = 1; i < 4; i++) {
    const ny = goalMouthTop + (GOAL.mouth / 4) * i;
    ctx.beginPath();
    ctx.moveTo(nx, ny);
    ctx.lineTo(nx + GOAL.depth, ny);
    ctx.stroke();
  }
  for (let i = 1; i < 3; i++) {
    const mx = nx + (GOAL.depth / 3) * i;
    ctx.beginPath();
    ctx.moveTo(mx, goalMouthTop);
    ctx.lineTo(mx, goalMouthBottom);
    ctx.stroke();
  }
  // Posts and crossbar: thick white, so the goal reads at a glance.
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(gx, goalMouthTop);
  ctx.lineTo(gx, goalMouthBottom);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(gx, goalMouthTop);
  ctx.lineTo(nx + (dir > 0 ? GOAL.depth : 0), goalMouthTop);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(gx, goalMouthBottom);
  ctx.lineTo(nx + (dir > 0 ? GOAL.depth : 0), goalMouthBottom);
  ctx.stroke();
}
