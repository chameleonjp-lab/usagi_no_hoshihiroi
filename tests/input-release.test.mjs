// Offline regression tests for the input module. Only capture listeners see a stopped event.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../src/core/input.js', import.meta.url), 'utf8')
  .replace(/^import .*;$/gm, '').replace(/^export /gm, '');
function target() {
  const handlers = [], classes = new Set();
  return {
    style: {}, firstElementChild: { style: {} },
    classList: {
      add: k => classes.add(k), remove: (...names) => names.forEach(k => classes.delete(k)),
      toggle: (k, on) => on ? classes.add(k) : classes.delete(k), contains: k => classes.has(k),
    },
    setPointerCapture() { throw Error('no capture'); },
    addEventListener(type, fn, opts) { handlers.push([type, fn, opts === true || opts?.capture]); },
    send(type, id, x = 10, captureOnly = false, inside = true) {
      const event = { type, pointerId: id, clientX: x, clientY: 30, pointerType: 'touch', button: 0,
        preventDefault() {}, stopPropagation() {}, composedPath: () => inside ? [pad] : [] };
      for (const [kind, fn, capture] of handlers) if (type === kind && (!captureOnly || capture)) fn(event);
    },
  };
}
const pad = target();

test('off-target end, lost capture and rotation clear drag without a jump', () => {
  const win = target(), stick = target();
  const Input = runInNewContext(source + '\nInput', { window: win, addEventListener: win.addEventListener, performance });
  const input = new Input(pad, stick);
  input.enabled = true;
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture', 'orientationchange', 'pagehide']) {
    pad.send('pointerdown', 1);
    pad.send('pointermove', 1, 100);
    win.send('pointerup', 2, 10, true);
    assert.ok(input.read(12).x > 0);
    win.send(type, 1, 10, type.startsWith('pointer') || type.startsWith('lost'), false);
    assert.equal(input.id, null);
    assert.equal(input.read(0).x, 0);
    assert.equal(stick.classList.contains('on'), false);
  }
  pad.send('pointerdown', 3);
  win.send('pointerup', 3, 10, true, false);
  assert.equal(input.read(.1).jump, false);
  pad.send('pointerdown', 4);
  win.send('pointerup', 4, 10, true);
  assert.equal(input.read(.1).jump, true);
  assert.equal(input.read(.1).jump, false);
  pad.send('pointerdown', 5);
  pad.send('pointerdown', 6);
  assert.equal(input.read(.1).jump, true);
  assert.equal(input.id, 5);
  input.reset();
  assert.equal(input.id, null);
});
