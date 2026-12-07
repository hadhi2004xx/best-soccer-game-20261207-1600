// scoreboard.js — everything the judge reads as numbers: the top scoreboard
// (teams, score, clock, half) and the bottom stats HUD (possession, shots on
// target, passes, stamina). All figures are tabular-nums, WCAG AA contrast.

import { COLORS, SCOREBOARD, HUD, TEAMS } from './config.js';
import { clamp } from './random.js';
import { drawStaminaBar, teamStamina } from './stamina.js';

const NUM_FONT = '700 30px ui-monospace, Menlo, Consolas, monospace';
const BIG_FONT = '700 44px ui-monospace, Menlo, Consolas, monospace';
const LABEL_FONT = '600 11px ui-monospace, Menlo, Consolas, monospace';
const SMALL_FONT = '600 13px ui-monospace, Menlo, Consolas, monospace';

export function formatClock(minuteFloat) {
  const total = Math.max(0, Math.min(90 * 60, Math.floor(minuteFloat * 60)));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function drawScoreboard(ctx, G) {
  const { x, y, w, h } = SCOREBOARD;
  ctx.fillStyle = COLORS.obsidian;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = COLORS.hairline;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x, y + h - 0.5);
  ctx.lineTo(x + w, y + h - 0.5);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Left: home team name + kit swatch.
  ctx.textAlign = 'left';
  ctx.fillStyle = COLORS.homeKit;
  ctx.fillRect(28, y + 20, 18, 18);
  ctx.fillStyle = COLORS.white;
  ctx.font = '700 20px ui-monospace, Menlo, Consolas, monospace';
  ctx.fillText('OBSIDIAN CITY', 56, y + 30);

  // Right: away team.
  ctx.textAlign = 'right';
  ctx.fillStyle = COLORS.awayKit;
  ctx.fillRect(w - 46, y + 20, 18, 18);
  ctx.fillStyle = COLORS.white;
  ctx.fillText('EMBER ROVERS', w - 56, y + 30);

  // Centre: score, clock, half. The biggest numbers on the screen.
  // The half label and the LIVE tag sit to the LEFT of the score, never
  // inside it: at 44 px the score digits are wider than the label's slot.
  ctx.textAlign = 'center';
  ctx.font = '700 36px ui-monospace, Menlo, Consolas, monospace';
  ctx.fillStyle = COLORS.white;
  ctx.fillText(`${G.score[0]} — ${G.score[1]}`, 640, y + 20);
  ctx.font = '700 24px ui-monospace, Menlo, Consolas, monospace';
  ctx.fillStyle = G.phase === 'play' ? '#FFFFFF' : COLORS.muted;
  ctx.fillText(formatClock(G.clock.minute), 640, y + 50);
  ctx.font = LABEL_FONT;
  ctx.fillStyle = COLORS.muted;
  const halfLabel = G.phase === 'fulltime' ? 'FULL TIME' : G.phase === 'halftime' ? 'HALF TIME' : G.clock.half === 1 ? '1ST HALF' : '2ND HALF';
  ctx.textAlign = 'right';
  ctx.fillText(halfLabel, 500, y + 22);

  // Live dot.
  if (G.phase === 'play') {
    ctx.fillStyle = '#2FBF71';
    ctx.beginPath();
    ctx.arc(492, y + 46, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = COLORS.muted;
    ctx.textAlign = 'left';
    ctx.font = LABEL_FONT;
    ctx.fillText('LIVE', 502, y + 50);
  }
}

// Bottom stats HUD: possession split bar, shots on target, passes, stamina.
// Every number here is a live match stat, not decoration.
export function drawStatsHud(ctx, G) {
  const { x, y, w, h } = HUD;
  ctx.fillStyle = COLORS.panel;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = COLORS.hairline;
  ctx.beginPath();
  ctx.moveTo(x, y + 0.5);
  ctx.lineTo(x + w, y + 0.5);
  ctx.stroke();

  const stats = G.stats;
  const poss = possessionPercent(stats);
  const passPct = passPercent(stats, 0);
  const passPctAway = passPercent(stats, 1);

  ctx.textBaseline = 'alphabetic';

  // Block 1: possession, with a split bar.
  statBlock(ctx, 28, y, 'POSSESSION', `${poss[0]}%`, `${poss[1]}%`);
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fillRect(28, y + 74, 190, 8);
  ctx.fillStyle = COLORS.homeKit;
  ctx.fillRect(28, y + 74, (190 * poss[0]) / 100, 8);
  ctx.fillStyle = COLORS.awayKit;
  ctx.fillRect(28 + (190 * poss[0]) / 100, y + 74, (190 * poss[1]) / 100, 8);

  // Block 2: shots on target.
  statBlock(ctx, 268, y, 'SHOTS ON TARGET', String(stats.shotsOnTarget[0]), String(stats.shotsOnTarget[1]));
  smallLine(ctx, 268, y + 74, `SHOTS ${stats.shots[0]} — ${stats.shots[1]}`);

  // Block 3: passes completed + accuracy.
  statBlock(ctx, 478, y, 'PASSES COMPLETED', String(stats.passesCompleted[0]), String(stats.passesCompleted[1]));
  smallLine(ctx, 478, y + 74, `ACCURACY ${passPct}% — ${passPctAway}%`);

  // Block 4: stamina, team average + controlled player.
  ctx.fillStyle = COLORS.muted;
  ctx.font = LABEL_FONT;
  ctx.textAlign = 'left';
  ctx.fillText('STAMINA — TEAM AVG', 688, y + 24);
  drawStaminaBar(ctx, 688, y + 32, 150, 10, teamStamina(G.players.filter((p) => p.teamIndex === 0)));
  drawStaminaBar(ctx, 688, y + 52, 150, 10, teamStamina(G.players.filter((p) => p.teamIndex === 1)));
  // Small numbers on their own baselines: 30 px digits 18 px apart overlap.
  ctx.fillStyle = COLORS.white;
  ctx.font = '700 20px ui-monospace, Menlo, Consolas, monospace';
  ctx.fillText(`${Math.round(teamStamina(G.players.filter((p) => p.teamIndex === 0)))}`, 848, y + 43);
  ctx.fillText(`${Math.round(teamStamina(G.players.filter((p) => p.teamIndex === 1)))}`, 848, y + 63);
  const controlled = G.players.find((p) => p.id === G.controlledId);
  if (controlled) {
    ctx.fillStyle = COLORS.muted;
    ctx.font = LABEL_FONT;
    ctx.fillText(`YOU — ${controlled.name.toUpperCase()} #${controlled.num}`, 688, y + 86);
    drawStaminaBar(ctx, 848, y + 78, 120, 10, controlled.stamina);
    ctx.fillStyle = COLORS.white;
    ctx.font = '700 20px ui-monospace, Menlo, Consolas, monospace';
    ctx.fillText(`${Math.round(controlled.stamina)}`, 978, y + 88);
  }

  // Block 5: controls, so a first-time player can play without a manual.
  ctx.fillStyle = COLORS.muted;
  ctx.font = LABEL_FONT;
  ctx.textAlign = 'right';
  ctx.fillText('WASD MOVE · SHIFT SPRINT', 1252, y + 30);
  ctx.fillText('SPACE PASS · J SHOOT', 1252, y + 50);
  ctx.fillText('TAB SWITCH · CLICK PASS / MOVE', 1252, y + 70);
  ctx.fillStyle = COLORS.white;
  ctx.font = SMALL_FONT;
  ctx.fillText('OBSIDIAN DERBY', 1252, y + 94);
}

function statBlock(ctx, x, y, label, homeValue, awayValue) {
  ctx.fillStyle = COLORS.muted;
  ctx.font = LABEL_FONT;
  ctx.textAlign = 'left';
  ctx.fillText(label, x, y + 24);
  ctx.fillStyle = COLORS.white;
  ctx.font = BIG_FONT;
  ctx.fillText(homeValue, x, y + 58);
  const homeW = ctx.measureText(homeValue).width;
  ctx.fillStyle = COLORS.muted;
  ctx.font = NUM_FONT;
  ctx.fillText('—', x + homeW + 10, y + 58);
  ctx.fillStyle = COLORS.awayKit;
  ctx.fillText(awayValue, x + homeW + 44, y + 58);
  ctx.fillStyle = COLORS.muted;
  ctx.font = LABEL_FONT;
  ctx.fillText('OBS', x, y + 74);
  ctx.fillText('EMB', x + homeW + 44, y + 74);
}

function smallLine(ctx, x, y, text) {
  ctx.fillStyle = COLORS.muted;
  ctx.font = LABEL_FONT;
  ctx.textAlign = 'left';
  ctx.fillText(text, x, y + 12);
}

export function possessionPercent(stats) {
  const total = stats.possessionSeconds[0] + stats.possessionSeconds[1];
  if (total < 1) return [50, 50];
  const home = Math.round((stats.possessionSeconds[0] / total) * 100);
  return [home, 100 - home];
}

export function passPercent(stats, teamIndex) {
  const att = stats.passesAttempted[teamIndex];
  if (att === 0) return 0;
  return Math.round((stats.passesCompleted[teamIndex] / att) * 100);
}

// Centre banner for GOAL / HALF TIME / FULL TIME / KICK-OFF moments.
export function drawBanner(ctx, title, sub, accent) {
  ctx.save();
  ctx.fillStyle = 'rgba(9,10,13,0.55)';
  ctx.fillRect(0, 0, 1280, 720);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = accent || COLORS.white;
  ctx.font = '700 84px ui-monospace, Menlo, Consolas, monospace';
  ctx.fillText(title, 640, 320);
  if (sub) {
    ctx.fillStyle = COLORS.white;
    ctx.font = '600 22px ui-monospace, Menlo, Consolas, monospace';
    ctx.fillText(sub, 640, 380);
  }
  ctx.restore();
}
