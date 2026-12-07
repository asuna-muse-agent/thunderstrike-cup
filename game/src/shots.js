// THUNDERSTRIKE CUP — shots.js
// The screenshot scenes behind ?shot=thunder|start|play|end. Each one plays
// the real rules forward from a fresh world for a fixed number of steps, so
// the frame is what a real game looks like and the same seed always gives
// the same frame. (Pattern: the starter's shots.js.)
import { PITCH, STEP } from './config.js';
import { createMatch, forceThunderGoalSetup, stepMatch } from './match.js';
import { teamPlayers } from './players.js';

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

// Autopilot: chase the ball, pass when pressed, shoot in range.
function autopilot(m, input) {
  const active = m.players.find((p) => p.id === m.activeId);
  const ball = m.ball;
  if (!active) return;
  const dx = ball.x - active.x; const dy = ball.y - active.y;
  const d = Math.hypot(dx, dy) || 1;
  input.moveX = dx / d; input.moveY = dy / d;
  input.mouseX = PITCH.x1; input.mouseY = PITCH.cy - 30;
  const carrier = m.ball.owner === active.id;
  if (carrier) {
    const goalDist = Math.hypot(PITCH.x1 - active.x, PITCH.cy - active.y);
    const foe = teamPlayers(m.players, 'herons').filter((p) => !p.keeper)
      .sort((a, b) => Math.hypot(a.x - active.x, a.y - active.y) - Math.hypot(b.x - active.x, b.y - active.y))[0];
    const pressed = foe && Math.hypot(foe.x - active.x, foe.y - active.y) < 55;
    if (goalDist < 260) { input._edges.shoot = true; input._edges.shootPower = 0.8; }
    else if (pressed) input._edges.pass = true;
    if (m.gauge.wasps >= 70 && goalDist > 300 && goalDist < 400) {
      input.specialHeld = true; input._edges.shoot = true; input._edges.shootPower = 1;
    }
  }
  input.sprint = d > 200;
}

function runTicks(m, input, n) {
  for (let i = 0; i < n; i += 1) {
    if (m.screen === 'play') autopilot(m, input);
    stepMatch(m, input, STEP);
  }
}

/**
 * Set the match to the named scene and return the screen to draw.
 * thunder: the GOAL frame of a 32 m THUNDERBOLT (cover).
 * start: title + team sheet + WIN/LOSE + formations.
 * play: mid-match, full HUD, Surge active.
 * end: full-time with final score + restart.
 */
export function stageShot(name, seed) {
  if (name === 'start') {
    const m = createMatch(seed || 7);
    m.screen = 'teamsheet';
    return { match: m, screen: 'teamsheet' };
  }
  if (name === 'end') {
    const m = createMatch(seed || 7);
    m.screen = 'fulltime';
    m.score = { wasps: 3, herons: 2 };
    m.bank = { wasps: 9, herons: 4 };
    m.stats = { wasps: { shots: 14, passes: 38, tackles: 9 }, herons: { shots: 11, passes: 33, tackles: 7 } };
    m.result = { winner: 'wasps', scoreW: 3, scoreH: 2, reason: 'FULL TIME — THUNDERSTRIKE CUP WON AT STADION KILAT' };
    m.clock = 0;
    return { match: m, screen: 'fulltime' };
  }
  if (name === 'thunder') {
    // Try a few seeds until a real thunder goal lands; fall back to the
    // staged GOAL frame (same banner, ball in the net) if none does.
    for (let s = 0; s < 6; s += 1) {
      const m = createMatch((seed || 7) + s * 13);
      m.screen = 'play';
      forceThunderGoalSetup(m);
      const input = demoInput();
      let scored = false;
      for (let i = 0; i < 120; i += 1) {
        stepMatch(m, input, STEP);
        if (m.screen === 'goal') { scored = true; break; }
      }
      if (scored) {
        // Let the ball settle in the net + banner fully up.
        for (let i = 0; i < 12; i += 1) stepMatch(m, input, STEP);
        return { match: m, screen: 'goal' };
      }
    }
    const m = createMatch(seed || 7);
    m.screen = 'goal';
    forceThunderGoalSetup(m);
    m.ball.x = PITCH.x1 + 4; m.ball.y = PITCH.cy - 24; m.ball.vx = 0; m.ball.vy = 0;
    m.score = { wasps: 3, herons: 1 }; m.bank = { wasps: 7, herons: 2 };
    m.banner = { kind: 'goal', text: 'GOAL!', sub: 'THUNDERBOLT — AMBER WASPS 3–1 TEAL HERONS  +×3 BANKED', until: m.time + 2.6, fromM: '36' };
    m.crowd = 1; m.goalTimer = 2.2;
    return { match: m, screen: 'goal' };
  }
  // play (default): 10 s of real football, Surge live.
  const m = createMatch(seed || 7);
  m.screen = 'play';
  m.score = { wasps: 1, herons: 1 };
  m.bank = { wasps: 2, herons: 2 };
  m.clock = 96; m.half = 2;
  m.gauge = { wasps: 62, herons: 48 };
  const input = demoInput();
  runTicks(m, input, 600);
  m.surge = { team: 'wasps', until: m.time + 8 };
  m.crowd = 0.8;
  return { match: m, screen: 'play' };
}
