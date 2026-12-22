import test from 'node:test';
import assert from 'node:assert/strict';
import { StairCamera } from '../src/client/stairCamera.ts';

test('escadas suavizam nos dois sentidos, com o mesmo tempo em diferentes FPS', () => {
  for (const fps of [30, 60, 120]) {
    for (const delta of [-0.2, 0.2]) {
      const camera = new StairCamera();
      assert.equal(camera.height(1, true, 1/fps), 1);
      for (let frame = 1; frame <= fps/2; frame++) {
        const y = camera.height(1 + delta, true, 1/fps);
        const fraction = (y - 1) / delta;
        assert.ok(Math.abs(fraction - (1 - Math.exp(-frame / (fps * 0.055)))) < 1e-6);
      }
    }
  }
});

test('saltos, quedas e reposicionamentos zeram a compensação dos degraus', () => {
  const camera = new StairCamera();
  for (let i = 0; i < 8; i++) {
    const y = i * 0.2;
    assert.ok(y - camera.height(y, true, 1/60) <= 0.221);
  }
  assert.equal(camera.height(1.5, false, 1/60), 1.5);
  assert.equal(camera.height(1.4, true, 1/60), 1.4);
  assert.equal(camera.height(0, true, 1/60), 0);
});
