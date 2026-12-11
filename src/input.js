// Keyboard input (DOM). Maps Arrow keys and WASD to movement, Enter/Space
// to an edge-triggered `start` flag that is true for exactly one read per press,
// and (v2) M to an edge-triggered `mute` (also reported at once through onMute,
// so muting works on every screen, even when no game step runs).

// KeyboardEvent.code values, so WASD works the same on any keyboard layout position.
const DIRECTION_KEYS = {
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
};
const START_KEYS = new Set(['Enter', 'NumpadEnter', 'Space']);
const MUTE_KEY = 'KeyM';
// Keys whose default browser action (page scrolling) must be blocked.
const NO_SCROLL_KEYS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space']);

/**
 * Start listening to the keyboard.
 * @param {EventTarget} target Usually `window`.
 * @param {{ onMute?: () => void }} [options] onMute runs once per M press.
 * @returns {{ read(): {up:boolean,down:boolean,left:boolean,right:boolean,start:boolean,mute:boolean}, dispose(): void }}
 */
export function createInput(target = window, options = {}) {
  // Held keys are tracked per key code, not per direction, so with both KeyA
  // and ArrowLeft held, releasing one of them keeps the cat moving left.
  const pressed = new Set();
  let startPressed = false;
  let mutePressed = false;

  function onKeyDown(e) {
    if (NO_SCROLL_KEYS.has(e.code)) e.preventDefault();
    if (DIRECTION_KEYS[e.code]) pressed.add(e.code);
    // Ignore auto-repeat so holding Enter does not start several rounds.
    if (START_KEYS.has(e.code) && !e.repeat) startPressed = true;
    if (e.code === MUTE_KEY && !e.repeat) {
      mutePressed = true;
      if (options.onMute) options.onMute();
    }
  }

  function onKeyUp(e) {
    if (NO_SCROLL_KEYS.has(e.code)) e.preventDefault();
    pressed.delete(e.code);
  }

  // Releasing keys while the window is unfocused would leave them "stuck".
  function onBlur() {
    pressed.clear();
  }

  target.addEventListener('keydown', onKeyDown);
  target.addEventListener('keyup', onKeyUp);
  target.addEventListener('blur', onBlur);

  return {
    /** Current input for one game step. Consumes a pending start press. */
    read() {
      const input = { up: false, down: false, left: false, right: false, start: startPressed, mute: mutePressed };
      for (const code of pressed) input[DIRECTION_KEYS[code]] = true;
      startPressed = false;
      mutePressed = false;
      return input;
    },
    dispose() {
      target.removeEventListener('keydown', onKeyDown);
      target.removeEventListener('keyup', onKeyUp);
      target.removeEventListener('blur', onBlur);
    },
  };
}
