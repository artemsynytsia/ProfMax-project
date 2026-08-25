const test = require('node:test');
const assert = require('node:assert/strict');
const { reminderWindow } = require('./visitReminders');

test('вікно починається за дві години попереду', () => {
  const now = new Date('2026-08-25T10:00:00.000Z');
  const { from } = reminderWindow(now);
  assert.equal(from.toISOString(), '2026-08-25T12:00:00.000Z');
});

test('вікно завширшки в один прохід планувальника', () => {
  const now = new Date('2026-08-25T10:00:00.000Z');
  const { from, to } = reminderWindow(now);
  assert.equal(to - from, 15 * 60 * 1000);
});

test('вікна двох сусідніх проходів не лишають щілини', () => {
  const first = reminderWindow(new Date('2026-08-25T10:00:00.000Z'));
  const second = reminderWindow(new Date('2026-08-25T10:15:00.000Z'));
  assert.equal(first.to.getTime(), second.from.getTime());
});
