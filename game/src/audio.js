// THUNDERSTRIKE CUP — audio.js
// All sound is synthesised WebAudio (kick, whistle, crowd, goal stinger,
// win/lose stingers). No audio files, no network. Created lazily on the
// first user gesture so autoplay policies never block the game.
export function createAudio() {
  let ctx = null; let master = null; let muted = false;
  let crowdNodes = null;

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC(); master = ctx.createGain(); master.gain.value = 0.5;
      master.connect(ctx.destination);
    } catch { return false; }
    return true;
  }

  function tone(freq, dur, type, vol, slideTo) {
    if (!ctx || muted) return;
    const o = ctx.createOscillator(); const g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, ctx.currentTime);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + dur);
    g.gain.setValueAtTime(vol, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    o.connect(g); g.connect(master); o.start(); o.stop(ctx.currentTime + dur);
  }

  function noise(dur, vol, filterFreq) {
    if (!ctx || muted) return;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource(); src.buffer = buf;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = filterFreq;
    const g = ctx.createGain(); g.gain.value = vol;
    src.connect(f); f.connect(g); g.connect(master); src.start();
  }

  // A looping crowd bed: filtered noise that swells with excitement 0..1.
  function startCrowd() {
    if (!ctx || crowdNodes) return;
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 500; f.Q.value = 0.6;
    const g = ctx.createGain(); g.gain.value = 0.03;
    src.connect(f); f.connect(g); g.connect(master); src.start();
    crowdNodes = { src, g };
  }

  return {
    unlock() { if (ensure()) startCrowd(); },
    setCrowd(level) { if (crowdNodes && !muted) crowdNodes.g.gain.value = 0.02 + level * 0.06; },
    toggleMute() { muted = !muted; if (master) master.gain.value = muted ? 0 : 0.5; return muted; },
    kick(power) { if (!ensure()) return; noise(0.08, 0.25 + power * 0.3, 900); tone(120, 0.09, 'sine', 0.4, 55); },
    pass() { if (!ensure()) return; noise(0.05, 0.12, 1400); },
    tackle() { if (!ensure()) return; noise(0.12, 0.25, 500); },
    whistle(times) { if (!ensure()) return; for (let i = 0; i < times; i += 1) setTimeout(() => tone(2350, 0.28, 'square', 0.12), i * 320); },
    roar() { if (!ensure()) return; noise(1.6, 0.5, 1200); tone(220, 0.5, 'sawtooth', 0.08, 440); },
    groan() { if (!ensure()) return; noise(0.9, 0.3, 500); tone(160, 0.7, 'sawtooth', 0.06, 90); },
    ooh() { if (!ensure()) return; noise(0.5, 0.22, 900); tone(330, 0.4, 'sine', 0.08, 520); },
    // V4: the post rattles — a metallic clang.
    post() { if (!ensure()) return; tone(1244, 0.25, 'square', 0.12, 1180); tone(830, 0.3, 'square', 0.08, 790); noise(0.12, 0.2, 3200); },
    goalStinger() {
      if (!ensure()) return;
      [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.35, 'triangle', 0.22), i * 110));
    },
    winStinger() {
      if (!ensure()) return;
      [523, 659, 784, 1047, 1319].forEach((f, i) => setTimeout(() => tone(f, 0.4, 'triangle', 0.2), i * 130));
    },
    loseStinger() {
      if (!ensure()) return;
      [392, 330, 262, 196].forEach((f, i) => setTimeout(() => tone(f, 0.4, 'triangle', 0.18), i * 150));
    },
    thunder() { if (!ensure()) return; noise(0.5, 0.5, 300); tone(90, 0.5, 'sawtooth', 0.3, 40); },
  };
}
