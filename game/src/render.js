// render.js — one draw of a match frame, in depth order: stands, pitch, players,
// ball, confetti, scoreboard, stats HUD, banners. No game logic lives here.

import { VIEW, CROWD_TOP, CROWD_BOTTOM, COLORS } from './config.js';
import { drawPitch } from './pitch.js';
import { drawBall } from './ball-physics.js';
import { drawPlayers } from './players-ai.js';
import { drawCrowd, drawConfetti } from './crowd.js';
import { drawScoreboard, drawStatsHud, drawBanner } from './scoreboard.js';
import { choosePassTarget } from './passing.js';

export function drawFrame(ctx, G, nowMs) {
  ctx.fillStyle = COLORS.obsidian;
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);

  drawCrowd(ctx, G.crowd, nowMs, CROWD_TOP);
  drawPitch(ctx);
  drawCrowd(ctx, G.crowd, nowMs, CROWD_BOTTOM);

  // Pass preview: while the human holds the ball, the best lane is drawn.
  const controlled = G.players.find((p) => p.id === G.controlledId);
  if (controlled && controlled.hasBall && G.humanActive) {
    const target = choosePassTarget(controlled, G);
    if (target) {
      ctx.save();
      ctx.setLineDash([6, 6]);
      ctx.strokeStyle = 'rgba(255,255,255,0.7)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(controlled.x, controlled.y);
      ctx.lineTo(target.x, target.y);
      ctx.stroke();
      ctx.restore();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(target.x, target.y, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawPlayers(ctx, G.players, G.controlledId, nowMs);
  drawBall(ctx, G.ball);
  drawConfetti(ctx, G.crowd);

  drawScoreboard(ctx, G);
  drawStatsHud(ctx, G);

  // Banners sit on top of everything: GOAL, HALF TIME, FULL TIME, KICK-OFF.
  if (G.banner && G.phase !== 'play') {
    drawBanner(ctx, G.banner.title, G.banner.sub, G.banner.accent);
  }

  // Full-time footnote: the final numbers stay on screen with the banner.
  if (G.phase === 'fulltime') {
    ctx.fillStyle = COLORS.muted;
    ctx.font = '600 14px ui-monospace, Menlo, Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('PRESS R TO PLAY AGAIN', 640, 440);
  }
}
