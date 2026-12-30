// رحلتي: الخريطة هي الشاشة، والشيت تحتها حالة الرحلة، والزرار
// الحاسم باين دايمًا. محطات التحميل بس فيها زراير، المرور بيتعرف
// من التحرك، واللوكيشن بضغطة «وصلت» بس.
import React, { useCallback, useEffect, useState } from 'react';
import {
  AppState, StyleSheet, Text, View, useWindowDimensions,
} from 'react-native';
import { C } from './theme';
import { useDriver } from './context';
import {
  Card, EmptyState, ErrorState, Icon, InfoBtn, LoadingState, MapCard,
  Pill, PressBtn, StationSteps, StatCard, styles as s,
} from './components';
import {
  IN_TRIP_REASON, countText, isTripLive, locationAgeText, nextStepFor,
  nextStopFor,
  statusCode, statusLabel, stopName, tripCounts, tripWhenText,
} from './logic';
import { openDirections } from './utils';

export function useTripDetail() {
  const ctx = useDriver();
  const [loading, setLoading] = useState(!ctx.trip);
  const [error, setError] = useState(null);
  // load() العادية من الكاش لو البيانات طازة؛ load(true) بس
  // بضغطة «حدّث». مفيش تحديث دوري على السيرفر.
  const load = useCallback(async (force = false) => {
    if (ctx.tripId == null) { setLoading(false); return; }
    setError(null);
    try {
      await ctx.refreshTrip(ctx.tripId, force === true);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx.tripId]);
  useEffect(() => { load(); }, [load]);
  // الرجوع للتطبيق بعد ما كان في الخلفية: طلب واحد لو البيانات
  // قدمت، ومن الكاش لو لسه طازة.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') load();
    });
    const onVisible = () => {
      if (typeof document !== 'undefined' && !document.hidden) load();
    };
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisible);
    }
    return () => {
      sub.remove();
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisible);
      }
    };
  }, [load]);
  return { loading, error, load };
}

export function TripPage() {
  const ctx = useDriver();
  const { width } = useWindowDimensions();
  const { loading, error, load } = useTripDetail();
  const trip = ctx.trip;

  if (ctx.tripId == null) {
    return (
      <EmptyState title="مفيش رحلة مختارة"
        sub="اختار رحلتك الأول وكل الشغل هيبقى منها." />
    );
  }
  if (loading && !trip) return <LoadingState text="بنفتح رحلتك…" />;
  if (error && !trip) return <ErrorState message={error} onRetry={() => load(true)} />;
  if (!trip) return <EmptyState title="الرحلة مش باينة" sub="حدّث عشان تجيبها." />;

  const counts = tripCounts(trip);
  const step = nextStepFor(trip);
  const nextStop = nextStopFor(trip);
  const waiting = trip.waiting_at_next_stop ?? nextStop?.passengers_waiting ?? 0;
  const wide = width >= 900;

  const doStep = () => ctx.run('trip-step', async () => {
    const body = { action: step.action };
    if (step.station_id != null) body.station_id = step.station_id;
    const detail = await ctx.api.movement(trip.id, body);
    let locationMessage = '';
    if (step.sendsLocation) {
      const loc = await ctx.sendLocationOnce(trip.id);
      locationMessage = ` · ${loc.message}`;
    }
    await ctx.flushLocationQueue();
    // رد الحركة راجع بتفاصيل الرحلة كاملة — تتطبق على طول من
    // غير طلب تاني، والقائمة تتحدث لما تتفتح لو قدمت.
    if (!ctx.applyTrip(detail)) {
      await ctx.refreshTrip(trip.id, true).catch(() => {});
    }
    if (step.action === 'complete') {
      return `الرحلة خلصت${locationMessage}`;
    }
    return `${step.notify || step.label}${locationMessage}`;
  });

  return (
    <View>
      {ctx.tripCached ? (
        <Card style={styles.cached}>
          <Text style={styles.cachedTxt}>
            دي آخر بيانات وصلتك قبل النت ما يقطع — حدّث أول ما النت يرجع.
          </Text>
          <PressBtn label="حدّث" small icon="refresh" onPress={() => load(true)} />
        </Card>
      ) : null}

      <View style={styles.hero}>
        <View style={s.rowBetween}>
          <Pill text={trip.route_name || trip.route?.name || 'رحلة'} kind="y" />
          <Pill text={statusLabel(trip)} />
        </View>
        <Text style={styles.heroK}>رحلتك المختارة · {tripWhenText(trip)}</Text>
        <Text style={styles.heroBig}>
          {trip.stops?.length
            ? `${stopName(trip.stops[0])} ← ${stopName(trip.stops[trip.stops.length - 1])}`
            : trip.route_name}
        </Text>
        <StationSteps trip={trip} />
      </View>

      <MapCard trip={trip}
        locationText={locationAgeText(trip.location?.last_location_at)} />

      <View style={styles.sheetCard}>
        <View style={s.rowBetween}>
          <View style={{ flex: 1 }}>
            <Text style={s.label}>المحطة الجاية</Text>
            <Text style={styles.nextStation}>
              {nextStop ? stopName(nextStop) : '—'}
            </Text>
          </View>
          <InfoBtn title="المحطة الجاية"
            body="دي أول محطة تحميل هتقف فيها أو نهاية الخط. محطات المرور والنزول ما لهاش زراير وبتتعرف من التحرك، والزرار الكبير هو خطوتك الجاية بس." />
        </View>
        <View style={[styles.grid3, wide && styles.gridWide]}>
          <View><Text style={s.num}>{countText(waiting)}</Text>
            <Text style={s.label}>هيركبوا</Text></View>
          <View><Text style={s.num}>{countText(counts.arrived)}</Text>
            <Text style={s.label}>وصلوا وركبوا</Text></View>
          <View><Text style={s.num}>{countText(counts.free)}</Text>
            <Text style={s.label}>كرسي فاضي</Text></View>
        </View>
        {step ? (
          <PressBtn label={step.label} busyKey="trip-step" onPress={doStep} />
        ) : (
          <PressBtn label="شوف فلوس الرحلة" onPress={() => ctx.go('money')} />
        )}
        <View style={styles.grid2}>
          <PressBtn label="الاتجاهات" kind="ghost" icon="compass"
            onPress={() => openDirections(nextStop)}
            notifyLabel="فتحنا اتجاهات خرائط الجهاز للمحطة الجاية"
            style={{ flex: 1 }} />
          <PressBtn label="حدّث" kind="ghost" icon="refresh" onPress={() => load(true)}
            notifyLabel="حدّثنا بيانات الرحلة" style={{ flex: 1 }} />
        </View>
      </View>

      <View style={[styles.grid2, { marginTop: 14 }]}>
        <StatCard label="محجوز / باقي" style={{ flex: 1 }}
          value={`${countText(counts.booked)} / ${countText(counts.free)}`}
          sub={`من ${countText(counts.total)} في الرحلة دي`}
          info="محجوز كام كرسي وباقي كام كرسي في الرحلة دي من الباك إند على طول." />
        <StatCard label="مهلة انتظارك" style={{ flex: 1 }}
          value={trip.wait_minutes != null ? `${countText(trip.wait_minutes)}د` : '—'}
          sub="إنت اللي محددها"
          info="مهلة انتظار الراكب اللي إنت محددها، وعدم الحضور ما يتسجلش قبلها." />
      </View>

      <PressBtn kind="card" label="اعمل رحلة دلوقتي"
        disabled={isTripLive(trip)}
        disabledReason={isTripLive(trip) ? IN_TRIP_REASON : undefined}
        notifyLabel="اختار الخط والوجهة الأول"
        onPress={() => ctx.go('createTrip')}
        style={styles.rowBtn}>
        <View style={styles.rowIcon}><Icon name="bus" size={24} color={C.yel} /></View>
        <View style={{ flex: 1 }}>
          <Text style={styles.rowTitle}>اعمل رحلة دلوقتي</Text>
          <Text style={s.label}>
            {isTripLive(trip)
              ? 'إنت في رحلة دلوقتي — خلّصها الأول وبعدها اعمل رحلة جديدة'
              : 'اختار الخط والوجهة: من الكيان أو إلى الكيان، وبعدها ضغطة إنشاء'}
          </Text>
        </View>
        <Pill text={isTripLive(trip) ? 'في رحلة' : 'اختار'} kind="y" />
      </PressBtn>

      <PressBtn kind="card" label="غيّر الرحلة" onPress={() => ctx.go('pick')}
        style={styles.rowBtn}>
        <View style={styles.rowIcon}><Icon name="swap" size={24} color="#d9f99d" /></View>
        <View style={{ flex: 1 }}>
          <Text style={styles.rowTitle}>غيّر الرحلة</Text>
          <Text style={s.label}>اختار رحلة تانية وكل الشغل يبقى منها</Text>
        </View>
        <Pill text="رحلاتي" />
      </PressBtn>

      <PressBtn kind="card" label="بلاغ طريق بضغطة" onPress={() => ctx.go('alerts')}
        style={styles.rowBtn}>
        <View style={styles.rowIcon}><Icon name="warn" size={24} color={C.yel} /></View>
        <View style={{ flex: 1 }}>
          <Text style={styles.rowTitle}>بلاغ طريق بضغطة</Text>
          <Text style={s.label}>زحمة · حادث · طريق مقفول · مطر · عطل</Text>
        </View>
        <Pill text="تنبيهات" kind="y" />
      </PressBtn>

      {statusCode(trip) === 'completed' ? (
        <Text style={[s.label, { textAlign: 'center', marginTop: 12 }]}>
          الرحلة دي خلصت — اختار رحلة تانية من «غيّر الرحلة».
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  cached: { marginTop: 14, borderColor: 'rgba(255,210,31,0.4)' },
  cachedTxt: { color: C.amberTxt, fontWeight: '800', lineHeight: 22 },
  hero: {
    marginTop: 16, backgroundColor: '#166534', borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.17)', borderRadius: 30, padding: 20,
    overflow: 'hidden',
  },
  heroK: { color: C.grnTxt, fontSize: 13, fontWeight: '800', marginTop: 14 },
  heroBig: {
    fontSize: 30, fontWeight: '900', color: '#fff', lineHeight: 38,
    marginTop: 4,
  },
  sheetCard: {
    marginTop: -30, marginHorizontal: 6, backgroundColor: 'rgba(12,36,23,0.97)',
    borderWidth: 1, borderColor: C.line, borderRadius: 28, padding: 18,
    shadowColor: '#000', shadowOpacity: 0.6, shadowRadius: 26,
    shadowOffset: { width: 0, height: 16 }, elevation: 8,
  },
  nextStation: { fontSize: 19, fontWeight: '900', color: C.txt },
  grid3: { flexDirection: 'row', gap: 12, marginTop: 14 },
  gridWide: { maxWidth: 640 },
  grid2: { flexDirection: 'row', gap: 12 },
  rowBtn: { justifyContent: 'flex-start', paddingVertical: 15, marginTop: 10 },
  rowIcon: {
    width: 46, height: 46, borderRadius: 16, backgroundColor: C.card2,
    borderWidth: 1, borderColor: C.line, alignItems: 'center',
    justifyContent: 'center',
  },
  rowTitle: { fontWeight: '900', color: C.txt, fontSize: 16 },
});
