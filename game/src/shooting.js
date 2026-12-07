// shooting.js — shot selection and execution. A shot rises off the grass, aims
// at the far corner, and misses more when the shooter is tired or pressed.

import { SHOT_RANGE, SHOT_SPEED, GOAL } from './config.js';
import { clamp, dist, rngRange } from './random.js';
import { kickBall } from './ball-physics.js';
import { goalMouthTop, goalMouthBottom } from './pitch.js';
import { staminaShotFactor } from './stamina.js';

// Pick a shot, or null when the shooter should keep the ball. The aim point is
// the far post, with error that grows with tired legs and nearby pressure.
export function chooseShot(shooter, G, goal) {
  const d = dist(shooter.x, shooter.y, goal.x, goal.y);
  if (d > SHOT_RANGE) return null;
  const rng = G.rng;
  const farPost = shooter.y < goal.y ? goalMouthBottom : goalMouthTop;
  const pressure = nearestFoeDistance(shooter, G);
  // Error grows with distance, tired legs, and nearby pressure. It is NOT
  // clamped into the mouth: a rushed shot from distance can miss the goal,
  // which is what keeps the scoreline honest.
  const error =
    14 +
    (1 - shooter.stamina / 100) * 30 +
    clamp(1 - pressure / 90, 0, 1) * 26 +
    d / 10 +
    rngRange(rng, -8, 8);
  // Aim at the far post, pulled toward the middle by the error.
  const targetY = farPost - Math.sign(farPost - goal.y) * 10 + rngRange(rng, -error, error);
  return {
    x: goal.x,
    y: targetY,
    power: SHOT_SPEED * staminaShotFactor(shooter.stamina) * clamp(1.15 - d / 900, 0.8, 1.15),
    lift: 190 + rngRange(rng, 0, 90),
    onTarget: targetY > goalMouthTop && targetY < goalMouthBottom,
  };
}

function nearestFoeDistance(shooter, G) {
  let best = Infinity;
  for (const p of G.players) {
    if (p.teamIndex === shooter.teamIndex) continue;
    best = Math.min(best, dist(shooter.x, shooter.y, p.x, p.y));
  }
  return best;
}

// Fire the shot. Records the attempt and whether it was on target.
export function executeShot(G, shooter, shot) {
  const ball = G.ball;
  kickBall(ball, shot.x, shot.y, shot.power, shot.lift, shooter);
  shooter.hasBall = false;
  G.stats.shots[shooter.teamIndex]++;
  if (shot.onTarget) G.stats.shotsOnTarget[shooter.teamIndex]++;
  G.lastShot = { by: shooter, onTarget: shot.onTarget, at: G.tick };
}

// A shot counts as on target when its line would cross the goal line inside
// the mouth and under the crossbar.
export function shotIsOnTarget(aimY, aimZ) {
  return aimY > goalMouthTop && aimY < goalMouthBottom && aimZ < GOAL.crossbar;
}
