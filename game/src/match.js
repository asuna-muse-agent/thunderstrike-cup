// THUNDERSTRIKE CUP — match.js
// The match: state machine, clock, gauge, surge, bank, goals, golden goal,
// penalties, set-piece challenge, tournament. Pure simulation — no DOM —
// so the Node gate tests run it headless. Render/audio read state + events.
import {
  BALL, BANK, DIFFICULTIES, FORMATIONS, GAUGE, JUICE, MATCH, PITCH,
  PLAYER, SURGE, TEAMS,
} from './config.js';
import { makeRng } from './random.js';
import { ballGoal, ballOut, bobbleBall, kickBall, makeBall, stepBall } from './ball.js';
import { makeKeeper, stepKeeper } from './keeper.js';
import {
  aiMoves, attemptTackle, carrierOf, doPass, doShoot, doThunderShot,
  makeSquads, playerById, startDash, stepPlayer, teamPlayers,
} from './players.js';
import { TOURNAMENT, applyUpgrade, setPieceScenarios, wallPositions } from './tactics.js';

export function createMatch(seed, opts = {}) {
  const rng = makeRng(seed);
  const mode = opts.mode || 'tournament';
  const difficulty = opts.difficulty || 'league';
  const formation = opts.formation || 'balanced';
  const players = makeSquads(formation);
  // Keeper dive state lives on the keeper player objects.
  for (const p of players) {
    if (p.keeper) {
      p.side = p.team === 'wasps' ? 'left' : 'right';
      p.diving = false; p.diveTargetY = PITCH.cy; p.reactUntil = 0;
      p.longShotsFaced = 0; p.saves = 0; p.goalsConceded = 0;
      // V4 anticipation state (keeper.js sets these at detection; they
      // must exist BEFORE any read, or a read gets undefined -> NaN).
      p.commitSide = 0; p.commitPredY = PITCH.cy; p.committedAt = 0;
      p.rushing = false;
    }
  }
  const m = {
    seed, rng, mode, difficulty, formation,
    time: 0, screen: 'title', screenT: 0,
    players, ball: makeBall(),
    score: { wasps: 0, herons: 0 }, bank: { wasps: 0, herons: 0 },
    gauge: { wasps: 0, herons: 0 },
    surge: null, half: 1, clock: MATCH.halfSeconds, goldenGoal: false,
    activeId: null, kickoffTeam: 'wasps',
    events: [], banner: null, commentary: '', commentaryUntil: 0,
    crowd: 0.35, hitStopUntil: 0, slowMoUntil: 0, shakeUntil: 0,
    stats: { wasps: { shots: 0, passes: 0, tackles: 0 }, herons: { shots: 0, passes: 0, tackles: 0 } },
    upgrades: [], buffs: { shotSpeed: 0, keeperReact: 0, stamina: 0, gaugeGain: 0, curve: 0, bankBonus: 0, press: 0 },
    tournamentIndex: 0, tournament: TOURNAMENT,
    pens: null, setPiece: null, setPieceWall: [],
    replayTrail: [], goalTimer: 0, keeperHoldUntil: 0,
    // V4 cinematic specials: { phase: 'intro'|'flight'|'goal'|'replay',
    // shooterId, special, until } — letterbox + zoom + slow-mo + intro card
    // while a special flies, then a 3 s goal replay from a second angle.
    cinematic: null, replayAt: 0, goalReplay: [],
    // V4 shot feel: seconds the active shooter has held the shot (the
    // keeper sets himself as you charge — a real telegraph trade-off).
    charging: 0, chargeShooterId: null,
    netRipple: null, // { team, until } — the net bulges after a goal
    postRattle: null, // { x, y, until } — the post rattles after woodwork
    result: null, // { winner, scoreW, scoreH, reason }
    menuIndex: 0, muted: false,
  };
  kickoffReset(m, 'wasps');
  return m;
}

export function opponentName(m) {
  return m.mode === 'tournament' ? m.tournament[m.tournamentIndex].opponent : 'TEAL HERONS';
}

// Short form for the Thunder Bank / penalty lines: FOXES, HERONS, COBRAS…
export function opponentShort(m) {
  return opponentName(m).split(' ').pop();
}

export function kickoffReset(m, team) {
  const fresh = makeSquads(m.formation);
  for (let i = 0; i < m.players.length; i += 1) {
    const p = m.players[i]; const f = fresh[i];
    p.x = f.x; p.y = f.y; p.px = f.x; p.py = f.y; p.vx = 0; p.vy = 0;
    p.stamina = 100; p.downUntil = 0; p.dashUntil = 0;
  }
  m.ball = makeBall();
  const kicker = teamPlayers(m.players, team).find((p) => !p.keeper && p.num === 7)
    || teamPlayers(m.players, team)[1];
  m.ball.x = PITCH.cx; m.ball.y = PITCH.cy;
  m.ball.owner = kicker.id;
  m.kickoffTeam = team;
  m.activeId = humanActive(m);
  m.replayTrail = [];
  // V4: a new kick-off ends any cinematic beat, replay or juice state.
  m.cinematic = null; m.replayAt = 0; m.goalReplay = [];
  m.charging = 0; m.chargeShooterId = null;
  m.netRipple = null; m.postRattle = null;
}

function humanActive(m) {
  // Auto-switch: the Wasps outfielder nearest the ball.
  const cands = teamPlayers(m.players, 'wasps').filter((p) => !p.keeper);
  cands.sort((a, b) => Math.hypot(a.x - m.ball.x, a.y - m.ball.y) - Math.hypot(b.x - m.ball.x, b.y - m.ball.y));
  return cands[0].id;
}

function emit(m, type, data = {}) { m.events.push({ type, time: m.time, ...data }); }
function say(m, line, secs = 3) { m.commentary = line; m.commentaryUntil = m.time + secs; }

export function gainGauge(m, team, amount) {
  m.gauge[team] = Math.min(GAUGE.max, m.gauge[team] + amount + m.buffs.gaugeGain);
}

function bankMultiplier(m, shot) {
  let mult = 1;
  if (shot) {
    if (shot.distM > BANK.far) mult = BANK.multFar;
    else if (shot.distM > BANK.near) mult = BANK.multNear;
  }
  if (m.surge && m.surge.team === shot.team && m.time < m.surge.until) mult *= SURGE.mult;
  return mult + (m.buffs.bankBonus || 0);
}

function onGoal(m, team) {
  const shot = m.ball.lastShot;
  const mult = bankMultiplier(m, shot || { team, distM: 0 });
  const points = 1 * mult;
  m.score[team] += 1;
  m.bank[team] += points;
  gainGauge(m, team, GAUGE.goal);
  const scorer = shot ? playerById(m.players, m.ball.lastTouch === team ? shot.team : '') : null;
  const fromM = shot ? shot.distM.toFixed(0) : '?';
  const special = shot && shot.thunder ? (shot.captain ? 'THUNDERBOLT' : 'THUNDERSTRIKE') : '';
  m.banner = {
    kind: 'goal', text: 'GOAL!', sub: `${special ? special + ' — ' : ''}${TEAMS[team].name} ${m.score.wasps}–${m.score.herons}${mult > 1 ? `  +×${mult} BANKED` : ''}`,
    until: m.time + 2.6, fromM,
  };
  m.screen = 'goal'; m.goalTimer = 2.6 + JUICE.replaySec;
  // V4: the GOAL graphic runs 2.6 s, then the game replays the goal for
  // 3 s from a second angle (goal-mouth zoom, ghost ball on the trail).
  m.replayAt = m.time + 2.6;
  m.goalReplay = m.replayTrail.slice(-45);
  // V4: the net ripples where the ball went in, and the cinematic beat
  // carries into the goal screen (letterbox stays up through the replay).
  m.netRipple = { team, until: m.time + JUICE.netRippleSec };
  if (m.cinematic) m.cinematic.phase = 'goal';
  m.hitStopUntil = m.time + JUICE.hitStopMs / 1000;
  m.slowMoUntil = m.time + JUICE.slowMoSec;
  m.shakeUntil = m.time + JUICE.shakeSec;
  m.crowd = 1;
  emit(m, 'goal', { team, mult, special, fromM });
  emit(m, 'roar');
  say(m, special ? `${special} FROM ${fromM} METRES! THE CROWD ERUPTS!` : `GOAL! ${TEAMS[team].name} LEAD ${m.score.wasps}–${m.score.herons}`, 3);
  const keeper = teamPlayers(m.players, team === 'wasps' ? 'herons' : 'wasps').find((p) => p.keeper);
  if (keeper) keeper.goalsConceded += 1;
  if (m.goldenGoal) { endMatch(m, team, 'GOLDEN GOAL'); return; }
  if (m.pens) { /* penalties resolve separately */ }
}

function endMatch(m, winner, reason) {
  const w = m.score.wasps; const h = m.score.herons;
  let finalWinner = winner;
  if (!finalWinner) finalWinner = w > h ? 'wasps' : h > w ? 'herons' : null;
  m.cinematic = null; // V4 critic fix: never carry letterbox/replay over the full-time screen
  m.result = { winner: finalWinner, scoreW: w, scoreH: h, reason };
  m.screen = 'fulltime';
  emit(m, finalWinner === 'wasps' ? 'win' : finalWinner === 'herons' ? 'lose' : 'draw');
  say(m, finalWinner === 'wasps' ? (m.mode === 'tournament' ? 'FULL TIME — AMBER WASPS WIN THE THUNDERSTRIKE CUP!' : 'FULL TIME — AMBER WASPS WIN THE MATCH!') : finalWinner === 'herons' ? `FULL TIME — ${opponentName(m)} TAKE IT. REMATCH?` : 'FULL TIME — LEVEL. GOLDEN GOAL COULD NOT SEPARATE THEM.', 5);
}

function startPenalties(m) {
  m.pens = { kicks: [], turn: 'wasps', scoreW: 0, scoreH: 0, phase: 'aim', timer: 0, done: false };
  m.screen = 'penalties';
  setupPenaltyKick(m);
  say(m, 'LEVEL AT FULL TIME — PENALTIES! FIVE KICKS EACH. AIM WITH THE MOUSE, CLICK TO SHOOT.', 4);
}

function setupPenaltyKick(m) {
  const p = m.pens;
  const shootingRight = p.turn === 'wasps';
  const spotX = shootingRight ? PITCH.x1 - 110 : PITCH.x0 + 110;
  m.ball = makeBall();
  m.ball.x = spotX; m.ball.y = PITCH.cy;
  const shooter = teamPlayers(m.players, p.turn).find((q) => q.num === 10)
    || teamPlayers(m.players, p.turn)[1];
  shooter.x = spotX + (shootingRight ? -40 : 40); shooter.y = PITCH.cy;
  shooter.vx = 0; shooter.vy = 0;
  const keeper = teamPlayers(m.players, p.turn === 'wasps' ? 'herons' : 'wasps').find((q) => q.keeper);
  keeper.x = shootingRight ? PITCH.x1 - 16 : PITCH.x0 + 16; keeper.y = PITCH.cy; keeper.vx = 0; keeper.vy = 0;
  p.phase = 'aim'; p.timer = 0;
  p.shooterId = shooter.id; p.keeperId = keeper.id;
}

function resolvePenaltyKick(m, scored) {
  const p = m.pens;
  if (scored) { if (p.turn === 'wasps') p.scoreW += 1; else p.scoreH += 1; }
  p.kicks.push({ team: p.turn, scored });
  emit(m, scored ? 'goal' : 'save', { team: p.turn, pens: true });
  const takenW = p.kicks.filter((k) => k.team === 'wasps').length;
  const takenH = p.kicks.filter((k) => k.team === 'herons').length;
  const leftW = 5 - takenW; const leftH = 5 - takenH;
  let winner = null;
  if (p.scoreW > p.scoreH + leftH) winner = 'wasps';
  else if (p.scoreH > p.scoreW + leftW) winner = 'herons';
  else if (takenW === 5 && takenH === 5) winner = p.scoreW > p.scoreH ? 'wasps' : p.scoreH > p.scoreW ? 'herons' : null;
  if (winner || (takenW === 5 && takenH === 5 && p.scoreW === p.scoreH)) {
    if (!winner) { // sudden death continues
      p.turn = p.turn === 'wasps' ? 'herons' : 'wasps';
      setupPenaltyKick(m);
      return;
    }
    m.score.wasps = p.scoreW; m.score.herons = p.scoreH;
    endMatch(m, winner, 'PENALTIES');
    return;
  }
  p.turn = p.turn === 'wasps' ? 'herons' : 'wasps';
  setupPenaltyKick(m);
}

function startSetPiece(m) {
  const scenarios = setPieceScenarios();
  m.setPiece = { index: 0, scored: 0, phase: 'aim', scenarios, timer: 0 };
  m.screen = 'setpiece';
  setupSetPieceKick(m);
  say(m, 'SET-PIECE CHALLENGE — 5 FREE KICKS. DRAW THE CURVE ROUND THE WALL. STRAIGHT INTO THE WALL FAILS.', 4);
}

function setupSetPieceKick(m) {
  const sp = m.setPiece; const s = sp.scenarios[sp.index];
  m.ball = makeBall();
  m.ball.x = PITCH.cx - 260 + (sp.index * 30); m.ball.y = PITCH.cy - 60 + (sp.index % 2) * 120;
  m.ball.x = s.x; m.ball.y = s.y;
  m.setPieceWall = wallPositions(s.x, s.y, s.wall, 'herons');
  const keeper = teamPlayers(m.players, 'herons').find((p) => p.keeper);
  keeper.x = PITCH.x1 - 16; keeper.y = PITCH.cy;
  const shooter = teamPlayers(m.players, 'wasps').find((p) => p.num === 10);
  shooter.x = s.x - 46; shooter.y = s.y + 20;
  sp.phase = 'aim'; sp.timer = 0;
}

function resolveSetPieceKick(m, scored) {
  const sp = m.setPiece;
  if (scored) sp.scored += 1;
  emit(m, scored ? 'goal' : 'save', { team: 'wasps', setpiece: true });
  sp.index += 1;
  if (sp.index >= sp.scenarios.length) {
    m.result = {
      winner: sp.scored >= 3 ? 'wasps' : 'herons',
      scoreW: sp.scored, scoreH: sp.scenarios.length - sp.scored,
      reason: `SET-PIECE CHALLENGE — ${sp.scored}/5 SCORED`,
    };
    m.screen = 'fulltime';
    emit(m, sp.scored >= 3 ? 'win' : 'lose');
    return;
  }
  setupSetPieceKick(m);
}

// --- The fixed tick ---
export function stepMatch(m, input, dt) {
  m.time += dt;
  const edges = input.consumeEdges ? input.consumeEdges() : { pass: false, shoot: false, shootPower: 0, tackle: false, dash: false, pause: false, mute: false, restart: false };
  if (edges.mute) { m.muted = !m.muted; }
  if (edges.restart && (m.screen === 'fulltime' || m.screen === 'play' || m.screen === 'goal')) {
    const fresh = createMatch(m.seed + 1, { mode: m.mode, difficulty: m.difficulty, formation: m.formation });
    Object.assign(m, fresh);
    m.screen = 'play';
    return;
  }
  if (edges.pause && m.screen === 'play') { m.screen = 'paused'; return; }
  if (edges.pause && m.screen === 'paused') { m.screen = 'play'; return; }

  // Title menu: 1 tournament, 2 quick match, 3 set-piece challenge.
  if (m.screen === 'title') {
    if (input.lastKey === 'Digit1') { m.mode = 'tournament'; m.screen = 'teamsheet'; m.screenT = m.time; }
    else if (input.lastKey === 'Digit2') { m.mode = 'quick'; m.screen = 'teamsheet'; m.screenT = m.time; }
    else if (input.lastKey === 'Digit3') { startSetPiece(m); }
    if (input.lastKey) input.lastKey = '';
    return;
  }
  if (m.screen === 'teamsheet') {
    if (input.anyPressed || edges.pass || edges.shoot) {
      input.anyPressed = false;
      m.screen = 'play'; m.screenT = m.time;
      emit(m, 'whistle', { times: 1 });
      say(m, 'KICK OFF! PASS TO BUILD GAUGE — UNLEASH A SPECIAL FROM DISTANCE TO BANK THUNDER.', 4);
    }
    return;
  }
  if (m.screen === 'fulltime') return;
  if (m.screen === 'paused') return;

  if (m.screen === 'goal') {
    m.goalTimer -= dt;
    stepBallOnly(m, dt);
    // V4: cross into the replay phase — the cinematic beat switches to
    // the second-angle replay (the renderer reads the phase).
    if (m.cinematic && m.cinematic.phase === 'goal' && m.time >= m.replayAt) {
      m.cinematic.phase = 'replay';
    }
    if (m.goalTimer <= 0) {
      m.screen = 'play';
      kickoffReset(m, m.score.wasps > m.score.herons ? 'herons' : 'wasps');
    }
    return;
  }

  if (m.screen === 'penalties') { stepPenalties(m, input, edges, dt); return; }
  if (m.screen === 'setpiece') { stepSetPiece(m, input, edges, dt); return; }

  // ---- play ----
  if (input.poll) input.poll();
  if (m.hitStopUntil > m.time) return; // hit-stop: freeze the world 50-100 ms
  const slow = m.time < m.slowMoUntil ? JUICE.slowMoScale : 1;
  const sdt = dt * slow;

  // Clock.
  m.clock -= sdt;
  if (m.clock <= 0) {
    if (m.goldenGoal) { startPenalties(m); return; }
    if (m.half === 1) {
      m.half = 2; m.clock = MATCH.halfSeconds;
      m.banner = { kind: 'half', text: 'HALF TIME', sub: `${TEAMS.wasps.name} ${m.score.wasps}–${m.score.herons} ${opponentName(m)}`, until: m.time + 2 };
      emit(m, 'whistle', { times: 2 });
      kickoffReset(m, 'herons');
      return;
    }
    if (m.score.wasps === m.score.herons) {
      m.goldenGoal = true; m.clock = MATCH.goldenGoalSeconds;
      m.banner = { kind: 'golden', text: 'GOLDEN GOAL', sub: 'Next goal wins — then penalties', until: m.time + 2.5 };
      emit(m, 'whistle', { times: 1 });
      kickoffReset(m, 'wasps');
      return;
    }
    endMatch(m, null, 'FULL TIME');
    return;
  }

  // Surge expiry.
  if (m.surge && m.time > m.surge.until) m.surge = null;
  m.crowd = Math.max(0.25, m.crowd - 0.02 * sdt);

  // Human control: auto-switch to nearest to the ball.
  m.activeId = humanActive(m);
  const active = playerById(m.players, m.activeId);
  if (active) active.controlled = true;
  for (const p of m.players) if (p.id !== m.activeId) p.controlled = false;

  // AI move vectors.
  const moves = aiMoves(m.players, m.ball, m, m.rng);
  const carrier = carrierOf(m.players, m.ball);

  // AI carrier decisions.
  if (carrier && carrier.team === 'herons') aiCarrierAct(m, carrier, edges);
  // AI tackles.
  if (carrier && carrier.team === 'wasps') aiTackle(m, carrier);

  // Human actions.
  if (active) {
    if (edges.dash) {
      const d = { x: input.moveX, y: input.moveY };
      if (d.x === 0 && d.y === 0) { d.x = active.faceX; d.y = active.faceY; }
      startDash(active, d.x, d.y, m.time);
    }
    if (carrier && carrier.id === active.id) {
      if (edges.pass) {
        const through = input.sprint;
        if (doPass(m.ball, active, m.players, through ? 'through' : 'short', m.rng)) {
          gainGauge(m, 'wasps', GAUGE.pass);
          m.stats.wasps.passes += 1;
          emit(m, 'pass', { team: 'wasps', through });
        }
      }
      if (edges.shoot) {
        shootHuman(m, active, edges, input);
      }
    } else if (carrier && carrier.team === 'herons') {
      if (edges.tackle) {
        const res = attemptTackle(active, carrier, m.ball, m.rng, false);
        if (res === 'won') {
          gainGauge(m, 'wasps', GAUGE.tackleWon);
          m.stats.wasps.tackles += 1;
          emit(m, 'tackle', { team: 'wasps' });
          maybeSurge(m, 'wasps');
          say(m, 'WON IT HIGH! SURGE — NEXT GOAL PAYS DOUBLE FOR 10 SECONDS!', 2.5);
        }
        emit(m, res === 'won' ? 'tackle' : 'whiff');
      }
    }
  }

  // V4 shot feel: hold-to-charge. While the active shooter holds the
  // shot button, the charge builds — and the keeper SETS himself, reading
  // the shot better the longer it is held (a real telegraph trade-off:
  // more power, but the keeper reacts faster and his dive line tightens).
  // m.charging is read by shootHuman on the release tick, before this
  // block resets it — so the value here is the previous tick's charge.
  {
    const carrierNow = carrierOf(m.players, m.ball);
    if (input.shootHeld && carrierNow && carrierNow.id === m.activeId) {
      if (m.chargeShooterId !== m.activeId) { m.chargeShooterId = m.activeId; m.charging = 0; }
      m.charging += sdt;
    } else {
      m.charging = 0; m.chargeShooterId = null;
    }
  }

  // V4 cinematic: the intro card runs ~0.9 s from the fire, then the
  // flight phase carries the slow-mo to the goal line.
  if (m.cinematic && m.cinematic.phase === 'intro' && m.time >= m.cinematic.until) {
    m.cinematic.phase = 'flight';
  }
  // A special that ends without a goal (caught, cleared) ends the beat.
  if (m.cinematic && (m.cinematic.phase === 'intro' || m.cinematic.phase === 'flight') && m.ball.owner !== null) {
    m.cinematic = null;
  }

  // Aftertouch: hold left/right for 0.4 s after a thunder shot to bend it.
  // Holding slams the Magnus curve to a strong value (a banana curve), so
  // the ball visibly bends while held and the keeper's read goes stale.
  if (m.ball.lastShot && m.ball.lastShot.thunder && m.ball.owner === null) {
    if (input.moveX !== 0) m.ball.curve = input.moveX * BALL.aftertouchCurve;
  }

  // Move players.
  for (const p of m.players) {
    if (p.keeper) continue;
    let mv = moves[p.id] || { x: 0, y: 0 };
    let sprint = false;
    if (p.id === m.activeId) { mv = { x: input.moveX, y: input.moveY }; sprint = input.sprint; }
    // Difficulty: AI pace.
    const pace = p.team === 'herons' ? difficultyPace(m.difficulty) : 1;
    stepPlayer(p, mv.x * pace, mv.y * pace, sdt, m.time, sprint);
  }

  // Ball: glued to its carrier, else physics.
  stepBallOwner(m, sdt);
  // V4: woodwork rattles — the post shakes, CLANG flashes, crowd groans.
  if (stepBall(m.ball, sdt) === 'post') {
    m.postRattle = { x: m.ball.x, y: m.ball.y, until: m.time + JUICE.postRattleSec };
    m.shakeUntil = Math.max(m.shakeUntil, m.time + 0.15);
    emit(m, 'post');
    say(m, 'OFF THE WOODWORK! THE POST RATTLES — SO CLOSE!', 2);
  }
  tryPickup(m);

  // Keepers (both teams). timeScale stretches the keeper's reaction
  // delay under cinematic slow-mo (sim-time, not wall-time); mates let a
  // parry spill to a defender instead of always going for a corner.
  for (const team of ['wasps', 'herons']) {
    const k = teamPlayers(m.players, team).find((p) => p.keeper);
    const screened = countNear(m.ball, m.players, 60) >= 3;
    const mates = teamPlayers(m.players, team).filter((p) => !p.keeper);
    const res = stepKeeper(k, m.ball, sdt, m.time, m.rng, screened, slow, mates);
    if (res === 'catch') {
      emit(m, 'save', { team });
      // A rush claim (through ball, no last shot) reads differently from
      // a shot claim — the keeper came off his line to sweep it up.
      say(m, m.ball.lastShot ? 'KEEPER CLAIMS IT — NORMAL SHOTS DO NOT BEAT HIM. USE A SPECIAL.' : 'KEEPER OFF HIS LINE — SWEEPS UP THE THROUGH BALL!', 2.5);
      m.cinematic = null;
    }
    if (res === 'parry') {
      emit(m, 'parry', { team });
      say(m, 'PARRIED OUT — SECOND BALL! SOMEBODY GET TO IT!', 2);
      // The rebound is a loose ball now, not a thunder ball in flight.
      m.ball.lastShot = null;
      m.cinematic = null;
    }
  }

  // Keeper distribution: held ball goes out to a mate after 0.8 s.
  if (typeof m.ball.owner === 'string' && m.ball.owner.startsWith('keeper:')) {
    if (m.keeperHoldUntil === 0) m.keeperHoldUntil = m.time + 0.8;
    if (m.time >= m.keeperHoldUntil) {
      const team = m.ball.owner.slice(7);
      const k = teamPlayers(m.players, team).find((p) => p.keeper);
      m.ball.owner = null;
      doPass(m.ball, k, m.players, 'short', m.rng);
      m.keeperHoldUntil = 0;
    }
  } else m.keeperHoldUntil = 0;

  // Goal?
  const goal = ballGoal(m.ball);
  if (goal) { onGoal(m, goal); return; }

  // Out of bounds: throw-in / corner / goal kick (arcade respots).
  const out = ballOut(m.ball);
  if (out) resolveOut(m, out);

  // Replay trail: last ~2.5 s of ball positions for the goal replay strip.
  m.replayTrail.push({ x: m.ball.x, y: m.ball.y, z: m.ball.z });
  if (m.replayTrail.length > 150) m.replayTrail.shift();

  // Banner expiry.
  if (m.banner && m.time > m.banner.until) m.banner = null;
}

function difficultyPace(d) {
  return d === 'street' ? 0.85 : d === 'thunder' ? 1.12 : 1;
}

function countNear(ball, players, r) {
  let n = 0;
  for (const p of players) if (Math.hypot(p.x - ball.x, p.y - ball.y) < r) n += 1;
  return n;
}

function stepBallOnly(m, dt) {
  stepBall(m.ball, dt);
}

function stepBallOwner(m, dt) {
  const b = m.ball;
  if (typeof b.owner === 'string' && b.owner.startsWith('keeper:')) {
    const team = b.owner.slice(7);
    const k = teamPlayers(m.players, team).find((p) => p.keeper);
    b.x = k.x + (team === 'wasps' ? 20 : -20); b.y = k.y; b.vx = 0; b.vy = 0;
    return;
  }
  const c = carrierOf(m.players, b);
  if (!c) return;
  b.px = b.x; b.py = b.y;
  b.x = c.x + c.faceX * 16; b.y = c.y + c.faceY * 16;
  b.vx = 0; b.vy = 0; b.z = 0;
}

function tryPickup(m) {
  const b = m.ball;
  if (b.owner !== null) return;
  const sp = Math.hypot(b.vx, b.vy);
  for (const p of m.players) {
    const d = Math.hypot(p.x - b.x, p.y - b.y);
    const reach = p.keeper ? 30 : 15;
    // Fast shots are NEVER vacuumed up by a pickup: the keeper must earn
    // the save through reaction + dive (stepKeeper). Only slow balls
    // (passes, goal kicks) may be trapped on first touch.
    if (d < reach && sp < 600 && !(p.keeper && sp > 350)) {
      // First-touch bobble on long passes for a sprinting receiver.
      if (!p.keeper && sp > 420 && p.stamina < 60) {
        bobbleBall(b, m.rng, 30);
        emit(m, 'bobble');
        continue;
      }
      const prevTeam = b.lastTouch;
      b.owner = p.id;
      b.vx = 0; b.vy = 0; b.z = 0; b.curve = 0;
      // Surge: winning it in their half.
      if (prevTeam && prevTeam !== p.team) {
        const attacking = (p.team === 'wasps' && p.x > PITCH.cx) || (p.team === 'herons' && p.x < PITCH.cx);
        if (attacking) maybeSurge(m, p.team);
      }
      return;
    }
  }
}

function maybeSurge(m, team) {
  if (m.surge && m.surge.team === team) return;
  m.surge = { team, until: m.time + SURGE.seconds };
  emit(m, 'surge', { team });
}

function resolveOut(m, kind) {
  const b = m.ball;
  // A dead ball ends the cinematic beat.
  m.cinematic = null;
  const attacking = b.lastTouch;
  const other = attacking === 'wasps' ? 'herons' : 'wasps';
  if (kind === 'touch') {
    // Throw-in to the team that did not touch it last.
    const taker = teamPlayers(m.players, other).filter((p) => !p.keeper)
      .sort((a, c) => Math.hypot(a.x - b.x, a.y - b.y) - Math.hypot(c.x - b.x, c.y - b.y))[0];
    b.x = Math.max(PITCH.x0 + 20, Math.min(PITCH.x1 - 20, b.x));
    b.y = b.y < PITCH.cy ? PITCH.y0 + 14 : PITCH.y1 - 14;
    b.vx = 0; b.vy = 0; b.z = 0;
    b.owner = taker.id;
    emit(m, 'throwin');
  } else {
    // Behind the goal: corner if the defender touched it last, else goal kick.
    const goalX = b.x < PITCH.cx ? PITCH.x0 : PITCH.x1;
    const defending = goalX === PITCH.x0 ? 'wasps' : 'herons';
    if (attacking === defending) {
      // Goal kick: keeper ball.
      const k = teamPlayers(m.players, defending).find((p) => p.keeper);
      b.x = k.x; b.y = k.y; b.vx = 0; b.vy = 0; b.z = 0;
      b.owner = 'keeper:' + defending;
      emit(m, 'goalkick');
    } else {
      // Corner: attacking ball at the corner flag.
      const cx = goalX === PITCH.x0 ? PITCH.x0 + 12 : PITCH.x1 - 12;
      const cy = b.y < PITCH.cy ? PITCH.y0 + 12 : PITCH.y1 - 12;
      const taker = teamPlayers(m.players, attacking).filter((p) => !p.keeper)
        .sort((a, c) => Math.hypot(a.x - cx, a.y - cy) - Math.hypot(c.x - cx, c.y - cy))[0];
      b.x = cx; b.y = cy; b.vx = 0; b.vy = 0; b.z = 0;
      b.owner = taker.id;
      emit(m, 'corner');
    }
  }
}

function shootHuman(m, active, edges, input) {
  const thunder = input.specialHeld && m.gauge.wasps >= GAUGE.specialCost;
  const captain = active.captain && input.specialHeld && m.gauge.wasps >= GAUGE.captainCost;
  const cost = captain ? GAUGE.captainCost : GAUGE.specialCost;
  if (input.specialHeld && !thunder) {
    say(m, `NOT ENOUGH GAUGE — ${captain ? 'CAPTAIN SPECIAL NEEDS 70' : 'SPECIAL NEEDS 40'}. PASS AND TACKLE TO FILL IT.`, 2);
  }
  const tx = input.mouseX; const ty = input.mouseY;
  // V4: the charge telegraphs the shot — how long the shooter held it
  // (m.charging was built up over previous ticks; this tick releases it).
  const telegraph = Math.min(1.2, m.charging || 0);
  if (thunder) {
    m.gauge.wasps -= cost;
    doThunderShot(m.ball, active, tx, ty, m.rng, captain);
    m.ball.lastShot.captain = captain;
    m.ball.lastShot.telegraph = telegraph;
    // V4 CINEMATIC BEAT: hit-stop on thunder contact, then the intro card
    // + zoom on the shooter, slow-mo flight, keeper dive in slow motion.
    m.hitStopUntil = m.time + JUICE.hitStopMs / 1000;
    m.slowMoUntil = m.time + JUICE.cineSlowSec;
    m.cinematic = {
      phase: 'intro', shooterId: active.id,
      special: captain ? 'THUNDERBOLT' : 'THUNDERSTRIKE',
      until: m.time + JUICE.cineIntroSec,
    };
    emit(m, 'thunder', { captain });
    say(m, captain ? 'THUNDERBOLT! THE CAPTAIN BENDS IT FROM 35 METRES!' : 'THUNDERSTRIKE! BLAZING LONG SHOT!', 2.5);
  } else {
    doShoot(m.ball, active, tx, ty, edges.shootPower, false, m.rng);
    m.ball.lastShot.telegraph = telegraph;
    emit(m, 'shot', { team: 'wasps' });
  }
  gainGauge(m, 'wasps', GAUGE.shot);
  m.stats.wasps.shots += 1;
  m.ball.lastShot.time = m.time;
}

function aiCarrierAct(m, carrier, edges) {
  const goalX = PITCH.x1; // Herons attack the left goal (Wasps' goal at x0)
  const gx = PITCH.x0;
  const distGoal = Math.hypot(gx - carrier.x, PITCH.cy - carrier.y);
  const foes = teamPlayers(m.players, 'wasps').filter((p) => !p.keeper);
  const nearest = foes.sort((a, b) => Math.hypot(a.x - carrier.x, a.y - carrier.y) - Math.hypot(b.x - carrier.x, b.y - carrier.y))[0];
  const pressed = nearest && Math.hypot(nearest.x - carrier.x, nearest.y - carrier.y) < 48;
  const r = m.rng();
  if (pressed && r < 0.05) {
    if (doPass(m.ball, carrier, m.players, 'short', m.rng)) {
      gainGauge(m, 'herons', GAUGE.pass); m.stats.herons.passes += 1; emit(m, 'pass', { team: 'herons' });
    }
    return;
  }
  if (distGoal < 250 && r < 0.035) {
    const aimY = PITCH.cy + (m.rng() < 0.5 ? -1 : 1) * (30 + m.rng() * 18);
    doShoot(m.ball, carrier, gx, aimY, 0.5 + m.rng() * 0.5, false, m.rng);
    gainGauge(m, 'herons', GAUGE.shot); m.stats.herons.shots += 1;
    emit(m, 'shot', { team: 'herons' });
    return;
  }
  if (distGoal > 250 && distGoal < 420 && m.gauge.herons >= GAUGE.specialCost && r < 0.012) {
    const aimY = PITCH.cy + (m.rng() < 0.5 ? -1 : 1) * 30;
    doThunderShot(m.ball, carrier, gx, aimY, m.rng, false);
    m.ball.lastShot.telegraph = 0;
    // V4: the AI special gets the same cinematic beat (hit-stop + slow-mo).
    m.hitStopUntil = m.time + JUICE.hitStopMs / 1000;
    m.slowMoUntil = m.time + JUICE.cineSlowSec;
    m.cinematic = {
      phase: 'intro', shooterId: carrier.id, special: 'THUNDERSTRIKE',
      until: m.time + JUICE.cineIntroSec,
    };
    m.gauge.herons -= GAUGE.specialCost;
    gainGauge(m, 'herons', GAUGE.shot); m.stats.herons.shots += 1;
    emit(m, 'thunder', { team: 'herons' });
  }
}

function aiTackle(m, carrier) {
  const defs = teamPlayers(m.players, 'herons').filter((p) => !p.keeper);
  for (const d of defs) {
    if (Math.hypot(d.x - carrier.x, d.y - carrier.y) < 28 && m.rng() < 0.02) {
      const res = attemptTackle(d, carrier, m.ball, m.rng, false);
      if (res === 'won') {
        gainGauge(m, 'herons', GAUGE.tackleWon);
        m.stats.herons.tackles += 1;
        emit(m, 'tackle', { team: 'herons' });
        maybeSurge(m, 'herons');
      }
      break;
    }
  }
}

function stepPenalties(m, input, edges, dt) {
  const p = m.pens;
  if (p.phase === 'aim') {
    if (p.turn === 'wasps') {
      if (edges.shoot || edges.pass) {
        const shooter = playerById(m.players, p.shooterId);
        doShoot(m.ball, shooter, input.mouseX, input.mouseY, 0.8, false, m.rng);
        p.phase = 'flight'; p.timer = 0;
        emit(m, 'shot', { team: 'wasps', pens: true });
      }
    } else {
      // AI penalty: pick a corner.
      p.timer += dt;
      if (p.timer > 0.7) {
        const shooter = playerById(m.players, p.shooterId);
        const aimY = PITCH.cy + (m.rng() < 0.5 ? -1 : 1) * (34 + m.rng() * 12);
        doShoot(m.ball, shooter, PITCH.x0, aimY, 0.85, false, m.rng);
        p.phase = 'flight'; p.timer = 0;
        emit(m, 'shot', { team: 'herons', pens: true });
      }
    }
    return;
  }
  // flight: keeper dives, ball flies.
  const keeper = playerById(m.players, p.keeperId);
  const screened = false;
  stepKeeper(keeper, m.ball, dt, m.time, m.rng, screened);
  if (stepBall(m.ball, dt) === 'post') {
    m.postRattle = { x: m.ball.x, y: m.ball.y, until: m.time + JUICE.postRattleSec };
    emit(m, 'post');
  }
  p.timer += dt;
  const goal = ballGoal(m.ball);
  if (goal) { resolvePenaltyKick(m, true); return; }
  const saved = typeof m.ball.owner === 'string' && m.ball.owner.startsWith('keeper:');
  if (saved || p.timer > 2 || Math.hypot(m.ball.vx, m.ball.vy) < 5) {
    resolvePenaltyKick(m, false);
  }
}

function stepSetPiece(m, input, edges, dt) {
  const sp = m.setPiece;
  if (sp.phase === 'aim') {
    if (edges.shoot || edges.pass) {
      const shooter = teamPlayers(m.players, 'wasps').find((q) => q.num === 10);
      doShoot(m.ball, shooter, input.mouseX, input.mouseY, 0.75 + edges.shootPower * 0.25, false, m.rng);
      sp.phase = 'flight'; sp.timer = 0;
      emit(m, 'shot', { team: 'wasps', setpiece: true });
    }
    return;
  }
  const keeper = teamPlayers(m.players, 'herons').find((q) => q.keeper);
  stepKeeper(keeper, m.ball, dt, m.time, m.rng, false);
  // The wall jumps: balls into the wall stop dead.
  for (const w of m.setPieceWall) {
    if (Math.hypot(m.ball.x - w.x, m.ball.y - w.y) < 18 && Math.hypot(m.ball.vx, m.ball.vy) > 100) {
      m.ball.vx *= -0.2; m.ball.vy *= -0.2; m.ball.z = 0;
      emit(m, 'wallblock');
      say(m, 'INTO THE WALL! BEND IT ROUND NEXT TIME.', 2);
    }
  }
  // Aftertouch bends the free kick.
  if (input.moveX !== 0) m.ball.curve = input.moveX * BALL.aftertouchCurve;
  if (stepBall(m.ball, dt) === 'post') {
    m.postRattle = { x: m.ball.x, y: m.ball.y, until: m.time + JUICE.postRattleSec };
    emit(m, 'post');
    say(m, 'OFF THE WOODWORK! THE POST RATTLES — SO CLOSE!', 2);
  }
  sp.timer += dt;
  const goal = ballGoal(m.ball);
  if (goal) { resolveSetPieceKick(m, true); return; }
  const saved = typeof m.ball.owner === 'string' && m.ball.owner.startsWith('keeper:');
  if (saved || sp.timer > 2.5 || Math.hypot(m.ball.vx, m.ball.vy) < 5) resolveSetPieceKick(m, false);
}

// Re-exported for the gate tests + shots.js staging.
export { DIFFICULTIES, FORMATIONS, GAUGE, PLAYER, TEAMS, applyUpgrade };
export function forceThunderGoalSetup(m) {
  // Stage a thunder shot from 36 m (beyond 35 m = x3 bank) so shots.js can
  // render the GOAL frame.
  const shooter = teamPlayers(m.players, 'wasps').find((p) => p.num === 10);
  shooter.x = PITCH.x1 - 385; shooter.y = PITCH.cy - 30;
  shooter.faceX = 1; shooter.faceY = 0;
  m.ball.x = shooter.x + 16; m.ball.y = shooter.y;
  m.gauge.wasps = 100;
  m.score.wasps = 2; m.score.herons = 1; m.clock = 96; m.half = 2;
  m.screen = 'play';
  doThunderShot(m.ball, shooter, PITCH.x1, PITCH.cy - 30, m.rng, true);
  m.ball.lastShot.time = m.time;
  m.ball.lastShot.telegraph = 0;
  // V4: the staged special carries the same cinematic beat as a live one.
  m.hitStopUntil = m.time + JUICE.hitStopMs / 1000;
  m.slowMoUntil = m.time + JUICE.cineSlowSec;
  m.cinematic = {
    phase: 'intro', shooterId: shooter.id, special: 'THUNDERBOLT',
    until: m.time + JUICE.cineIntroSec,
  };
}
