// THUNDERSTRIKE CUP — render.js
// The draw: fixed-timestep state + render interpolation lerp(prev, cur,
// alpha), camera punch-in on thunder goals, shake, hit-stop flash, ball
// trail + shadow + height, GOAL graphic + replay strip, crowd + confetti.
import { GAUGE, PITCH, TEAMS } from './config.js';
import { drawPitch } from './pitch.js';
import { drawCrowd, drawParticles } from './crowd.js';
import { drawTicker } from './commentary.js';
import {
  bankMultFor, drawBolt, drawEffectBall, drawShooterAura, drawSpecialCard,
  drawThunderTrail, specialOf, thunderGoal, thunderInFlight,
} from './showcase.js';
import {
  drawBanner, drawFullTime, drawGauge, drawPaused, drawPenaltyHud,
  drawScoreboard, drawSetPieceHud, drawStaminaBar, drawTeamSheet, drawTitle,
} from './hud.js';
import { carrierOf } from './players.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_OVER = 'fulltime';

function lerp(a, b, t) { return a + (b - a) * t; }
function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

function drawPlayer(ctx, p, ix, iy, m, ui) {
  const team = TEAMS[p.team];
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.30)';
  ctx.beginPath(); ctx.ellipse(ix, iy + 10, 13, 5, 0, 0, Math.PI * 2); ctx.fill();
  // Keeper dive pose (V2 showcase): body stretched along the dive with
  // motion streaks behind it, so the dive reads instead of a static dot.
  if (p.keeper && p.diving) {
    const dir = Math.sign(p.diveTargetY - iy) || 1;
    ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 3;
    for (let k = 1; k <= 3; k += 1) {
      const yy = iy - dir * (14 + k * 11);
      ctx.beginPath(); ctx.moveTo(ix - 13, yy); ctx.lineTo(ix + 13, yy); ctx.stroke();
    }
    ctx.fillStyle = team.kit;
    ctx.beginPath(); ctx.ellipse(ix, iy, 12, 20, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = team.trim; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.ellipse(ix, iy, 12, 20, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = team.trim === '#ffffff' ? '#0b3d91' : '#ffffff';
    ctx.font = 'bold 12px Arial, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(String(p.num), ix, iy + 0.5);
    drawStaminaBar(ctx, { x: ix, y: iy + 8, stamina: p.stamina });
    return;
  }
  // Kit: circle + trim ring + number. Captain wears the "S" marker.
  ctx.fillStyle = team.kit;
  ctx.beginPath(); ctx.arc(ix, iy, 13, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = team.trim; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(ix, iy, 13, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = team.trim === '#ffffff' ? '#0b3d91' : '#ffffff';
  ctx.font = 'bold 12px Arial, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(String(p.num), ix, iy + 0.5);
  if (p.captain) {
    ctx.fillStyle = '#ffd34d';
    ctx.font = 'bold 11px Arial, sans-serif';
    ctx.fillText('★ S', ix, iy - 22);
  }
  // Facing tick.
  ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(ix, iy); ctx.lineTo(ix + p.faceX * 17, iy + p.faceY * 17); ctx.stroke();
  // Controlled player: white ring + arrow.
  if (p.id === m.activeId && m.screen === 'play') {
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(ix, iy, 18, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.moveTo(ix, iy - 26); ctx.lineTo(ix - 6, iy - 34); ctx.lineTo(ix + 6, iy - 34); ctx.closePath(); ctx.fill();
  }
  // Knocked down: grey ring.
  if (m.time < p.downUntil) {
    ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(ix, iy, 20, 0, Math.PI * 2); ctx.stroke();
  }
  // Stamina bar.
  drawStaminaBar(ctx, { x: ix, y: iy, stamina: p.stamina });
  // Special-ready aura (V2 showcase): the ball carrier — or the
  // controlled player — shows a pulsing ring + tag while their team's
  // gauge can pay for a special. Not while a thunder ball is flying:
  // then the shooter gets the aura in drawGame instead, one aura a frame.
  if (m.screen === 'play' && !thunderInFlight(m)) {
    const isCarrier = m.ball.owner === p.id;
    const isActive = p.id === m.activeId;
    if ((isCarrier || isActive) && m.gauge[p.team] >= GAUGE.specialCost) {
      const cap = p.captain && m.gauge[p.team] >= GAUGE.captainCost;
      drawShooterAura(ctx, ix, iy, m.time, cap ? '⚡ CAPTAIN READY' : '⚡ SPECIAL READY');
    }
  }
}

function drawBall(ctx, m, alpha, time) {
  const b = m.ball;
  const ix = lerp(b.px, b.x, alpha);
  const iy = lerp(b.py, b.y, alpha);
  // Thunder in flight (V2 showcase): a thick coloured trail + a big
  // glowing effect ball instead of the small white dot.
  const sp = specialOf(m);
  if (sp && b.owner === null && m.screen === 'play') {
    drawThunderTrail(ctx, m, sp);
    drawEffectBall(ctx, ix, iy, b, sp, time);
    return;
  }
  // Trail: the ball reads at speed. Only points the ball actually moved
  // through (a dribbled ball stacks identical points — those are dropped),
  // so a pass in flight leaves a visible arc, not a single dot.
  const moved = [];
  for (const t of m.replayTrail.slice(-40)) {
    const last = moved[moved.length - 1];
    if (!last || Math.hypot(t.x - last.x, t.y - last.y) > 4) moved.push(t);
  }
  const trail = moved.slice(-14);
  trail.forEach((t, i) => {
    ctx.globalAlpha = 0.12 + (i / trail.length) * 0.45;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(t.x, t.y, 3 + i * 0.25, 0, Math.PI * 2); ctx.fill();
  });
  ctx.globalAlpha = 1;
  // Shadow shrinks as the ball rises (z) — big and dark so it reads.
  const shadowScale = 1 - Math.min(0.55, (b.z / 120) * 0.55);
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.beginPath(); ctx.ellipse(ix, iy + 7, 12 * shadowScale, 5 * shadowScale, 0, 0, Math.PI * 2); ctx.fill();
  // Ball: drawn 1.6x its physics radius with a hard dark outline, so it
  // reads at contact-sheet size. Physics still uses BALL.radius (7 px).
  const R = 11;
  const by = iy - b.z;
  const glow = b.lastShot && b.lastShot.thunder && b.owner === null;
  if (glow) {
    ctx.fillStyle = 'rgba(255,180,40,0.55)';
    ctx.beginPath(); ctx.arc(ix, by, 19, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(ix, by, R, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#1a1a1a'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(ix, by, R, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#1a1a1a';
  ctx.beginPath(); ctx.arc(ix - 3, by - 2, 3, 0, Math.PI * 2); ctx.fill();
}

function drawAim(ctx, m, ui) {
  if (m.screen !== 'play' || !ui) return;
  const carrier = carrierOf(m.players, m.ball);
  if (!carrier || carrier.team !== 'wasps' || carrier.id !== m.activeId) return;
  const fx = carrier.x; const fy = carrier.y;
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.setLineDash([6, 6]); ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(fx, fy); ctx.lineTo(ui.mouseX, ui.mouseY); ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = '#ffd34d';
  ctx.beginPath(); ctx.arc(ui.mouseX, ui.mouseY, 5, 0, Math.PI * 2); ctx.fill();
  if (ui.shootHeld) {
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(fx - 30, fy - 34, 60, 8);
    ctx.fillStyle = ui.shootPower > 0.75 ? '#ff3860' : '#ffc233';
    ctx.fillRect(fx - 29, fy - 33, 58 * ui.shootPower, 6);
  }
}

export function drawGame(ctx, m, alpha, time, parts, ui) {
  ctx.save();
  // Camera (V2 showcase): a thunder ball in flight zooms 1.22x toward
  // the ball — centre clamped so the view never leaves the painted
  // stadium; a thunder goal punches in 1.10x on the goal mouth; other
  // thunder goals keep the old 1.06x. Plus shake 0.1-0.3 s.
  let scale = 1; let cx = 640; let cy = 360;
  if (thunderInFlight(m)) {
    scale = 1.22;
    cx = clamp(lerp(m.ball.px, m.ball.x, alpha), 525, 755);
    cy = clamp(lerp(m.ball.py, m.ball.y, alpha), 295, 425);
  } else if (thunderGoal(m)) {
    scale = 1.10; cx = 665; cy = 360;
  } else if (m.banner && m.banner.kind === 'goal' && m.banner.sub.includes('THUNDER')) {
    scale = 1.06;
  }
  let tx = 640 - cx * scale; let ty = 360 - cy * scale;
  if (time < m.shakeUntil) {
    tx += (Math.random() - 0.5) * 10; ty += (Math.random() - 0.5) * 10;
  }
  ctx.translate(tx, ty);
  ctx.scale(scale, scale);

  drawPitch(ctx, time);
  drawCrowd(ctx, time, m.crowd, m.screen === 'goal');

  if (m.screen === 'title') { ctx.restore(); drawTitle(ctx, m); return; }
  if (m.screen === 'teamsheet') { ctx.restore(); drawTeamSheet(ctx, m); return; }

  // Set-piece wall.
  if (m.screen === 'setpiece') {
    for (const w of m.setPieceWall) {
      ctx.fillStyle = TEAMS.herons.kit;
      ctx.beginPath(); ctx.arc(w.x, w.y, 13, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(w.x, w.y, 13, 0, Math.PI * 2); ctx.stroke();
    }
  }

  // Players (interpolated) + ball.
  for (const p of m.players) {
    drawPlayer(ctx, p, lerp(p.px, p.x, alpha), lerp(p.py, p.y, alpha), m, ui);
  }
  drawBall(ctx, m, alpha, time);
  // Thunder shooter aura (V2 showcase): while the special flies, the
  // shooter — nearest player to the shot's origin — wears the ring +
  // the jurus name, so the frame ties shooter, ball and card together.
  if (thunderInFlight(m)) {
    const sp2 = specialOf(m);
    const ls = m.ball.lastShot;
    let shooter = null; let best = 60;
    for (const p of m.players) {
      const d = Math.hypot(p.x - ls.x, p.y - ls.y);
      if (d < best) { best = d; shooter = p; }
    }
    if (shooter) {
      drawShooterAura(ctx, lerp(shooter.px, shooter.x, alpha), lerp(shooter.py, shooter.y, alpha), time, `⚡ ${sp2.name}`);
    }
  }
  // Lightning strikes at the goal mouth the thunder ball is heading for
  // (V3 polish): fixed positions, pure drawing — the frame's electricity
  // reads even at contact-sheet size.
  if (thunderInFlight(m)) {
    drawBolt(ctx, PITCH.x1 - 26, PITCH.cy - PITCH.goalHalf - 52, 44, '#fff7cc');
    drawBolt(ctx, PITCH.x1 - 26, PITCH.cy + PITCH.goalHalf + 8, 44, '#ffd34d');
  }
  drawParticles(ctx, parts);
  drawAim(ctx, m, ui);
  ctx.restore();

  // Cinematic vignette (V3 polish): depth on play frames — screen space,
  // deterministic, HUD stays bright because it is drawn after this.
  if (m.screen === 'play') {
    const vg = ctx.createRadialGradient(640, 360, 260, 640, 360, 780);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,0.20)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, 1280, 720);
  }

  // HUD + screens — screen space, never zoomed or shaken. The full-time
  // screen carries its own score, so the scoreboard + gauges stay off it
  // (they used to show through the overlay as "00:00 · HALF 1/2").
  if (m.screen !== 'fulltime') {
    drawScoreboard(ctx, m);
    drawGauge(ctx, m);
  }
  // Jurus name card (V2 showcase): during the flight and on the goal
  // screen, the special's name is huge under the scoreboard — below the
  // surge pill when one is live, so they never overlap.
  const spCard = specialOf(m);
  if (spCard && (thunderInFlight(m) || thunderGoal(m))) {
    const sub = thunderInFlight(m)
      ? `${spCard.style.tag} · ${spCard.distM.toFixed(0)} METRES OUT · THE KEEPER CANNOT CATCH THIS`
      : `${spCard.style.tag} · FROM ${spCard.distM.toFixed(0)} METRES · +×${bankMultFor(spCard.distM)} BANKED`;
    drawSpecialCard(ctx, spCard, (m.surge && m.time < m.surge.until) ? 152 : 100, sub);
  }
  if (m.screen === 'goal' || (m.banner && m.time < m.banner.until)) drawBanner(ctx, m);
  if (m.screen === 'fulltime') drawFullTime(ctx, m);
  if (m.screen === 'paused') drawPaused(ctx);
  if (m.screen === 'penalties') drawPenaltyHud(ctx, m);
  if (m.screen === 'setpiece') drawSetPieceHud(ctx, m);
  if (m.time < m.commentaryUntil && m.commentary) drawTicker(ctx, m.commentary, time);
  // Help line during play.
  if (m.screen === 'play') {
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = '13px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Click/Space pass · J shoot (hold = power) · L+shoot SPECIAL · K tackle · P pause · R restart', 640, 712);
  }
}
