// config.js — every constant the soccer engine reads: canvas, pitch, teams, timing.
// One place for numbers so the other files stay logic, not magic literals.

export const VIEW = { w: 1280, h: 720 };

// Layout bands (top to bottom): scoreboard, crowd, pitch, crowd, stats HUD.
export const SCOREBOARD = { x: 0, y: 0, w: 1280, h: 60 };
export const CROWD_TOP = { x: 0, y: 60, w: 1280, h: 44 };
export const PITCH = { x: 64, y: 108, w: 1152, h: 448 };
export const CROWD_BOTTOM = { x: 0, y: 560, w: 1280, h: 48 };
export const HUD = { x: 0, y: 612, w: 1280, h: 108 };

// Goal mouth: centred on the pitch's vertical middle, 124 px tall, 24 px deep.
export const GOAL = { mouth: 124, depth: 24, crossbar: 92 };
export const BALL_R = 7;
export const PLAYER_R = 13;

// Palette: Precision Technical — obsidian frame, one sharp accent, white lines.
export const COLORS = {
  obsidian: '#090A0D',
  panel: '#101318',
  hairline: 'rgba(255,255,255,0.08)',
  grassA: '#0F5132',
  grassB: '#0C452B',
  line: 'rgba(255,255,255,0.92)',
  accent: '#FF4F00',
  white: '#F5F5F0',
  muted: 'rgba(245,245,240,0.62)',
  homeKit: '#F5F5F0',
  awayKit: '#FF4F00',
  shorts: '#16181D',
  ball: '#FFFFFF',
};

// Original clubs. No commercial names, kits, or badges anywhere in this game.
export const TEAMS = [
  {
    id: 'OBS',
    name: 'Obsidian City',
    short: 'OBS',
    kit: COLORS.homeKit,
    trim: COLORS.obsidian,
    attackDir: 1, // attacks right in the first half
    squad: [
      { num: 1, name: 'S. Maro', role: 'GK' },
      { num: 4, name: 'D. Kessler', role: 'DF' },
      { num: 5, name: 'L. Brandt', role: 'DF' },
      { num: 10, name: 'T. Ilo', role: 'MF' },
      { num: 9, name: 'K. Voss', role: 'FW' },
    ],
  },
  {
    id: 'EMB',
    name: 'Ember Rovers',
    short: 'EMB',
    kit: COLORS.awayKit,
    trim: COLORS.white,
    attackDir: -1,
    squad: [
      { num: 1, name: 'N. Okafor', role: 'GK' },
      { num: 3, name: 'R. Kade', role: 'DF' },
      { num: 6, name: 'P. Anselm', role: 'DF' },
      { num: 8, name: 'J. Ferro', role: 'MF' },
      { num: 11, name: 'A. Dune', role: 'FW' },
    ],
  },
];

// 5v5 formation anchors, normalised pitch coords, attacking right (x: 0 = own goal).
export const FORMATION = {
  GK: { x: 0.045, y: 0.5 },
  DF: [{ x: 0.26, y: 0.26 }, { x: 0.26, y: 0.74 }],
  MF: { x: 0.52, y: 0.5 },
  FW: { x: 0.78, y: 0.5 },
};

// Timing: 1 match minute = 2 real seconds, so a full match is 180 s of play.
export const SECONDS_PER_MINUTE = 2;
export const HALF_MINUTES = 45;
export const HALFTIME_SECONDS = 6;
export const GOAL_CELEBRATION_SECONDS = 3.2;
export const KICKOFF_PAUSE_SECONDS = 1.2;

// Movement and ball numbers (px, px/s).
export const PLAYER_BASE_SPEED = 148;
export const PLAYER_SPRINT_SPEED = 212;
export const PLAYER_ACCEL = 900;
export const PASS_SPEED = 560;
export const SHOT_SPEED = 820;
export const DRIBBLE_OFFSET = 18;

// Fixed timestep: the sim advances in exact 1/60 s steps, so two runs with the
// same seed produce the same match. Rendering never feeds the sim.
export const DT = 1 / 60;
export const AI_DECISION_TICKS = 6;

// Stamina: 0..100. Sprint drains, jogging drains a little, standing recovers.
export const STAMINA = {
  sprintDrain: 12,
  moveDrain: 0.7,
  recover: 9,
  lowLine: 30,
  lowSpeedCut: 0.35,
  lowShotCut: 0.2,
};

// Shot window: a shot is worth taking inside this distance to the goal centre.
export const SHOT_RANGE = 320;
export const GOALKEEPER_RANGE = 150;
