// اعمل رحلة دلوقتي في أقل خطوات (محمد 2026-12-30): لازم يختار
// الخط والوجهة الأول — آخر خط اشتغل عليه أول اختيار واللي قبله
// تاني، والوجهة من الكيان أو إلى الكيان — وبعدها ضغطة إنشاء
// واحدة تنشرها للحجز متعينة عليه.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { C } from './theme';
import { useDriver } from './context';
import {
  Card, ErrorState, Field, LoadingState, Pill, PressBtn, styles as s,
} from './components';
import {
  IN_TRIP_REASON, countText, moneyText, quickTripDefaults,
  quickTripDeparture, validateQuickTrip,
} from './logic';

const DAY_LABELS = ['النهاردة', 'بكرة', 'بعد بكرة'];

export function CreateTripPage() {
  const ctx = useDriver();
  const [options, setOptions] = useState(null);
  const [error, setError] = useState(null);
  const [lineKey, setLineKey] = useState(null);
  const [direction, setDirection] = useState(null);
  const [dayOffset, setDayOffset] = useState(0);
  const [time, setTime] = useState('');
  const [fare, setFare] = useState('');
  const idempotencyKey = useRef(
    `quick-trip-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`);

  const load = async (force = false) => {
    setError(null);
    try {
      const data = await ctx.api.quickTripOptions({ force });
      setOptions(data);
      const defaults = quickTripDefaults(data);
      setLineKey(defaults.lineKey);
      setDirection(defaults.direction);
      setDayOffset(defaults.dayOffset);
      setTime(defaults.time);
      setFare(defaults.fare);
    } catch (e) {
      setError(e.message);
    }
  };

  useEffect(() => { load(); }, []);

  const line = useMemo(
    () => options?.lines?.find((row) => row.key === lineKey)
      || options?.lines?.[0] || null,
    [options, lineKey]);
  const dir = line?.directions?.[direction]
    || line?.directions?.[line?.default_direction] || null;

  const pickLine = (row) => {
    setLineKey(row.key);
    setDirection(row.default_direction);
    const next = row.directions?.[row.default_direction];
    if (next?.default_fare) setFare(String(Number(next.default_fare)));
  };

  const pickDirection = (code) => {
    setDirection(code);
    const next = line?.directions?.[code];
    if (next?.default_fare) setFare(String(Number(next.default_fare)));
  };

  if (!options && !error) {
    return <LoadingState text="بنجهز خطوطك… آخر خط اشتغلت عليه هيبقى أول اختيار" />;
  }
  if (error && !options) {
    return <ErrorState message={error} onRetry={() => load(true)} />;
  }
  if (!options?.can_create) {
    const activeTrip = options?.active_trip;
    return (
      <View>
        <Text style={s.h1}>اعمل رحلة دلوقتي</Text>
        <Card>
          <Text style={s.sub}>
            {options?.cannot_reason_ar
              || (activeTrip ? IN_TRIP_REASON : '')}
          </Text>
          {activeTrip ? (
            <Text style={s.label}>
              رحلتك الشغالة: {activeTrip.route_name}
              {activeTrip.status?.label_ar
                ? ` · ${activeTrip.status.label_ar}` : ''}
            </Text>
          ) : null}
          {activeTrip ? (
            <PressBtn label="ارجع لرحلتي" icon="bus"
              onPress={async () => {
                await ctx.selectTrip(activeTrip.id);
                ctx.go('trip');
              }} style={{ marginTop: 10 }} />
          ) : null}
          <PressBtn label="حدّث" icon="refresh" kind="ghost"
            onPress={() => load(true)} style={{ marginTop: 10 }} />
        </Card>
      </View>
    );
  }

  const problem = validateQuickTrip({ line, direction, dayOffset, time, fare });
  const departure = quickTripDeparture(dayOffset, time);

  const create = () => ctx.run('create-quick-trip', async () => {
    let result;
    try {
      result = await ctx.api.createQuickTrip({
        line_key: line.key,
        direction,
        departure_at: departure.toISOString(),
        fare_amount: fare,
      }, idempotencyKey.current);
    } catch (e) {
      // بدأ رحلته وهو فاتح الشاشة: حدّث الخيارات فتظهر شاشة
      // «إنت في رحلة دلوقتي» بدل ما يفضل واقف على الفورم.
      if (e?.code === 'active_trip'
        || String(e?.message || '').includes('في رحلة دلوقتي')) {
        await load(true).catch(() => {});
      }
      throw e;
    }
    const trip = result?.trip;
    if (trip?.id) {
      ctx.applyTrip(trip);
      await ctx.selectTrip(trip.id);
    }
    return 'رحلتك اتعملت واتنشرت للحجز ومتعينة عليك';
  });

  return (
    <View>
      <Text style={s.h1}>اعمل رحلة دلوقتي</Text>
      <Text style={s.sub}>
        اختار الخط والوجهة الأول: آخر خط اشتغلت عليه أول اختيار،
        واللي قبله تاني. وبعدها ضغطة إنشاء واحدة تنشرها للحجز.
      </Text>

      <Text style={styles.step}>١ · الخط</Text>
      {options.lines.map((row, index) => {
        const on = line?.key === row.key;
        return (
          <PressBtn
            key={row.key}
            kind="card"
            label={row.label_ar}
            notifyLabel={`اخترت خط ${row.label_ar}`}
            onPress={() => pickLine(row)}
            style={[styles.row, on && styles.rowOn]}
          >
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle}>{row.label_ar}</Text>
              <Text style={s.label}>
                {index === 0 ? 'آخر خط اشتغلت عليه · أول اختيار'
                  : index === 1 ? 'الخط اللي قبله · تاني اختيار'
                    : 'خط تاني تقدر تشتغل عليه'}
              </Text>
            </View>
            <Pill text={on ? 'مختار' : 'اختار'} kind={on ? 'y' : undefined} />
          </PressBtn>
        );
      })}

      <Text style={styles.step}>٢ · الوجهة</Text>
      <View style={styles.two}>
        {['from_kayan', 'to_kayan'].map((code) => {
          const option = line?.directions?.[code];
          const on = direction === code;
          return (
            <PressBtn
              key={code}
              kind="card"
              label={code === 'from_kayan' ? 'من الكيان' : 'إلى الكيان'}
              disabled={!option}
              disabledReason="الاتجاه ده مش متسجل على الخط ده"
              onPress={() => pickDirection(code)}
              style={[styles.half, on && styles.rowOn]}
            >
              <Text style={styles.rowTitle}>
                {code === 'from_kayan' ? 'من الكيان' : 'إلى الكيان'}
              </Text>
              <Text style={s.label}>
                {option
                  ? `${option.from_station} ← ${option.to_station}`
                  : 'مش متسجل على الخط ده'}
              </Text>
              {on ? <Pill text="مختار" kind="y" /> : null}
            </PressBtn>
          );
        })}
      </View>
      {dir?.stops?.length ? (
        <Text style={[s.label, { marginTop: 8 }]}>
          المحطات: {dir.stops.join(' ← ')}
        </Text>
      ) : null}

      <Text style={styles.step}>٣ · المعاد والسعر</Text>
      <View style={styles.three}>
        {DAY_LABELS.map((label, index) => (
          <PressBtn
            key={label}
            kind="card"
            label={label}
            onPress={() => setDayOffset(index)}
            style={[styles.third, dayOffset === index && styles.rowOn]}
          >
            <Text style={styles.rowTitle}>{label}</Text>
            {dayOffset === index ? <Pill text="مختار" kind="y" /> : null}
          </PressBtn>
        ))}
      </View>
      <Field label="ساعة التحرك (٢٤ ساعة)" value={time} onChangeText={setTime}
        placeholder="16:30" keyboardType="numbers-and-punctuation" />
      <Field label="سعر الكرسي بالجنيه" value={fare} onChangeText={setFare}
        placeholder="150" keyboardType="decimal-pad" />

      <Card style={{ marginTop: 14 }}>
        <Text style={styles.summary}>
          {dir ? `${dir.from_station} ← ${dir.to_station}` : ''}
          {' · '}{DAY_LABELS[dayOffset]} الساعة {time || '—'}
          {' · '}الكرسي {fare ? moneyText(fare) : '—'}
          {options.vehicle?.capacity
            ? ` · عربية ${countText(options.vehicle.capacity)} راكب` : ''}
        </Text>
      </Card>

      <PressBtn
        label="اعمل الرحلة وانشرها للحجز"
        busyKey="create-quick-trip"
        disabled={!!problem}
        disabledReason={problem || undefined}
        onPress={create}
        style={{ marginTop: 14 }}
      />
      <PressBtn label="رجوع لرحلاتي" kind="ghost"
        onPress={() => ctx.go('pick')} style={{ marginTop: 10 }} />
    </View>
  );
}

const styles = StyleSheet.create({
  step: {
    color: C.yel, fontWeight: '900', fontSize: 16,
    marginTop: 18, marginBottom: 8,
  },
  row: { justifyContent: 'flex-start', textAlign: 'right', marginTop: 8 },
  rowOn: { borderColor: C.yel, backgroundColor: 'rgba(255,210,31,0.08)' },
  rowTitle: { fontWeight: '900', color: C.txt, fontSize: 16 },
  two: { flexDirection: 'row', gap: 10 },
  half: { flex: 1, alignItems: 'flex-start' },
  three: { flexDirection: 'row', gap: 10 },
  third: { flex: 1, alignItems: 'center' },
  summary: { color: C.txt, fontWeight: '800', fontSize: 15, lineHeight: 24 },
});
