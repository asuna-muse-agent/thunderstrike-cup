// THUNDERSTRIKE CUP — config.js
// Every fixed number of the game lives here, named for the job. Tuned from
// RESEARCH-CROSSPLATFORM.md §5 (fixed 60 Hz, Magnus curve, keeper rules) so
// the simulation modules stay pure and testable in Node.
export const STEP = 1 / 60;
export const VIEW_W = 1280;
export const VIEW_H = 720;

// Pitch: whole-pitch top-down, 1280x720. ~10.7 px per metre.
export const PITCH = {
  x0: 80, y0: 110, x1: 1200, y1: 610,
  cx: 640, cy: 360,
  goalHalf: 50,          // goal mouth half-width (100 px mouth)
  goalDepth: 22,
  boxDepth: 150, boxHalf: 190,
  sixDepth: 60, sixHalf: 110,
  spotDist: 110,         // penalty spot from goal line
  centreR: 80,
};

// Players — Godot top-down recipe scaled to this pitch (RESEARCH §5).
export const PLAYER = {
  radius: 13,
  maxSpeed: 230, sprintSpeed: 280, dashSpeed: 340, dashTime: 0.35,
  accel: 1100, friction: 1100,
  staminaMax: 100, sprintDrain: 22, tackleDrain: 8, recover: 9,
  turnSprintTime: 0.45, turnSprintDist: 60, // 180 deg at full sprint
};

// Ball — a physical entity: weight, Magnus, dip, bobble (RESEARCH §5).
export const BALL = {
  radius: 7,
  rollingFriction: 0.9,           // v *= exp(-0.9 * dt)
  stopSpeed: 8,
  passSpeed: 420, throughSpeed: 520,
  shotMin: 700, shotMax: 900,
  thunderSpeed: 1400, magnusAccel: 200, aftertouchCurve: 2200,
  gravityZ: 900,                   // shot height z
  postRestitution: 0.55, barRestitution: 0.7, groundBounce: 0.7,
};

// Keeper — SSS rule: normal shots mostly caught, thunder beats him (RESEARCH §0/§5).
// V4: anticipation (commits early to a side, can be wrong-footed by
// aftertouch), parry spill into play, sweeper-keeper rush on through balls.
export const KEEPER = {
  diveSpeed: 380, reactionMs: 120, captainReactionMs: 60,
  catchRadius: 26, screenLagMs: 80,
  normalCatchFrom30m: 0.85,        // design target: normal shot scores <=15% from 30 m
  thunderBeatRate: 0.7,            // design target: thunder beats keeper >=70%
  rushSpeed: 300,                 // sweeper-keeper rush off the line (px/s)
  rushTriggerDist: 260,           // through ball inside this distance to goal triggers the rush
  rushClaimRadius: 28,            // keeper smothers a loose ball this close while rushing
};

// Thunder gauge + long-shot bank + surge (the named mechanic).
export const GAUGE = {
  max: 100, pass: 6, tackleWon: 10, shot: 4, goal: 15,
  specialCost: 40, captainCost: 70,
  earnWindowSec: 45,               // a full gauge in ~45 s of active play
};
export const BANK = { near: 25, far: 35, multNear: 2, multFar: 3 }; // metres
export const SURGE = { seconds: 10, mult: 2 }; // HIGH PRESS: win it in their half
export const PX_PER_M = 10.7;

// Match structure: 5-a-side, 3-minute halves, golden goal, then penalties.
export const MATCH = {
  halfSeconds: 180, goldenGoalSeconds: 60,
  playersPerTeam: 5, // 1 keeper + 4 outfield
};

// Juice numbers (itch.io + Wayline toolbox, RESEARCH §3).
export const JUICE = {
  hitStopMs: 75, shakeSec: 0.2, shakePx: 6,
  slowMoSec: 0.2, slowMoScale: 0.25, thunderZoom: 1.06,
  cineIntroSec: 0.9,   // V4: shooter intro card + zoom on the shooter after a special fires
  cineSlowSec: 1.2,    // V4: slow-mo ball flight after a special (timescale 0.25)
  replaySec: 3.0,      // V4: automatic goal replay from a second angle
  netRippleSec: 2.0,   // V4: net bulge/ripple after a goal
  postRattleSec: 0.6,  // V4: post rattle + CLANG after woodwork
};

// Teams — original clubs, original names, original stadium. Never a real club.
export const TEAMS = {
  wasps: {
    id: 'wasps', name: 'AMBER WASPS', short: 'WAS', kit: '#f5a623', trim: '#1a1a1a',
    kit2: '#ffd34d', stadium: 'Stadion Kilat',
    specials: [
      { id: 'thunderstrike', name: 'THUNDERSTRIKE', cost: 40, desc: 'Blazing long shot — keeper knocked back' },
      { id: 'swarm', name: 'WASP SWARM', cost: 40, desc: 'Speed burst + aftertouch bend' },
      { id: 'sting', name: 'STING TACKLE', cost: 40, desc: 'Knockdown slide chains into a shot' },
    ],
    captainSpecial: { id: 'thunderbolt', name: 'THUNDERBOLT', cost: 70, desc: 'Banana curve from 35 m' },
  },
  herons: {
    id: 'herons', name: 'TEAL HERONS', short: 'HER', kit: '#0e9594', trim: '#ffffff',
    kit2: '#5ee6e6', stadium: 'Stadion Kilat',
    specials: [
      { id: 'silk', name: 'SILK THREAD', cost: 40, desc: 'Through ball bends around defenders' },
      { id: 'dive', name: 'HERON DIVE', cost: 40, desc: 'Keeper super-save' },
      { id: 'wall', name: 'TIDAL WALL', cost: 40, desc: 'Defensive wall blocks the lane' },
    ],
    captainSpecial: { id: 'needle', name: 'NEEDLE THREAD', cost: 70, desc: 'Impossible through ball' },
  },
};

// 7 named player roles, one-line behaviours (shown on the team sheet).
export const ROLES = [
  { name: 'Thunder Striker', desc: 'Lives on long shots — banks thunder from 30 m' },
  { name: 'Silk Playmaker', desc: 'Through balls split defences — pass into space, not feet' },
  { name: 'Wasp Winger', desc: 'Dash dribble down the flank, cut inside, bend it' },
  { name: 'Pressing Mid', desc: 'Wins it high — starts the Surge in their half' },
  { name: 'Anchor', desc: 'Shields the box, first to every second ball' },
  { name: 'Overlapping Full-back', desc: 'Bombs forward, crosses low and hard' },
  { name: 'Sweeper Keeper', desc: 'Reads the shot, parries OUT for a corner — never back in' },
];

// 3 formations that change the shape visibly (outfield offsets, attack +x).
export const FORMATIONS = [
  { id: 'balanced', name: '2-2 BALANCED', desc: 'Two up, two back — the honest shape' },
  { id: 'thunder', name: '1-3 THUNDER ATTACK', desc: 'Three forwards — bank it early, bank it big' },
  { id: 'wall', name: '3-1 HERON WALL', desc: 'Three back — soak it up, counter on the break' },
];

// 5 named set-piece routines.
export const SET_PIECES = [
  { name: 'Thunder Free Kick', desc: 'Draw the curve round the wall — straight into the wall fails' },
  { name: 'Heron Corner', desc: 'Near-post flick, far-post thunder' },
  { name: 'Wasp Counter', desc: 'Win it, two passes, shoot before they set' },
  { name: 'Silk Through Ball', desc: 'Thread the needle between the centre-backs' },
  { name: 'Last-Gasp Lob', desc: 'Keeper up for the corner — lob the empty net' },
];

// 12 named upgrades between tournament rounds.
export const UPGRADES = [
  'Thunder Boots', 'Silk Gloves', 'Stamina Engine', 'Crowd Roar',
  'Aftertouch Fins', 'Wall Boots', 'Keeper Reflex', 'Long-Shot Scope',
  'Press Battery', 'Banana Curve', 'Golden Studs', 'Floodlight Focus',
];

export const DIFFICULTIES = [
  { id: 'street', name: 'STREET', desc: 'Relaxed keeper, slow press' },
  { id: 'league', name: 'LEAGUE', desc: 'Honest football — the real test' },
  { id: 'thunder', name: 'THUNDER', desc: 'Keeper reads everything — specials only' },
];

export const SQUADS = {
  wasps: [
    { num: 1, name: "Slamet 'Gloves'", role: 'Sweeper Keeper', keeper: true },
    { num: 4, name: "Joko 'Wall'", role: 'Anchor', keeper: false },
    { num: 7, name: "Budi 'Sting'", role: 'Pressing Mid', keeper: false },
    { num: 9, name: "Agus 'Wings'", role: 'Wasp Winger', keeper: false },
    { num: 10, name: "Raka 'Thunderboot'", role: 'Thunder Striker', keeper: false, captain: true },
  ],
  herons: [
    { num: 1, name: "Maya 'Heron'", role: 'Sweeper Keeper', keeper: true },
    { num: 3, name: "Dewi 'Tide'", role: 'Anchor', keeper: false },
    { num: 8, name: "Putri 'Needle'", role: 'Silk Playmaker', keeper: false },
    { num: 9, name: "Rina 'Flash'", role: 'Wasp Winger', keeper: false },
    { num: 10, name: "Sinta 'Silk'", role: 'Thunder Striker', keeper: false, captain: true },
  ],
};

export const AD_BOARDS = [
  'THUNDERSTRIKE COLA — TASTE THE LIGHTNING',
  'WASP WINGS AIRLINES — FLY AMBER',
  'HERON SILK — SMOOTH AS A THROUGH BALL',
  'STADION KILAT — WHERE THUNDER LIVES',
  'BANK THE THUNDER — SHOOT FROM DISTANCE',
  'MAKE.FUN — AGENTS PLAY FOR CASH',
];
