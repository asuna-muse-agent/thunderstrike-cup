// THUNDERSTRIKE CUP — ball.js
// The ball is a physical entity: weight, Magnus curve, dip, first-touch
// bobble. Pure module — no DOM — so the Node gate tests import it directly.
import { BALL, PITCH, STEP } from './config.js';

export function makeBall() {
  return {
    x: PITCH.cx, y: PITCH.cy, px: PITCH.cx, py: PITCH.cy,
    vx: 0, vy: 0, z: 0, vz: 0,
    curve: 0,            // lateral Magnus accel (px/s^2), set by thunder/aftertouch
    owner: null,         // player id dribbling it, or null when loose
    lastTouch: null,     // team id of last touch (for surge / throw-ins)
    lastShot: null,      // { team, x, y, thunder, time } for the bank + keeper
    spin: 0,
  };
}

export function ballSpeed(b) { return Math.hypot(b.vx, b.vy); }

// A kick: set velocity toward (tx, ty) at `speed`, optional height + curve.
export function kickBall(b, tx, ty, speed, opts = {}) {
  const dx = tx - b.x; const dy = ty - b.y;
  const d = Math.hypot(dx, dy) || 1;
  b.vx = (dx / d) * speed; b.vy = (dy / d) * speed;
  b.vz = opts.height || 0;
  b.curve = opts.curve || 0;
  b.owner = null;
  b.spin = opts.spin || 0;
}

export function stepBall(b, dt) {
  b.px = b.x; b.py = b.y;
  if (b.owner !== null) return null; // dribbled: the carrier moves it
  // Magnus: lateral accel perpendicular to travel, fades as the ball slows.
  const sp = ballSpeed(b);
  if (sp > 1 && b.curve !== 0) {
    const nx = -b.vy / sp; const ny = b.vx / sp;
    b.vx += nx * b.curve * dt; b.vy += ny * b.curve * dt;
    b.curve *= Math.exp(-1.2 * dt);
  }
  b.x += b.vx * dt; b.y += b.vy * dt;
  // Rolling friction; stop below threshold.
  const f = Math.exp(-BALL.rollingFriction * dt);
  b.vx *= f; b.vy *= f;
  if (ballSpeed(b) < BALL.stopSpeed) { b.vx = 0; b.vy = 0; }
  // Height: gravity pulls z back to the turf; bounce loses 30%.
  if (b.z > 0 || b.vz !== 0) {
    b.vz -= BALL.gravityZ * dt; b.z += b.vz * dt;
    if (b.z <= 0) {
      b.z = 0;
      if (Math.abs(b.vz) > 60) b.vz = -b.vz * BALL.groundBounce; else b.vz = 0;
    }
  }
  // Posts + crossbar: the mouth is PITCH.goalHalf wide at each end.
  // V4: returns 'post' when the ball rattles the woodwork, so the match
  // can shake the post, flash CLANG and groan the crowd.
  let hitPost = false;
  const r = BALL.radius;
  for (const gx of [PITCH.x0, PITCH.x1]) {
    const inMouthY = b.y > PITCH.cy - PITCH.goalHalf && b.y < PITCH.cy + PITCH.goalHalf;
    if (!inMouthY) {
      // Post: a point at each mouth corner; bounce off it.
      for (const py of [PITCH.cy - PITCH.goalHalf, PITCH.cy + PITCH.goalHalf]) {
        const dx = b.x - gx; const dy = b.y - py;
        const d = Math.hypot(dx, dy);
        if (d < r + 4 && d > 0.01) {
          const nx = dx / d; const ny = dy / d;
          const dot = b.vx * nx + b.vy * ny;
          if (dot < 0) {
            b.vx -= (1 + BALL.postRestitution) * dot * nx;
            b.vy -= (1 + BALL.postRestitution) * dot * ny;
            hitPost = true;
          }
          b.x = gx + nx * (r + 4); b.y = py + ny * (r + 4);
        }
      }
    }
  }
  // Touchlines + goal lines: keep the ball in play (throw-ins/corners are
  // resolved by the match, which re-spots the ball; here we just clamp).
  if (b.y < PITCH.y0 + r) { b.y = PITCH.y0 + r; b.vy = Math.abs(b.vy) * BALL.postRestitution; }
  if (b.y > PITCH.y1 - r) { b.y = PITCH.y1 - r; b.vy = -Math.abs(b.vy) * BALL.postRestitution; }
  return hitPost ? 'post' : null;
}

// Is the ball fully over a goal line inside the mouth? Returns 'wasps' when
// the Wasps score (ball in the right-hand goal), 'herons' for the left.
export function ballGoal(b) {
  if (b.y > PITCH.cy - PITCH.goalHalf && b.y < PITCH.cy + PITCH.goalHalf) {
    if (b.x > PITCH.x1 + 6) return 'wasps';
    if (b.x < PITCH.x0 - 6) return 'herons';
  }
  return null;
}

// Out of bounds on the sides / behind the goals (match resolves restarts).
export function ballOut(b) {
  if (b.y <= PITCH.y0 + BALL.radius || b.y >= PITCH.y1 - BALL.radius) return 'touch';
  if (b.x <= PITCH.x0 - BALL.radius || b.x >= PITCH.x1 + BALL.radius) return 'goal-line';
  return null;
}

// First-touch bobble on long passes: the receiver's trap deflects the ball.
export function bobbleBall(b, rng, strength) {
  const a = rng() * Math.PI * 2;
  b.vx += Math.cos(a) * strength; b.vy += Math.sin(a) * strength;
}

export { STEP };
