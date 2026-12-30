// منطق السواق النقي — دوال قابلة للاختبار، من غير React ولا شبكة.
// قانون محمد: محطات التحميل بس هي اللي فيها زراير، المرور بيتعرف
// من التحرك، واللوكيشن بيتبعت بضغطة «وصلت» بس — مفيش تحديث
// وانت بتتحرك. و«جاهز للصعود» اسمها «العربية موجودة لتحميل
// الركاب» وبيروح نوتيفيكيشن من الأكشن ده.

export const NOT_RECORDED = 'لسه ما اتسجلش';

// مفتاح التخزين المحلي: الويب بيحتفظ بمفاتيحه القديمة زي ما هي
// عشان جلسة محفوظة ما تضيعش، والموبايل (SecureStore) مفاتيحه
// حروف وأرقام و«-» و«_» و«.» بس — النقطتين «:» بيترفضوا هناك،
// وده كان بيخلي تسجيل الدخول ما يتحفظش على الموبايل أصلًا.
export function storageKeyFor(key, native) {
  return native ? `gowwa-mohafzat-driver-${key}` : `gowwa-driver:${key}`;
}

// جلسة محفوظة صالحة للرجوع بيها: لازم توكن دخول فعلي، والريفريش
// اختياري. أي شكل تاني يترمي بدل ما يدخل السواق في حالة نص دخول.
export function validSavedSession(value) {
  if (!value || typeof value !== 'object') return null;
  if (typeof value.access !== 'string' || !value.access) return null;
  return {
    access: value.access,
    refresh: typeof value.refresh === 'string' && value.refresh
      ? value.refresh : null,
  };
}

export function normalizePhone(raw) {
  let digits = String(raw || '').replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))
    .replace(/\D/g, '');
  if (digits.startsWith('0020')) digits = digits.slice(4);
  else if (digits.startsWith('20') && digits.length === 12) digits = digits.slice(2);
  if (digits && !digits.startsWith('0')) digits = `0${digits}`;
  return digits;
}

export function moneyText(value) {
  if (value == null || value === '') return NOT_RECORDED;
  const n = Number(value);
  if (!Number.isFinite(n)) return NOT_RECORDED;
  return `${n.toLocaleString('ar-EG', { maximumFractionDigits: 2 })} ج`;
}

export function countText(value) {
  if (value == null || value === '') return '—';
  const n = Number(value);
  return Number.isFinite(n) ? n.toLocaleString('ar-EG') : '—';
}

const DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو',
  'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];

export function timeText(iso) {
  if (!iso) return NOT_RECORDED;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return NOT_RECORDED;
  let h = d.getHours();
  const period = h < 5 ? 'الفجر' : h < 12 ? 'الصبح' : h < 17 ? 'العصر' : 'بالليل';
  h = h % 12 || 12;
  const m = String(d.getMinutes()).padStart(2, '0');
  return `${h}:${m} ${period}`;
}

export function dayText(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

export function tripWhenText(trip) {
  if (!trip) return '';
  return [dayText(trip.departure_at), timeText(trip.departure_at)]
    .filter(Boolean).join(' · ');
}

export function statusCode(trip) {
  const s = trip && trip.status;
  if (!s) return null;
  return typeof s === 'object' ? s.code : s;
}

export function statusLabel(trip) {
  const s = trip && trip.status;
  if (s && typeof s === 'object' && s.label_ar) return s.label_ar;
  return {
    draft: 'مسودة', published: 'مجدولة', boarding: 'بيحمّل الركاب',
    departed: 'في الطريق', completed: 'خلصت', cancelled: 'اتلغت',
  }[statusCode(trip)] || 'رحلة';
}

// رحلات البيت مرتبة: القائمة، بعدها الجاية، بعدها اللي جايين.
// أول رحلة موجودة هي الديفولت في اختيار الرحلة.
export function tripsFromHome(home) {
  if (!home || typeof home !== 'object') return [];
  const out = [];
  const push = (t) => {
    if (t && t.id != null && !out.some((x) => String(x.id) === String(t.id))) out.push(t);
  };
  push(home.current_trip);
  push(home.next_trip);
  (Array.isArray(home.upcoming) ? home.upcoming : []).forEach(push);
  return out;
}

export function defaultTrip(home) {
  return tripsFromHome(home)[0] || null;
}

// محجوز كام / باقي كام / وصلوا وركبوا كام — من أرقام الباك إند.
export function tripCounts(trip) {
  if (!trip) return { booked: 0, free: 0, arrived: 0, total: 0 };
  const total = Number(trip.seats_total ?? trip.vehicle?.capacity ?? 0);
  const booked = Number(trip.seats_reserved_total
    ?? trip.seats_booked_current_segment ?? 0);
  const free = trip.seats_free != null ? Number(trip.seats_free)
    : Math.max(0, total - booked);
  return {
    booked, free, total,
    arrived: Number(trip.passengers_boarded ?? 0),
  };
}

export function tripStops(trip) {
  const raw = (trip && trip.stops) || [];
  return (Array.isArray(raw) ? raw : [])
    .slice()
    .sort((a, b) => (a.sequence || 0) - (b.sequence || 0));
}

export function stopName(stop) {
  return (stop && (stop.station_name || stop.name_ar || stop.name)) || NOT_RECORDED;
}

// محطات التحميل: أول محطة + اللي ليها معاد تحرك مجدول + محطات
// ركوب الحجوزات الفعلية. غير كده مرور أو نزول — من غير زراير.
export function loadingStopIds(trip) {
  const stops = tripStops(trip);
  const ids = new Set();
  if (stops.length) ids.add(String(stops[0].station_id ?? stops[0].id));
  stops.forEach((s) => {
    if (s.planned_departure_at) ids.add(String(s.station_id ?? s.id));
  });
  ((trip && trip.reservations) || []).forEach((r) => {
    const from = r.from_stop_id ?? r.from_stop?.id;
    const stop = stops.find((s) => String(s.id) === String(from));
    if (stop) ids.add(String(stop.station_id ?? stop.id));
  });
  return ids;
}

export function stopKind(trip, stop) {
  const stops = tripStops(trip);
  if (!stops.length || !stop) return 'pass';
  if (String(stop.id) === String(stops[stops.length - 1].id)) return 'end';
  if (loadingStopIds(trip).has(String(stop.station_id ?? stop.id))) return 'load';
  const dropoff = ((trip && trip.reservations) || []).some((r) => {
    const to = r.to_stop_id ?? r.to_stop?.id;
    return String(to) === String(stop.id);
  });
  return dropoff ? 'alight' : 'pass';
}

export const STOP_KIND_AR = {
  load: 'تحميل', pass: 'مرور', alight: 'نزول', end: 'النهاية',
};

// الخطوة الجاية الواحدة الكبيرة. الزراير لمحطات التحميل والنهاية
// بس؛ محطات المرور والنزول ما لهاش زرار وبتتعرف من التحرك.
export function nextStepFor(trip) {
  if (!trip) return null;
  const status = statusCode(trip);
  const stops = tripStops(trip);
  const first = stops[0] || null;
  if (status === 'published' || status === 'draft') {
    return {
      action: 'start_boarding',
      label: 'العربية موجودة لتحميل الركاب',
      stop: first,
      notify: 'راح نوتيفيكيشن للركاب: العربية موجودة لتحميل الركاب',
    };
  }
  if (status === 'boarding') {
    return { action: 'depart', label: 'اتحركت', stop: first, notify: 'العربية اتحركت' };
  }
  if (status !== 'departed') return null;
  const standing = [...stops].reverse()
    .find((s) => s.actual_arrival_at && !s.actual_departure_at) || null;
  const final = stops[stops.length - 1] || null;
  if (standing && final && String(standing.id) === String(final.id)) {
    return {
      action: 'complete', label: `وصلت ${stopName(final)} — خلصت الرحلة`,
      stop: final, sendsLocation: true, notify: 'الرحلة وصلت وخلصت',
    };
  }
  if (standing) {
    return {
      action: 'departed_stop', label: `اتحركت من ${stopName(standing)}`,
      stop: standing, station_id: standing.station_id,
      notify: `اتحركت من ${stopName(standing)}`,
    };
  }
  const lastDepartedSeq = Math.max(0, ...stops
    .filter((s) => s.actual_departure_at).map((s) => s.sequence || 0));
  const loading = loadingStopIds(trip);
  const nextLoad = stops.find((s) => (s.sequence || 0) > lastDepartedSeq
    && final && String(s.id) !== String(final.id)
    && loading.has(String(s.station_id ?? s.id))
    && !s.actual_arrival_at);
  if (nextLoad) {
    return {
      action: 'arrived_stop', label: `وصلت ${stopName(nextLoad)}`,
      stop: nextLoad, station_id: nextLoad.station_id,
      sendsLocation: true,
      notify: `راح نوتيفيكيشن للركاب: العربية موجودة لتحميل الركاب في ${stopName(nextLoad)}`,
    };
  }
  return {
    action: 'complete',
    label: final ? `وصلت ${stopName(final)} — خلصت الرحلة` : 'خلصت الرحلة',
    stop: final, sendsLocation: true, notify: 'الرحلة وصلت وخلصت',
  };
}

export function nextStopFor(trip) {
  const step = nextStepFor(trip);
  if (step && step.stop) return step.stop;
  const stops = tripStops(trip);
  return stops.find((s) => !s.actual_arrival_at) || stops[stops.length - 1] || null;
}

// ---------- الكراسي ----------
export function seatStateCode(seat) {
  const s = seat && seat.state;
  if (!s) return 'free';
  return typeof s === 'object' ? s.code : s;
}

export const SEAT_STATE_AR = {
  free: 'فاضي', hold: 'بيتحجز', reserved: 'محجوز', boarded: 'ركب',
  alighted: 'نزل', no_show: 'ما جاش', blocked: 'مقفول',
};

// حالة زرار الكرسي من الباك إند: «لما هو يوصل المكان بيفتح» —
// الصعود والكاش وعدم الحضور مقفولين لحد ما العربية توصل محطة
// الراكب، والسبب جاي من السيرفر نفسه.
export function seatAction(seat, code) {
  const actions = (seat && seat.actions) || [];
  return actions.find((a) => a && a.code === code) || null;
}

export function seatActionLocked(seat, code) {
  const action = seatAction(seat, code);
  return action && action.enabled === false
    ? (action.disabled_reason_ar || 'الأزرار تفتح لما العربية توصل محطة الراكب.')
    : null;
}

export function seatPayment(seat) {
  const b = seat && seat.active_booking;
  if (!b) return null;
  const method = b.payment_method?.code || b.payment_method;
  const status = b.payment_status?.code || b.payment_status;
  if (method === 'cash' && status !== 'paid') {
    return { code: 'cash_due', label: 'كاش عليه', amount: b.amount_to_collect_for_seat };
  }
  if (method === 'cash') return { code: 'cash_paid', label: 'كاش اتاخد' };
  if (status === 'paid') return { code: 'online_paid', label: 'مدفوع أونلاين' };
  return { code: 'online_due', label: 'أونلاين عليه' };
}

// «يقدر يعمل لينك دفع لكرسي»: أي كرسي عليه فلوس لسه (كاش أو
// أونلاين) السواق يقدر يعمل له لينك دفع من ضغطة الكرسي ويبعته
// للراكب. اللينك على الحجز كله، والرسوم ٥ جنيه مرة واحدة.
// «يتابع الدفع زي العادي»: حالة متابعة واحدة لكل كرسي من الباك
// إند — دفع وصل / لينك اتعمل مستني / كاش عليه / أونلاين عليه.
export function seatPaymentTracking(seat) {
  const t = seat?.active_booking?.payment_tracking;
  if (t?.label_ar) return t;
  const payment = seatPayment(seat);
  if (!payment) return null;
  if (payment.code === 'online_paid' || payment.code === 'cash_paid') {
    return { code: 'paid', label_ar: 'الدفع وصل واتأكد ✅' };
  }
  if (payment.code === 'cash_due') {
    return { code: 'cash_due', label_ar: 'كاش لسه ما اتحصّلش' };
  }
  return { code: 'online_due', label_ar: 'أونلاين لسه ما دفعش' };
}

export function seatNeedsPaymentLink(seat) {
  const payment = seatPayment(seat);
  return !!payment && ['cash_due', 'online_due'].includes(payment.code)
    && ['reserved', 'boarded'].includes(seatStateCode(seat));
}

// «يضغط على كرسي بعد التحرك يسجل نزوله»: بعد ما العربية تتحرك،
// ضغطة الكرسي المحجوز تسجل النزول حتى لو الصعود ما اتسجلش —
// بس لو محطة ركوبه عدّت فعلًا (الباك إند بيفتح الأكشن ساعتها).
export function seatCanAlight(trip, seat) {
  const state = seatStateCode(seat);
  if (state === 'boarded') return true;
  if (state !== 'reserved' || statusCode(trip) !== 'departed') return false;
  const action = seatAction(seat, 'alight');
  // باك إند قديم من غير أكشن نزول مفتوح: ما نخترعش فتح من عندنا.
  return !!action && action.enabled !== false;
}

// رسم العربية الحقيقي من layout الباك إند: 14 = سواق جنبه 2 وورا
// أربع كنبات ×3 والباب فاضي. ميني باص/باص = 2 + ممر + 2، والسواق
// قدام. أي سعة تانية بتترسم من صف/عمود الكراسي زي ما جت.
export function seatRows(trip) {
  const seats = ((trip && trip.seats) || []).slice()
    .sort((a, b) => Number(a.label) - Number(b.label));
  const kind = trip?.layout?.layout_kind || trip?.vehicle?.layout_kind;
  const cell = (seat) => ({ type: 'seat', seat });
  if (kind === 'microbus_14' || seats.length === 14) {
    const rows = [[{ type: 'driver' }, ...seats.slice(0, 2).map(cell), { type: 'door' }]];
    for (let i = 2; i < seats.length; i += 3) {
      rows.push([...seats.slice(i, i + 3).map(cell), { type: 'empty' }]);
    }
    return rows;
  }
  if (seats.length && seats.every((s) => s.row != null && (s.col ?? s.column) != null)
    && kind === 'custom') {
    const byRow = new Map();
    seats.forEach((s) => {
      if (!byRow.has(s.row)) byRow.set(s.row, []);
      byRow.get(s.row).push(s);
    });
    return [...byRow.entries()].sort((a, b) => a[0] - b[0])
      .map(([, row]) => row.sort((a, b) => (a.col ?? a.column) - (b.col ?? b.column)).map(cell));
  }
  const rows = [[{ type: 'driver' }, { type: 'empty' }, { type: 'aisle' }, { type: 'door' }]];
  for (let i = 0; i < seats.length; i += 4) {
    const chunk = seats.slice(i, i + 4);
    rows.push([...chunk.slice(0, 2).map(cell), { type: 'aisle' }, ...chunk.slice(2).map(cell)]);
  }
  return rows;
}

// «لما يفتح العربية يبقى عارف ده حجز الساعة كام منين»
// (محمد 2026-12-30): كل حجز بمعاد ركوبه ومحطته. التجمع هو
// planned_arrival والتحرك planned_departure على محطة الركوب
// نفسها؛ لو الاتنين واحد أو واحد بس موجود يبقى «الركوب الساعة
// كذا»، ولو مفيش معاد متسجل ما نخترعش ساعة.
export function bookingPickup(trip, booking) {
  if (!booking) return null;
  const from = booking.from_stop || {};
  const fromId = from.id ?? from.trip_stop_id ?? booking.from_stop_id;
  const stop = tripStops(trip).find((s) => (
    (fromId != null && String(s.id ?? s.trip_stop_id) === String(fromId))
    || (from.sequence != null
      && String(s.sequence) === String(from.sequence)))) || {};
  const station = from.station_name || from.name_ar || from.name
    || booking.from_station || stopName(stop);
  const gatheringAt = from.planned_arrival_at || stop.planned_arrival_at
    || booking.pickup_gathering_at || null;
  const departureAt = from.planned_departure_at
    || stop.planned_departure_at || booking.pickup_at || null;
  const day = dayText(gatheringAt || departureAt);
  let label;
  if (gatheringAt && departureAt && gatheringAt !== departureAt) {
    label = `${day ? `${day} · ` : ''}التجمع ${timeText(gatheringAt)}`
      + ` · التحرك ${timeText(departureAt)} من ${station}`;
  } else if (departureAt || gatheringAt) {
    label = `الركوب ${day ? `${day} ` : ''}الساعة `
      + `${timeText(departureAt || gatheringAt)} من ${station}`;
  } else {
    label = `الركوب من ${station} · المعاد لسه ما اتسجلش`;
  }
  return {
    station, gatheringAt, departureAt,
    sequence: from.sequence ?? stop.sequence ?? null,
    label,
  };
}

// قائمة حجوزات العربية: الحجز الواحد سطر واحد حتى لو كذا كرسي،
// مرتبة بمعاد الركوب وبعده ترتيب المحطة، عشان السواق يعرف
// مين جاي الساعة كام ومنين من أول ما يفتح الكراسي.
export function bookingPickupRows(trip) {
  const byReservation = new Map();
  ((trip && trip.seats) || []).forEach((seat) => {
    const booking = seat && seat.active_booking;
    if (!booking) return;
    const key = String(booking.reservation_id ?? booking.reference
      ?? `seat-${seat.id}`);
    if (!byReservation.has(key)) {
      byReservation.set(key, {
        key,
        booking,
        pickup: bookingPickup(trip, booking),
        seatLabels: [],
        state: seatStateCode(seat),
        payment: seatPayment(seat),
      });
    }
    byReservation.get(key).seatLabels.push(seat.label);
  });
  const when = (row) => {
    const iso = row.pickup?.gatheringAt || row.pickup?.departureAt;
    const time = iso ? new Date(iso).getTime() : NaN;
    return Number.isNaN(time) ? Number.MAX_SAFE_INTEGER : time;
  };
  return [...byReservation.values()]
    .map((row) => ({
      ...row,
      seatLabels: row.seatLabels.slice()
        .sort((a, b) => Number(a) - Number(b)),
    }))
    .sort((a, b) => when(a) - when(b)
      || (a.pickup?.sequence ?? 999) - (b.pickup?.sequence ?? 999)
      || Number(a.seatLabels[0]) - Number(b.seatLabels[0]));
}

export function seatSummary(trip) {
  const seats = (trip && trip.seats) || [];
  const by = (code) => seats.filter((s) => seatStateCode(s) === code).length;
  const payments = seats.map(seatPayment).filter(Boolean);
  return {
    total: seats.length,
    free: by('free') + by('alighted') + by('no_show'),
    reserved: by('reserved') + by('hold'),
    boarded: by('boarded'),
    paidOnline: payments.filter((p) => p.code === 'online_paid').length,
    cashDue: payments.filter((p) => p.code === 'cash_due').length,
  };
}

export function validateWalkIn(form) {
  const f = form || {};
  const problems = [];
  if (f.destination_stop_id == null || f.destination_stop_id === '') {
    problems.push('اختار نازل فين');
  }
  if (!['cash', 'online'].includes(f.payment_method)) problems.push('اختار هيدفع إزاي');
  // الباك إند بيربط الحجز برقم موبايل الراكب عشان توصله تذكرته
  // وتنبيهاته — الرقم لازم، والاسم اختياري.
  if (normalizePhone(f.phone).length < 11) problems.push('اكتب رقم موبايل الراكب صح');
  return problems;
}

export function destinationStops(trip) {
  const stops = tripStops(trip);
  const currentSeq = Math.max(0, ...stops
    .filter((s) => s.actual_departure_at || s.actual_arrival_at)
    .map((s) => s.sequence || 0));
  // محطة ركوب بس على الخط ده (زي مسجد الياسمين في ذهاب إسكندرية)
  // ما تظهرش كنزول — الباك إند بيبعت is_alighting لكل محطة.
  return stops.filter((s) => (s.sequence || 0) > Math.max(1, currentSeq)
    && s.is_alighting !== false);
}

// ---------- التنبيهات والفلوس والعربية ----------
export function alertKindCode(alert) {
  const k = alert && alert.kind;
  return (k && typeof k === 'object' ? k.code : k) || 'info';
}

export const ROAD_KINDS = [
  { code: 'traffic', label: 'زحمة', icon: '🚗' },
  { code: 'accident', label: 'حادث', icon: '💥' },
  { code: 'road_closed', label: 'طريق مقفول', icon: '⛔' },
  { code: 'rain', label: 'مطر', icon: '🌧️' },
  { code: 'breakdown', label: 'عطل', icon: '🆘' },
];

export function earningsView(data) {
  const pos = (data && data.position) || {};
  return {
    dueTo: data?.amount_due_to_operator ?? pos.amount_due_to_operator,
    owes: data?.amount_driver_owes_gowwa ?? pos.amount_driver_owes_gowwa,
    net: data?.net_position_amount ?? pos.net_position_amount,
    direction: data?.net_position_direction ?? pos.net_position_direction,
    summary: data?.plain_summary_ar ?? pos.plain_summary_ar,
    cashInHand: pos.cash_in_hand ?? pos.cash_collected_amount,
    movement: data?.movement || null,
    trips: data?.trips || data?.results || [],
    page: data?.page || 1,
    totalPages: data?.total_pages || 1,
    count: data?.count ?? (data?.trips || []).length,
  };
}

export function sanitizeTripCache(trip) {
  if (!trip || typeof trip !== 'object') return null;
  const clone = JSON.parse(JSON.stringify(trip));
  const scrub = (value) => {
    if (Array.isArray(value)) { value.forEach(scrub); return; }
    if (!value || typeof value !== 'object') return;
    ['phone', 'passenger_phone', 'code', 'token', 'qr_code', 'qr_payload',
      'form_url', 'form_token', 'qr_image', 'whatsapp_url',
      'whatsapp_message_ar', 'confirmation_message_ar', 'payment_url',
      'checkout_url'].forEach((k) => { delete value[k]; });
    Object.values(value).forEach(scrub);
  };
  scrub(clone);
  return clone;
}

export function locationAgeText(iso, now = Date.now()) {
  if (!iso) return 'لسه ما اتبعتش لوكيشن';
  const mins = Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60000));
  if (mins < 1) return 'آخر لوكيشن اتبعت دلوقتي';
  if (mins === 1) return 'آخر لوكيشن اتبعت من دقيقة';
  return `آخر لوكيشن اتبعت من ${countText(mins)} دقيقة`;
}

// اللوكيشن بيطلب أول الدخول ويفضل يتاخد، بس الإرسال للسيرفر
// مخفف: أول نقطة على طول، وبعدها لو اتحرك ١٠٠ متر أو عدى
// ٣٠ ثانية — عشان ما نغرقش السيرفر بطلبات.
export function distanceMeters(a, b) {
  if (!a || !b) return Infinity;
  const rad = (d) => (d * Math.PI) / 180;
  const dLat = rad(b.latitude - a.latitude);
  const dLng = rad(b.longitude - a.longitude);
  const h = Math.sin(dLat / 2) ** 2
    + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude))
    * Math.sin(dLng / 2) ** 2;
  return 6371000 * 2 * Math.asin(Math.sqrt(h));
}

export function shouldSendLocation(last, point, now = Date.now()) {
  if (!point) return false;
  if (!last) return true;
  if (now - last.at >= 30000) return true;
  return distanceMeters(last.point, point) >= 100;
}

// «مفيش رحلة وهو في رحلة» (محمد 2026-12-30): الرحلة الشغالة هي
// الصعود أو في الطريق؛ وهو فيها ما يعملش رحلة جديدة.
export const IN_TRIP_REASON =
  'إنت في رحلة دلوقتي — مفيش رحلة جديدة وانت في رحلة. خلّص رحلتك الأول وبعدها اعمل رحلة جديدة.';

export function isTripLive(trip) {
  return ['boarding', 'departed'].includes(statusCode(trip));
}

// ---------- اعمل رحلة في أقل خطوات ----------
// آخر خط اشتغل عليه أول اختيار (الباك إند مرتّبهم)، الاتجاه
// الديفولت عكس آخر اتجاه اشتغله، المعاد بعد نص ساعة على أقرب
// نص ساعة، والسعر سعر الخط. السواق يغيّر اللي عايزه بس.
export function quickTripDefaults(options, now = new Date()) {
  const line = options?.lines?.[0] || null;
  const direction = line?.default_direction || 'from_kayan';
  const fare = line?.directions?.[direction]?.default_fare;
  const target = new Date(now.getTime() + 30 * 60000);
  target.setMinutes(Math.ceil(target.getMinutes() / 30) * 30, 0, 0);
  const dayOffset = Math.round(
    (new Date(target.getFullYear(), target.getMonth(), target.getDate())
      - new Date(now.getFullYear(), now.getMonth(), now.getDate()))
    / 86400000);
  const pad = (n) => String(n).padStart(2, '0');
  return {
    lineKey: line?.key || null,
    direction,
    fare: fare != null ? String(Number(fare)) : '',
    dayOffset: Math.min(2, Math.max(0, dayOffset)),
    time: `${pad(target.getHours())}:${pad(target.getMinutes())}`,
  };
}

export function quickTripDeparture(dayOffset, time, now = new Date()) {
  const match = /^(\d{1,2}):(\d{2})$/.exec(String(time || '').trim());
  if (!match) return null;
  const date = new Date(now.getFullYear(), now.getMonth(),
    now.getDate() + Number(dayOffset || 0),
    Number(match[1]), Number(match[2]), 0, 0);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function validateQuickTrip({ line, direction, dayOffset, time, fare },
  now = new Date()) {
  if (!line) return 'اختار الخط الأول';
  if (!line.directions?.[direction]) return 'اختار الاتجاه: من الكيان أو إلى الكيان';
  const departure = quickTripDeparture(dayOffset, time, now);
  if (!departure) return 'اكتب ساعة التحرك زي 16:30';
  if (departure <= now) return 'معاد التحرك لازم يكون لسه جاي — اختار معاد بعد دلوقتي';
  if (!(Number(fare) > 0)) return 'اكتب سعر الكرسي';
  return null;
}

