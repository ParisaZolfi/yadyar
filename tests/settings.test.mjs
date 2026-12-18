import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeSettings, resolveTheme, channelIdFor, DEFAULT_SETTINGS, SOUNDS } from '../www/js/settings.js';

test('مقدار پیش‌فرض', () => assert.deepEqual(normalizeSettings(null), DEFAULT_SETTINGS));
test('مقدار نامعتبر یا خراب به پیش‌فرض برمی‌گردد', () => {
  assert.deepEqual(normalizeSettings({ theme: 'neon', font: 5, sound: '__proto__' }), DEFAULT_SETTINGS);
  assert.deepEqual(normalizeSettings('x'), DEFAULT_SETTINGS);
});
test('مقدار معتبر حفظ می‌شود', () => {
  assert.deepEqual(normalizeSettings({ theme: 'dark', font: 'system', sound: 'bell', name: '  مریم ', elder: true }), { theme: 'dark', font: 'system', sound: 'bell', name: 'مریم', elder: true, water: true });
});
test('تم خودکار از تنظیم گوشی پیروی می‌کند', () => {
  assert.equal(resolveTheme('system', true), 'dark'); assert.equal(resolveTheme('system', false), 'light');
  assert.equal(resolveTheme('dark', false), 'dark'); assert.equal(resolveTheme('light', true), 'light');
});
test('هر صدا کانال اختصاصی دارد؛ صدای ناشناخته ندارد', () => {
  assert.equal(channelIdFor('nope'), null); assert.equal(channelIdFor('__proto__'), null);
  for (const k of Object.keys(SOUNDS)) assert.equal(channelIdFor(k), 'yadyar_snd2_' + k);
});
test('نام و حالت سالمند: ورودی خراب امن است', () => {
  assert.equal(normalizeSettings({ name: '<b>x</b>'.repeat(20) }).name.includes('<'), false);
  assert.equal(normalizeSettings({ name: 5 }).name, ''); assert.equal(normalizeSettings({ elder: 'yes' }).elder, false);
  assert.equal(normalizeSettings({ name: 'a'.repeat(99) }).name.length, 30);
});

test('یادآوری آب: پیش‌فرض روشن و فقط false صریح آن را خاموش می‌کند', () => {
  assert.equal(normalizeSettings(null).water, true); assert.equal(normalizeSettings({ water: false }).water, false); assert.equal(normalizeSettings({ water: 0 }).water, true);
});
