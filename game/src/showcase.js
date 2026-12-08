// THUNDERSTRIKE CUP — showcase.js
// Render-only special-move showcase: the jurus name card, the effect
// ball, the thunder trail, the shooter aura and the keeper dive pose.
// Pure drawing — it reads match state and draws on top; it never touches
// the simulation, so the gates and determinism are unaffected. (V2 visual
// fix: in V1 a THUNDERBOLT showed only as GOAL! text and a dotted trail.)
import { BANK, PITCH } from './config.js';

export const SPECIAL_STYLES = {
  THUNDERBOLT: { main: '#ffd34d', deep: '#ff9d00', glow: '255,211,77', bolt: '#fff7cc', tag: 'CAPTAIN SPECIAL' },
  THUNDERSTRIKE: { main: '#ff8c1a', deep: '#ff3860', glow: '255,140,26', bolt: '#ffe1b3', tag: 'SPECIAL' },
};

// The special behind the ball's last shot, if it was a thunder shot.
export function specialOf(m) {
  const s = m.ball.lastShot;
  if (!s || !s.thunder) return null;
  const name = s.captain ? 'THUNDERBOLT' : 'THUNDERSTRIKE';
  return { name, style: SPECIAL_STYLES[name], distM: s.distM || 0, captain: !!s.captain, team: s.team };
}

// A thunder ball loose in play — the cinematic moment.
export function thunderInFlight(m) {
  return !!(m.ball.lastShot && m.ball.lastShot.thunder && m.ball.owner === null && m.screen === 'play');
}

// A thunder goal on the screen — the banner carries the name.
export function thunderGoal(m) {
  return !!(m.screen === 'goal' && m.banner && m.banner.kind === 'goal'
    && m.banner.sub && m.banner.sub.includes('THUNDER'));
}

// Display-only bank multiplier for the card (same thresholds as the bank).
export function bankMultFor(distM) {
  if (distM > BANK.far) return 3;
  if (distM > BANK.near) return 2;
  return 1;
}

function roundRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// A lightning bolt glyph, s = height in px.
export function drawBolt(ctx, x, y, s, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x + 0.18 * s, y);
  ctx.lineTo(x - 0.28 * s, y + 0.58 * s);
  ctx.lineTo(x - 0.02 * s, y + 0.58 * s);
  ctx.lineTo(x - 0.18 * s, y + s);
  ctx.lineTo(x + 0.32 * s, y + 0.42 * s);
  ctx.lineTo(x + 0.05 * s, y + 0.42 * s);
  ctx.closePath();
  ctx.fill();
}

// The cinematic intro card: the SHOOTER's name, huge, over the special's
// name — the beat that opens a special (letterbox + zoom + slow-mo run
// with it). Screen space, centred at y.
export function drawIntroCard(ctx, shooterName, sp, distM, y) {
  const cx = 640;
  ctx.save();
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = 'bold 30px Arial, sans-serif';
  const shooterW = ctx.measureText(shooterName).width;
  ctx.font = 'italic bold 58px Arial, sans-serif';
  const nameW = ctx.measureText(sp.name + '!').width;
  ctx.font = 'bold 19px Arial, sans-serif';
  const sub = `FROM ${distM.toFixed(0)} METRES · SLOW-MO · THE KEEPER IS BEATEN FOR PACE`;
  const subW = ctx.measureText(sub).width;
  const w = Math.max(620, shooterW + 120, nameW + 150, subW + 80);
  const x0 = cx - w / 2;
  ctx.fillStyle = 'rgba(8,8,4,0.85)';
  roundRectPath(ctx, x0, y, w, 132, 12); ctx.fill();
  ctx.strokeStyle = sp.style.main; ctx.lineWidth = 3;
  roundRectPath(ctx, x0, y, w, 132, 12); ctx.stroke();
  ctx.strokeStyle = `rgba(${sp.style.glow},0.35)`; ctx.lineWidth = 8;
  roundRectPath(ctx, x0, y, w, 132, 12); ctx.stroke();
  // Shooter name, gold.
  ctx.font = 'bold 30px Arial, sans-serif';
  ctx.fillStyle = '#ffd34d';
  ctx.fillText(shooterName, cx + 18, y + 26);
  // Bolt left of the special name.
  drawBolt(ctx, x0 + 26, y + 52, 48, sp.style.bolt);
  // Special name, huge italic.
  ctx.font = 'italic bold 58px Arial, sans-serif';
  ctx.lineWidth = 7; ctx.strokeStyle = 'rgba(0,0,0,0.9)';
  ctx.strokeText(sp.name + '!', cx + 18, y + 76);
  ctx.fillStyle = sp.style.main;
  ctx.fillText(sp.name + '!', cx + 18, y + 76);
  // Subline.
  ctx.font = 'bold 19px Arial, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(sub, cx + 18, y + 112);
  ctx.restore();
}

// The jurus name card: huge italic name + bolt + one-line sub.
// Screen space (after the camera restore), centred at y.
export function drawSpecialCard(ctx, sp, y, sub) {
  const cx = 640;
  ctx.save();
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  // Panel sized to fit BOTH the name and the subline (the subline is the
  // wider of the two — sizing on the name alone let it spill past the
  // panel edges).
  ctx.font = 'italic bold 58px Arial, sans-serif';
  const nameW = ctx.measureText(sp.name + '!').width;
  ctx.font = 'bold 19px Arial, sans-serif';
  const subW = ctx.measureText(sub).width;
  const w = Math.max(560, nameW + 150, subW + 80);
  const x0 = cx - w / 2;
  // Panel: near-black, gold border, glow edge.
  ctx.fillStyle = 'rgba(8,8,4,0.82)';
  roundRectPath(ctx, x0, y, w, 92, 12); ctx.fill();
  ctx.strokeStyle = sp.style.main; ctx.lineWidth = 3;
  roundRectPath(ctx, x0, y, w, 92, 12); ctx.stroke();
  ctx.strokeStyle = `rgba(${sp.style.glow},0.35)`; ctx.lineWidth = 8;
  roundRectPath(ctx, x0, y, w, 92, 12); ctx.stroke();
  // Bolt left of the name.
  drawBolt(ctx, x0 + 26, y + 22, 48, sp.style.bolt);
  // Name: dark outline, then the bright fill.
  ctx.font = 'italic bold 58px Arial, sans-serif';
  ctx.lineWidth = 7; ctx.strokeStyle = 'rgba(0,0,0,0.9)';
  ctx.strokeText(sp.name + '!', cx + 18, y + 36);
  ctx.fillStyle = sp.style.main;
  ctx.fillText(sp.name + '!', cx + 18, y + 36);
  // Subline.
  ctx.font = 'bold 19px Arial, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(sub, cx + 18, y + 72);
  ctx.restore();
}

// The thunder trail: a thick coloured arc with sparks, drawn through the
// ball's moved points (same dedup as the normal trail — a dribbled ball
// stacks identical points, and those are dropped).
export function drawThunderTrail(ctx, m, sp) {
  const moved = [];
  for (const t of m.replayTrail.slice(-40)) {
    const last = moved[moved.length - 1];
    if (!last || Math.hypot(t.x - last.x, t.y - last.y) > 4) moved.push(t);
  }
  const trail = moved.slice(-14);
  if (trail.length < 2) return;
  // Outer glow pass, then the hot core — width tapers toward the ball.
  for (let pass = 0; pass < 2; pass += 1) {
    for (let i = 0; i < trail.length - 1; i += 1) {
      const f = i / (trail.length - 1);
      ctx.strokeStyle = pass === 0
        ? `rgba(${sp.style.glow},${0.10 + f * 0.22})`
        : `rgba(${sp.style.glow},${0.35 + f * 0.6})`;
      ctx.lineWidth = pass === 0 ? 16 - f * 6 : 8 - f * 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(trail[i].x, trail[i].y);
      ctx.lineTo(trail[i + 1].x, trail[i + 1].y);
      ctx.stroke();
    }
  }
  // Sparks: small crosses on every third point (deterministic sizes).
  for (let i = 0; i < trail.length; i += 3) {
    const t = trail[i]; const s = 5 + (i % 2) * 3;
    ctx.strokeStyle = sp.style.bolt; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(t.x - s, t.y); ctx.lineTo(t.x + s, t.y);
    ctx.moveTo(t.x, t.y - s); ctx.lineTo(t.x, t.y + s);
    ctx.stroke();
  }
}

// The effect ball: a big glowing fireball with lightning arcs and speed
// lines — drawn at the interpolated ball position, height-adjusted.
export function drawEffectBall(ctx, ix, iy, b, sp, time) {
  const by = iy - b.z;
  const sp2 = Math.hypot(b.vx, b.vy) || 1;
  const dx = b.vx / sp2; const dy = b.vy / sp2;
  // Speed lines behind the ball.
  ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 4; ctx.lineCap = 'round';
  for (const off of [-16, 0, 16]) {
    const px = -dy * off; const py = dx * off;
    const len = 44 + ((off + 16) % 32);
    ctx.beginPath();
    ctx.moveTo(ix - dx * 26 + px, by - dy * 26 + py);
    ctx.lineTo(ix - dx * (26 + len) + px, by - dy * (26 + len) + py);
    ctx.stroke();
  }
  // Aura: radial glow.
  const aura = ctx.createRadialGradient(ix, by, 4, ix, by, 48);
  aura.addColorStop(0, `rgba(${sp.style.glow},0.85)`);
  aura.addColorStop(0.55, `rgba(${sp.style.glow},0.35)`);
  aura.addColorStop(1, `rgba(${sp.style.glow},0)`);
  ctx.fillStyle = aura;
  ctx.beginPath(); ctx.arc(ix, by, 48, 0, Math.PI * 2); ctx.fill();
  // Lightning arcs: three zigzags radiating out, rotating slowly with
  // match time (deterministic for a staged frame).
  ctx.strokeStyle = sp.style.bolt; ctx.lineWidth = 3.5; ctx.lineJoin = 'round';
  ctx.shadowColor = sp.style.main; ctx.shadowBlur = 10;
  for (let k = 0; k < 3; k += 1) {
    const a = time * 1.8 + k * (Math.PI * 2 / 3);
    const ux = Math.cos(a); const uy = Math.sin(a);
    const vx = -uy; const vy = ux;
    ctx.beginPath();
    ctx.moveTo(ix + ux * 20, by + uy * 20);
    ctx.lineTo(ix + ux * 32 + vx * 8, by + uy * 32 + vy * 8);
    ctx.lineTo(ix + ux * 40 - vx * 8, by + uy * 40 - vy * 8);
    ctx.lineTo(ix + ux * 52, by + uy * 52);
    ctx.stroke();
  }
  ctx.shadowBlur = 0;
  // Flash ring.
  ctx.strokeStyle = `rgba(${sp.style.glow},0.9)`; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(ix, by, 28, 0, Math.PI * 2); ctx.stroke();
  // Core: a big ball, hard dark outline, black spot.
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(ix, by, 18, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#1a1a1a'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(ix, by, 18, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#1a1a1a';
  ctx.beginPath(); ctx.arc(ix - 5, by - 3, 4.5, 0, Math.PI * 2); ctx.fill();
  // Ground shadow (big, so it reads at speed).
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.beginPath(); ctx.ellipse(ix, iy + 7, 16, 6, 0, 0, Math.PI * 2); ctx.fill();
}

// A pulsing aura ring + jurus tag over a player who can unleash a
// special right now (world space).
export function drawShooterAura(ctx, ix, iy, time, label) {
  const pulse = 24 + 2.5 * Math.sin(time * 7);
  ctx.save();
  ctx.strokeStyle = '#ffd34d'; ctx.lineWidth = 3.5;
  ctx.beginPath(); ctx.arc(ix, iy, pulse, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,211,77,0.4)'; ctx.lineWidth = 2;
  ctx.setLineDash([6, 6]);
  ctx.beginPath(); ctx.arc(ix, iy, pulse + 7, 0, Math.PI * 2); ctx.stroke();
  ctx.setLineDash([]);
  drawBolt(ctx, ix - 7, iy - 62, 15, '#fff7cc');
  ctx.font = 'bold 13px Arial, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,0.85)';
  ctx.strokeText(label, ix, iy - 44);
  ctx.fillStyle = '#ffd34d';
  ctx.fillText(label, ix, iy - 44);
  ctx.restore();
}

export { PITCH };
