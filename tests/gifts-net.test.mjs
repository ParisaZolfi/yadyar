// باگ: در سوابق کادو معلوم نبود جمع خالص کجاست
import test from 'node:test';
import assert from 'node:assert/strict';
import { netOf, brief } from '../www/js/gifts.js';

test('گرفته بیشتر از داده', () => assert.deepEqual(netOf(5e6, 2e6), { value: 3e6, dir: 'in' }));
test('داده بیشتر از گرفته', () => assert.deepEqual(netOf(1e6, 4e6), { value: 3e6, dir: 'out' }));
test('برابر', () => assert.deepEqual(netOf(2e6, 2e6), { value: 0, dir: 'even' }));
test('ورودی نامعتبر صفر حساب می‌شود', () => assert.deepEqual(netOf(undefined, 1e6), { value: 1e6, dir: 'out' }));

test('مبلغ خلاصه', () => { assert.equal(brief(12500000), '۱۲٫۵ میلیون تومان'); assert.equal(brief(85000), '۸۵٬۰۰۰ تومان'); assert.equal(brief(2e9), '۲ میلیارد تومان'); });
