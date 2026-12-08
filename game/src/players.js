// THUNDERSTRIKE CUP — players.js
// Players: movement with momentum turning, stamina, tackling, passing,
// shooting and the thunder specials. Pure module — no DOM — Node-testable.
import { BALL, FORMATIONS, PITCH, PLAYER, SQUADS, TEAMS } from './config.js';
import { kickBall } from './ball.js';

export function makeSquads(formationId) {
  const formation = FORMATIONS.find((f) => f.id === formationId) || FORMATIONS[0];
  const players = [];
  for (const teamId of ['wasps', 'herons']) {
    const attackRight = teamId === 'wasps'; // Wasps attack the right goal in half 1
    SQUADS[teamId].forEach((s, i) => {
      const home = homePosition(teamId, i, formation.id, attackRight);
      players.push({
        id: `${teamId}-${s.num}`, team: teamId, num: s.num, name: s.name,
        role: s.role, keeper: s.keeper, captain: !!s.captain,
        x: home.x, y: home.y, px: home.x, py: home.y, vx: 0, vy: 0,
        faceX: attackRight ? 1 : -1, faceY: 0,
        stamina: 100, downUntil: 0, dashUntil: 0, dashX: 0, dashY: 0,
        controlled: false, speedBoostUntil: 0,
      });
    });
  }
  return players;
}

// Formation anchors: outfield slots shift with the formation id.
function homePosition(teamId, index, formationId, attackRight) {
  const dir = attackRight ? 1 : -1;
  const cx = PITCH.cx; const cy = PITCH.cy;
  const gx = attackRight ? PITCH.x0 : PITCH.x1; // own goal
  const mx = (v) => attackRight ? cx + v : cx - v;
  if (index === 0) return { x: gx + dir * 16, y: cy }; // keeper
  const shapes = {
    balanced: [{ x: mx(-260), y: cy - 110 }, { x: mx(-260), y: cy + 110 }, { x: mx(40), y: cy - 90 }, { x: mx(40), y: cy + 90 }],
    thunder: [{ x: mx(-300), y: cy }, { x: mx(-40), y: cy - 140 }, { x: mx(60), y: cy }, { x: mx(-40), y: cy + 140 }],
    wall: [{ x: mx(-320), y: cy - 130 }, { x: mx(-320), y: cy + 130 }, { x: mx(-180), y: cy }, { x: mx(120), y: cy }],
  };
  return shapes[formationId][index - 1];
}

export function playerById(players, id) { return players.find((p) => p.id === id); }
export function teamPlayers(players, team) { return players.filter((p) => p.team === team); }
export function carrierOf(players, ball) {
  return ball.owner && !String(ball.owner).startsWith('keeper:') ? playerById(players, ball.owner) : null;
}

// Move one player toward a desired direction vector (already normalised).
// Momentum: velocity lerps toward the target at PLAYER.accel — at sprint a
// 180 deg turn takes >=0.45 s and travels >=60 px (eFootball rule).
export function stepPlayer(p, mx, my, dt, time, sprinting) {
  p.px = p.x; p.py = p.y;
  if (time < p.downUntil) { p.vx *= 0.9; p.vy *= 0.9; p.x += p.vx * dt; p.y += p.vy * dt; return; }
  let max = PLAYER.maxSpeed;
  if (time < p.speedBoostUntil) max = 300;
  if (sprinting && p.stamina > 5) { max = PLAYER.sprintSpeed; p.stamina = Math.max(0, p.stamina - PLAYER.sprintDrain * dt); }
  else p.stamina = Math.min(100, p.stamina + PLAYER.recover * dt);
  if (time < p.dashUntil) { max = PLAYER.dashSpeed; mx = p.dashX; my = p.dashY; }
  const wantX = mx * max; const wantY = my * max;
  const dvx = wantX - p.vx; const dvy = wantY - p.vy;
  const dv = Math.hypot(dvx, dvy);
  const step = PLAYER.accel * dt;
  if (dv > 0.01) {
    const s = Math.min(1, step / dv);
    p.vx += dvx * s; p.vy += dvy * s;
  }
  if (mx === 0 && my === 0) {
    // Friction when no input.
    const sp = Math.hypot(p.vx, p.vy);
    const f = Math.max(0, sp - PLAYER.friction * dt);
    if (sp > 0) { p.vx = (p.vx / sp) * f; p.vy = (p.vy / sp) * f; }
  }
  p.x += p.vx * dt; p.y += p.vy * dt;
  p.x = Math.max(PITCH.x0 + 10, Math.min(PITCH.x1 - 10, p.x));
  p.y = Math.max(PITCH.y0 + 10, Math.min(PITCH.y1 - 10, p.y));
  const sp = Math.hypot(p.vx, p.vy);
  if (sp > 20) { p.faceX = p.vx / sp; p.faceY = p.vy / sp; }
}

export function startDash(p, mx, my, time) {
  if (p.stamina < 15) return;
  p.stamina -= 12;
  p.dashUntil = time + PLAYER.dashTime;
  const d = Math.hypot(mx, my) || 1;
  p.dashX = mx / d; p.dashY = my / d;
}

// --- Actions (called by the match when a player has the ball) ---

export function doPass(ball, from, players, kind, rng) {
  const mates = teamPlayers(players, from.team).filter((p) => p.id !== from.id && !p.keeper);
  if (!mates.length) return false;
  // Best mate: most forward, most open. "Pass into space, not at feet."
  const dir = from.team === 'wasps' ? 1 : -1;
  let best = null; let bestScore = -1e9;
  for (const m of mates) {
    const forward = (m.x - from.x) * dir;
    let open = 1e9;
    for (const o of teamPlayers(players, from.team === 'wasps' ? 'herons' : 'wasps')) {
      open = Math.min(open, Math.hypot(m.x - o.x, m.y - o.y));
    }
    const score = forward * 1.2 + open * 0.8 + rng() * 40;
    if (score > bestScore) { bestScore = score; best = m; }
  }
  const speed = kind === 'through' ? BALL.throughSpeed : BALL.passSpeed;
  // Lead the receiver: aim where he will be, not where he is.
  const tx = best.x + best.vx * 0.35; const ty = best.y + best.vy * 0.35;
  kickBall(ball, tx, ty, speed, { height: kind === 'through' ? 26 : 0 });
  ball.owner = null; ball.lastTouch = from.team;
  // A pass is not a shot: clear the last-shot flag, or a parried thunder
  // ball would keep rendering (and being read) as a thunder ball in flight,
  // and the sweeper-keeper could never tell a through ball from a shot.
  ball.lastShot = null;
  return true;
}

export function doShoot(ball, from, tx, ty, power, thunder, rng) {
  const speed = thunder ? BALL.thunderSpeed : BALL.shotMin + (BALL.shotMax - BALL.shotMin) * power;
  const curve = thunder ? (rng() - 0.5) * 40 + BALL.magnusAccel : 0;
  kickBall(ball, tx, ty, speed, { height: thunder ? 60 : 26 + power * 40, curve, spin: thunder ? 1 : 0 });
  ball.owner = null; ball.lastTouch = from.team;
  ball.lastShot = {
    team: from.team, x: from.x, y: from.y, thunder,
    distM: Math.hypot(tx - from.x, ty - from.y) / 10.7, time: 0,
  };
  return speed;
}

// THUNDERSTRIKE / THUNDERBOLT: blazing long shot, keeper knocked back.
export function doThunderShot(ball, from, tx, ty, rng, captain) {
  const speed = doShoot(ball, from, tx, ty, 1, true, rng);
  ball.lastShot.captain = captain;
  return speed;
}

// Tackle / slide: charge to steal. Success wins the ball + gauge; a whiff
// leaves the tackler on the turf (and STING TACKLE knocks the carrier down).
export function attemptTackle(tackler, carrier, ball, rng, sting) {
  const d = Math.hypot(tackler.x - carrier.x, tackler.y - carrier.y);
  if (d > 34) return 'miss';
  const chance = sting ? 0.8 : 0.5 + (tackler.stamina - carrier.stamina) / 400;
  if (rng() < chance) {
    ball.owner = null; ball.lastTouch = tackler.team;
    const dx = carrier.x - tackler.x; const dy = carrier.y - tackler.y;
    const dd = Math.hypot(dx, dy) || 1;
    kickBall(ball, carrier.x + (dx / dd) * 40, carrier.y + (dy / dd) * 40, 180);
    ball.lastShot = null; // a loose ball after a tackle is not a shot
    carrier.downUntil = (carrier.downUntil || 0) + (sting ? 1.2 : 0.4);
    tackler.stamina = Math.max(0, tackler.stamina - PLAYER.tackleDrain);
    return 'won';
  }
  tackler.downUntil = (tackler.downUntil || 0) + 0.5;
  return 'whiff';
}

// --- AI: one desired move vector per player, plus actions for the carrier ---
export function aiMoves(players, ball, match, rng) {
  const moves = {};
  const carrier = carrierOf(players, ball);
  for (const p of players) {
    if (p.keeper || p.controlled) continue;
    moves[p.id] = aiMoveFor(p, players, ball, carrier, match, rng);
  }
  return moves;
}

function aiMoveFor(p, players, ball, carrier, match, rng) {
  const goalX = p.team === 'wasps' ? PITCH.x1 : PITCH.x0;
  const ownGoalX = p.team === 'wasps' ? PITCH.x0 : PITCH.x1;
  const toGoal = norm(goalX - p.x, PITCH.cy - p.y);
  if (carrier && carrier.id === p.id) {
    // Carrier: dribble at goal, veer off the nearest defender.
    let dx = toGoal.x; let dy = toGoal.y;
    const foe = nearestFoe(p, players);
    if (foe && Math.hypot(foe.x - p.x, foe.y - p.y) < 70) {
      const away = norm(p.x - foe.x, p.y - foe.y);
      dx += away.x * 0.9; dy += away.y * 0.9;
    }
    return norm(dx, dy);
  }
  if (carrier && carrier.team === p.team) {
    // Support: hold a lane ahead of the carrier, spaced from mates.
    const anchor = supportAnchor(p, carrier, match);
    return toward(p, anchor.x, anchor.y, 26);
  }
  if (carrier) {
    // Defending: nearest two press, the rest hold the shape.
    const mates = teamPlayers(players, p.team).filter((q) => !q.keeper && !q.controlled);
    const sorted = [...mates].sort((a, b) => dist(a, carrier) - dist(b, carrier));
    const rank = sorted.indexOf(p);
    if (rank === 0) return toward(p, carrier.x, carrier.y, 8);
    if (rank === 1) {
      // Cut the passing lane between carrier and his best mate.
      const mate = bestMate(carrier, players);
      const lx = (carrier.x + mate.x) / 2; const ly = (carrier.y + mate.y) / 2;
      return toward(p, lx, ly, 20);
    }
    return toward(p, p.x + (ownGoalX - p.x) * 0.05, PITCH.cy + (p.y - PITCH.cy) * 0.8, 30);
  }
  // Loose ball: nearest chases, others shape up.
  const mates = teamPlayers(players, p.team).filter((q) => !q.keeper && !q.controlled);
  const sorted = [...mates].sort((a, b) => dist(a, ball) - dist(b, ball));
  if (sorted[0] === p) return toward(p, ball.x, ball.y, 6);
  return toward(p, p.x, PITCH.cy + (p.y - PITCH.cy) * 0.7, 30);
}

function supportAnchor(p, carrier, match) {
  const dir = p.team === 'wasps' ? 1 : -1;
  const idx = teamPlayers(match.players, p.team).filter((q) => !q.keeper).indexOf(p);
  const lanes = [-120, -40, 40, 120];
  return { x: carrier.x + dir * 130, y: PITCH.cy + lanes[idx % 4] * 0.7 };
}
function bestMate(carrier, players) {
  const mates = teamPlayers(players, carrier.team).filter((q) => q.id !== carrier.id && !q.keeper);
  return mates.sort((a, b) => (b.x - carrier.x) * (carrier.team === 'wasps' ? 1 : -1) - (a.x - carrier.x) * (carrier.team === 'wasps' ? 1 : -1))[0] || mates[0];
}
function nearestFoe(p, players) {
  const foes = players.filter((q) => q.team !== p.team && !q.keeper);
  return foes.sort((a, b) => dist(a, p) - dist(b, p))[0];
}
function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }
function norm(x, y) { const d = Math.hypot(x, y) || 1; return { x: x / d, y: y / d }; }
function toward(p, x, y, dead) {
  const dx = x - p.x; const dy = y - p.y;
  if (Math.hypot(dx, dy) < dead) return { x: 0, y: 0 };
  return norm(dx, dy);
}

export { TEAMS };
