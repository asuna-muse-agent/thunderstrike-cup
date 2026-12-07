// THUNDERSTRIKE CUP — commentary.js
// The broadcast ticker: one line at a time, plus event toasts. Original
// lines only — the DLS lesson is broadcast presentation, not their words.
export const LINES = {
  kickoff: [
    'KICK OFF AT STADION KILAT — THE THUNDERSTRIKE CUP IS UNDER WAY!',
    'THE FLOODLIGHTS ARE ON, THE CROWD IS UP — FOOTBALL!',
  ],
  thunder: [
    'THUNDERSTRIKE! THE BALL IS ON FIRE!',
    'HE HIT IT FROM DISTANCE — THE KEEPER NEVER HAD A CHANCE!',
  ],
  save: [
    'WHAT A SAVE! THE KEEPER READS IT LIKE A BOOK.',
    'CAUGHT CLEAN — NORMAL SHOTS DO NOT BEAT THIS KEEPER.',
  ],
  post: [
    'OFF THE WOODWORK! THE CROWD GASPS — SO CLOSE!',
    'CLANG! THE POST DENIES THEM!',
  ],
  miss: ['WIDE! THE GROAN ROLLS ROUND STADION KILAT.'],
  surge: ['HIGH PRESS WINS IT! SURGE — NEXT GOAL PAYS DOUBLE!'],
  tackle: ['CRUNCHING TACKLE — WON IT CLEAN!'],
};

export function pickLine(rng, key) {
  const arr = LINES[key] || LINES.kickoff;
  return arr[Math.floor(rng() * arr.length)];
}

// Draw the commentary ticker at the bottom of the screen.
export function drawTicker(ctx, text, time) {
  if (!text) return;
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(0, 668, 1280, 26);
  ctx.fillStyle = '#ffd34d';
  ctx.font = 'bold 15px Arial, sans-serif';
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText('🎙 ' + text, 16, 681);
}
