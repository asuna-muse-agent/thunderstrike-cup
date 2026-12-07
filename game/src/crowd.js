// THUNDERSTRIKE CUP — crowd.js
// The crowd: stands on all four sides, pre-rendered strips, a wave that
// travels round the ground on goals, confetti on thunder goals. The crowd
// reacts to EVENTS (goal / miss / post), not just to goals.
import { makeRng } from './random.js';

const SHIRT_COLORS = ['#f5a623', '#0e9594', '#ffffff', '#e2583e', '#7b5cff', '#ffd34d', '#ff6b6b', '#4ecdc4'];

let strips = null;

function buildStrips() {
  const rng = makeRng(20261207);
  const mk = (w, h) => {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d');
    g.fillStyle = '#173a6b'; g.fillRect(0, 0, w, h);
    for (let y = 6; y < h - 4; y += 9) {
      for (let x = 4; x < w - 4; x += 8) {
        g.fillStyle = SHIRT_COLORS[Math.floor(rng() * SHIRT_COLORS.length)];
        g.beginPath(); g.arc(x + rng() * 4, y + rng() * 3, 2.6, 0, Math.PI * 2); g.fill();
      }
    }
    return c;
  };
  strips = {
    top: mk(1280, 62), bottom: mk(1280, 62),
    left: mk(62, 470), right: mk(62, 470),
  };
}

export function drawCrowd(ctx, time, excitement, wave) {
  if (!strips) buildStrips();
  // Wave: a bright band travelling along each stand when excitement is high.
  const waveX = wave ? ((time * 260) % 1400) - 60 : -9999;
  const waveY = wave ? 125 + ((time * 260) % 470) : -9999;
  ctx.drawImage(strips.top, 0, 18);
  ctx.drawImage(strips.bottom, 0, 640);
  ctx.drawImage(strips.left, 10, 125);
  ctx.drawImage(strips.right, 1208, 125);
  if (wave) {
    // Goal wave: a bright band sweeping the stands, strong enough to read
    // at contact-sheet size — the crowd must visibly react to a goal.
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.fillRect(waveX, 18, 120, 62);
    ctx.fillRect(waveX, 640, 120, 62);
    ctx.fillRect(10, waveY - 60, 62, 120);
    ctx.fillRect(1208, waveY - 60, 62, 120);
  }
  // Excitement: the stands bounce — draw a second strip offset by a few px.
  if (excitement > 0.6) {
    const b = Math.sin(time * 18) * 4 * excitement;
    ctx.globalAlpha = 0.5;
    ctx.drawImage(strips.top, 0, 18 + b);
    ctx.drawImage(strips.bottom, 0, 640 - b);
    ctx.globalAlpha = 1;
  }
}

// Confetti particles, spawned by the renderer on goals.
export function makeConfetti(x, y, rng, n = 90) {
  const parts = [];
  const colors = ['#f5a623', '#0e9594', '#ffffff', '#ffd34d', '#ff6b6b'];
  for (let i = 0; i < n; i += 1) {
    const a = rng() * Math.PI * 2; const sp = 60 + rng() * 220;
    parts.push({
      x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 80,
      life: 1.2 + rng() * 0.8, t: 0, color: colors[i % colors.length], size: 3 + rng() * 4,
    });
  }
  return parts;
}

export function stepParticles(parts, dt) {
  for (const p of parts) {
    p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 260 * dt;
  }
  return parts.filter((p) => p.t < p.life);
}

export function drawParticles(ctx, parts) {
  for (const p of parts) {
    ctx.globalAlpha = Math.max(0, 1 - p.t / p.life);
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x, p.y, p.size, p.size * 0.6);
  }
  ctx.globalAlpha = 1;
}
