import assert from 'node:assert/strict';
import test from 'node:test';
import {
  defaultTrip, destinationStops, loadingStopIds, nextStepFor, normalizePhone, seatRows,
  seatActionLocked, seatCanAlight, seatNeedsPaymentLink, seatPaymentTracking, seatSummary, shouldSendLocation, stopKind, storageKeyFor,
  tripsFromHome,
  validSavedSession,
  validateWalkIn,
} from '../src/logic.js';
import { createGetCache } from '../src/cache.js';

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
  // الترتيب المادي من الشمال لليمين: السواق شمال، جنبه 1 و2،
  // والباب يمين؛ وكل كنبة ورا أرقامها طالعة والفاضي ناحية الباب.
  // الرسم بيحترم ده بـ direction: 'ltr' على جسم العربية في components.
  assert.deepEqual(rows[0].map((c) => c.type === 'seat' ? c.seat.label : c.type),
    ['driver', '1', '2', 'door']);
  assert.deepEqual(rows[1].map((c) => c.type === 'seat' ? c.seat.label : c.type),
    ['3', '4', '5', 'empty']);
  assert.deepEqual(rows[4].map((c) => c.type === 'seat' ? c.seat.label : c.type),
    ['12', '13', '14', 'empty']);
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

test('saved login keys: web keeps old key, native key is SecureStore-safe', () => {
  // الويب: نفس المفتاح القديم عشان جلسة محفوظة ما تضيعش بالتحديث
  assert.equal(storageKeyFor('session', false), 'gowwa-driver:session');
  assert.equal(storageKeyFor('lastPhone', false), 'gowwa-driver:lastPhone');
  // الموبايل: SecureStore بيرفض «:» — المفتاح لازم يعدي قاعدته
  for (const key of ['session', 'lastPhone', 'route', 'tripId']) {
    assert.match(storageKeyFor(key, true), /^[\w.-]+$/);
  }
});

test('validSavedSession restores a saved login and drops junk', () => {
  assert.deepEqual(validSavedSession({ access: 'a', refresh: 'r' }),
    { access: 'a', refresh: 'r' });
  assert.deepEqual(validSavedSession({ access: 'a' }),
    { access: 'a', refresh: null });
  assert.equal(validSavedSession(null), null);
  assert.equal(validSavedSession({}), null);
  assert.equal(validSavedSession({ access: '' }), null);
  assert.equal(validSavedSession('a'), null);
});

test('destinationStops hides a boarding-only stop (Yasmin outbound)', () => {
  const trip = { stops: [
    { id: 21, station_id: 1, sequence: 1, station_name: 'خدمات النرجس — كارما 1', is_boarding: true, is_alighting: false },
    { id: 22, station_id: 2, sequence: 2, station_name: 'مسجد الياسمين — كارما 2', is_boarding: true, is_alighting: false },
    { id: 23, station_id: 3, sequence: 3, station_name: 'الموقف — إسكندرية', is_boarding: false, is_alighting: true },
  ] };
  assert.deepEqual(destinationStops(trip).map((s) => s.id), [23]);
});

test('location sends first point, then on move or 30s only', () => {
  const p0 = { latitude: 30.0, longitude: 31.0 };
  assert.equal(shouldSendLocation(null, p0, 1000), true);
  const last = { point: p0, at: 1000 };
  assert.equal(shouldSendLocation(last, p0, 5000), false);
  assert.equal(shouldSendLocation(last, p0, 31000), true);
  const moved = { latitude: 30.002, longitude: 31.0 };
  assert.equal(shouldSendLocation(last, moved, 5000), true);
  assert.equal(shouldSendLocation(last, null, 5000), false);
});

test('seat buttons stay locked until the vehicle reaches the passenger stop', () => {
  const locked = { actions: [
    { code: 'board', enabled: false, disabled_reason_ar: 'الأزرار تفتح لما العربية توصل محطة الراكب.' },
    { code: 'no_show', enabled: false, disabled_reason_ar: 'الأزرار تفتح لما العربية توصل محطة الراكب.' },
  ] };
  assert.match(seatActionLocked(locked, 'board'), /توصل محطة الراكب/);
  assert.match(seatActionLocked(locked, 'no_show'), /توصل محطة الراكب/);
  const open = { actions: [{ code: 'board', enabled: true }] };
  assert.equal(seatActionLocked(open, 'board'), null);
  assert.equal(seatActionLocked({}, 'board'), null);
});

test('get cache: fresh read needs no server load, stale or invalidated does', () => {
  const cache = createGetCache(60000);
  const trip = '/api/v1/gowwa_mohafzat/driver/me/trips/34/';
  const home = '/api/v1/gowwa_mohafzat/driver/me/home/';
  assert.equal(cache.fresh(trip, 1000), null);
  cache.set(trip, { id: 34 }, 1000);
  cache.set(home, { trips: [] }, 1000);
  // التنقل بين الشاشات في نفس الدقيقة: من الكاش، صفر طلبات
  assert.deepEqual(cache.fresh(trip, 30000), { id: 34 });
  // بعد الدقيقة البيانات قدمت: طلب واحد جديد
  assert.equal(cache.fresh(trip, 61000), null);
  // كتابة على الرحلة تمسح قراءتها بس، والباقي يفضل طازة
  cache.set(trip, { id: 34 }, 2000);
  cache.invalidate('/trips/');
  assert.equal(cache.fresh(trip, 3000), null);
  assert.deepEqual(cache.fresh(home, 3000), { trips: [] });
  cache.clear();
  assert.equal(cache.fresh(home, 3000), null);
});

test('payment link from the seat press only when money is still due', () => {
  const cash = { state: { code: 'reserved' }, active_booking: {
    payment_method: { code: 'cash' }, payment_status: { code: 'unpaid' } } };
  const online = { state: { code: 'boarded' }, active_booking: {
    payment_method: { code: 'online' }, payment_status: { code: 'unpaid' } } };
  const paid = { state: { code: 'reserved' }, active_booking: {
    payment_method: { code: 'cash' }, payment_status: { code: 'paid' } } };
  assert.equal(seatNeedsPaymentLink(cash), true);
  assert.equal(seatNeedsPaymentLink(online), true);
  assert.equal(seatNeedsPaymentLink(paid), false);
  assert.equal(seatNeedsPaymentLink({ state: { code: 'free' } }), false);
});

test('seat press records alighting after the vehicle moved', () => {
  const reservedOpen = { state: { code: 'reserved' },
    actions: [{ code: 'alight', enabled: true }] };
  const reservedLocked = { state: { code: 'reserved' },
    actions: [{ code: 'alight', enabled: false }] };
  const boarded = { state: { code: 'boarded' } };
  assert.equal(seatCanAlight({ status: { code: 'departed' } }, reservedOpen), true);
  assert.equal(seatCanAlight({ status: { code: 'boarding' } }, reservedOpen), false);
  assert.equal(seatCanAlight({ status: { code: 'departed' } }, reservedLocked), false);
  assert.equal(seatCanAlight({ status: { code: 'departed' } }, boarded), true);
});

test('payment tracking follows the seat like normal', () => {
  const linkSent = { active_booking: { payment_tracking: {
    code: 'link_sent', label_ar: 'لينك الدفع اتعمل — مستني الدفع يوصل' } } };
  assert.equal(seatPaymentTracking(linkSent).code, 'link_sent');
  const paid = { active_booking: {
    payment_method: { code: 'online' }, payment_status: { code: 'paid' } } };
  assert.equal(seatPaymentTracking(paid).code, 'paid');
  const cash = { active_booking: {
    payment_method: { code: 'cash' }, payment_status: { code: 'unpaid' } } };
  assert.equal(seatPaymentTracking(cash).code, 'cash_due');
  assert.equal(seatPaymentTracking({}), null);
});

import {
  IN_TRIP_REASON, isTripLive, quickTripDefaults, quickTripDeparture,
  validateQuickTrip,
} from '../src/logic.js';

test('no new trip while he is in a trip: boarding/departed are live', () => {
  assert.equal(isTripLive({ status: { code: 'boarding' } }), true);
  assert.equal(isTripLive({ status: 'departed' }), true);
  assert.equal(isTripLive({ status: { code: 'published' } }), false);
  assert.equal(isTripLive({ status: { code: 'completed' } }), false);
  assert.equal(isTripLive(null), false);
  assert.match(IN_TRIP_REASON, /إنت في رحلة دلوقتي/);
});

test('quick trip defaults: last line first, opposite direction, fare and time ready', () => {
  const options = { lines: [
    { key: 'a', label_ar: 'إسكندرية', default_direction: 'to_kayan',
      directions: { to_kayan: { default_fare: '260.00' },
        from_kayan: { default_fare: '260.00' } } },
    { key: 'b', label_ar: 'طنطا', default_direction: 'from_kayan',
      directions: { from_kayan: { default_fare: '150.00' } } },
  ] };
  const defaults = quickTripDefaults(
    options, new Date(2026, 11, 30, 13, 11));
  assert.equal(defaults.lineKey, 'a');
  assert.equal(defaults.direction, 'to_kayan');
  assert.equal(defaults.fare, '260');
  assert.equal(defaults.dayOffset, 0);
  assert.equal(defaults.time, '14:00');
});

test('quick trip validation speaks plain Egyptian', () => {
  const line = { directions: { from_kayan: {} } };
  const now = new Date(2026, 11, 30, 13, 11);
  assert.match(validateQuickTrip(
    { line, direction: 'to_kayan', dayOffset: 0, time: '14:00', fare: '150' },
    now), /الاتجاه/);
  assert.match(validateQuickTrip(
    { line, direction: 'from_kayan', dayOffset: 0, time: '12:00', fare: '150' },
    now), /لسه جاي/);
  assert.equal(validateQuickTrip(
    { line, direction: 'from_kayan', dayOffset: 1, time: '09:00', fare: '150' },
    now), null);
  assert.equal(
    quickTripDeparture(1, '09:00', now).getDate(), 31);
});

import { bookingPickup, bookingPickupRows } from '../src/logic.js';

test('each booking says what time and from where when he opens the car', () => {
  const trip = {
    stops: [
      { id: 31, sequence: 1, station_name: 'خدمات النرجس — كارما 1',
        planned_arrival_at: '2027-01-01T08:30:00',
        planned_departure_at: '2027-01-01T09:00:00' },
      { id: 32, sequence: 2, station_name: 'مسجد الياسمين — كارما 2',
        planned_arrival_at: '2027-01-01T08:30:00',
        planned_departure_at: '2027-01-01T09:00:00' },
      { id: 33, sequence: 3, station_name: 'الموقف — إسكندرية' },
    ],
    seats: [
      { id: 9, label: '9', state: { code: 'reserved' }, active_booking: {
        reservation_id: 2, passenger_name: 'دعاء',
        from_stop: { id: 32, station_name: 'مسجد الياسمين — كارما 2', sequence: 2 },
        to_stop: { station_name: 'الموقف — إسكندرية' },
        payment_method: { code: 'cash' }, payment_status: { code: 'unpaid' } } },
      { id: 10, label: '10', state: { code: 'reserved' }, active_booking: {
        reservation_id: 2, passenger_name: 'دعاء',
        from_stop: { id: 32, station_name: 'مسجد الياسمين — كارما 2', sequence: 2 },
        to_stop: { station_name: 'الموقف — إسكندرية' },
        payment_method: { code: 'cash' }, payment_status: { code: 'unpaid' } } },
      { id: 6, label: '6', state: { code: 'reserved' }, active_booking: {
        reservation_id: 1, passenger_name: 'مريم',
        from_stop: { id: 31, station_name: 'خدمات النرجس — كارما 1', sequence: 1 },
        to_stop: { station_name: 'الموقف — إسكندرية' },
        payment_method: { code: 'cash' }, payment_status: { code: 'unpaid' } } },
    ],
  };
  const rows = bookingPickupRows(trip);
  // الحجز الواحد سطر واحد بكراسيه، ومرتب بمعاد الركوب والمحطة.
  assert.equal(rows.length, 2);
  assert.deepEqual(rows.map((r) => r.seatLabels), [['6'], ['9', '10']]);
  assert.match(rows[0].pickup.label, /التجمع 8:30 الصبح/);
  assert.match(rows[0].pickup.label, /التحرك 9:00 الصبح من خدمات النرجس/);
  assert.match(rows[1].pickup.label, /من مسجد الياسمين/);
  // معاد واحد على المحطة يبقى «الركوب الساعة كذا من كذا».
  const one = bookingPickup(
    { stops: [{ id: 41, sequence: 1, station_name: 'المعرض — طنطا',
      planned_departure_at: '2027-01-02T14:30:00' }] },
    { from_stop: { id: 41, station_name: 'المعرض — طنطا', sequence: 1 } });
  assert.match(one.label, /الركوب .*الساعة 2:30 العصر من المعرض/);
  // مفيش معاد متسجل: المحطة باينة والساعة ما تتخترعش.
  const none = bookingPickup({ stops: [] },
    { from_stop: { station_name: 'بنها' } });
  assert.match(none.label, /الركوب من بنها · المعاد لسه ما اتسجلش/);
});

