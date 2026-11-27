import { deepEqual, equal, throws } from 'node:assert/strict';
import { test } from 'node:test';
import { FixtureError, press } from '../src/index.ts';

test('scrubs leaves and retains rows in their original order', () => {
  const input = [
    { id: 'a', count: 1, enabled: true },
    { id: 'b', count: 2, enabled: false },
    { id: 'c', count: null, enabled: true },
    { id: 'd', enabled: true },
  ];

  const { fixture, report } = press(input);

  deepEqual(fixture, [
    { id: '[string]', count: 0, enabled: false },
    { id: '[string]', count: null, enabled: false },
    { id: '[string]', enabled: false },
  ]);
  equal(report.inputArrayItems, 4);
  equal(report.outputArrayItems, 3);
  equal(report.removedArrayItems, 1);
  equal(report.inputNodes, 16);
  equal(report.outputNodes, 12);
  equal(input[0].id, 'a');
});

test('nested shapes ignore key order, row order and repeated variants', () => {
  const input = [
    { items: [{ a: 1, b: 'x' }, { b: 'y', a: 2 }, null] },
    { items: [null, { a: 3, b: 'z' }] },
    { items: [] },
    { items: [{ a: false, b: 's' }] },
  ];

  deepEqual(press(input).fixture, [
    { items: [{ a: 0, b: '[string]' }, null] },
    { items: [] },
    { items: [{ a: false, b: '[string]' }] },
  ]);
});

test('kept scalar values distinguish otherwise equal rows', () => {
  const input = { orders: [
    { status: 'paid', email: 'buyer@example.test' },
    { status: 'refunded', email: 'buyer2@example.test' },
    { status: 'paid', email: 'buyer3@example.test' },
  ] };

  const { fixture, report } = press(input, { keep: ['/orders/*/status'] });

  deepEqual(fixture.orders, [
    { status: 'paid', email: '[string]' },
    { status: 'refunded', email: '[string]' },
  ]);
  deepEqual(report.selectors, [{ selector: '/orders/*/status', matches: 3 }]);
});

test('kept values survive deduplication at each ancestor array', () => {
  const input = [[{ status: 'paid' }], [{ status: 'paid' }, { status: 'paid' }], [{ status: 'failed' }]];
  const options = { keep: ['/*/*/status'] };
  const output = press(input, options).fixture;

  deepEqual(output, [[{ status: 'paid' }], [{ status: 'failed' }]]);
  deepEqual(press(output, options).fixture, output);
});

test('keeps the first N witnesses without regrouping their order', () => {
  deepEqual(press([1, 'a', 2, 'b', 3, null], { samples: 2, preserveValues: true }).fixture,
    [1, 'a', 2, 'b', null]);
});

test('supports escaped slash, tilde, literal star, and empty keys', () => {
  const input = { 'a/b': { '~': { '*': { '': 'public enum' } } } };
  deepEqual(press(input, { keep: ['/a~1b/~0/~2/'] }).fixture, input);
  equal(press('chosen', { keep: [''] }).fixture, 'chosen');
});

test('fails closed when selectors do not match scalar leaves', () => {
  throws(() => press({ rows: [{ name: 'secret' }] }, { keep: ['/rows/0/name'] }), /No scalar matched/);
  throws(() => press({ rows: [] }, { keep: ['/rows'] }), /matched an object or array/);
  throws(() => press({}, { keep: ['/bad~9'] }), /literal \* key/);
  throws(() => press([], { samples: 0 }), /1 to 20/);
});

test('treats __proto__ as a regular JSON key', () => {
  const input = JSON.parse('{"__proto__":{"private":"x"},"constructor":123}');
  const { fixture } = press(input);

  equal(Object.getPrototypeOf(fixture), Object.prototype);
  equal(Object.hasOwn(fixture, '__proto__'), true);
  deepEqual(fixture.__proto__, { private: '[string]' });
  equal(fixture.constructor, 0);
});

test('rejects non-JSON values and excessively deep input', () => {
  throws(() => press(Infinity), FixtureError);
  throws(() => press(new Date()), FixtureError);
  let nested = null;
  for (let index = 0; index < 201; index += 1) nested = [nested];
  throws(() => press(nested), /nesting depth/);
});
