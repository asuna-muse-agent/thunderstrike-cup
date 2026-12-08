// THUNDERSTRIKE CUP — main.js
// Boot + the fixed-timestep loop: physics at exactly 60 ticks/s via an
// accumulator, render on requestAnimationFrame at any refresh, positions
// interpolated lerp(prev, cur, alpha). Clamp added time <=0.25 s, cap
// sub-steps at 5 (no spiral of death). Deterministic: same seed + same
// inputs = same match on every machine.
import { STEP, VIEW_H, VIEW_W } from './config.js';
import { hashSeed } from './random.js';
import { createAudio } from './audio.js';
import { createInput } from './input.js';
import { createMatch, stepMatch } from './match.js';
import { drawGame } from './render.js';
import { stageShot } from './shots.js';
import { makeConfetti, stepParticles } from './crowd.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW_W; canvas.height = VIEW_H;

// Letterbox to the window at 16:9 — the game never stretches, in a real
// desktop Chrome or in a headless screenshot viewport.
function fitCanvas() {
  const scale = Math.min(window.innerWidth / VIEW_W, window.innerHeight / VIEW_H);
  canvas.style.width = Math.floor(VIEW_W * scale) + 'px';
  canvas.style.height = Math.floor(VIEW_H * scale) + 'px';
  canvas.style.left = Math.floor((window.innerWidth - VIEW_W * scale) / 2) + 'px';
  canvas.style.top = Math.floor((window.innerHeight - VIEW_H * scale) / 2) + 'px';
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

const params = new URLSearchParams(location.search);
const seed = hashSeed(params.get('seed') || 'thunderstrike-cup');
const shotName = params.get('shot');
const audio = createAudio();
const input = createInput(canvas);

let match;
let parts = [];
let ui = { mouseX: 640, mouseY: 360, shootHeld: false, shootPower: 0 };

function drainEvents(m) {
  for (const e of m.events) {
    if (e.type === 'goal') {
      audio.goalStinger(); audio.roar();
      parts = parts.concat(makeConfetti(640, 300, m.rng, 110));
    } else if (e.type === 'roar') audio.roar();
    else if (e.type === 'thunder') audio.thunder();
    else if (e.type === 'shot' || e.type === 'pass') audio.kick(e.type === 'shot' ? 0.8 : 0.3);
    else if (e.type === 'tackle') audio.tackle();
    else if (e.type === 'save') audio.groan();
    else if (e.type === 'parry') audio.ooh();
    else if (e.type === 'post') audio.post();
    else if (e.type === 'whistle') audio.whistle(e.times || 1);
    else if (e.type === 'win') audio.winStinger();
    else if (e.type === 'lose') audio.loseStinger();
    else if (e.type === 'surge') audio.roar();
  }
  m.events.length = 0;
}

if (shotName) {
  // Screenshot mode: stage the scene, draw one frame, stop. Deterministic.
  const staged = stageShot(shotName, seed);
  match = staged.match;
  drawGame(ctx, match, 1, match.time, parts, ui);
  document.title = 'ready';
} else {
  match = createMatch(seed, { mode: 'tournament', difficulty: 'league', formation: 'balanced' });
  window.addEventListener('keydown', () => audio.unlock(), { once: true });
  canvas.addEventListener('mousedown', () => audio.unlock(), { once: true });

  let last = performance.now();
  let acc = 0;
  let fps = 60; let fpsT = 0; let frames = 0;

  function frame(now) {
    requestAnimationFrame(frame);
    let added = (now - last) / 1000;
    last = now;
    if (added > 0.25) added = 0.25; // clamp added time
    acc += added;
    let steps = 0;
    while (acc >= STEP && steps < 5) { // cap sub-steps at 5
      input.poll();
      ui.mouseX = input.mouseX; ui.mouseY = input.mouseY;
      ui.shootHeld = input.shootHeld; ui.shootPower = input.shootPower;
      stepMatch(match, input, STEP);
      drainEvents(match);
      audio.setCrowd(match.crowd);
      acc -= STEP; steps += 1;
    }
    if (steps === 5) acc = 0;
    const alpha = acc / STEP;
    parts = stepParticles(parts, added);
    drawGame(ctx, match, alpha, match.time, parts, ui);
    // Tiny FPS readout (playtest aid, top-right, out of the scoreboard).
    frames += 1; fpsT += added;
    if (fpsT >= 0.5) { fps = Math.round(frames / fpsT); frames = 0; fpsT = 0; }
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = '12px Arial, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`${fps} FPS`, 1272, 712);
  }
  requestAnimationFrame(frame);
}

// Exposed for the playtest + the ?shot= harness.
window.__match = () => match;
window.__stageShot = stageShot;
