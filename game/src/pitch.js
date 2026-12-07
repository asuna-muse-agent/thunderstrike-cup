// THUNDERSTRIKE CUP — pitch.js
// The stadium: BRIGHT floodlit green pitch with mowing stripes, white
// marked areas, goals with nets, crowd stands on all four sides, ad boards
// with original slogans. Never dark/sparse — that is the losing look.
import { AD_BOARDS, PITCH } from './config.js';

const STRIPES = ['#3da33d', '#359636'];

export function drawPitch(ctx, time) {
  const { x0, y0, x1, y1, cx, cy } = PITCH;
  // Surround: dark green apron + stands frame.
  ctx.fillStyle = '#1d5c1d';
  ctx.fillRect(0, 0, 1280, 720);
  // Mowing stripes.
  const stripeW = (x1 - x0) / 14;
  for (let i = 0; i < 14; i += 1) {
    ctx.fillStyle = STRIPES[i % 2];
    ctx.fillRect(x0 + i * stripeW, y0, stripeW + 1, y1 - y0);
  }
  // Floodlight glow: brighter centre, soft vignette.
  const glow = ctx.createRadialGradient(cx, cy, 120, cx, cy, 620);
  glow.addColorStop(0, 'rgba(255,255,220,0.10)');
  glow.addColorStop(1, 'rgba(0,0,0,0.10)');
  ctx.fillStyle = glow;
  ctx.fillRect(x0, y0, x1 - x0, y1 - y0);

  // White markings.
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 3;
  ctx.strokeRect(x0, y0, x1 - x0, y1 - y0);
  ctx.beginPath(); ctx.moveTo(cx, y0); ctx.lineTo(cx, y1); ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, PITCH.centreR, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, 5, 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.fill();
  // Boxes, six-yard boxes, penalty spots, corner arcs — both ends.
  for (const side of [0, 1]) {
    const gx = side === 0 ? x0 : x1;
    const dir = side === 0 ? 1 : -1;
    ctx.strokeRect(Math.min(gx, gx + dir * PITCH.boxDepth), cy - PITCH.boxHalf, PITCH.boxDepth, PITCH.boxHalf * 2);
    ctx.strokeRect(Math.min(gx, gx + dir * PITCH.sixDepth), cy - PITCH.sixHalf, PITCH.sixDepth, PITCH.sixHalf * 2);
    ctx.beginPath(); ctx.arc(gx + dir * PITCH.spotDist, cy, 4, 0, Math.PI * 2); ctx.fill();
    for (const cySign of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(side === 0 ? x0 : x1, cySign < 0 ? y0 : y1, 18, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  // Goals: white posts + net mesh, both ends.
  for (const side of [0, 1]) {
    const gx = side === 0 ? x0 : x1;
    const dir = side === 0 ? -1 : 1;
    const gxOuter = gx + dir * PITCH.goalDepth;
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(Math.min(gx, gxOuter), cy - PITCH.goalHalf, PITCH.goalDepth, PITCH.goalHalf * 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 6; i += 1) {
      const yy = cy - PITCH.goalHalf + (i * PITCH.goalHalf * 2) / 6;
      ctx.beginPath(); ctx.moveTo(gx, yy); ctx.lineTo(gxOuter, yy); ctx.stroke();
    }
    for (let i = 1; i < 3; i += 1) {
      const xx = gx + dir * (i * PITCH.goalDepth) / 3;
      ctx.beginPath(); ctx.moveTo(xx, cy - PITCH.goalHalf); ctx.lineTo(xx, cy + PITCH.goalHalf); ctx.stroke();
    }
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(gx, cy - PITCH.goalHalf); ctx.lineTo(gx, cy + PITCH.goalHalf); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(gx, cy - PITCH.goalHalf); ctx.lineTo(gxOuter, cy - PITCH.goalHalf); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(gx, cy + PITCH.goalHalf); ctx.lineTo(gxOuter, cy + PITCH.goalHalf); ctx.stroke();
  }

  // Ad boards with original slogans, top + bottom.
  ctx.font = 'bold 15px Arial, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  AD_BOARDS.forEach((slogan, i) => {
    const bx = 100 + i * 180;
    const by = i % 2 === 0 ? 88 : 632;
    ctx.fillStyle = i % 2 === 0 ? '#0b3d91' : '#8a6d00';
    ctx.fillRect(bx, by - 11, 170, 22);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 10px Arial, sans-serif';
    ctx.fillText(slogan, bx + 85, by + 1, 168);
  });
}
