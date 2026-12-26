import assert from 'node:assert/strict';
import test from 'node:test';
import {
  defaultTrip, loadingStopIds, nextStepFor, normalizePhone, seatRows,
  seatSummary, stopKind, tripsFromHome, validateWalkIn,
} from '../src/logic.js';

const stops = [
  { id: 11, station_id: 1, sequence: 1, station_name: 'نادي النرجس — كارما 1', planned_departure_at: '2026-12-27T14:00:00Z', can_board: true },
  { id: 12, station_id: 2, sequence: 2, station_name: 'مسجد الياسمين — كارما 2', planned_arrival_at: '2026-12-27T14:20:00Z', planned_departure_at: '2026-12-27T14:30:00Z', can_board: true },
  { id: 13, station_id: 3, sequence: 3, station_name: 'بنها', can_board: false, can_alight: true },
  { id: 14, station_id: 4, sequence: 4, station_name: 'طنطا', can_board: false, can_alight: true },
];

test('normalizePhone handles Arabic digits and +20', () => {
  assert.equal(normalizePhone('٠١٠١٢٣٤٥٦٧٨'), '01012345678');
  assert.equal(normalizePhone('+20 101 234 5678'), '01012345678');
});

test('defaultTrip is first existing trip', () => {
  const home = { next_trip: { id: 9 }, upcoming: [{ id: 10 }] };
  assert.equal(defaultTrip(home).id, 9);
  assert.deepEqual(tripsFromHome(home).map((t) => t.id), [9, 10]);
});

test('boarding step says vehicle present for loading', () => {
  const trip = { id: 1, status: { code: 'published' }, stops };
  const step = nextStepFor(trip);
  assert.equal(step.action, 'start_boarding');
  assert.equal(step.label, 'العربية موجودة لتحميل الركاب');
  assert.match(step.notify, /العربية موجودة لتحميل الركاب/);
});

test('loading stations only get movement buttons', () => {
  const trip = { id: 1, status: { code: 'departed' }, stops, reservations: [] };
  assert.equal(loadingStopIds(trip).has('1'), true);
  assert.equal(loadingStopIds(trip).has('2'), true);
  assert.equal(loadingStopIds(trip).has('3'), false);
  assert.equal(stopKind(trip, stops[2]), 'pass');
  // after leaving first stop, next button is arrived at Yasmin mosque
  const departed = {
    ...trip,
    stops: stops.map((s, i) => (i === 0
      ? { ...s, actual_departure_at: '2026-12-27T14:05:00Z' } : s)),
  };
  const step = nextStepFor(departed);
  assert.equal(step.action, 'arrived_stop');
  assert.equal(step.station_id, 2);
  assert.match(step.label, /وصلت مسجد الياسمين/);
  assert.equal(step.sendsLocation, true);
});

test('seatRows draws 14 as benches of three', () => {
  const seats = Array.from({ length: 14 }, (_, i) => ({
    id: i + 1, label: String(i + 1), state: { code: 'free' },
  }));
  const rows = seatRows({
    vehicle: { capacity: 14 }, layout: { layout_kind: 'microbus_14' },
    seats, seats_total: 14,
  });
  assert.deepEqual(rows.map((r) => r.filter((c) => c.type === 'seat').length),
    [2, 3, 3, 3, 3]);
});

test('seatRows draws minibus two plus aisle plus two', () => {
  const seats = Array.from({ length: 28 }, (_, i) => ({
    id: i + 1, label: String(i + 1), state: { code: 'free' },
  }));
  const rows = seatRows({
    vehicle: { capacity: 28 }, layout: { layout_kind: 'minibus_28' },
    seats, seats_total: 28,
  });
  assert.equal(rows.length, 8);
  assert.equal(rows[1][2].type, 'aisle');
  assert.equal(rows.slice(1).every(
    (r) => r.filter((c) => c.type === 'seat').length === 4), true);
});

test('seatSummary separates paid and cash due', () => {
  const trip = {
    seats: [
      { id: 1, state: { code: 'reserved' }, active_booking: { payment_method: { code: 'online' }, payment_status: { code: 'paid' } } },
      { id: 2, state: { code: 'reserved' }, active_booking: { payment_method: { code: 'cash' }, payment_status: { code: 'cash_due' } } },
      { id: 3, state: { code: 'free' } },
    ],
  };
  const summary = seatSummary(trip);
  assert.equal(summary.paidOnline, 1);
  assert.equal(summary.cashDue, 1);
  assert.equal(summary.free, 1);
});

test('walk-in validation requires destination, payment, phone', () => {
  assert.equal(validateWalkIn({}).length, 3);
  assert.equal(validateWalkIn({
    destination_stop_id: 4, payment_method: 'cash', phone: '01012345678',
  }).length, 0);
});
