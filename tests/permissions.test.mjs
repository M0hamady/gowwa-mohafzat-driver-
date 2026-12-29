import assert from 'node:assert/strict';
import test from 'node:test';
import {
  emptyPermissions, mergePermission, normalizePermissions,
  permissionNeedsAsk,
} from '../src/permissions-state.js';

test('permissions state covers location, notifications and camera', () => {
  assert.deepEqual(Object.keys(emptyPermissions()),
    ['location', 'notifications', 'camera']);
  assert.equal(normalizePermissions(null).location.status, 'unknown');
  assert.equal(normalizePermissions({ camera: { status: 'junk' } })
    .camera.status, 'unknown');
});

test('a permission is auto-asked once, then the local record stops re-asking', () => {
  const fresh = emptyPermissions().notifications;
  assert.equal(permissionNeedsAsk(fresh, 'prompt'), true);
  const asked = mergePermission(null, 'notifications', 'prompt',
    '2026-12-29T13:30:00.000Z', true).notifications;
  assert.equal(permissionNeedsAsk(asked, 'prompt'), false);
  assert.equal(permissionNeedsAsk(asked, 'denied'), false);
  assert.equal(permissionNeedsAsk(fresh, 'granted'), false);
  assert.equal(permissionNeedsAsk(fresh, 'unsupported'), false);
});

test('recording one permission keeps the others and the request time', () => {
  let state = mergePermission(null, 'location', 'granted',
    '2026-12-29T13:30:00.000Z', true);
  state = mergePermission(state, 'camera', 'denied',
    '2026-12-29T13:31:00.000Z', true);
  assert.equal(state.location.status, 'granted');
  assert.equal(state.location.requestedAt, '2026-12-29T13:30:00.000Z');
  assert.equal(state.camera.status, 'denied');
  // قياس لاحق من غير طلب ما يمسحش وقت الطلب الأصلي
  state = mergePermission(state, 'location', 'granted',
    '2026-12-29T14:00:00.000Z');
  assert.equal(state.location.requestedAt, '2026-12-29T13:30:00.000Z');
  assert.equal(state.location.checkedAt, '2026-12-29T14:00:00.000Z');
});
