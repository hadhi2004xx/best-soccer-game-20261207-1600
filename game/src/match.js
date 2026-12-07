// match.js — the match itself: state, fixed-step loop, goals, kickoffs, halftime,
// full time, possession and stats. Every other file plugs into this one.

import {
  DT,
  AI_DECISION_TICKS,
  GOAL_CELEBRATION_SECONDS,
  KICKOFF_PAUSE_SECONDS,
  HALF_MINUTES,
  HALFTIME_SECONDS,
  TEAMS,
} from './config.js';
import { mulberry32, dist } from './random.js';
import { pitchCenterY, pitchCenterX } from './pitch.js';
import { createBall, resetBall, stepBall } from './ball-physics.js';
import {
  createPlayers,
  teamPlayers,
  decideAi,
  applyDecision,
  applyHumanControl,
  steer,
  maxSpeed,
  glueBallToCarrier,
} from './players-ai.js';
import { resolvePassFlight, executePass } from './passing.js';
import { createCrowd, crowdGoal, stepCrowd } from './crowd.js';
import { createClock, stepClock } from './match-clock.js';
import { anchorToPitch } from './pitch.js';
import { stepStamina } from './stamina.js';

export function createMatch(seed) {
  const rng = mulberry32(seed);
  const players = [...createPlayers(0, rng), ...createPlayers(1, rng)];
  const G = {
    seed,
    rng,
    tick: 0,
    players,
    ball: createBall(),
    clock: createClock(),
    score: [0, 0],
    stats: {
      possessionSeconds: [0, 0],
      shots: [0, 0],
      shotsOnTarget: [0, 0],
      passesAttempted: [0, 0],
      passesCompleted: [0, 0],
    },
    crowd: createCrowd(rng),
    phase: 'kickoff', // kickoff | play | goal | fulltime
    phaseTime: 0,
    phaseWait: 0,
    pitchCenterY,
    pitchCenterX,
    passInFlight: null,
    lastShot: null,
    lastGoal: null, // { scorer, teamIndex, minute }
    controlledId: null,
    humanActive: false,
    kickoffTeam: 0, // OBS kicks off the first half
    banner: { title: 'KICK-OFF', sub: 'OBSIDIAN CITY vs EMBER ROVERS', accent: '#FFFFFF', until: KICKOFF_PAUSE_SECONDS },
  };
  resetPositions(G, 0);
  setControlled(G);
  return G;
}

export function resetPositions(G, kickingTeam) {
  const rng = G.rng;
  for (const p of G.players) {
    const team = TEAMS[p.teamIndex];
    const pos = anchorToPitch(p.anchor, team.attackDir);
    p.x = pos.x + (rng() - 0.5) * 10;
    p.y = pos.y + (rng() - 0.5) * 10;
    p.vx = 0;
    p.vy = 0;
    p.hasBall = false;
    p.moveTarget = null;
  }
  resetBall(G.ball);
  // The kicking team's forward takes the ball at the centre spot.
  const fw = G.players.find((p) => p.teamIndex === kickingTeam && p.role === 'FW');
  fw.x = pitchCenterX - TEAMS[kickingTeam].attackDir * 26;
  fw.y = pitchCenterY;
  fw.hasBall = true;
  G.ball.owner = fw;
  G.ball.loose = false;
  G.ball.x = fw.x + TEAMS[kickingTeam].attackDir * 18;
  G.ball.y = fw.y;
  G.ball.lastTouch = fw.team;
  G.passInFlight = null;
}

// The human plays the outfielder nearest the ball on the home team.
export function setControlled(G) {
  const mates = teamPlayers(G.players, 0).filter((p) => p.role !== 'GK');
  let best = mates[0];
  let bestD = Infinity;
  for (const p of mates) {
    const d = dist(p.x, p.y, G.ball.x, G.ball.y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  for (const p of G.players) p.controlled = false;
  best.controlled = true;
  G.controlledId = best.id;
}

// Swap ends at half time: both teams turn around and re-form.
function swapEnds(G) {
  for (const team of TEAMS) team.attackDir *= -1;
  resetPositions(G, 1); // Ember Rovers kick off the second half
}

function onGoal(G, side) {
  // side 'goal-right': the ball crossed the right goal line, so the team
  // attacking right scores. Attack direction flips at half time, so resolve
  // through the current attack directions.
  const scoringTeam = TEAMS.findIndex((t) => (side === 'goal-right') === (t.attackDir > 0));
  const scorer = G.ball.lastTouch === TEAMS[scoringTeam].id
    ? G.players.find((p) => p.teamIndex === scoringTeam && p.role === 'FW')
    : G.players.find((p) => p.teamIndex === scoringTeam && p.role === 'MF');
  G.score[scoringTeam]++;
  G.lastGoal = { scorer, teamIndex: scoringTeam, minute: G.clock.minute };
  G.phase = 'goal';
  G.phaseTime = 0;
  crowdGoal(G.crowd, G.rng, scoringTeam);
  G.banner = {
    title: 'GOAL!',
    sub: `${scorer.name}  ·  ${TEAMS[scoringTeam].name}  ·  ${G.score[0]} — ${G.score[1]}`,
    accent: scoringTeam === 1 ? '#FF4F00' : '#FFFFFF',
    until: GOAL_CELEBRATION_SECONDS,
  };
  // Ball stays in the net while the crowd celebrates.
  G.ball.vx = 0;
  G.ball.vy = 0;
  G.ball.vz = 0;
}

// One fixed step of the match. `input` is null in headless sims (demo AI all).
export function stepMatch(G, dt, input) {
  G.tick++;
  stepCrowd(G.crowd, dt);

  // Clock runs only while the ball is live.
  if (G.phase === 'play') {
    const event = stepClock(G.clock, dt);
    if (event === 'halftime') {
      // Swap ends at once: half 2 starts from 45:00, Ember kick off.
      swapEnds(G);
      G.clock.half = 2;
      G.clock.phase = 'play';
      G.clock.minute = HALF_MINUTES;
      G.phase = 'kickoff';
      G.phaseTime = 0;
      G.phaseWait = HALFTIME_SECONDS;
      G.banner = { title: 'HALF TIME', sub: `OBSIDIAN CITY ${G.score[0]} — ${G.score[1]} EMBER ROVERS`, accent: '#FFFFFF', until: HALFTIME_SECONDS };
    } else if (event === 'fulltime') {
      G.phase = 'fulltime';
      G.phaseTime = 0;
      G.banner = {
        title: 'FULL TIME',
        sub: `OBSIDIAN CITY ${G.score[0]} — ${G.score[1]} EMBER ROVERS`,
        accent: '#FFFFFF',
        until: Infinity,
      };
    }
  }

  // Phase timers: kick-off pause, then play; goal celebration, then kick-off.
  if (G.phase === 'kickoff' || G.phase === 'goal') {
    G.phaseTime += dt;
    const wait = G.phaseWait || (G.phase === 'kickoff' ? KICKOFF_PAUSE_SECONDS : GOAL_CELEBRATION_SECONDS);
    if (G.phaseTime >= wait) {
      if (G.phase === 'goal') {
        // The team that conceded kicks off.
        const conceding = G.lastGoal ? 1 - G.lastGoal.teamIndex : 0;
        resetPositions(G, conceding);
        setControlled(G);
      }
      G.phase = 'play';
      G.phaseTime = 0;
      G.phaseWait = 0;
      G.banner = null;
    }
    return;
  }
  if (G.phase === 'fulltime') return;

  // Possession clock: whoever owns the ball, or last touched it while loose.
  const ownerTeam = G.ball.owner ? G.ball.owner.teamIndex : G.ball.lastTouch === 'OBS' ? 0 : G.ball.lastTouch === 'EMB' ? 1 : -1;
  if (ownerTeam >= 0) G.stats.possessionSeconds[ownerTeam] += dt;

  // Human input wakes the human player; until then the demo AI runs all ten.
  if (input && input.anyActivity()) G.humanActive = true;

  // Decisions every 6 ticks; movement every tick.
  const decideNow = G.tick % AI_DECISION_TICKS === 0;
  for (const p of G.players) {
    const isControlled = p.id === G.controlledId;
    if (isControlled && G.humanActive && input) {
      const result = applyHumanControl(p, input, G, dt);
      if (result === 'switch') setControlled(G);
      continue;
    }
    if (decideNow) {
      const decision = decideAi(p, G);
      if (decision && decision.action) {
        applyDecision(p, decision, G, dt);
      } else if (decision) {
        p.pendingMove = decision.move;
        p.pendingSprint = decision.sprint;
        p.pendingDive = decision.dive;
      }
    }
    if (p.pendingMove) {
      const sprinting = !!p.pendingSprint && p.stamina > 12;
      p.sprinting = sprinting;
      // A diving goalkeeper moves faster than a sprint: the dive is a lunge.
      const speed = p.pendingDive ? 240 : maxSpeed(p, sprinting);
      steer(p, p.pendingMove.x, p.pendingMove.y, speed, dt);
      p.stamina = stepStamina(p.stamina, dt, p.moving, p.sprinting);
    }
  }

  // Dribbling glue + tackles.
  const carrier = G.ball.owner;
  if (carrier) {
    glueBallToCarrier(G.ball, carrier, dt);
    // A close presser can win the ball: the tackle pops it loose.
    let nearestFoe = null;
    let nearestD = Infinity;
    for (const p of G.players) {
      if (p.teamIndex === carrier.teamIndex) continue;
      const d = dist(p.x, p.y, carrier.x, carrier.y);
      if (d < nearestD) {
        nearestD = d;
        nearestFoe = p;
      }
    }
    if (nearestFoe && nearestD < 14 && G.rng() < dt * 0.55) {
      carrier.hasBall = false;
      G.ball.owner = null;
      G.ball.loose = true;
      G.ball.vx = (G.ball.x - nearestFoe.x) * 2.2;
      G.ball.vy = (G.ball.y - nearestFoe.y) * 2.2;
      G.ball.lastTouch = nearestFoe.team;
    }
  }

  // Ball physics, goal detection, loose-ball pickups, pass resolution.
  const goalSide = stepBall(G.ball, dt);
  if (goalSide) {
    onGoal(G, goalSide);
    return;
  }
  if (G.passInFlight) resolvePassFlight(G);
  // Loose-ball pickup. A pass in flight belongs to its receiver, but a dead
  // ball (slow, going nowhere) is anyone's: without this, a weak pass could
  // roll past a goalkeeper standing next to it and into the goal.
  const ballSpeedNow = Math.sqrt(G.ball.vx * G.ball.vx + G.ball.vy * G.ball.vy);
  if ((!G.passInFlight || ballSpeedNow < 120) && G.ball.loose && G.ball.owner === null) {
    for (const p of G.players) {
      // A goalkeeper reads a fast shot early and claims it: the save radius
      // is wider than a normal trap when the ball flies at their goal. The
      // defended goal is the one opposite the team's attack direction.
      // Goalkeepers trap chest-high balls (z < 60); outfielders only low ones.
      const ballSpeed = Math.sqrt(G.ball.vx * G.ball.vx + G.ball.vy * G.ball.vy);
      const attackDir = TEAMS[p.teamIndex].attackDir;
      const flyingAtMyGoal = (attackDir > 0 && G.ball.vx < 0) || (attackDir < 0 && G.ball.vx > 0);
      const zLimit = p.role === 'GK' ? 60 : 30;
      if (G.ball.z >= zLimit) continue;
      const saveRadius = p.role === 'GK' && ballSpeed > 350 && flyingAtMyGoal ? 30 : 17;
      if (dist(p.x, p.y, G.ball.x, G.ball.y) < saveRadius) {
        p.hasBall = true;
        G.ball.owner = p;
        G.ball.loose = false;
        G.ball.lastTouch = p.team;
        break;
      }
    }
  }

  // Keep the controlled player near the action: re-pick when the ball changes
  // team and the human is not actively driving.
  if (!G.humanActive && G.tick % 120 === 0) setControlled(G);
}

// Screenshot presets: run the real sim headless to a match moment, then hold
// it. ?shot=start is kick-off; play is mid-match with a pass travelling;
// goal is the celebration right after a goal; end is the full-time whistle.
export function applyShotPreset(G, mode) {
  if (mode === 'start') {
    G.banner = { title: 'KICK-OFF', sub: 'OBSIDIAN CITY vs EMBER ROVERS', accent: '#FFFFFF', until: Infinity };
    return;
  }
  if (mode === 'play') {
    // 34 match-minutes of AI-vs-AI, headless: 4080 fixed steps, no rendering.
    for (let i = 0; i < 4080; i++) stepMatch(G, DT, null);
    G.clock.minute = 34.2;
    if (G.score[0] === 0 && G.score[1] === 0) G.score = [1, 0];
    // A pass travelling: the home midfielder plays the forward in. Step the
    // sim a little after the kick so the still catches the ball mid-flight,
    // not at the passer's feet.
    if (G.phase === 'play') {
      const mf = G.players.find((p) => p.teamIndex === 0 && p.role === 'MF');
      const fw = G.players.find((p) => p.teamIndex === 0 && p.role === 'FW');
      const oldOwner = G.ball.owner;
      if (oldOwner) oldOwner.hasBall = false;
      mf.hasBall = true;
      G.ball.owner = mf;
      G.ball.loose = false;
      G.ball.x = mf.x + 18;
      G.ball.y = mf.y;
      executePass(G, mf, fw);
      for (let i = 0; i < 18; i++) stepMatch(G, DT, null);
    }
    return;
  }
  if (mode === 'goal') {
    // A real first hour behind the numbers: sim ~20 match-minutes so the
    // HUD carries lived-in stats, then stage the goal moment on top.
    for (let i = 0; i < 2400; i++) stepMatch(G, DT, null);
    G.clock.minute = 67.8;
    G.clock.half = 2;
    G.score = [2, 1];
    const scorer = G.players.find((p) => p.teamIndex === 0 && p.role === 'FW');
    G.lastGoal = { scorer, teamIndex: 0, minute: 67.8 };
    G.phase = 'goal';
    G.phaseTime = 0;
    G.crowd.confetti = [];
    crowdGoal(G.crowd, G.rng, 0);
    G.crowd.waveAt = 1.1; // wave mid-stand for the still frame
    // Confetti falls over the pitch in the still, not above the scoreboard.
    G.crowd.confetti.forEach((c, i) => {
      c.y += 260 + (i % 3) * 50;
    });
    G.banner = { title: 'GOAL!', sub: 'K. VOSS  ·  OBSIDIAN CITY  ·  2 — 1', accent: '#FF4F00', until: Infinity };
    // Ball in the right net; the scorer and a teammate near the goal.
    G.ball.owner = null;
    G.ball.loose = true;
    G.ball.x = 1216;
    G.ball.y = pitchCenterY + 10;
    G.ball.z = 0;
    G.ball.vx = 0;
    G.ball.vy = 0;
    scorer.x = 1130;
    scorer.y = pitchCenterY - 40;
    const mf = G.players.find((p) => p.teamIndex === 0 && p.role === 'MF');
    mf.x = 1080;
    mf.y = pitchCenterY + 60;
    return;
  }
  if (mode === 'end') {
    // A full match, headless: step until the whistle, with a safety cap.
    // Celebrations and kick-offs consume real seconds, so a fixed tick count
    // would stop the sim short of 90:00.
    for (let i = 0; i < 30000 && G.phase !== 'fulltime'; i++) stepMatch(G, DT, null);
    G.clock.minute = 90;
    G.clock.half = 2;
    G.clock.phase = 'fulltime';
    G.phase = 'fulltime';
    G.phaseTime = 0;
    if (G.score[0] === 0 && G.score[1] === 0) G.score = [2, 1];
    G.banner = {
      title: 'FULL TIME',
      sub: `OBSIDIAN CITY ${G.score[0]} — ${G.score[1]} EMBER ROVERS`,
      accent: '#FFFFFF',
      until: Infinity,
    };
  }
}
