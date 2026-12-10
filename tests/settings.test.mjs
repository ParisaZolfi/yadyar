import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeSettings, resolveTheme, channelIdFor, DEFAULT_SETTINGS, SOUNDS } from '../www/js/settings.js';

test('مقدار پیش‌فرض', () => assert.deepEqual(normalizeSettings(null), DEFAULT_SETTINGS));
test('مقدار نامعتبر یا خراب به پیش‌فرض برمی‌گردد', () => {
  assert.deepEqual(normalizeSettings({ theme: 'neon', font: 5, sound: '__proto__' }), DEFAULT_SETTINGS);
  assert.deepEqual(normalizeSettings('x'), DEFAULT_SETTINGS);
});
test('مقدار معتبر حفظ می‌شود', () => {
  assert.deepEqual(normalizeSettings({ theme: 'dark', font: 'system', sound: 'bell' }), { theme: 'dark', font: 'system', sound: 'bell' });
});
test('تم خودکار از تنظیم گوشی پیروی می‌کند', () => {
  assert.equal(resolveTheme('system', true), 'dark'); assert.equal(resolveTheme('system', false), 'light');
  assert.equal(resolveTheme('dark', false), 'dark'); assert.equal(resolveTheme('light', true), 'light');
});
test('صدای پیش‌فرض گوشی کانال اختصاصی ندارد؛ بقیه دارند', () => {
  assert.equal(channelIdFor('system'), null); assert.equal(channelIdFor('nope'), null);
  for (const k of Object.keys(SOUNDS)) if (k !== 'system') assert.equal(channelIdFor(k), 'yadyar_snd2_' + k);
});
