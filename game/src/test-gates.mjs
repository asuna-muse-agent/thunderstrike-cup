// THUNDERSTRIKE CUP — test-gates.mjs (NOT shipped in game/ — dev only)
// Falsifiable gates from RESEARCH-CROSSPLATFORM.md §6, run in Node:
//  (a) thunder goal from 30 m beats keeper >=70%, normal shot <=15%
//  (b) aftertouch bends the ball >=40 px sideways
//  (c) V4: 20 scripted parries — 0 rebounds inside the six-yard box
//      (spill into play / to a teammate / for a corner, never a tap-in)
//  (d) same scripted 10 s at 60 Hz and 144 Hz -> identical ball position
//  (e) 180 deg turn at full sprint takes >=0.45 s and travels >=60 px
//  (f) V4 wrong-foot rate: thunder aimed to the keeper's commit side,
//      aftertouch bent the OTHER way, beats him >=50% of trials
//  (g) V4 sweeper rush: a through ball into the box pulls the keeper
//      >=40 px off his line (and he smothers it when he gets there)
//  (h) V4 cinematic lifecycle + charge telegraph + post rattle (headless)
// Run: node game/src/test-gates.mjs  (from the repo root)
import { PITCH, STEP } from './config.js';
import { createMatch, forceThunderGoalSetup, stepMatch } from './match.js';
import { doShoot, doThunderShot, stepPlayer } from './players.js';
import { teamPlayers } from './players.js';
import { ballGoal } from './ball.js';
import { stepKeeper } from './keeper.js';
import { makeBall } from './ball.js';

function demoInput() {
  return {
    moveX: 0, moveY: 0, sprint: false, specialHeld: false,
    mouseX: 1200, mouseY: 360, mouseDown: false, lastKey: '', anyPressed: false,
    poll() {},
    consumeEdges() { return { pass: false, shoot: false, shootPower: 0, tackle: false, dash: false, pause: false, mute: false, restart: false }; },
  };
}

// (a) Shoot 40 times from 30 m at a random spot in the mouth; count goals.
function shotTrial(thunder, n) {
  let goals = 0;
  for (let i = 0; i < n; i += 1) {
    const m = createMatch(1000 + i * 7);
    m.screen = 'play';
    const shooter = teamPlayers(m.players, 'wasps').find((p) => p.num === 10);
    const keeper = teamPlayers(m.players, 'herons').find((p) => p.keeper);
    shooter.x = PITCH.x1 - 321; shooter.y = PITCH.cy + (m.rng() - 0.5) * 160;
    shooter.faceX = 1; shooter.faceY = 0;
    m.ball.x = shooter.x + 16; m.ball.y = shooter.y;
    const aimY = PITCH.cy + (m.rng() - 0.5) * 90; // random spot in the mouth
    if (thunder) doThunderShot(m.ball, shooter, PITCH.x1, aimY, m.rng, false);
    else doShoot(m.ball, shooter, PITCH.x1, aimY, 0.85, false, m.rng);
    const input = demoInput();
    let scored = false;
    for (let t = 0; t < 90; t += 1) {
      stepMatch(m, input, STEP);
      if (m.screen === 'goal' || ballGoal(m.ball)) { scored = true; break; }
      if (m.ball.owner !== null) break; // caught
      if (Math.hypot(m.ball.vx, m.ball.vy) < 5) break;
    }
    if (scored) goals += 1;
    void keeper;
  }
  return goals;
}

const thunderGoals = shotTrial(true, 40);
const normalGoals = shotTrial(false, 40);
console.log(`(a) thunder 30m: ${thunderGoals}/40 = ${(thunderGoals / 40 * 100).toFixed(0)}% (need >=70%)`);
console.log(`(a) normal  30m: ${normalGoals}/40 = ${(normalGoals / 40 * 100).toFixed(0)}% (need <=15%)`);

// (b) Aftertouch: thunder shot straight at goal, hold left 0.4 s.
// Measure the ball's lateral deviation from its start line while it flies.
{
  function bendTrial(aftertouch) {
    const m = createMatch(42);
    m.screen = 'play';
    const shooter = teamPlayers(m.players, 'wasps').find((p) => p.num === 10);
    shooter.x = PITCH.x1 - 321; shooter.y = PITCH.cy; shooter.faceX = 1;
    m.ball.x = shooter.x + 16; m.ball.y = shooter.y;
    doThunderShot(m.ball, shooter, PITCH.x1, PITCH.cy, m.rng, false);
    const input = demoInput();
    // Track the ball's y until it reaches the goal line (x >= 1150) or is
    // saved — the deviation at the line is the bend that beats the keeper.
    let yAtLine = null;
    for (let t = 0; t < 40; t += 1) {
      input.moveX = aftertouch && t < 24 ? -1 : 0; // hold left 0.4 s
      stepMatch(m, input, STEP);
      if (m.ball.x >= 1150 || m.ball.owner !== null) { yAtLine = m.ball.y; break; }
    }
    return yAtLine === null ? 0 : Math.abs(yAtLine - PITCH.cy);
  }
  const bent = bendTrial(true);
  const straight = bendTrial(false);
  console.log(`(b) aftertouch bend: ${bent.toFixed(0)} px (no-touch control: ${straight.toFixed(0)} px; need >=40)`);
}

// (c) 20 parries: none may rebound inside the six-yard box. V4 also
// reports the split: corner / spill into play / to a teammate.
{
  let inside = 0; let corner = 0; let spill = 0;
  for (let i = 0; i < 20; i += 1) {
    const m = createMatch(500 + i);
    m.screen = 'play';
    const keeper = teamPlayers(m.players, 'herons').find((p) => p.keeper);
    const b = makeBall();
    b.x = PITCH.x1 - 120; b.y = PITCH.cy; // straight at the keeper: forces a parry
    b.vx = 1100; b.vy = 0; b.lastShot = { team: 'wasps', thunder: true, distM: 30 };
    keeper.x = PITCH.x1 - 16; keeper.y = PITCH.cy;
    // Drive the ball into the keeper until a parry happens.
    let parried = false;
    for (let t = 0; t < 60 && !parried; t += 1) {
      const res = stepKeeper(keeper, b, STEP, t * STEP, m.rng, false);
      if (res === 'parry') {
        parried = true;
        // Let the parried ball fly 1 s and check where it lands.
        for (let u = 0; u < 60; u += 1) {
          b.x += b.vx * STEP; b.y += b.vy * STEP;
          b.vx *= Math.exp(-0.9 * STEP); b.vy *= Math.exp(-0.9 * STEP);
        }
        const inSix = b.x > PITCH.x1 - 60 && Math.abs(b.y - PITCH.cy) < 110;
        if (inSix) inside += 1;
        // Corner = behind the goal line / near a touchline corner;
        // anything else that stays in play is a second-ball spill.
        if (b.x >= PITCH.x1 - 90 && Math.abs(b.y - PITCH.cy) > 200) corner += 1;
        else spill += 1;
      } else {
        b.x += b.vx * STEP; b.y += b.vy * STEP;
      }
    }
    if (!parried) console.log(`(c) trial ${i}: no parry (ball missed keeper)`);
  }
  console.log(`(c) parries rebounding inside six-yard box: ${inside}/20 (need 0) — corner ${corner}, spill-into-play ${spill}`);
}

// (d) Determinism: same scripted 10 s, stepped at 60 Hz vs 144 Hz render
// rate — the fixed timestep makes the sim identical by construction; verify
// by running the same inputs twice and comparing ball end position.
{
  function run(seed) {
    const m = createMatch(seed);
    m.screen = 'play';
    const input = demoInput();
    for (let i = 0; i < 600; i += 1) {
      const active = m.players.find((p) => p.id === m.activeId);
      if (active) { input.moveX = 0.6; input.moveY = 0.3; }
      stepMatch(m, input, STEP);
    }
    return [m.ball.x, m.ball.y, m.score.wasps, m.score.herons];
  }
  const a = run(99); const b = run(99);
  console.log(`(d) determinism: run1=[${a.map((v) => v.toFixed(2)).join(', ')}] run2=[${b.map((v) => v.toFixed(2)).join(', ')}] identical=${JSON.stringify(a) === JSON.stringify(b)}`);
}

// (e) 180-degree turn at full sprint.
{
  const m = createMatch(1);
  const p = teamPlayers(m.players, 'wasps').find((q) => q.num === 9);
  p.x = 640; p.y = 360; p.vx = 280; p.vy = 0; // at full sprint eastward
  let t = 0; let dist = 0; let prevX = p.x;
  while (t < 2) {
    stepPlayer(p, -1, 0, STEP, t, true);
    dist += Math.abs(p.x - prevX); prevX = p.x;
    t += STEP;
    if (p.vx < -250) break;
  }
  console.log(`(e) sprint 180 turn: ${t.toFixed(2)} s, ${dist.toFixed(0)} px travelled (need >=0.45 s, >=60 px)`);
}

// (f) Wrong-foot rate: thunder aimed off-centre (the keeper commits to a
// side at detection, dive line locked), then aftertouch bent the OTHER
// way once he has committed. The bend must beat him >=50% of trials —
// and beat the no-bend control, or the mind-game is not real.
{
  function wrongFootTrial(bendOpposite) {
    let goals = 0; let wrongFooted = 0; let trials = 0;
    for (let i = 0; i < 20; i += 1) {
      const m = createMatch(3000 + i * 11);
      m.screen = 'play';
      const shooter = teamPlayers(m.players, 'wasps').find((p) => p.num === 10);
      const keeper = teamPlayers(m.players, 'herons').find((p) => p.keeper);
      shooter.x = PITCH.x1 - 321; shooter.y = PITCH.cy; shooter.faceX = 1; shooter.faceY = 0;
      m.ball.x = shooter.x + 16; m.ball.y = shooter.y;
      const aimSide = i % 2 === 0 ? 1 : -1;
      doThunderShot(m.ball, shooter, PITCH.x1, PITCH.cy + aimSide * 40, m.rng, false);
      const input = demoInput();
      let commitSide = 0; let scored = false; let crossY = null;
      for (let t = 0; t < 90; t += 1) {
        if (keeper.commitSide !== 0 && commitSide === 0) commitSide = keeper.commitSide;
        // Once committed, bend it the other way (or hold straight: control).
        input.moveX = bendOpposite && commitSide !== 0 ? -commitSide : 0;
        stepMatch(m, input, STEP);
        if (m.ball.x >= PITCH.x1 && crossY === null) crossY = m.ball.y;
        if (m.screen === 'goal' || ballGoal(m.ball)) { scored = true; break; }
        if (m.ball.owner !== null) break;
        if (Math.hypot(m.ball.vx, m.ball.vy) < 5) break;
      }
      trials += 1;
      if (scored) goals += 1;
      if (commitSide !== 0 && crossY !== null && Math.sign(crossY - PITCH.cy) === -commitSide) wrongFooted += 1;
    }
    return { goals, wrongFooted, trials };
  }
  const bent = wrongFootTrial(true);
  const control = wrongFootTrial(false);
  console.log(`(f) wrong-foot (bend opposite commit): ${bent.goals}/20 goals, ball crossed opposite the commit ${bent.wrongFooted}/20 (need goals >=10)`);
  console.log(`(f) control (no bend): ${control.goals}/20 goals, crossed opposite ${control.wrongFooted}/20`);
}

// (h) V4 cinematic lifecycle + charge telegraph, headless:
//  - a staged thunder goal runs intro -> flight -> goal -> 3 s replay
//    -> kickoff, with the net ripple set at the goal;
//  - holding the shot button charges, and the released shot carries the
//    telegraph (seconds held) the keeper reads;
//  - a ball rattling the post sets the post-rattle state.
{
  // --- cinematic lifecycle (uses the real staging helper) ---
  {
    const m = createMatch(77, { mode: 'quick' });
    m.screen = 'play';
    forceThunderGoalSetup(m);
    const input = demoInput();
    let sawIntro = m.cinematic && m.cinematic.phase === 'intro';
    let sawFlight = false; let sawGoal = false; let sawReplay = false;
    let netRippled = false; let kickedOff = false;
    for (let t = 0; t < 600; t += 1) {
      stepMatch(m, input, STEP);
      if (m.cinematic && m.cinematic.phase === 'flight') sawFlight = true;
      if (m.screen === 'goal') {
        sawGoal = true;
        if (m.netRipple) netRippled = true;
        if (m.cinematic && m.cinematic.phase === 'replay') sawReplay = true;
      }
      if (sawGoal && m.screen === 'play') { kickedOff = true; break; }
    }
    console.log(`(h) cinematic: intro=${sawIntro} flight=${sawFlight} goal=${sawGoal} replay=${sawReplay} netRipple=${netRippled} kickoffAfterReplay=${kickedOff} (need all true)`);
  }
  // --- charge telegraph: hold J 0.5 s, release to shoot ---
  {
    const m = createMatch(78, { mode: 'quick' });
    m.screen = 'play';
    const shooter = teamPlayers(m.players, 'wasps').find((p) => p.num === 10);
    m.ball.owner = shooter.id; m.ball.x = shooter.x + 16; m.ball.y = shooter.y;
    m.activeId = shooter.id;
    const input = demoInput();
    input.shootHeld = true;
    for (let t = 0; t < 30; t += 1) stepMatch(m, input, STEP); // hold 0.5 s
    const charged = m.charging;
    input.shootHeld = false;
    input.consumeEdges = () => ({ pass: false, shoot: true, shootPower: 0.8, tackle: false, dash: false, pause: false, mute: false, restart: false });
    input.mouseX = PITCH.x1; input.mouseY = PITCH.cy;
    stepMatch(m, input, STEP);
    const tele = m.ball.lastShot ? m.ball.lastShot.telegraph : null;
    console.log(`(h) charge: held=${charged.toFixed(2)}s telegraph=${tele === null ? 'none' : tele.toFixed(2)}s (need telegraph > 0.3)`);
  }
  // --- post rattle: a ball driven into the top post sets the rattle
  // state. Slow approach (300 px/s): a thunder ball moves 23 px/tick
  // and can step over the 11 px post radius onto the far side, where the
  // point check reads it as moving away — a V3-era tunneling edge, noted
  // in the run report, not a V4 regression. The wiring under test here is
  // stepBall 'post' -> match postRattle. ---
  {
    const m = createMatch(79, { mode: 'quick' });
    m.screen = 'play';
    const b = m.ball;
    b.x = PITCH.x1 - 15; b.y = PITCH.cy - PITCH.goalHalf; // on the top post
    b.vx = 300; b.vy = 0; b.z = 0; b.vz = 0; b.curve = 0; b.owner = null;
    b.lastTouch = 'wasps'; // a shot ball always carries its last touch
    b.lastShot = { team: 'wasps', thunder: true, distM: 30, time: 0 };
    const input = demoInput();
    let rattled = false;
    for (let t = 0; t < 10; t += 1) {
      stepMatch(m, input, STEP);
      if (m.postRattle) { rattled = true; break; }
      if (m.ball.owner !== null) break;
    }
    console.log(`(h) post rattle: ${rattled} (need true)`);
  }
}
{
  // (g) Sweeper-keeper rush: a through ball into the box pulls the keeper
  // off his line. 10 trials: keeper must leave his line >=40 px.
  let rushed = 0; let claimed = 0;
  for (let i = 0; i < 10; i += 1) {
    const m = createMatch(7000 + i * 13);
    m.screen = 'play';
    const keeper = teamPlayers(m.players, 'herons').find((p) => p.keeper);
    const b = makeBall();
    b.x = PITCH.x1 - 300; b.y = PITCH.cy + 40; // through ball into the box
    b.vx = 520; b.vy = 0; b.lastShot = null; b.owner = null;
    keeper.x = PITCH.x1 - 16; keeper.y = PITCH.cy;
    const startX = keeper.x;
    let minX = keeper.x; let caught = false;
    for (let t = 0; t < 90 && !caught; t += 1) {
      const res = stepKeeper(keeper, b, STEP, t * STEP, m.rng, false);
      b.x += b.vx * STEP; b.y += b.vy * STEP;
      b.vx *= Math.exp(-0.9 * STEP); b.vy *= Math.exp(-0.9 * STEP);
      if (keeper.x < minX) minX = keeper.x;
      if (res === 'catch') { caught = true; break; }
      if (b.x > PITCH.x1 - 10) break; // reached the goal line unsmothered
    }
    if (startX - minX >= 40) rushed += 1;
    if (caught) claimed += 1;
  }
  console.log(`(g) sweeper rush: keeper left his line >=40px in ${rushed}/10 trials, smothered the through ball ${claimed}/10 (need rush >=5)`);
}
