// players-ai.js — players and their brains: formation anchors that slide with the
// ball, pressing, support runs, goalkeeping, and the ball carrier's decisions.
// The human controls one player; the AI runs the other nine, and all ten in demo.

import {
  PLAYER_BASE_SPEED,
  PLAYER_SPRINT_SPEED,
  PLAYER_ACCEL,
  PLAYER_R,
  DRIBBLE_OFFSET,
  FORMATION,
  TEAMS,
  PITCH,
  BALL_R,
} from './config.js';
import { clamp, dist, rngRange } from './random.js';
import { anchorToPitch, clampToPitch, goalCenter, ownGoalCenter } from './pitch.js';
import { predictBall } from './ball-physics.js';
import { staminaSpeedFactor, stepStamina } from './stamina.js';
import { choosePassTarget, executePass } from './passing.js';
import { chooseShot, executeShot, shotIsOnTarget } from './shooting.js';

let NEXT_ID = 1;

export function createPlayers(teamIndex, rng) {
  const team = TEAMS[teamIndex];
  const players = [];
  let dfSlot = 0;
  for (const member of team.squad) {
    let anchor;
    if (member.role === 'DF') anchor = FORMATION.DF[dfSlot++];
    else anchor = FORMATION[member.role];
    const pos = anchorToPitch(anchor, team.attackDir);
    players.push({
      id: NEXT_ID++,
      team: team.id,
      teamIndex,
      num: member.num,
      name: member.name,
      role: member.role,
      anchor,
      x: pos.x + rngRange(rng, -8, 8),
      y: pos.y + rngRange(rng, -8, 8),
      vx: 0,
      vy: 0,
      stamina: 100,
      sprinting: false,
      moving: false,
      moveTarget: null, // mouse click-to-move target for the human player
      hasBall: false,
      controlled: false,
    });
  }
  return players;
}

export function teamPlayers(all, teamIndex) {
  return all.filter((p) => p.teamIndex === teamIndex);
}

export function opponentsOf(all, teamIndex) {
  return all.filter((p) => p.teamIndex !== teamIndex);
}

// Where a player should stand when their team does not have the ball: their
// formation anchor, slid toward the ball so the shape stays compact.
export function anchorPosition(player, ball, teamAttackDir) {
  const base = anchorToPitch(player.anchor, teamAttackDir);
  const ballPull = 0.22;
  return {
    x: base.x + (ball.x - base.x) * ballPull * 0.3,
    y: base.y + (ball.y - base.y) * ballPull,
  };
}

// Steer a player toward a point at up to `speed`, with acceleration.
export function steer(player, tx, ty, speed, dt) {
  const dx = tx - player.x;
  const dy = ty - player.y;
  const d = Math.sqrt(dx * dx + dy * dy);
  if (d < 3) {
    player.vx *= Math.max(0, 1 - 8 * dt);
    player.vy *= Math.max(0, 1 - 8 * dt);
    player.moving = false;
    return;
  }
  const want = Math.min(speed, (d / dt) * 0.35 + speed * 0.3);
  const ax = (dx / d) * PLAYER_ACCEL;
  const ay = (dy / d) * PLAYER_ACCEL;
  player.vx += ax * dt;
  player.vy += ay * dt;
  const sp = Math.sqrt(player.vx * player.vx + player.vy * player.vy);
  if (sp > want) {
    player.vx = (player.vx / sp) * want;
    player.vy = (player.vy / sp) * want;
  }
  player.x += player.vx * dt;
  player.y += player.vy * dt;
  player.moving = sp > 12;
  const c = clampToPitch(player.x, player.y, PLAYER_R + 2);
  player.x = c.x;
  player.y = c.y;
}

export function maxSpeed(player, sprinting) {
  const base = sprinting ? PLAYER_SPRINT_SPEED : PLAYER_BASE_SPEED;
  return base * staminaSpeedFactor(player.stamina);
}

// One AI decision step, run every AI_DECISION_TICKS. Returns an action the
// match loop executes: { type: 'pass'|'shoot' } or null.
export function decideAi(player, G) {
  const ball = G.ball;
  const team = TEAMS[player.teamIndex];
  const goal = goalCenter(team.attackDir);
  const myGoal = ownGoalCenter(team.attackDir);

  // Ball carrier first, whatever the role: a goalkeeper with the ball must
  // distribute, never hold the angle with the ball glued to their feet.
  // (Checked before the GK branch below, or a keeper who just saved would
  // keep walking the ball into their own net.)
  if (player.hasBall) {
    // A goalkeeper with the ball never dribbles: distribute to a defender.
    if (player.role === 'GK') {
      const target = choosePassTarget(player, G);
      if (target) return { action: 'pass', target };
      return { move: { x: player.x, y: player.y }, sprint: false };
    }
    const dGoal = dist(player.x, player.y, goal.x, goal.y);
    const nearestFoe = nearestOpponent(player, G);
    const pressure = nearestFoe ? dist(player.x, player.y, nearestFoe.x, nearestFoe.y) : 999;
    // Shoot only from range, or from distance with space to pick a corner.
    if (dGoal < 200 || (dGoal < 260 && pressure > 80)) {
      const shot = chooseShot(player, G, goal);
      if (shot) return { action: 'shoot', shot };
    }
    if (pressure < 46) {
      const target = choosePassTarget(player, G);
      if (target) return { action: 'pass', target };
    }
    // Dribble: toward goal, veering away from the nearest presser.
    let tx = goal.x;
    let ty = goal.y + (player.y < goal.y ? -30 : 30) * 0.4;
    if (nearestFoe && pressure < 90) {
      ty += player.y < nearestFoe.y ? -70 : 70;
      tx += team.attackDir * 20;
    }
    return { move: { x: tx, y: ty }, sprint: pressure < 60 && player.stamina > 55 };
  }

  // Goalkeeper: hold the line, track the ball, rush a close loose ball.
  if (player.role === 'GK') {
    const danger = dist(ball.x, ball.y, myGoal.x, myGoal.y);
    // Dive first: a fast ball flying at my goal gets a sprint to its crossing
    // point. Checked before the loose-ball rush, so close-range shots get
    // the dive, not a slow chase.
    const ballSpeed = Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy);
    const flyingAtMe = (team.attackDir > 0 && ball.vx < 0) || (team.attackDir < 0 && ball.vx > 0);
    if (ball.loose && ballSpeed > 350 && flyingAtMe && danger < 420) {
      const timeToLine = Math.abs((myGoal.x - ball.x) / (ball.vx || 1));
      // The keeper guesses the corner: the dive target carries real error,
      // so a well-placed shot beats them instead of every shot being saved.
      const crossY = clamp(
        ball.y + ball.vy * timeToLine + rngRange(G.rng, -48, 48),
        G.pitchCenterY - 72,
        G.pitchCenterY + 72,
      );
      return { move: { x: myGoal.x + (team.attackDir > 0 ? 16 : -16), y: crossY }, sprint: true, dive: true };
    }
    if (ball.loose && danger < 170) {
      const lead = predictBall(ball, 0.25);
      return { move: lead, sprint: false };
    }
    // Hold the angle: stand on the line from the ball through the goal
    // centre, a step off the line, instead of tracking the ball's height.
    const dx = ball.x - myGoal.x;
    const dy = ball.y - myGoal.y;
    const d = Math.sqrt(dx * dx + dy * dy) || 1;
    const holdX = myGoal.x + (dx / d) * 26;
    const holdY = clamp(myGoal.y + (dy / d) * 26, G.pitchCenterY - 62, G.pitchCenterY + 62);
    return { move: { x: holdX, y: holdY }, sprint: false };
  }

  // Pass receiver: run to meet the ball instead of waiting at the anchor.
  if (G.passInFlight && G.passInFlight.to === player) {
    const lead = predictBall(ball, 0.3);
    return { move: lead, sprint: dist(player.x, player.y, ball.x, ball.y) > 90 };
  }

  // Nearest outfield player to a loose ball chases the interception point.
  const carrier = G.ball.owner;
  if (!carrier && ball.loose) {
    const mates = teamPlayers(G.players, player.teamIndex).filter((p) => p.role !== 'GK');
    const closest = mates.reduce((best, p) => (dist(p.x, p.y, ball.x, ball.y) < dist(best.x, best.y, ball.x, ball.y) ? p : best), mates[0]);
    if (closest === player) {
      const lead = predictBall(ball, 0.3);
      return { move: lead, sprint: dist(player.x, player.y, ball.x, ball.y) > 120 };
    }
  }

  // Presser: the closest outfielder to the enemy carrier closes them down.
  if (carrier && carrier.teamIndex !== player.teamIndex) {
    const mates = teamPlayers(G.players, player.teamIndex).filter((p) => p.role !== 'GK');
    const closest = mates.reduce((best, p) => (dist(p.x, p.y, carrier.x, carrier.y) < dist(best.x, best.y, carrier.x, carrier.y) ? p : best), mates[0]);
    if (closest === player) {
      const lead = { x: carrier.x + carrier.vx * 0.25, y: carrier.y + carrier.vy * 0.25 };
      // Sprint only from distance: constant sprinting empties the tank.
      return { move: lead, sprint: dist(player.x, player.y, carrier.x, carrier.y) > 150 };
    }
  }

  // Everyone else: hold shape, pushing up when we have the ball.
  const anchor = anchorPosition(player, ball, team.attackDir);
  if (carrier && carrier.teamIndex === player.teamIndex) {
    // Support run: push ahead of the ball into space.
    anchor.x += team.attackDir * 55;
    anchor.y += (anchor.y < G.pitchCenterY ? -24 : 24) * 0.3;
  }
  return { move: anchor, sprint: false };
}

export function nearestOpponent(player, G) {
  let best = null;
  let bestD = Infinity;
  for (const p of G.players) {
    if (p.teamIndex === player.teamIndex) continue;
    const d = dist(player.x, player.y, p.x, p.y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

// Apply one AI decision: move, or fire a pass / shot action.
export function applyDecision(player, decision, G, dt) {
  if (!decision) return null;
  if (decision.action === 'pass') {
    executePass(G, player, decision.target);
    return 'pass';
  }
  if (decision.action === 'shoot') {
    executeShot(G, player, decision.shot);
    return 'shoot';
  }
  if (decision.move) {
    player.sprinting = !!decision.sprint && player.stamina > 12;
    steer(player, decision.move.x, decision.move.y, maxSpeed(player, player.sprinting), dt);
    player.stamina = stepStamina(player.stamina, dt, player.moving, player.sprinting);
  }
  return null;
}

// The human's controlled player: WASD/arrows steer, Shift sprints, Space passes,
// J shoots, Tab switches to the nearest teammate to the ball.
export function applyHumanControl(player, input, G, dt) {
  let dx = 0;
  let dy = 0;
  if (input.keys.has('arrowup') || input.keys.has('w')) dy -= 1;
  if (input.keys.has('arrowdown') || input.keys.has('s')) dy += 1;
  if (input.keys.has('arrowleft') || input.keys.has('a')) dx -= 1;
  if (input.keys.has('arrowright') || input.keys.has('d')) dx += 1;

  if (dx !== 0 || dy !== 0) {
    player.moveTarget = null;
    const len = Math.sqrt(dx * dx + dy * dy);
    const sprinting = (input.keys.has('shift')) && player.stamina > 12;
    player.sprinting = sprinting;
    const speed = maxSpeed(player, sprinting);
    player.vx = (dx / len) * speed;
    player.vy = (dy / len) * speed;
    player.x += player.vx * dt;
    player.y += player.vy * dt;
    player.moving = true;
    const c = clampToPitch(player.x, player.y, PLAYER_R + 2);
    player.x = c.x;
    player.y = c.y;
  } else if (player.moveTarget) {
    // Click-to-move: walk to the clicked spot, then stop.
    player.sprinting = false;
    steer(player, player.moveTarget.x, player.moveTarget.y, maxSpeed(player, false), dt);
    if (dist(player.x, player.y, player.moveTarget.x, player.moveTarget.y) < 6) {
      player.moveTarget = null;
      player.moving = false;
    }
  } else {
    player.vx *= Math.max(0, 1 - 8 * dt);
    player.vy *= Math.max(0, 1 - 8 * dt);
    player.moving = false;
    player.sprinting = false;
  }
  player.stamina = stepStamina(player.stamina, dt, player.moving, player.sprinting);

  // Space: pass to the best teammate. J: shoot at the far corner.
  if (input.consume(' ')) {
    if (player.hasBall) {
      const target = choosePassTarget(player, G);
      if (target) executePass(G, player, target);
    }
  }
  if (input.consume('j') || input.consume('enter')) {
    if (player.hasBall) {
      const team = TEAMS[player.teamIndex];
      const shot = chooseShot(player, G, goalCenter(team.attackDir));
      if (shot) executeShot(G, player, shot);
    }
  }
  if (input.consume('tab') || input.consume('q')) {
    return 'switch';
  }
  return null;
}

// Dribble glue: while a player owns the ball, the ball rides just ahead of them.
// The ball is clamped inside the pitch while owned: a carrier can run at the
// goal, but they cannot walk the ball over the line — they have to shoot.
export function glueBallToCarrier(ball, player, dt) {
  const dirx = player.vx;
  const diry = player.vy;
  const len = Math.sqrt(dirx * dirx + diry * diry);
  const ox = len > 10 ? (dirx / len) * DRIBBLE_OFFSET : DRIBBLE_OFFSET * 0.6;
  const oy = len > 10 ? (diry / len) * DRIBBLE_OFFSET : 0;
  ball.x = Math.max(PITCH.x + BALL_R, Math.min(PITCH.x + PITCH.w - BALL_R, player.x + ox));
  ball.y = Math.max(PITCH.y + BALL_R, Math.min(PITCH.y + PITCH.h - BALL_R, player.y + oy));
  ball.z = 0;
  ball.vx = player.vx;
  ball.vy = player.vy;
  ball.vz = 0;
}

export function drawPlayers(ctx, players, controlledId, nowMs) {
  // Draw in y order so lower players overlap upper ones, like depth on a pitch.
  const sorted = [...players].sort((a, b) => a.y - b.y);
  for (const p of sorted) drawPlayer(ctx, p, p.id === controlledId, nowMs);
}

function drawPlayer(ctx, p, controlled, nowMs) {
  const team = TEAMS[p.teamIndex];
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + PLAYER_R * 0.75, PLAYER_R * 0.95, PLAYER_R * 0.42, 0, 0, Math.PI * 2);
  ctx.fill();

  // Kit circle with trim ring and shirt number.
  ctx.fillStyle = team.kit;
  ctx.strokeStyle = team.trim;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(p.x, p.y, PLAYER_R, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = team.trim;
  ctx.font = '700 11px ui-monospace, Menlo, Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(p.num), p.x, p.y + 0.5);

  // Controlled player: pulsing accent ring + name tag, so the human always
  // knows who they are.
  if (controlled) {
    const pulse = 3 + Math.sin(nowMs / 240) * 1.5;
    ctx.strokeStyle = '#FF4F00';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER_R + pulse, 0, Math.PI * 2);
    ctx.stroke();
    ctx.font = '700 11px ui-monospace, Menlo, Consolas, monospace';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(p.name, p.x, p.y - PLAYER_R - 12);
  }

  // Winded players show a small amber tick: tired legs are visible, not hidden.
  if (p.stamina < 30) {
    ctx.fillStyle = '#E8A13A';
    ctx.fillRect(p.x - 1, p.y - PLAYER_R - 6, 2, 5);
  }
}
