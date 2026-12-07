// main.js — boot and the fixed-step loop. The sim advances in exact 1/60 s
// steps; rendering never feeds it. ?shot=start|play|goal|end&seed=N renders
// one deterministic frame for screenshots; without it, the match plays live.

import { VIEW, DT, TEAMS } from './config.js';
import { createMatch, stepMatch, applyShotPreset } from './match.js';
import { createInput } from './input.js';
import { drawFrame } from './render.js';
import { playWhistle, playCheer, unlockAudio } from './audio.js';
import { executePass } from './passing.js';
import { dist } from './random.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed') || 7) >>> 0 || 7;
const shotMode = params.get('shot');

let G = createMatch(seed);
const input = createInput(canvas);
let paused = false;
let lastPhase = G.phase;
let lastBanner = G.banner ? G.banner.title : null;

function handleClick() {
  const click = input.clicked;
  if (!click) return;
  input.clicked = null;
  unlockAudio();
  const controlled = G.players.find((p) => p.id === G.controlledId);
  if (!controlled || G.phase !== 'play') return;
  if (controlled.hasBall) {
    // Clicked a teammate: pass to them. Otherwise: shoot toward the click.
    let bestMate = null;
    let bestD = Infinity;
    for (const p of G.players) {
      if (p.teamIndex !== controlled.teamIndex || p === controlled) continue;
      const d = dist(p.x, p.y, click.x, click.y);
      if (d < bestD) {
        bestD = d;
        bestMate = p;
      }
    }
    if (bestMate && bestD < 48) {
      executePass(G, controlled, bestMate);
      return;
    }
  }
  controlled.moveTarget = { x: click.x, y: click.y };
}

function onPhaseChange() {
  if (G.phase !== lastPhase) {
    if (G.phase === 'play' && lastPhase === 'kickoff') playWhistle(1);
    if (G.phase === 'goal') playCheer();
    if (G.phase === 'fulltime') playWhistle(3);
    lastPhase = G.phase;
  }
  const banner = G.banner ? G.banner.title : null;
  if (banner !== lastBanner) lastBanner = banner;
}

function frame(nowMs) {
  if (!paused) {
    const step = () => stepMatch(G, DT, input);
    // Fixed-step accumulator, capped so a slow frame never spirals.
    frame.acc = Math.min((frame.acc || 0) + 16.7, 100);
    while (frame.acc >= 16.7) {
      handleClick();
      step();
      onPhaseChange();
      frame.acc -= 16.7;
    }
  }
  drawFrame(ctx, G, nowMs);
  requestAnimationFrame(frame);
}

function renderShotFrame() {
  // One deterministic frame: the sim ran headless to the preset moment, and
  // the frame is drawn once with a fixed clock, so the screenshot is stable.
  applyShotPreset(G, shotMode);
  drawFrame(ctx, G, 1500);
  document.title = `Obsidian Derby — ${shotMode}`;
}

// Restart key: R starts a fresh match with the same seed.
window.addEventListener('keydown', (e) => {
  const key = e.key.toLowerCase();
  if (key === 'r') {
    G = createMatch(seed);
    lastPhase = G.phase;
    lastBanner = null;
  }
  if (key === 'p') paused = !paused;
});

// Test hook: the sim state, for headless checks. Not part of the game UI.
window.__derby = {
  get state() {
    return G;
  },
  version: 'obsidian-derby-1.0',
};

if (shotMode) {
  renderShotFrame();
} else {
  playWhistle(0); // no-op: keeps the audio path warm without sound
  requestAnimationFrame(frame);
}
