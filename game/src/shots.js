// THUNDERSTRIKE CUP — shots.js
// The screenshot scenes behind ?shot=thunder|start|play|end. The thunder
// shot plays the real rules forward until a real thunder goal lands; the
// play shot stages one attacking shape (a through ball in flight) from a
// fresh world; start/end stage the real screens. Same seed always gives
// the same frame. (Pattern: the starter's shots.js.)
import { PITCH, STEP } from './config.js';
import { createMatch, forceThunderGoalSetup, stepMatch } from './match.js';

// A scripted driver with the same shape the match consumes.
function demoInput() {
  const input = {
    moveX: 0, moveY: 0, sprint: false, specialHeld: false,
    mouseX: 1200, mouseY: 360, mouseDown: false,
    lastKey: '', anyPressed: false,
    _edges: { pass: false, shoot: false, shootPower: 0, tackle: false, dash: false, pause: false, mute: false, restart: false },
    poll() {},
    consumeEdges() {
      const e = { ...this._edges };
      this._edges = { pass: false, shoot: false, shootPower: 0, tackle: false, dash: false, pause: false, mute: false, restart: false };
      return e;
    },
  };
  return input;
}

/**
 * Set the match to the named scene and return the screen to draw.
 * thunder: the GOAL frame of a 32 m THUNDERBOLT (cover).
 * start: title + team sheet + WIN/LOSE + formations.
 * play: mid-match, full HUD, Surge active.
 * end: full-time with final score + restart.
 *
 * All four shots stage the SAME fixture — Quick Match, Amber Wasps vs Teal
 * Herons — so the screenshots never contradict each other about the
 * opponent (red-team attack 1: the old staging ran the tournament QF vs
 * Ember Foxes while the team sheet and the Thunder Bank said Herons).
 */
function placePlayer(m, team, num, x, y, faceX, faceY, stamina) {
  const p = m.players.find((q) => q.team === team && q.num === num);
  if (!p) return;
  p.x = x; p.y = y; p.px = x; p.py = y; p.vx = 0; p.vy = 0;
  p.faceX = faceX; p.faceY = faceY;
  if (stamina !== undefined) p.stamina = stamina;
}

// A visible pass arc: trail points from (x0,y0) to (x1,y1) with a bow.
function passTrail(x0, y0, x1, y1, n) {
  const pts = [];
  for (let i = 0; i < n; i += 1) {
    const t = i / (n - 1);
    pts.push({
      x: x0 + (x1 - x0) * t,
      y: y0 + (y1 - y0) * t - Math.sin(t * Math.PI) * 24,
      z: 0,
    });
  }
  return pts;
}

export function stageShot(name, seed) {
  if (name === 'start') {
    const m = createMatch(seed || 7, { mode: 'quick' });
    m.screen = 'teamsheet';
    return { match: m, screen: 'teamsheet' };
  }
  if (name === 'end') {
    const m = createMatch(seed || 7, { mode: 'quick' });
    m.screen = 'fulltime';
    m.score = { wasps: 3, herons: 2 };
    m.bank = { wasps: 9, herons: 4 };
    m.stats = { wasps: { shots: 14, passes: 38, tackles: 9 }, herons: { shots: 11, passes: 33, tackles: 7 } };
    m.result = { winner: 'wasps', scoreW: 3, scoreH: 2, reason: 'FULL TIME — AMBER WASPS WIN AT STADION KILAT' };
    m.clock = 0;
    return { match: m, screen: 'fulltime' };
  }
  if (name === 'thunder') {
    // Try a few seeds until a real thunder goal lands; fall back to the
    // staged GOAL frame (same banner, ball in the net) if none does.
    for (let s = 0; s < 6; s += 1) {
      const m = createMatch((seed || 7) + s * 13, { mode: 'quick' });
      m.screen = 'play';
      forceThunderGoalSetup(m);
      const input = demoInput();
      let scored = false;
      for (let i = 0; i < 120; i += 1) {
        stepMatch(m, input, STEP);
        if (m.screen === 'goal') { scored = true; break; }
      }
      if (scored) {
        // Let the banner fully rise, then park the ball visibly INSIDE the
        // net with the shot's trail arcing into it (red-team attack 2: the
        // ball used to settle as a 4 px speck short of the line).
        for (let i = 0; i < 12; i += 1) stepMatch(m, input, STEP);
        m.ball.x = PITCH.x1 + 14; m.ball.y = PITCH.cy - 12;
        m.ball.px = m.ball.x; m.ball.py = m.ball.y;
        m.ball.vx = 0; m.ball.vy = 0; m.ball.z = 0; m.ball.curve = 0;
        m.replayTrail = passTrail(PITCH.x1 - 385 + 16, PITCH.cy - 30, PITCH.x1 + 14, PITCH.cy - 12, 14);
        return { match: m, screen: 'goal' };
      }
    }
    const m = createMatch(seed || 7, { mode: 'quick' });
    m.screen = 'goal';
    forceThunderGoalSetup(m);
    m.ball.x = PITCH.x1 + 14; m.ball.y = PITCH.cy - 12; m.ball.vx = 0; m.ball.vy = 0;
    m.ball.px = m.ball.x; m.ball.py = m.ball.y;
    m.replayTrail = passTrail(PITCH.x1 - 385 + 16, PITCH.cy - 30, PITCH.x1 + 14, PITCH.cy - 12, 14);
    m.score = { wasps: 3, herons: 1 }; m.bank = { wasps: 7, herons: 2 };
    m.banner = { kind: 'goal', text: 'GOAL!', sub: 'THUNDERBOLT — AMBER WASPS 3–1 TEAL HERONS  +×3 BANKED', until: m.time + 2.6, fromM: '36' };
    m.crowd = 1; m.goalTimer = 2.2;
    return { match: m, screen: 'goal' };
  }
  // play (default): a staged attacking shape, Surge live — a through ball
  // in flight to the winger, not 10 s of autopilot (the old autopilot
  // piled 4 players on one pixel in the goalmouth and conceded a goal,
  // changing the staged 1–1 to 1–2; red-team attacks 1 + 3).
  const m = createMatch(seed || 7, { mode: 'quick' });
  m.screen = 'play';
  m.score = { wasps: 1, herons: 1 };
  m.bank = { wasps: 2, herons: 2 };
  m.clock = 96; m.half = 2;
  m.gauge = { wasps: 62, herons: 48 };
  m.surge = { team: 'wasps', until: m.time + 8 };
  m.crowd = 0.8;
  m.commentary = 'THROUGH BALL! RAKA THREADS IT TO AGUS ON THE WING — SURGE IS LIVE, NEXT GOAL PAYS DOUBLE!';
  m.commentaryUntil = 3;
  // Wasps, shaped to attack right: keeper, anchor, pressing mid, winger
  // ahead as the receiver, captain as the passer.
  placePlayer(m, 'wasps', 1, 110, 360, 1, 0, 100);
  placePlayer(m, 'wasps', 4, 520, 440, 1, -0.2, 90);
  placePlayer(m, 'wasps', 7, 700, 290, 0.9, 0.3, 60);
  placePlayer(m, 'wasps', 9, 980, 215, -0.84, 0.54, 80);
  placePlayer(m, 'wasps', 10, 760, 340, 0.87, -0.49, 45);
  // Herons, spread — nobody within 80 px of anyone else.
  placePlayer(m, 'herons', 1, 1180, 360, -1, 0, 100);
  placePlayer(m, 'herons', 3, 1010, 310, -1, 0.2, 75);
  placePlayer(m, 'herons', 8, 890, 440, -0.06, -1, 55);
  placePlayer(m, 'herons', 9, 620, 200, 0.96, 0.29, 85);
  placePlayer(m, 'herons', 10, 500, 480, 0.88, -0.46, 70);
  // The ball: a through ball in flight from Raka to Agus, trail behind it.
  m.ball.owner = null;
  m.ball.x = 880; m.ball.y = 280; m.ball.px = 852; m.ball.py = 296;
  m.ball.vx = 435; m.ball.vy = -282; m.ball.z = 0; m.ball.curve = 0;
  m.ball.lastTouch = 'wasps'; m.ball.lastShot = null;
  m.replayTrail = passTrail(776, 335, 880, 280, 12);
  m.activeId = 'wasps-10';
  return { match: m, screen: 'play' };
}
