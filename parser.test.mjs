import test from 'node:test';
import assert from 'node:assert/strict';
import { parseVoicePaymentText } from './parser.js';

test('parses single-item demo phrase: "Pay 100 rupees for biscuits"', () => {
  const res = parseVoicePaymentText('Pay 100 rupees for biscuits');
  assert.equal(res.totalAmount, 100);
  assert.equal(res.formattedAmount, '100');
  assert.equal(res.description, 'Biscuits');
  assert.deepEqual(res.items, [{ amount: 100, label: 'Biscuits' }]);
});

test('parses multi-item demo phrase: "pay 10 for biscut and 30 for milk"', () => {
  const res = parseVoicePaymentText('pay 10 for biscut and 30 for milk');
  assert.equal(res.totalAmount, 40);
  assert.equal(res.formattedAmount, '40');
  assert.equal(res.description, 'Biscut (₹10), Milk (₹30)');
  assert.deepEqual(res.items, [
    { amount: 10, label: 'Biscut' },
    { amount: 30, label: 'Milk' },
  ]);
});

test('parses three items with decimals and currency symbols', () => {
  const res = parseVoicePaymentText('pay ₹15.50 for tea, 20 rs for samosa and 4.50 for candy');
  assert.equal(res.totalAmount, 40);
  assert.equal(res.formattedAmount, '40');
  assert.equal(res.description, 'Tea (₹15.5), Samosa (₹20), Candy (₹4.5)');
});

test('parses simple number words', () => {
  const res = parseVoicePaymentText('Pay fifty rupees for bread');
  assert.equal(res.totalAmount, 50);
  assert.equal(res.description, 'Bread');
});

test('handles amount-only phrase cleanly', () => {
  const res = parseVoicePaymentText('Pay 250 rupees');
  assert.equal(res.totalAmount, 250);
  assert.equal(res.formattedAmount, '250');
  assert.equal(res.description, '');
});
