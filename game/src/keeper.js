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
    // V4 anticipation: the side the keeper commits to on a long shot
    // (-1 up / +1 down / 0 central), locked at detection — aftertouch
    // bending the ball the other way wrong-foots him.
    commitSide: 0, commitPredY: PITCH.cy, committedAt: 0,
    rushing: false, // V4 sweeper-keeper: off his line for a through ball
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

export function stepKeeper(k, b, dt, time, rng, screened, timeScale = 1, mates = null) {
  k.px = k.x; k.py = k.y;
  const toward = attackSign(k) * b.vx > 0;
  const speed = Math.hypot(b.vx, b.vy);
  const isShot = toward && speed > 500 && b.owner === null;
  const distToGoal = Math.abs(goalX(k) - b.x);

  // V4 SWEEPER-KEEPER: a loose through ball into the box (not a shot —
  // no lastShot) pulls the keeper off his line to smother it. This takes
  // precedence over the shot reaction: he comes out instead of waiting
  // on his line. A through ball IS fast (>500), so speed alone cannot
  // tell it from a shot — the missing lastShot is the tell.
  const isThrough = b.owner === null && !b.lastShot && speed >= 200 && speed <= 600
    && toward && distToGoal < KEEPER.rushTriggerDist
    && Math.abs(predictCrossY(k, b) - PITCH.cy) < PITCH.boxHalf + 20;
  if (isThrough) {
    k.rushing = true; k.reactUntil = 0; k.diving = false; k.commitSide = 0;
    const dx = b.x - k.x; const dy = b.y - k.y;
    const d = Math.hypot(dx, dy) || 1;
    const step = KEEPER.rushSpeed * dt;
    k.x += (dx / d) * Math.min(step, d);
    k.y += (dy / d) * Math.min(step, d);
    // Smother it: close enough to a loose ball at rush speed and the
    // keeper claims it instead of letting it run through to a striker.
    if (d < KEEPER.rushClaimRadius) {
      b.vx = 0; b.vy = 0; b.vz = 0; b.z = 0; b.curve = 0;
      b.owner = 'keeper:' + k.team;
      k.saves += 1; k.rushing = false;
      return 'catch';
    }
    return null;
  }
  k.rushing = false;

  if (isShot && k.reactUntil === 0) {
    // Reaction: 120 ms, +80 ms when screened, +160 ms vs a blazing thunder
    // shot (unreadable until late — the ball is past him before he moves).
    // A blazing ball is also misread: the dive line is off by a wide margin.
    // V4: a CHARGED shot telegraphs itself — the keeper sets himself as
    // the shooter holds it, so he reacts faster and reads the line better
    // (lastShot.telegraph = seconds held, 0 when the shot was instant).
    // V4: reaction delays are sim-time, so under cinematic slow-mo they
    // are stretched back into wall-time (divide by timeScale).
    const thunder = !!(b.lastShot && b.lastShot.thunder);
    const tele = (b.lastShot && b.lastShot.telegraph) || 0;
    const reactCut = Math.min(50, tele * 60);
    const errScale = 1 - Math.min(0.5, tele * 0.6);
    const base = Math.max(40, KEEPER.reactionMs - reactCut);
    k.reactUntil = time + (base + (screened ? KEEPER.screenLagMs : 0) + (thunder ? 160 : 0)) / 1000 / timeScale;
    k.diving = false;
    // Keeper adapts: after 3 long shots he reads them better (smaller error).
    const adapt = Math.min(0.5, k.longShotsFaced * 0.12);
    const errSigma = (16 * (1 - adapt) + (thunder ? 45 : 0)) * errScale;
    // V4 ANTICIPATION: the keeper COMMITS at detection to the side of the
    // ball's pre-bend line, and the dive target locks there. Aftertouch
    // applied after the commit bends the ball away from his read — bend it
    // the other way and he is beaten. (No lean, no shade: moving him
    // toward the line during the reaction window extended his central
    // coverage and broke the SSS balance — thunder fell to 48%. The
    // commit lives in the locked dive target, which the dive shows.)
    const pred = predictCrossY(k, b);
    k.commitPredY = pred;
    k.commitSide = pred > PITCH.cy + 12 ? 1 : pred < PITCH.cy - 12 ? -1 : 0;
    k.committedAt = time;
    k.diveTargetY = pred + normal01(rng) * errSigma;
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
    // Drift back to the line (never snap) after a rush or a dive.
    k.reactUntil = 0; k.diving = false; k.commitSide = 0;
    const lineX = goalX(k) + (k.side === 'left' ? 16 : -16);
    const wantY = PITCH.cy + (b.y - PITCH.cy) * 0.35;
    const dy = wantY - k.y;
    k.y += Math.max(-160 * dt, Math.min(160 * dt, dy));
    const dx = lineX - k.x;
    k.x += Math.max(-260 * dt, Math.min(260 * dt, dx));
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
      if (thunder || fast) return parryOut(k, b, rng, mates);
      // Normal shot caught — the SSS rule.
      b.vx = 0; b.vy = 0; b.vz = 0; b.z = 0; b.curve = 0;
      b.owner = 'keeper:' + k.team;
      k.saves += 1;
      return 'catch';
    }
  }
  return null;
}

// Parry OUT: the rebound spills where a second ball can be won — never a
// free tap-in inside the six-yard box. Three outcomes, all legal:
//   - to a defending teammate close by (he collects it — keeper distribution);
//   - a wing spill into play, outside the six-yard box (second-ball chance);
//   - the old corner spill (behind the goal line = corner).
// Returns 'parry'.
export function parryOut(k, b, rng, mates = null) {
  const inSix = (x, y) => x > PITCH.x1 - PITCH.sixDepth && Math.abs(y - PITCH.cy) < PITCH.sixHalf
    || x < PITCH.x0 + PITCH.sixDepth && Math.abs(y - PITCH.cy) < PITCH.sixHalf;
  let tx; let ty;
  // A teammate close to the keeper, NOT inside the six-yard box, takes it.
  const mate = mates ? mates.filter((p) => !p.keeper
    && Math.hypot(p.x - k.x, p.y - k.y) < 280 && !inSix(p.x, p.y))
    .sort((a, c) => Math.hypot(a.x - k.x, a.y - k.y) - Math.hypot(c.x - k.x, c.y - k.y))[0] : null;
  const roll = rng();
  if (mate && roll < 0.35) {
    tx = mate.x; ty = mate.y;
  } else if (roll < 0.7) {
    // Wing spill into play: well outside the six-yard box, on the flank,
    // slow enough that either team can chase the second ball.
    const up = rng() < 0.5;
    tx = k.side === 'left' ? PITCH.x0 + 130 + rng() * 60 : PITCH.x1 - 130 - rng() * 60;
    ty = PITCH.cy + (up ? -1 : 1) * (140 + rng() * 60);
  } else {
    // Corner spill (the old FC 26 rule).
    const up = b.y < PITCH.cy;
    tx = k.side === 'left' ? PITCH.x0 + 90 : PITCH.x1 - 90;
    ty = up ? PITCH.y0 + 30 : PITCH.y1 - 30;
  }
  const dx = tx - b.x; const dy = ty - b.y;
  const d = Math.hypot(dx, dy) || 1;
  const sp = 320 + rng() * 80;
  b.vx = (dx / d) * sp; b.vy = (dy / d) * sp;
  b.vz = 120; b.curve = 0; b.owner = null;
  b.lastTouch = k.team;
  k.saves += 1;
  return 'parry';
}

export { STEP, BALL };
