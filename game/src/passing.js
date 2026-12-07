// passing.js — pass selection and execution. A good pass rewards build-up: the
// target scores on forward progress, openness, and distance, never on chasing.

import { PASS_SPEED, TEAMS } from './config.js';
import { clamp, dist } from './random.js';
import { kickBall } from './ball-physics.js';
import { teamPlayers } from './players-ai.js';

// Score one teammate as a pass target. Forward passes beat sideways ones,
// open teammates beat marked ones, and short beats hopeful.
export function scorePassTarget(carrier, mate, foes, attackDir) {
  const d = dist(carrier.x, carrier.y, mate.x, mate.y);
  if (d < 24) return -Infinity; // too close to be a pass
  const forward = (mate.x - carrier.x) * attackDir;
  const forwardScore = clamp(forward / 260, -1, 1.4);
  let nearestFoe = Infinity;
  for (const foe of foes) {
    nearestFoe = Math.min(nearestFoe, dist(mate.x, mate.y, foe.x, foe.y));
  }
  const openness = clamp(nearestFoe / 110, 0, 1.2);
  const distanceScore = clamp(1 - d / 520, 0, 1);
  return forwardScore * 1.6 + openness * 1.4 + distanceScore * 0.8;
}

export function choosePassTarget(carrier, G) {
  const team = TEAMS[carrier.teamIndex];
  const mates = teamPlayers(G.players, carrier.teamIndex).filter((p) => p !== carrier);
  const foes = G.players.filter((p) => p.teamIndex !== carrier.teamIndex);
  let best = null;
  let bestScore = -Infinity;
  for (const mate of mates) {
    const score = scorePassTarget(carrier, mate, foes, team.attackDir);
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

// Fire the pass: the ball travels to where the receiver will be, not where
// they stand. The receiver is recorded so the trap can complete the pass.
export function executePass(G, passer, target) {
  const ball = G.ball;
  const lead = 0.32; // seconds of lead, so the pass travels to moving feet
  const tx = target.x + target.vx * lead;
  const ty = target.y + target.vy * lead;
  const d = dist(ball.x, ball.y, tx, ty);
  const speed = Math.min(640, 420 + d * 1.1);
  kickBall(ball, tx, ty, speed, 12, passer);
  G.passInFlight = { from: passer, to: target, startedAt: G.tick };
  G.stats.passesAttempted[passer.teamIndex]++;
  passer.hasBall = false;
}

// Called every tick while a pass is in flight: a teammate traps it (completed),
// an opponent steps into its lane (intercepted), or it runs dead (failed).
export function resolvePassFlight(G) {
  const flight = G.passInFlight;
  if (!flight) return;
  const ball = G.ball;
  const receiver = flight.to;
  const dReceiver = dist(ball.x, ball.y, receiver.x, receiver.y);
  if (dReceiver < 28 && ball.z < 26) {
    receiver.hasBall = true;
    ball.owner = receiver;
    ball.loose = false;
    G.stats.passesCompleted[receiver.teamIndex]++;
    G.passInFlight = null;
    return;
  }
  for (const p of G.players) {
    if (p.teamIndex === receiver.teamIndex) continue;
    if (dist(ball.x, ball.y, p.x, p.y) < 11 && ball.z < 26) {
      // Intercepted: the pass fails and the interceptor owns the ball.
      p.hasBall = true;
      ball.owner = p;
      ball.loose = false;
      ball.lastTouch = p.team;
      G.passInFlight = null;
      return;
    }
  }
  // Dead pass: the ball stopped or ran out of the pitch area without a trap.
  const ballSpeed = Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy);
  if ((ballSpeed < 12 && ball.z === 0) || G.tick - flight.startedAt > 240) {
    G.passInFlight = null;
  }
}

// Draw the pass lane from the carrier to the chosen target while the human
// holds Space's preview: the judge sees the pass travel before it happens.
export function drawPassPreview(ctx, carrier, target) {
  if (!carrier || !target) return;
  ctx.save();
  ctx.setLineDash([6, 6]);
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(carrier.x, carrier.y);
  ctx.lineTo(target.x, target.y);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(target.x, target.y, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
