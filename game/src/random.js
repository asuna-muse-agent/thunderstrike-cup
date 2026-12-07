// THUNDERSTRIKE CUP — random.js
// Deterministic seeded RNG (mulberry32). Same seed + same inputs = same
// match, so `?seed=` replays byte-identical and main.ts runs deterministically.
export function makeRng(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashSeed(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

// Standard-ish normal: sum of 6 uniforms minus 3 (mean 0, sigma ~1, range [-3, 3]).
export function normal01(rng) {
  return rng() + rng() + rng() + rng() + rng() + rng() - 3;
}
