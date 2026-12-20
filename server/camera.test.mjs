import test from 'node:test';
import assert from 'node:assert/strict';
import { cameraErrorMessage, openCamera } from '../src/utils/camera.ts';

test('laptops fall back to any camera when a rear camera is absent', async () => {
  const calls = [];
  const devices = {
    getSupportedConstraints: () => ({ facingMode: true }),
    getUserMedia: async (constraints) => {
      calls.push(constraints);
      if (calls.length === 1) throw new DOMException('No rear camera', 'OverconstrainedError');
      return 'stream';
    },
  };
  assert.equal(await openCamera(devices, 'environment', true), 'stream');
  assert.equal(calls[0].video.facingMode.exact, 'environment');
  assert.equal(calls[1].video, true);
});

test('switching requests the selected camera and preserves permission errors', async () => {
  const devices = {
    getSupportedConstraints: () => ({ facingMode: true }),
    getUserMedia: async (constraints) => {
      assert.equal(constraints.video.facingMode.exact, 'user');
      throw new DOMException('Denied', 'NotAllowedError');
    },
  };
  await assert.rejects(openCamera(devices, 'user', false), { name: 'NotAllowedError' });
  assert.match(cameraErrorMessage(new DOMException('Denied', 'NotAllowedError')), /permission/i);
});
