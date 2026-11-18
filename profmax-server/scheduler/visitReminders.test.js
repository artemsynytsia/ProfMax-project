const test = require('node:test');
const assert = require('node:assert/strict');
const { reminderWindow } = require('./visitReminders');

test('вікно центроване на двох годинах попереду', () => {
  const now = new Date('2026-08-25T10:00:00.000Z');
  const { from, to } = reminderWindow(now);
  assert.equal(from.toISOString(), '2026-08-25T11:45:00.000Z');
  assert.equal(to.toISOString(), '2026-08-25T12:15:00.000Z');
});

test('виїзд рівно за дві години потрапляє у вікно', () => {
  const now = new Date('2026-08-25T10:00:00.000Z');
  const { from, to } = reminderWindow(now);
  const visit = new Date('2026-08-25T12:00:00.000Z');
  assert.ok(visit >= from && visit < to);
});

test('вікна сусідніх проходів перекриваються, а не стикуються', () => {
  const first = reminderWindow(new Date('2026-08-25T10:00:00.000Z'));
  const second = reminderWindow(new Date('2026-08-25T10:15:00.000Z'));
  assert.ok(second.from < first.to, 'між вікнами не має бути щілини');
});

test('щілини немає навіть коли прохід затримався на крок', () => {
  const first = reminderWindow(new Date('2026-08-25T10:00:00.000Z'));
  // Прохід «поплив»: замість 10:15 спрацював о 10:29.
  const late = reminderWindow(new Date('2026-08-25T10:29:00.000Z'));
  assert.ok(late.from < first.to, 'затриманий прохід не має лишати діри');
});
