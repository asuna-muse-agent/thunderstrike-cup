// THUNDERSTRIKE CUP — input.js
// Keyboard + mouse, read at the START of each fixed tick (sub-30 ms latency).
// No input buffering beyond one tick. Mouse aim = vector shooter -> cursor.
export function createInput(canvas) {
  const keys = new Set();
  const input = {
    moveX: 0, moveY: 0, sprint: false, dashQueued: false,
    mouseX: 640, mouseY: 360, mouseDown: false,
    passPressed: false, shootHeld: false, shootReleased: false, shootPower: 0,
    specialHeld: false, tacklePressed: false,
    pausePressed: false, mutePressed: false, restartPressed: false,
    anyPressed: false, lastKey: '',
  };
  let lastDirTap = 0; let lastDir = '';
  let shootStart = 0;

  function keyDir(code) {
    if (code === 'KeyA' || code === 'ArrowLeft') return 'L';
    if (code === 'KeyD' || code === 'ArrowRight') return 'R';
    if (code === 'KeyW' || code === 'ArrowUp') return 'U';
    if (code === 'KeyS' || code === 'ArrowDown') return 'D';
    return '';
  }

  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    keys.add(e.code);
    input.anyPressed = true; input.lastKey = e.code;
    const d = keyDir(e.code);
    if (d) {
      const now = performance.now();
      if (d === lastDir && now - lastDirTap < 260) input.dashQueued = true;
      lastDir = d; lastDirTap = now;
    }
    if (e.code === 'Space') { input.passPressed = true; e.preventDefault(); }
    if (e.code === 'KeyJ') { input.shootHeld = true; shootStart = performance.now(); }
    if (e.code === 'KeyL') input.specialHeld = true;
    if (e.code === 'KeyK') input.tacklePressed = true;
    if (e.code === 'KeyP') input.pausePressed = true;
    if (e.code === 'KeyM') input.mutePressed = true;
    if (e.code === 'KeyR') input.restartPressed = true;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  });
  window.addEventListener('keyup', (e) => {
    keys.delete(e.code);
    if (e.code === 'KeyJ' && input.shootHeld) {
      input.shootHeld = false; input.shootReleased = true;
      input.shootPower = Math.min(1, (performance.now() - shootStart) / 700);
    }
    if (e.code === 'KeyL') input.specialHeld = false;
  });
  canvas.addEventListener('mousemove', (e) => {
    const r = canvas.getBoundingClientRect();
    input.mouseX = ((e.clientX - r.left) / r.width) * 1280;
    input.mouseY = ((e.clientY - r.top) / r.height) * 720;
  });
  canvas.addEventListener('mousedown', (e) => {
    input.mouseDown = true;
    if (e.button === 0) input.passPressed = true;
    if (e.button === 2) { input.shootHeld = true; shootStart = performance.now(); }
  });
  window.addEventListener('mouseup', (e) => {
    input.mouseDown = false;
    if (e.button === 2 && input.shootHeld) {
      input.shootHeld = false; input.shootReleased = true;
      input.shootPower = Math.min(1, (performance.now() - shootStart) / 700);
    }
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  // Called at the start of every fixed tick: fold raw keys into a move vector.
  input.poll = function poll() {
    let x = 0; let y = 0;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) x -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) x += 1;
    if (keys.has('KeyW') || keys.has('ArrowUp')) y -= 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) y += 1;
    if (x !== 0 && y !== 0) { x *= 0.7071; y *= 0.7071; } // diagonal x0.707
    input.moveX = x; input.moveY = y;
    input.sprint = keys.has('ShiftLeft') || keys.has('ShiftRight');
  };

  // Edge-triggered flags are consumed once per tick by the match.
  input.consumeEdges = function consumeEdges() {
    const e = {
      pass: input.passPressed, shoot: input.shootReleased, shootPower: input.shootPower,
      tackle: input.tacklePressed, dash: input.dashQueued,
      pause: input.pausePressed, mute: input.mutePressed, restart: input.restartPressed,
    };
    input.passPressed = false; input.shootReleased = false; input.shootPower = 0;
    input.tacklePressed = false; input.dashQueued = false;
    input.pausePressed = false; input.mutePressed = false; input.restartPressed = false;
    return e;
  };
  return input;
}

// Headless / scripted input for the ?shot= scenes and the Node gate tests:
// the same shape the match consumes, driven by a script instead of keys.
export function scriptedInput() {
  return {
    moveX: 0, moveY: 0, sprint: false, specialHeld: false,
    mouseX: 640, mouseY: 360, mouseDown: false,
    poll() {}, consumeEdges() {
      return { pass: false, shoot: false, shootPower: 0, tackle: false, dash: false, pause: false, mute: false, restart: false };
    },
  };
}
