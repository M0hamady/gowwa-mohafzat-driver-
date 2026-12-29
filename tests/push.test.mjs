import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PUSH_APP, PUSH_CHANNEL, pushStateLabel, pushTargetRoute,
  pushTestMessage, vapidKeyBytes,
} from '../src/push-state.js';

test('driver push has its own server identity and channel', () => {
  assert.equal(PUSH_APP, 'mohafzat-driver');
  assert.equal(PUSH_CHANNEL, 'mohafzat_driver');
  assert.equal(pushTargetRoute('/mohafzat/driver/alerts/7'), 'alerts');
});

test('vapid key decodes only a 65-byte point', () => {
  const raw = Buffer.alloc(65, 4).toString('base64url');
  const bytes = vapidKeyBytes(raw, (text) => Buffer.from(text, 'base64').toString('binary'));
  assert.equal(bytes.length, 65);
  assert.equal(vapidKeyBytes('short', (text) => Buffer.from(text, 'base64').toString('binary')), null);
});

test('push test message counts web and native honestly', () => {
  assert.match(pushTestMessage({ total_devices: 0 }), /مفيش جهاز/);
  assert.match(pushTestMessage({
    total_devices: 2,
    web_push: { accepted: 0 }, mobile_push: { accepted: 1 },
  }), /اتبعتت لجهازك/);
  assert.match(pushTestMessage({
    total_devices: 1,
    web_push: { accepted: 0 }, mobile_push: { accepted: 0 },
  }), /ما وصلتش/);
});

test('push state label names the real blocker', () => {
  assert.match(pushStateLabel({ enabled: true }), /شغالة/);
  assert.match(pushStateLabel({ permission: 'denied' }), /مقفول/);
  assert.match(pushStateLabel({ ios: true, standalone: false }), /للشاشة الرئيسية/);
  assert.match(pushStateLabel({ supported: true, serverEnabled: false }), /السيرفر/);
});
