// input.js — keyboard and mouse, normalised for the match loop. Keys are
// lower-cased; Space passes, J shoots, Tab switches, Shift sprints. A click on
// the pitch moves the controlled player there; a click on a teammate passes
// to them. Input never touches the sim directly: the loop consumes intents.

export function createInput(canvas) {
  const input = {
    keys: new Set(),
    mouse: { x: 0, y: 0, inside: false },
    clicked: null, // { x, y } in canvas coords, consumed once by the loop
    activity: false, // any key or click yet: wakes the human player
    _pressed: new Set(), // edge-triggered keys, consumed once

    anyActivity() {
      return input.activity;
    },
    // True once per physical press, then consumed: no auto-repeat passes.
    consume(key) {
      if (input._pressed.has(key)) {
        input._pressed.delete(key);
        return true;
      }
      return false;
    },
  };

  const toCanvas = (e) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  window.addEventListener('keydown', (e) => {
    const key = e.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ', 'tab'].includes(key)) {
      e.preventDefault();
    }
    if (!e.repeat) input._pressed.add(key === ' ' ? ' ' : key);
    input.keys.add(key);
    input.activity = true;
  });
  window.addEventListener('keyup', (e) => {
    input.keys.delete(e.key.toLowerCase());
  });
  window.addEventListener('blur', () => {
    input.keys.clear();
  });

  canvas.addEventListener('mousemove', (e) => {
    input.mouse = { ...toCanvas(e), inside: true };
  });
  canvas.addEventListener('mouseleave', () => {
    input.mouse.inside = false;
  });
  canvas.addEventListener('mousedown', (e) => {
    input.clicked = toCanvas(e);
    input.activity = true;
  });

  return input;
}
