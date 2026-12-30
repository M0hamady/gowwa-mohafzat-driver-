// كراسي: خريطة العربية الحقيقية (14 وميني باص)، مين دفع ومين
// لسه، وضغط الكرسي خطوات واحدة واحدة — حجز داخل، صعود، عدم
// حضور بعد المهلة، نزول يفضّي الكرسي في الطريق، وتحقق QR/موبايل.
import React, { useState } from 'react';
import { Image, Platform, StyleSheet, Text, View } from 'react-native';
import { C } from './theme';
import { useDriver } from './context';
import {
  Card, EmptyState, ErrorState, Field, LoadingState, Pill, PressBtn,
  ScreenTitle, SeatMap, StatCard, styles as s,
} from './components';
import {
  SEAT_STATE_AR, bookingPickup, bookingPickupRows, countText,
  destinationStops, moneyText, normalizePhone,
  seatActionLocked, seatCanAlight, seatNeedsPaymentLink, seatPayment,
  seatPaymentTracking,
  seatStateCode, seatSummary, stopName,
  validateWalkIn,
} from './logic';
import { openUrl, shareText } from './utils';
import { recordPermission } from './permissions';
import { useTripDetail } from './pages-trip';

export function SeatsPage() {
  const ctx = useDriver();
  const { loading, error, load } = useTripDetail();
  const trip = ctx.trip;

  if (ctx.tripId == null) {
    return <EmptyState title="مفيش رحلة مختارة" sub="اختار رحلتك الأول." />;
  }
  if (loading && !trip) return <LoadingState text="بنفتح الكراسي…" />;
  if (error && !trip) return <ErrorState message={error} onRetry={() => load(true)} />;
  if (!trip) return <EmptyState title="الكراسي مش باينة" sub="حدّث عشان تجيبها." />;

  const summary = seatSummary(trip);
  const paid = trip.payment_summary || {};
  const pickupRows = bookingPickupRows(trip);

  // بعد أكشن الكراسي بس اللي محتاجة تتحدث؛ قائمة الرحلات
  // تتجاب لما تتفتح لو قدمت — مش طلبين بعد كل ضغطة.
  const refreshAll = async () => {
    await ctx.refreshTrip(trip.id, true).catch(() => {});
  };

  const openSeat = (seat) => {
    const state = seatStateCode(seat);
    if (['free', 'alighted', 'no_show'].includes(state) && seat.sellable_now !== false) {
      ctx.openSheet(`حجز داخل — كرسي ${seat.label}`,
        <WalkInSteps trip={trip} seat={seat} onDone={refreshAll} />);
      return;
    }
    ctx.openSheet(`كرسي ${seat.label} — ${SEAT_STATE_AR[state] || state}`,
      <SeatActions trip={trip} seat={seat} onDone={refreshAll} />);
  };

  return (
    <View>
      <ScreenTitle title="كراسي"
        sub="اضغط أي كرسي — كل خطوة لوحدها. وتحت العربية كل حجز بمعاد ركوبه ومحطته."
        info="خريطة عربيتك الحقيقية من الباك إند: 14 راكب سواق جنبه 2 وورا أربع كنبات ×3، والميني باص صفين وممر في النص. وتحت الخريطة قائمة الحجوزات مرتبة بمعاد الركوب: ده حجز الساعة كام ومنين." />
      <View style={styles.grid3}>
        <StatCard label="دفعوا أونلاين" style={{ flex: 1 }}
          value={countText(paid.paid_count ?? summary.paidOnline)}
          sub={paid.paid_amount ? moneyText(paid.paid_amount) : undefined} />
        <StatCard label="كاش عليهم" style={{ flex: 1 }}
          value={countText(paid.cash_due_count ?? summary.cashDue)}
          sub={paid.cash_due_amount ? moneyText(paid.cash_due_amount) : undefined} />
        <StatCard label="فاضي" style={{ flex: 1 }}
          value={countText(summary.free)}
          sub={`ركب ${countText(summary.boarded)}`} />
      </View>
      <SeatMap trip={trip} onSeat={openSeat} />
      <Card style={{ marginTop: 14 }}>
        <Text style={styles.pickupTitle}>الحجوزات — الساعة كام ومنين؟</Text>
        {pickupRows.length ? pickupRows.map((row) => (
          <View key={row.key} style={styles.pickupRow}>
            <Text style={styles.pickupWhen}>{row.pickup.label}</Text>
            <Text style={s.sub}>
              كرسي {row.seatLabels.join(' و')} ·{' '}
              {row.booking.passenger_name || 'راكب'} ·{' '}
              {SEAT_STATE_AR[row.state] || row.state}
              {row.payment ? ` · ${row.payment.label}` : ''}
              {row.booking.to_stop?.station_name
                ? ` · نازل ${row.booking.to_stop.station_name}` : ''}
            </Text>
          </View>
        )) : (
          <Text style={s.sub}>لسه مفيش حجوزات على العربية دي.</Text>
        )}
      </Card>
      <PressBtn label="تحقق من تذكرة — QR أو موبايل" kind="green" icon="qr"
        onPress={() => ctx.openSheet('تحقق من تذكرة',
          <VerifySteps onDone={refreshAll} />)} />
      <PressBtn label="حدّث الكراسي" kind="ghost" icon="refresh" onPress={() => load(true)}
        notifyLabel="حدّثنا الكراسي" />
    </View>
  );
}

function SeatActions({ trip, seat, onDone }) {
  const ctx = useDriver();
  const [payLink, setPayLink] = useState(null);
  const state = seatStateCode(seat);
  const booking = seat.active_booking;
  const payment = seatPayment(seat);
  const canAlight = seatCanAlight(trip, seat);
  const grace = booking?.no_show_grace_remaining_seconds;
  const boardLocked = seatActionLocked(seat, 'board');
  const noShowLocked = seatActionLocked(seat, 'no_show');

  const act = (key, fn, message) => ctx.run(key, async () => {
    const result = await fn();
    ctx.closeSheet();
    await onDone();
    return typeof message === 'function' ? message(result) : message;
  });

  return (
    <View>
      {booking ? (
        <>
          <Text style={styles.passenger}>
            {booking.passenger_name || 'راكب'}
            {booking.phone_last4 ? ` · موبايله آخره ${booking.phone_last4}` : ''}
          </Text>
          <Text style={styles.pickupWhen}>
            {bookingPickup(trip, booking).label}
          </Text>
          <Text style={s.sub}>
            {booking.from_stop?.station_name || ''} ← {booking.to_stop?.station_name || ''}
            {payment ? ` · ${payment.label}` : ''}
            {booking.amount_to_collect_for_seat
              && Number(booking.amount_to_collect_for_seat) > 0
              ? ` · هتحصّل ${moneyText(booking.amount_to_collect_for_seat)}` : ''}
          </Text>
          {seatPaymentTracking(seat) ? (
            <Text style={[s.label, { marginTop: 4 }]}>
              متابعة الدفع: {seatPaymentTracking(seat).label_ar}
              {booking.reference ? ` · حجز ${booking.reference}` : ''}
            </Text>
          ) : null}
        </>
      ) : (
        <Text style={s.sub}>
          {state === 'hold' ? 'حد بيحجز الكرسي ده دلوقتي ولسه ما أكّدش. استنى وحدّث.'
            : state === 'blocked' ? 'الكرسي مقفول من الإدارة في المقطع ده.'
              : 'الكرسي ده مش متاح دلوقتي.'}
        </Text>
      )}

      {state === 'reserved' && booking ? (
        <>
          {canAlight ? (
            <PressBtn
              label={payment?.code === 'cash_due'
                ? `استلمت كاش ونزل — كرسي ${seat.label}`
                : `نزل — سجل نزوله كرسي ${seat.label}`}
              kind="green" busyKey="seat-alight"
              onPress={() => act('seat-alight', () => ctx.api.alight(trip.id, {
                ticket_id: booking.ticket?.id, seat_id: seat.id,
                collect_cash: payment?.code === 'cash_due',
              }), `اتسجل نزول كرسي ${seat.label}`)} />
          ) : (
            <PressBtn
              label={payment?.code === 'cash_due'
                ? `استلمت كاش وصعد — كرسي ${seat.label}` : `صعد — كرسي ${seat.label}`}
              kind="green" busyKey="seat-board"
              disabled={!!boardLocked} disabledReason={boardLocked || undefined}
              onPress={() => act('seat-board', () => ctx.api.board(trip.id, {
                ticket_id: booking.ticket?.id,
                collect_cash: payment?.code === 'cash_due',
              }), `كرسي ${seat.label} ركب`)} />
          )}
          <PressBtn label="ما جاش — عدم حضور" kind="dangerGhost"
            busyKey="seat-noshow"
            disabled={!!noShowLocked || (grace != null && grace > 0)}
            disabledReason={noShowLocked || (grace > 0
              ? `مهلة انتظارك لسه شغالة — فاضل ${countText(Math.ceil(grace / 60))} دقيقة`
              : undefined)}
            onPress={() => ctx.openSheet(`عدم حضور — كرسي ${seat.label}`, (
              <View>
                <Text style={s.sub}>
                  مهلة انتظارك خلصت. التأكيد هيسجل عدم حضور والكرسي يفضى لحد في الطريق.
                </Text>
                <PressBtn label="أكد عدم الحضور" busyKey="seat-noshow"
                  onPress={() => act('seat-noshow',
                    () => ctx.api.noShow(trip.id, booking.reservation_id),
                    `اتسجل عدم حضور وكرسي ${seat.label} فضى`)} />
                <PressBtn label="لسه هستنى" kind="ghost" onPress={ctx.closeSheet} />
              </View>
            ))} />
          {boardLocked ? (
            <Text style={[s.label, { textAlign: 'center', marginTop: 8 }]}>
              {boardLocked}
            </Text>
          ) : grace != null && grace > 0 ? (
            <Text style={[s.label, { textAlign: 'center', marginTop: 8 }]}>
              عدم الحضور يتأكد بعد {countText(Math.ceil(grace / 60))} دقيقة
            </Text>
          ) : null}
        </>
      ) : null}

      {state === 'boarded' && booking ? (
        <PressBtn
          label={payment?.code === 'cash_due'
            ? `استلمت كاش ونزل — كرسي ${seat.label}` : 'نازل هنا — فضّي الكرسي'}
          kind="green" busyKey="seat-alight"
          onPress={() => act('seat-alight',
            () => ctx.api.alight(trip.id, {
              ticket_id: booking.ticket?.id, seat_id: seat.id,
              collect_cash: payment?.code === 'cash_due',
            }),
            `كرسي ${seat.label} فضى في الطريق`)} />
      ) : null}

      {booking && seatNeedsPaymentLink(seat) && !payLink ? (
        <>
          <PressBtn label={`اعمل لينك دفع — كرسي ${seat.label}`}
            icon="qr" busyKey="seat-paylink" notifyLabel="بنعمل لينك الدفع"
            onPress={() => ctx.run('seat-paylink', async () => {
              const link = await ctx.api.paymentLink(
                trip.id, booking.reservation_id);
              if (link.already_paid) {
                await onDone();
                return 'الكرسي ده مدفوع خلاص';
              }
              setPayLink(link);
              await onDone();
              return 'لينك الدفع جاهز — ابعته للراكب';
            })} />
          <Text style={[s.label, { textAlign: 'center', marginTop: 8 }]}>
            {payment?.code === 'cash_due'
              ? 'اللينك بيحوّل الدفع أونلاين وبيزيد ٥ جنيه رسوم دفع مرة واحدة على الحجز كله.'
              : 'اللينك على الحجز كله، والدفع يتأكد لما يوصل من بوابة الدفع.'}
          </Text>
        </>
      ) : null}

      {payLink?.already_paid ? (
        <Text style={[styles.passenger, { textAlign: 'center' }]}>
          الدفع وصل واتأكد ✅
        </Text>
      ) : null}
      {payLink?.payment_url ? (
        <View style={{ alignItems: 'center' }}>
          <Text style={styles.passenger}>
            لينك الدفع جاهز — {moneyText(payLink.amount)}
            {payLink.reference ? ` · حجز ${payLink.reference}` : ''}
          </Text>
          <Text style={[s.sub, { textAlign: 'center' }]}>
            ورّي الراكب الـQR يمسحه ويدفع فيزا أو Apple Pay،
            أو ابعت له رسالة واتساب جاهزة باللينك.
            الكرسي ما يبقاش مدفوع إلا لما الدفع يوصل فعلًا.
          </Text>
          {payLink.qr_image ? (
            <View style={styles.qrBox}>
              <Image source={{ uri: payLink.qr_image }}
                style={{ width: 190, height: 190 }} resizeMode="contain" />
            </View>
          ) : null}
          {payLink.whatsapp_url ? (
            <PressBtn label="رسالة واتساب جاهزة للراكب" icon="phone"
              notifyLabel="فتحنا واتساب بالرسالة الجاهزة"
              style={{ alignSelf: 'stretch' }}
              onPress={() => openUrl(payLink.whatsapp_url)} />
          ) : null}
          <PressBtn label="ابعت / انسخ لينك الدفع" icon="qr"
            notifyLabel="ابعت لينك الدفع"
            style={{ alignSelf: 'stretch' }}
            onPress={async () => {
              const how = await shareText('لينك دفع حجزك في جوّه محافظات',
                payLink.whatsapp_message_ar
                  || `ادفع حجزك ${moneyText(payLink.amount)} من اللينك ده`,
                payLink.payment_url);
              return how === 'copied' ? 'اللينك اتنسخ' : 'اللينك اتبعت';
            }} />
          <PressBtn label="تابع الدفع — وصل ولا لسه؟" kind="ghost"
            busyKey="seat-payfollow" notifyLabel="بنراجع الدفع"
            style={{ alignSelf: 'stretch' }}
            onPress={() => ctx.run('seat-payfollow', async () => {
              const link = await ctx.api.paymentLink(
                trip.id, booking.reservation_id);
              setPayLink(link);
              await onDone();
              return link.already_paid
                ? 'الدفع وصل واتأكد ✅' : 'لسه ما وصلش — اللينك زي ما هو';
            })} />
        </View>
      ) : null}

      <PressBtn label="رجوع" kind="ghost" onPress={ctx.closeSheet} />
    </View>
  );
}

function WalkInSteps({ trip, seat, onDone }) {
  const ctx = useDriver();
  const [step, setStep] = useState(1);
  const [destination, setDestination] = useState(null);
  const [payment, setPayment] = useState(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [boardNow, setBoardNow] = useState(true);
  const [result, setResult] = useState(null);
  const stops = destinationStops(trip);

  if (result) {
    return (
      <View style={{ alignItems: 'center' }}>
        <Text style={styles.bigCheck}>✅</Text>
        <Text style={styles.passenger}>
          كرسي {seat.label} اتحجز — نازل {result.to_station || ''}
        </Text>
        <Text style={[s.sub, { textAlign: 'center' }]}>
          {moneyText(result.total_due_amount)} · {payment === 'online'
            ? 'العميل يمسح الكود ويكمل بياناته ويدفع'
            : 'كاش معاك'}
        </Text>
        {result.qr_image ? (
          <View style={styles.qrBox}>
            <Image source={{ uri: result.qr_image }}
              style={{ width: 190, height: 190 }} resizeMode="contain" />
          </View>
        ) : null}
        <Text style={[s.sub, { textAlign: 'center' }]}>
          تأكيد الحجز راح للراكب على حسابه،
          ورسالة الواتساب جاهزة برقم الحجز ولينك التأكيد.
        </Text>
        {result.whatsapp_url ? (
          <PressBtn label="ابعت تأكيد الحجز واتساب" icon="phone"
            notifyLabel="فتحنا واتساب برسالة التأكيد"
            style={{ alignSelf: 'stretch' }}
            onPress={() => openUrl(result.whatsapp_url)} />
        ) : null}
        {result.form_url ? (
          <PressBtn label="ابعت لينك العميل" icon="qr" style={{ alignSelf: 'stretch' }}
            onPress={async () => {
              const how = await shareText('حجزك في جوّه محافظات',
                result.confirmation_message_ar
                  || 'كمّل بياناتك وادفع من اللينك ده',
                result.confirmation_url || result.form_url);
              return how === 'copied' ? 'اللينك اتنسخ' : 'اللينك اتبعت';
            }} />
        ) : null}
        <PressBtn label="تمام" style={{ alignSelf: 'stretch' }}
          onPress={ctx.closeSheet} />
      </View>
    );
  }

  if (step === 1) {
    return (
      <View>
        <Text style={s.sub}>خطوة ١ من ٣: نازل فين؟</Text>
        {stops.length ? stops.map((stop) => (
          <PressBtn key={stop.id} kind="card" label={stopName(stop)}
            notifyLabel={`نازل ${stopName(stop)}`}
            onPress={() => { setDestination(stop); setStep(2); }}
            style={styles.optBtn}>
            <Text style={styles.optTxt}>{stopName(stop)}</Text>
            <Pill text="نزول" />
          </PressBtn>
        )) : <Text style={s.sub}>مفيش محطات نزول جاية على الخط ده.</Text>}
        <PressBtn label="رجوع" kind="ghost" onPress={ctx.closeSheet} />
      </View>
    );
  }

  if (step === 2) {
    return (
      <View>
        <Text style={s.sub}>
          خطوة ٢ من ٣: هيدفع إزاي؟ نازل {stopName(destination)}.
        </Text>
        <PressBtn kind="card" label="كاش معايا" notifyLabel="كاش معايا"
          onPress={() => { setPayment('cash'); setStep(3); }} style={styles.optBtn}>
          <Text style={styles.optTxt}>كاش معايا</Text>
          <Pill text="كاش" kind="y" />
        </PressBtn>
        <PressBtn kind="card" label="أونلاين — يمسح QR ويدفع"
          notifyLabel="أونلاين بالفيزا"
          onPress={() => { setPayment('online'); setStep(3); }} style={styles.optBtn}>
          <Text style={styles.optTxt}>أونلاين — يمسح QR ويدفع</Text>
          <Pill text="فيزا / Apple Pay" kind="g" />
        </PressBtn>
        <PressBtn label="رجوع" kind="ghost" onPress={() => setStep(1)} />
      </View>
    );
  }

  const form = {
    destination_stop_id: destination?.id, payment_method: payment,
    passenger_name: name, phone, board_now: boardNow,
  };
  const problems = validateWalkIn(form);
  return (
    <View>
      <Text style={s.sub}>
        خطوة ٣ من ٣: كرسي {seat.label} · نازل {stopName(destination)} ·{' '}
        {payment === 'online' ? 'أونلاين' : 'كاش'}. الاسم اختياري، والموبايل
        لازم عشان يروح له تأكيد الحجز بلينك تذكرته وتنبيهاته.
      </Text>
      <Field label="اسم الراكب (اختياري)" value={name} onChangeText={setName}
        placeholder="اسم الراكب" />
      <Field label="موبايل الراكب" value={phone} onChangeText={setPhone}
        placeholder="01xxxxxxxxx" keyboardType="phone-pad" autoComplete="tel" />
      <PressBtn kind="card" label={boardNow ? 'ركب دلوقتي ✓' : 'حجز بس — لسه هيركب'}
        notifyLabel={boardNow ? 'ركب دلوقتي' : 'حجز بس'}
        onPress={() => setBoardNow(!boardNow)} style={styles.optBtn}>
        <Text style={styles.optTxt}>{boardNow ? 'ركب دلوقتي ✓' : 'حجز بس — لسه هيركب'}</Text>
        <Pill text={boardNow ? 'صاعد' : 'مستني'} kind={boardNow ? 'g' : 'y'} />
      </PressBtn>
      <PressBtn label="أكد الحجز" kind="green" busyKey="walk-in"
        disabled={problems.length > 0} disabledReason={problems[0]}
        onPress={() => ctx.run('walk-in', async () => {
          const created = await ctx.api.walkIn(trip.id, seat.id, {
            destination_stop_id: destination.id,
            passenger_name: name.trim() || null,
            phone: normalizePhone(phone),
            payment_method: payment,
            board_now: boardNow,
          });
          setResult(created);
          await onDone();
          return `كرسي ${seat.label} اتحجز — نازل ${stopName(destination)}`;
        })} />
      <PressBtn label="رجوع" kind="ghost" onPress={() => setStep(2)} />
    </View>
  );
}

function VerifySteps({ onDone }) {
  const ctx = useDriver();
  const [tripId, setTripId] = useState(ctx.tripId);
  const [raw, setRaw] = useState('');
  const [match, setMatch] = useState(null);
  const [cameraMsg, setCameraMsg] = useState(null);

  const verify = (value) => ctx.run('verify', async () => {
    const text = String(value ?? raw).trim();
    if (!text) throw new Error('امسح الكود أو اكتب الكود أو رقم الموبايل.');
    const digits = text.replace(/\D/g, '');
    const body = digits.length >= 10 && /^[+\d\s-]+$/.test(text)
      ? { phone: normalizePhone(text) } : { code: text };
    const result = await ctx.api.verify(tripId, body);
    setMatch(result.match || result.matches?.[0] || null);
    return result.match ? 'التذكرة باينة — راجعها وصعّد' : 'ما لقيناش التذكرة دي';
  });

  const scan = async () => {
    if (Platform.OS !== 'web' || typeof navigator === 'undefined'
      || !navigator.mediaDevices?.getUserMedia
      || typeof window === 'undefined' || !window.BarcodeDetector) {
      setCameraMsg('الكاميرا مش متاحة هنا — اكتب الكود أو رقم موبايل العميل.');
      ctx.notify('الكاميرا مش متاحة هنا — اكتب الكود أو الرقم', 'كاميرا');
      return;
    }
    setCameraMsg('بنفتح الكاميرا… وجّهها على كود التذكرة.');
    let stream = null;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      recordPermission('camera', 'granted', true);
      const video = document.createElement('video');
      video.srcObject = stream;
      video.setAttribute('playsinline', 'true');
      await video.play();
      const detector = new window.BarcodeDetector({ formats: ['qr_code'] });
      const deadline = Date.now() + 30000;
      while (Date.now() < deadline) {
        // eslint-disable-next-line no-await-in-loop
        const codes = await detector.detect(video);
        if (codes?.[0]?.rawValue) {
          setRaw(codes[0].rawValue);
          setCameraMsg(null);
          await verify(codes[0].rawValue);
          return;
        }
        // eslint-disable-next-line no-await-in-loop
        await new Promise((r) => setTimeout(r, 350));
      }
      setCameraMsg('ما قريناش كود — اكتب الكود أو رقم الموبايل.');
    } catch (e) {
      if (!stream && e?.name === 'NotAllowedError') {
        recordPermission('camera', 'denied', true);
      }
      setCameraMsg('إذن الكاميرا اترفض أو مش متاحة — اكتب الكود أو رقم الموبايل.');
    } finally {
      if (stream) stream.getTracks().forEach((t) => t.stop());
    }
  };

  if (match) {
    const cashDue = match.payment_method?.code === 'cash'
      && match.payment_status?.code !== 'paid';
    return (
      <View style={{ alignItems: 'center' }}>
        <Text style={styles.bigCheck}>{match.already_boarded ? '✅' : '🎫'}</Text>
        <Text style={styles.passenger}>
          {match.already_boarded ? 'ركب خلاص' : 'تذكرة صح'} — كرسي {match.seat_label}
        </Text>
        <Text style={[styles.pickupWhen, { textAlign: 'center' }]}>
          {bookingPickup(ctx.trip, match).label}
        </Text>
        <Text style={[s.sub, { textAlign: 'center' }]}>
          {match.passenger_name || 'راكب'} · {match.from_station} ← {match.to_station}
          {' · '}{match.payment_status?.label_ar || ''}
          {cashDue ? ` · هتحصّل ${moneyText(match.amount_to_collect)}` : ''}
        </Text>
        {!match.can_board && !match.already_boarded
          && match.can_board_reason_ar ? (
            <Text style={[s.label, { textAlign: 'center', marginTop: 8 }]}>
              {match.can_board_reason_ar}
            </Text>
          ) : null}
        {match.can_board ? (
          <PressBtn
            label={cashDue ? 'استلمت كاش وصعّده' : 'صعّده'}
            kind="green" busyKey="verify-board" style={{ alignSelf: 'stretch' }}
            onPress={() => ctx.run('verify-board', async () => {
              await ctx.api.board(tripId, {
                ticket_id: match.ticket_id, collect_cash: cashDue,
              });
              ctx.closeSheet();
              await onDone();
              return `كرسي ${match.seat_label} صعد`;
            })} />
        ) : null}
        <PressBtn label="تحقق من تذكرة تانية" kind="ghost"
          style={{ alignSelf: 'stretch' }}
          onPress={() => { setMatch(null); setRaw(''); }} />
        <PressBtn label="رجوع" kind="ghost" style={{ alignSelf: 'stretch' }}
          onPress={ctx.closeSheet} />
      </View>
    );
  }

  return (
    <View>
      <Text style={s.sub}>
        امسح QR العميل بالكاميرا، أو اكتب الكود أو رقم موبايله.
        في الرحلة القائمة أو رحلة تختارها.
      </Text>
      {ctx.trips.length > 1 ? (
        <View style={{ marginBottom: 6 }}>
          <Text style={s.label}>الرحلة</Text>
          {ctx.trips.map((t) => (
            <PressBtn key={t.id} kind="card" small
              label={t.route_name || 'رحلة'}
              notifyLabel={`اخترت ${t.route_name || 'الرحلة'}`}
              onPress={() => setTripId(t.id)}
              style={[styles.optBtn,
                String(tripId) === String(t.id) && { borderColor: C.yel }]}>
              <Text style={styles.optTxt}>{t.route_name || 'رحلة'}</Text>
              <Pill text={String(tripId) === String(t.id) ? 'مختارة' : 'اختار'}
                kind={String(tripId) === String(t.id) ? 'y' : undefined} />
            </PressBtn>
          ))}
        </View>
      ) : null}
      <PressBtn label="افتح كاميرا QR" kind="green" icon="qr" onPress={scan} />
      {cameraMsg ? <Text style={[s.label, { marginTop: 8 }]}>{cameraMsg}</Text> : null}
      <Field label="أو الكود / رقم موبايل العميل" value={raw} onChangeText={setRaw}
        placeholder="الكود أو 01xxxxxxxxx" />
      <PressBtn label="تحقق" busyKey="verify" disabled={!raw.trim()}
        disabledReason="اكتب الكود أو رقم الموبايل" onPress={() => verify()} />
      <PressBtn label="رجوع" kind="ghost" onPress={ctx.closeSheet} />
    </View>
  );
}

const styles = StyleSheet.create({
  grid3: { flexDirection: 'row', gap: 10 },
  passenger: { fontSize: 19, fontWeight: '900', color: C.txt },
  pickupTitle: { fontSize: 18, fontWeight: '900', color: C.txt, marginBottom: 6 },
  pickupRow: {
    paddingVertical: 10, borderTopWidth: 1, borderTopColor: C.line,
  },
  pickupWhen: {
    fontSize: 17, fontWeight: '900', color: C.yel, marginTop: 4,
  },
  optBtn: { justifyContent: 'space-between', paddingVertical: 15, marginTop: 9 },
  optTxt: { fontWeight: '900', color: C.txt, fontSize: 16, flex: 1 },
  bigCheck: { fontSize: 58, marginBottom: 6 },
  qrBox: {
    backgroundColor: '#fff', borderRadius: 22, padding: 14, marginVertical: 10,
  },
});
