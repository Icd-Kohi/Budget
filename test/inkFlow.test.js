import test from 'node:test';
import assert from 'node:assert/strict';
import { createFlow } from '../src/lib/inkFlow.js';

test('a local disturbance changes the moving current after the pointer leaves', (t) => {
  // The renderer only needs the RGBA buffer when running without a browser.
  globalThis.ImageData = class {
    constructor(width, height) {
      this.data = new Uint8ClampedArray(width * height * 4);
    }
  };
  t.after(() => delete globalThis.ImageData);
  const baseline = createFlow(480, 160);
  const stirred = createFlow(480, 160);
  const initial = baseline.render().data.slice();
  assert.deepEqual(stirred.render().data, initial);
  stirred.disturb(60, 100, 1.2);
  const disturbed = stirred.render().data;
  let changed = 0;
  for (let i = 3; i < initial.length; i += 4) {
    if (disturbed[i] !== initial[i]) {
      changed++;
      assert.ok((i >> 2) % 480 < 100);
    }
  }
  assert.ok(changed > 100);
  for (let i = 0; i < 60; i++) {
    baseline.advance(1 / 60);
    stirred.advance(1 / 60);
  }
  const moving = baseline.render().data;
  assert.notDeepEqual(moving, initial);
  assert.notDeepEqual(stirred.render().data, moving);
});
