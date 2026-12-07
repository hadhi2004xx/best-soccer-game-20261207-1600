// ball-physics.js — the ball: fixed-step integration, height (shots rise), ground
// friction, wall bounces, and goal detection. No rendering decisions here.

import { PITCH, GOAL, BALL_R } from './config.js';
import { clamp, dist } from './random.js';
import { goalMouthTop, goalMouthBottom, inGoalMouth, pitchCenterX, pitchCenterY } from './pitch.js';

const GRAVITY = 1500; // px/s^2, pulls the ball's height back to the grass.
const GROUND_FRICTION = 1.5; // rolling resistance per second on the ground.
const AIR_DRAG = 0.12;
const WALL_BOUNCE = 0.55;
const MIN_BOUNCE_VZ = 95; // small hops die instead of bouncing forever

export function createBall() {
  return {
    x: pitchCenterX,
    y: pitchCenterY,
    z: 0, // height above the grass; shots rise, then gravity brings the ball down
    vx: 0,
    vy: 0,
    vz: 0,
    owner: null, // player currently dribbling, or null while the ball is loose
    lastTouch: null, // team id of the last touch, for possession
    loose: true,
  };
}

export function resetBall(ball) {
  ball.x = pitchCenterX;
  ball.y = pitchCenterY;
  ball.z = 0;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  ball.owner = null;
  ball.loose = true;
}

// Kick the ball toward a target point with a speed and a lift (vz).
// lift > 0 makes the shot rise off the grass.
export function kickBall(ball, tx, ty, speed, lift, kicker) {
  const d = dist(ball.x, ball.y, tx, ty) || 1;
  ball.vx = ((tx - ball.x) / d) * speed;
  ball.vy = ((ty - ball.y) / d) * speed;
  ball.vz = lift;
  ball.owner = null;
  ball.loose = true;
  if (kicker) ball.lastTouch = kicker.team;
}

export function ballSpeed(ball) {
  return Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy);
}

// One fixed step. Returns 'goal-left' | 'goal-right' | null.
export function stepBall(ball, dt) {
  if (ball.owner) return null; // glued to the dribbler's feet; physics resumes on release

  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;

  // Height: gravity, then a soft bounce while the ball still has lift.
  if (ball.z > 0 || ball.vz !== 0) {
    ball.vz -= GRAVITY * dt;
    ball.z += ball.vz * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      ball.vz = Math.abs(ball.vz) > MIN_BOUNCE_VZ ? -ball.vz * 0.3 : 0;
    }
  }

  // Rolling resistance on the grass, light drag in the air.
  const drag = ball.z > 0 ? AIR_DRAG : GROUND_FRICTION;
  const factor = Math.max(0, 1 - drag * dt);
  ball.vx *= factor;
  ball.vy *= factor;
  if (Math.abs(ball.vx) < 2) ball.vx = 0;
  if (Math.abs(ball.vy) < 2) ball.vy = 0;

  // Top and bottom touchlines always bounce.
  if (ball.y < PITCH.y + BALL_R) {
    ball.y = PITCH.y + BALL_R;
    ball.vy = Math.abs(ball.vy) * WALL_BOUNCE;
  } else if (ball.y > PITCH.y + PITCH.h - BALL_R) {
    ball.y = PITCH.y + PITCH.h - BALL_R;
    ball.vy = -Math.abs(ball.vy) * WALL_BOUNCE;
  }

  // Goal lines: inside the mouth and under the crossbar the ball goes in.
  const leftLine = PITCH.x;
  const rightLine = PITCH.x + PITCH.w;
  if (ball.x < leftLine + BALL_R) {
    if (inGoalMouth(ball.y) && ball.z < GOAL.crossbar) return 'goal-left';
    ball.x = leftLine + BALL_R;
    ball.vx = Math.abs(ball.vx) * WALL_BOUNCE;
  } else if (ball.x > rightLine - BALL_R) {
    if (inGoalMouth(ball.y) && ball.z < GOAL.crossbar) return 'goal-right';
    ball.x = rightLine - BALL_R;
    ball.vx = -Math.abs(ball.vx) * WALL_BOUNCE;
  }
  return null;
}

// Where the ball will be in `seconds` if nothing touches it: used by the AI
// to chase interceptions instead of the ball's current spot.
export function predictBall(ball, seconds) {
  return {
    x: ball.x + ball.vx * seconds,
    y: ball.y + ball.vy * seconds,
  };
}

export function drawBall(ctx, ball) {
  // Shadow shrinks and fades as the ball rises, so height reads at a glance.
  const h = clamp(ball.z, 0, 220);
  const shadowR = BALL_R * (1 - (h / 260) * 0.45);
  ctx.fillStyle = `rgba(0,0,0,${0.4 - (h / 260) * 0.25})`;
  ctx.beginPath();
  ctx.ellipse(ball.x, ball.y + 2, shadowR + 2, shadowR * 0.55 + 1, 0, 0, Math.PI * 2);
  ctx.fill();

  const bx = ball.x;
  const by = ball.y - h;
  // Ball: white with dark patches, plus a motion streak when it flies.
  const speed = ballSpeed(ball);
  if (speed > 260 && ball.owner === null) {
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(bx - (ball.vx / speed) * 26, by - (ball.vy / speed) * 26);
    ctx.lineTo(bx - (ball.vx / speed) * 6, by - (ball.vy / speed) * 6);
    ctx.stroke();
  }
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = '#16181D';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(bx, by, BALL_R, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Patches.
  ctx.fillStyle = '#16181D';
  ctx.beginPath();
  ctx.arc(bx - 2.5, by - 2, 2.4, 0, Math.PI * 2);
  ctx.arc(bx + 3, by + 2.5, 2, 0, Math.PI * 2);
  ctx.fill();
}
