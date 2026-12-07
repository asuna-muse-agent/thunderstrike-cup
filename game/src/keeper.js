// THUNDERSTRIKE CUP — keeper.js
// Keeper AI. SSS rule: keepers are incredibly good at catching NORMAL shots,
// so specials are the way to score. Parries go OUT (corner / touchline),
// never back into the six-yard box (FC 26 rule). Keeper screened by a crowd
// of players = +80 ms reaction lag (AGT rule). Pure module — Node-testable.
import { BALL, KEEPER, PITCH, STEP } from './config.js';
import { normal01 } from './random.js';

export function makeKeeper(team, side) {
  return {
    team, side, // 'left' defends x0, 'right' defends x1
    x: side === 'left' ? PITCH.x0 + 16 : PITCH.x1 - 16,
    y: PITCH.cy, px: PITCH.cy, py: PITCH.cy,
    vx: 0, vy: 0,
    diving: false, diveTargetY: PITCH.cy, reactUntil: 0,
    longShotsFaced: 0, // keeper adapts to repeated long shots
    saves: 0, goalsConceded: 0,
  };
}

function goalX(k) { return k.side === 'left' ? PITCH.x0 : PITCH.x1; }
function attackSign(k) { return k.side === 'left' ? -1 : 1; } // ball vx sign toward this goal

// Predict where the ball crosses the keeper's goal line (ignoring curve).
function predictCrossY(k, b) {
  const gx = goalX(k);
  if (Math.abs(b.vx) < 1) return b.y;
  const t = (gx - b.x) / b.vx;
  if (t < 0) return b.y;
  return b.y + b.vy * t;
}

export function stepKeeper(k, b, dt, time, rng, screened) {
  k.px = k.x; k.py = k.y;
  const toward = attackSign(k) * b.vx > 0;
  const isShot = toward && Math.hypot(b.vx, b.vy) > 500 && b.owner === null;
  const distToGoal = Math.abs(goalX(k) - b.x);

  if (isShot && k.reactUntil === 0) {
    // Reaction: 120 ms, +80 ms when screened, +160 ms vs a blazing thunder
    // shot (unreadable until late — the ball is past him before he moves).
    // A blazing ball is also misread: the dive line is off by a wide margin.
    const thunder = !!(b.lastShot && b.lastShot.thunder);
    const base = KEEPER.reactionMs;
    k.reactUntil = time + (base + (screened ? KEEPER.screenLagMs : 0) + (thunder ? 160 : 0)) / 1000;
    k.diving = false;
    // Keeper adapts: after 3 long shots he reads them better (smaller error).
    const adapt = Math.min(0.5, k.longShotsFaced * 0.12);
    const errSigma = 16 * (1 - adapt) + (thunder ? 45 : 0);
    k.diveTargetY = predictCrossY(k, b) + normal01(rng) * errSigma;
    if (b.lastShot && distToGoal > 25 * 10.7) k.longShotsFaced += 1;
  }

  if (isShot && time >= k.reactUntil && k.reactUntil !== 0) {
    k.diving = true;
    const dy = k.diveTargetY - k.y;
    const step = KEEPER.diveSpeed * dt;
    k.vy = Math.abs(dy) > 1 ? Math.sign(dy) * KEEPER.diveSpeed : 0;
    k.y += Math.max(-step, Math.min(step, dy));
    k.y = Math.max(PITCH.cy - PITCH.goalHalf - 30, Math.min(PITCH.cy + PITCH.goalHalf + 30, k.y));
  } else if (!isShot) {
    // No shot: hold the line, tracking the ball a third of the way.
    k.reactUntil = 0; k.diving = false;
    const wantY = PITCH.cy + (b.y - PITCH.cy) * 0.35;
    const dy = wantY - k.y;
    k.y += Math.max(-160 * dt, Math.min(160 * dt, dy));
    k.x = goalX(k) + (k.side === 'left' ? 16 : -16);
  }

  // Save check: keeper body meets the ball before the line. A blazing
  // thunder shot can only be touched with a fingertip (14 px) — and a
  // fingertip only parries it, never catches it.
  if (isShot && b.z < 34) {
    const d = Math.hypot(b.x - k.x, b.y - k.y);
    const thunder = !!(b.lastShot && b.lastShot.thunder);
    const radius = thunder ? 10 : KEEPER.catchRadius;
    if (d < radius) {
      const thunder = b.lastShot && b.lastShot.thunder;
      const fast = Math.hypot(b.vx, b.vy) > 950;
      if (thunder || fast) return parryOut(k, b, rng);
      // Normal shot caught — the SSS rule.
      b.vx = 0; b.vy = 0; b.vz = 0; b.z = 0; b.curve = 0;
      b.owner = 'keeper:' + k.team;
      k.saves += 1;
      return 'catch';
    }
  }
  return null;
}

// Parry OUT: deflect toward the nearest touchline / corner, never back
// into the six-yard box. Returns 'parry'.
export function parryOut(k, b, rng) {
  const up = b.y < PITCH.cy;
  const outY = up ? PITCH.y0 + 30 : PITCH.y1 - 30;
  const outX = k.side === 'left' ? PITCH.x0 + 90 : PITCH.x1 - 90;
  const dx = outX - b.x; const dy = outY - b.y;
  const d = Math.hypot(dx, dy) || 1;
  const sp = 320 + rng() * 80;
  b.vx = (dx / d) * sp; b.vy = (dy / d) * sp;
  b.vz = 120; b.curve = 0; b.owner = null;
  b.lastTouch = k.team;
  k.saves += 1;
  return 'parry';
}

export { STEP, BALL };
