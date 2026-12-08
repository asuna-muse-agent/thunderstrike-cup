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
 * thunder: a 36 m THUNDERBOLT frozen MID-FLIGHT (cover).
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
    // V2 showcase: freeze the frame MID-FLIGHT — a real 36 m THUNDERBOLT
    // from the captain, ball ~2/3 to the goal, keeper beaten and diving.
    // The name card + effect ball + zoom carry the frame; the old staging
    // only showed GOAL! text after the ball was already in the net.
    // Fall back to a hand-built mid-flight frame if no seed freezes.
    for (let s = 0; s < 6; s += 1) {
      const m = createMatch((seed || 7) + s * 13, { mode: 'quick' });
      m.screen = 'play';
      forceThunderGoalSetup(m);
      const input = demoInput();
      let frozen = false;
      for (let i = 0; i < 120; i += 1) {
        stepMatch(m, input, STEP);
        if (m.screen === 'goal') break; // scored already — too late
        if (m.ball.x >= PITCH.x1 - 150) { frozen = true; break; }
      }
      if (!frozen) continue;
      // V4: the frozen frame is the FLIGHT beat of the cinematic special —
      // letterbox + special card + ball zoom, keeper diving in slow motion.
      if (m.cinematic) m.cinematic.phase = 'flight';
      m.score = { wasps: 2, herons: 1 };
      m.bank = { wasps: 4, herons: 2 };
      m.clock = 96; m.half = 2;
      m.crowd = 1;
      m.commentary = 'THUNDERBOLT! RAKA BENDS IT FROM 36 METRES — THE KEEPER IS BEATEN FOR PACE!';
      m.commentaryUntil = m.time + 3;
      // The keeper is beaten: show the dive, off the ball's line.
      const keeper = m.players.find((p) => p.team === 'herons' && p.keeper);
      if (keeper) {
        keeper.diving = true;
        keeper.diveTargetY = m.ball.y + (m.ball.y < PITCH.cy ? -70 : 70);
        keeper.y = PITCH.cy + (keeper.diveTargetY - PITCH.cy) * 0.55;
        keeper.py = keeper.y;
      }
      return { match: m, screen: 'play' };
    }
    const m = createMatch(seed || 7, { mode: 'quick' });
    m.screen = 'play';
    forceThunderGoalSetup(m);
    // V4: the hand-built fallback is the same cinematic flight beat.
    m.cinematic = { phase: 'flight', shooterId: 'wasps-10', special: 'THUNDERBOLT', until: m.time + 1.2 };
    m.slowMoUntil = m.time + 1.2;
    m.ball.x = PITCH.x1 - 150; m.ball.y = PITCH.cy - 24;
    m.ball.px = m.ball.x - 60; m.ball.py = m.ball.y + 8;
    m.ball.vx = 1400; m.ball.vy = -40; m.ball.z = 0;
    m.replayTrail = passTrail(PITCH.x1 - 385 + 16, PITCH.cy - 30, m.ball.x, m.ball.y, 14);
    m.score = { wasps: 2, herons: 1 }; m.bank = { wasps: 4, herons: 2 };
    m.clock = 96; m.half = 2; m.crowd = 1;
    m.commentary = 'THUNDERBOLT! RAKA BENDS IT FROM 36 METRES — THE KEEPER IS BEATEN FOR PACE!';
    m.commentaryUntil = m.time + 3;
    const keeper = m.players.find((p) => p.team === 'herons' && p.keeper);
    if (keeper) {
      keeper.diving = true;
      keeper.diveTargetY = m.ball.y - 70;
      keeper.y = PITCH.cy - 38; keeper.py = keeper.y;
    }
    return { match: m, screen: 'play' };
  }
  // play (default): a staged PARRY-REBOUND moment — the Herons keeper
  // has just parried a THUNDERSTRIKE and the ball spills into play for a
  // second-ball chase, Surge live. (V4: keeper parries now spill rebounds
  // into play instead of always going for a corner.)
  const m = createMatch(seed || 7, { mode: 'quick' });
  m.screen = 'play';
  m.score = { wasps: 1, herons: 1 };
  m.bank = { wasps: 2, herons: 2 };
  m.clock = 96; m.half = 2;
  m.gauge = { wasps: 62, herons: 48 };
  m.surge = { team: 'wasps', until: m.time + 8 };
  m.crowd = 0.8;
  m.commentary = 'PARRIED OUT — SECOND BALL! AGUS IS FIRST TO IT — SURGE IS LIVE, NEXT GOAL PAYS DOUBLE!';
  m.commentaryUntil = 3;
  // Wasps, shaped to attack right: keeper, anchor, pressing mid, winger
  // chasing the second ball, captain trailing the play.
  placePlayer(m, 'wasps', 1, 110, 360, 1, 0, 100);
  placePlayer(m, 'wasps', 4, 940, 480, 0.9, -0.4, 90);
  placePlayer(m, 'wasps', 7, 700, 290, 0.9, 0.3, 60);
  placePlayer(m, 'wasps', 9, 1010, 470, -0.84, -0.54, 80);
  placePlayer(m, 'wasps', 10, 830, 250, 0.87, 0.49, 45);
  // Herons, spread — nobody within 80 px of anyone else except the two
  // converging on the second ball. The keeper is down after the parry.
  placePlayer(m, 'herons', 1, 1180, 420, -1, -0.2, 100);
  placePlayer(m, 'herons', 3, 1120, 560, -0.7, -0.7, 75);
  placePlayer(m, 'herons', 8, 890, 440, -0.06, -1, 55);
  placePlayer(m, 'herons', 9, 620, 200, 0.96, 0.29, 85);
  placePlayer(m, 'herons', 10, 500, 480, 0.88, -0.46, 70);
  // The ball: a wing spill off the keeper's glove — loose at the edge of
  // the box (outside the six-yard box), rolling into play for the
  // second-ball chase. The parry trail runs from the goal mouth to it.
  m.ball.owner = null;
  m.ball.x = 1060; m.ball.y = 480; m.ball.px = 1090; m.ball.py = 460;
  m.ball.vx = -180; m.ball.vy = 120; m.ball.z = 0; m.ball.curve = 0;
  m.ball.lastTouch = 'herons'; m.ball.lastShot = null;
  m.replayTrail = passTrail(1180, 380, 1060, 480, 12);
  m.activeId = 'wasps-9';
  // The keeper is down after the parry — diving pose, off his line.
  const keeper = m.players.find((p) => p.team === 'herons' && p.keeper);
  if (keeper) { keeper.diving = true; keeper.diveTargetY = 420; keeper.y = 420; keeper.py = 420; }
  return { match: m, screen: 'play' };
}
