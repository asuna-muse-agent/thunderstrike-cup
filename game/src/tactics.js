// THUNDERSTRIKE CUP — tactics.js
// Formations, set-piece routines and upgrades: the named, countable depth.
// Pure data + the set-piece setups the match uses. No DOM.
import { FORMATIONS, PITCH, SET_PIECES, UPGRADES } from './config.js';

export { FORMATIONS, SET_PIECES, UPGRADES };

export function formationById(id) {
  return FORMATIONS.find((f) => f.id === id) || FORMATIONS[0];
}

// 5 free-kick scenarios for the Set-Piece Challenge: each solvable by a
// curved path round the wall; a straight shot into the wall fails.
export function setPieceScenarios() {
  const cx = PITCH.cx; const cy = PITCH.cy;
  return [
    { name: 'Thunder Free Kick', x: cx - 260, y: cy - 60, wall: 3, distM: 26, hint: 'Bend it round the wall — straight fails' },
    { name: 'Heron Corner', x: cx - 380, y: cy + 150, wall: 2, distM: 19, hint: 'Near-post flick, far-post thunder' },
    { name: 'Wasp Counter', x: cx - 180, y: cy + 90, wall: 2, distM: 32, hint: 'Two passes, shoot before they set' },
    { name: 'Silk Through Ball', x: cx - 300, y: cy + 40, wall: 4, distM: 28, hint: 'Thread the needle between the centre-backs' },
    { name: 'Last-Gasp Lob', x: cx - 340, y: cy - 110, wall: 3, distM: 34, hint: 'Keeper up for the corner — lob the empty net' },
  ];
}

// A wall of defenders between the ball and the goal, for set pieces.
export function wallPositions(spotX, spotY, count, defendingTeam) {
  const goalX = PITCH.x1; // Wasps shoot at the right goal in set pieces
  const dx = goalX - spotX; const dy = PITCH.cy - spotY;
  const d = Math.hypot(dx, dy) || 1;
  const nx = dx / d; const ny = dy / d;
  const wall = [];
  for (let i = 0; i < count; i += 1) {
    const along = 95; // 9 m wall
    const across = (i - (count - 1) / 2) * 30;
    wall.push({
      x: spotX + nx * along - ny * across,
      y: spotY + ny * along + nx * across,
      team: defendingTeam,
    });
  }
  return wall;
}

// Tournament bracket: quarters -> semi -> final, rising difficulty.
export const TOURNAMENT = [
  { round: 'QUARTER-FINAL', opponent: 'Ember Foxes', difficulty: 'street', kit: '#e2583e' },
  { round: 'SEMI-FINAL', opponent: 'Storm Cobras', difficulty: 'league', kit: '#7b5cff' },
  { round: 'THE FINAL', opponent: 'Golden Griffins', difficulty: 'thunder', kit: '#d4a017' },
];

// Apply one named upgrade between rounds: a small, visible buff.
export function applyUpgrade(state, name) {
  state.upgrades.push(name);
  if (name === 'Thunder Boots') state.buffs.shotSpeed += 40;
  if (name === 'Silk Gloves') state.buffs.keeperReact -= 20;
  if (name === 'Stamina Engine') state.buffs.stamina += 25;
  if (name === 'Crowd Roar') state.buffs.gaugeGain += 2;
  if (name === 'Aftertouch Fins') state.buffs.curve += 40;
  if (name === 'Long-Shot Scope') state.buffs.bankBonus += 1;
  if (name === 'Keeper Reflex') state.buffs.keeperReact -= 15;
  if (name === 'Press Battery') state.buffs.press += 1;
}
