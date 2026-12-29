// عربيتي: إدارة كاملة — عداد وزيت وكاوتش ومصروفات وعطل طارئ
// وصيانة مستحقة وسجلات مباجنة. فلوسي: له/عليه/الصافي وكاش في
// الإيد ومعدل التحرك وفلوس كل رحلة — نفس أرقام الإدارة.
import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { C } from './theme';
import { useDriver } from './context';
import {
  Card, EmptyState, ErrorState, Field, Icon, InfoBtn, LoadingState,
  Pagination, Pill, PressBtn, ScreenTitle, StatCard, styles as s,
} from './components';
import {
  NOT_RECORDED, countText, dayText, earningsView, moneyText,
} from './logic';

const RECORD_KINDS = [
  { code: 'odometer', label: 'عداد الكيلومترات', icon: 'gauge', needsOdo: true },
  { code: 'oil_change', label: 'تغيير الزيت', icon: 'oil', needsOdo: true, interval: true },
  { code: 'tire', label: 'الكاوتش', icon: 'tire', needsOdo: true },
  { code: 'expense', label: 'مصروف عربية', icon: 'receipt', amount: true },
  { code: 'maintenance', label: 'صيانة', icon: 'wrench', amount: true },
  { code: 'note', label: 'ملحوظة', icon: 'doc' },
];

export function CarPage() {
  const ctx = useDriver();
  const [data, setData] = useState(null);
  const [records, setRecords] = useState(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // فتح الشاشة من الكاش لو طازة؛ «حدّث» والتسجيل بس يجبرا
  // طلب جديد.
  const load = useCallback(async (target = page, force = false) => {
    setError(null);
    try {
      const [vehicle, recs] = await Promise.all([
        ctx.api.vehicle({ force }),
        ctx.api.vehicleRecords(target, { force }).catch(() => null),
      ]);
      setData(vehicle);
      setRecords(recs);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page]);

  useEffect(() => { load(page); }, [load, page]);

  if (loading && !data) return <LoadingState text="بنفتح عربيتي…" />;
  if (error && !data) {
    return (
      <View>
        <ScreenTitle title="عربيتي" />
        <ErrorState message={error} onRetry={() => load(page, true)} />
      </View>
    );
  }
  const vehicle = data?.vehicle;
  if (!vehicle) {
    return <EmptyState title="لسه مفيش عربية مربوطة بيك"
      sub="كلّم الإدارة تربط عربيتك بحسابك." />;
  }
  const maintenance = vehicle.maintenance || records?.maintenance || [];
  const oil = maintenance.find((m) => m.code === 'oil');
  const tire = maintenance.find((m) => m.code === 'tire');

  const openRecord = (kind) => ctx.openSheet(kind.label,
    <RecordForm kind={kind} vehicle={vehicle}
      onDone={async () => { await load(1, true); setPage(1); }} />);

  return (
    <View>
      <ScreenTitle title="عربيتي"
        sub={`إدارة كاملة للعربية · ${vehicle.code || ''} · ${vehicle.capacity === 14
          ? 'عربية 14 راكب' : `ميني باص ${countText(vehicle.capacity)}`}`}
        info="زيت وكاوتش وعداد ومصروفات وعطل طارئ وصيانة مستحقة — كلها هنا وبتتسجل في الباك إند." />
      <Card>
        <View style={s.rowBetween}>
          <View>
            <Text style={s.label}>عداد الكيلومترات</Text>
            <Text style={s.num}>
              {vehicle.odometer_km != null
                ? `${countText(vehicle.odometer_km)} كم` : NOT_RECORDED}
            </Text>
          </View>
          <InfoBtn title="العداد"
            body="سجّل قراية العداد كل رحلة، ومنها بنحسب الزيت والكاوتش ومعدل التحرك." />
        </View>
        <PressBtn label="سجّل قراية العداد" kind="ghost"
          onPress={() => openRecord(RECORD_KINDS[0])} />
      </Card>

      <View style={[styles.grid2, { marginTop: 12 }]}>
        <MaintenanceCard title="تغيير الزيت" icon="oil" row={oil}
          onPress={() => openRecord(RECORD_KINDS[1])} />
        <MaintenanceCard title="الكاوتش" icon="tire" row={tire}
          onPress={() => openRecord(RECORD_KINDS[2])} />
      </View>

      {RECORD_KINDS.slice(3).map((kind) => (
        <PressBtn key={kind.code} kind="card" label={kind.label}
          onPress={() => openRecord(kind)} style={styles.rowBtn}>
          <View style={styles.rowIcon}>
            <Icon name={kind.icon} size={24} color="#d9f99d" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.rowTitle}>{kind.label}</Text>
            <Text style={s.label}>
              {kind.code === 'expense' ? 'بنزين · صيانة · غسيل · أي مصروف'
                : kind.code === 'maintenance' ? 'صيانة اتعملت واتسجلت'
                  : 'ملحوظة على العربية'}
            </Text>
          </View>
          <Pill text="سجّل" />
        </PressBtn>
      ))}

      <PressBtn label="عطل طارئ — بلّغ دلوقتي" kind="red" icon="warn"
        onPress={() => ctx.openSheet('عطل طارئ', (
          <BreakdownForm vehicle={vehicle}
            onDone={async () => { await load(1, true); setPage(1); }} />
        ))} />
      <Text style={[s.label, { textAlign: 'center', marginTop: 8 }]}>
        العطل الطارئ يبلّغ الإدارة على طول.
      </Text>

      <Text style={[s.h1, { fontSize: 20 }]}>سجلات العربية</Text>
      {(records?.results || records?.records || []).length ? (
        (records.results || records.records).map((record) => (
          <Card key={record.id} style={{ marginTop: 10 }}>
            <View style={s.rowBetween}>
              <Text style={styles.rowTitle}>
                {record.kind?.label_ar || record.kind?.code || 'تسجيل'}
              </Text>
              <Pill text={dayText(record.occurred_on)} />
            </View>
            <Text style={s.label}>
              {[
                record.odometer_km != null ? `عداد ${countText(record.odometer_km)} كم` : null,
                record.amount != null ? moneyText(record.amount) : null,
                record.notes || null,
              ].filter(Boolean).join(' · ') || NOT_RECORDED}
            </Text>
          </Card>
        ))
      ) : (
        <Text style={s.sub}>لسه ما اتسجلش حاجة على العربية دي.</Text>
      )}
      <Pagination page={records?.page || page} totalPages={records?.total_pages}
        count={records?.count} onPage={setPage} />
      <PressBtn label="حدّث" kind="ghost" icon="refresh" onPress={() => load(page, true)}
        notifyLabel="حدّثنا عربيتي" />
    </View>
  );
}

function MaintenanceCard({ title, icon, row, onPress }) {
  const state = row?.state?.code;
  const stateLabel = row?.state?.label_ar;
  const detail = !row || state === 'unknown'
    ? NOT_RECORDED
    : [
      row.last_km != null ? `آخر مرة عند ${countText(row.last_km)} كم` : null,
      row.km_left != null
        ? (Number(row.km_left) <= 0 ? 'استحقت خلاص'
          : `فاضل ${countText(row.km_left)} كم`) : null,
      row.next_date ? `الجاية ${dayText(row.next_date)}` : null,
    ].filter(Boolean).join(' · ');
  const progress = row?.km_left != null && row?.next_km && row?.last_km
    ? Math.max(0, Math.min(100,
      100 - (Number(row.km_left) / Math.max(1,
        Number(row.next_km) - Number(row.last_km))) * 100))
    : 0;
  return (
    <Card style={{ flex: 1 }}>
      <View style={styles.rowIcon}>
        <Icon name={icon} size={24} color={C.yel} />
      </View>
      <Text style={[styles.rowTitle, { marginTop: 10 }]}>{title}</Text>
      <Text style={s.label}>{detail}</Text>
      {stateLabel ? (
        <View style={{ marginTop: 8 }}>
          <Pill text={stateLabel}
            kind={state === 'overdue' ? 'r' : state === 'due_soon' ? 'y' : 'g'} />
        </View>
      ) : null}
      <View style={styles.progress}>
        <View style={[styles.progressFill, {
          width: `${progress}%`,
          backgroundColor: state === 'overdue' ? C.red
            : state === 'due_soon' ? '#f59e0b' : C.grn,
        }]} />
      </View>
      <PressBtn label={`سجّل ${title}`} kind="ghost" small onPress={onPress} />
    </Card>
  );
}

function RecordForm({ kind, vehicle, onDone }) {
  const ctx = useDriver();
  const [odometer, setOdometer] = useState(
    vehicle?.odometer_km != null ? String(Math.round(Number(vehicle.odometer_km))) : '');
  const [amount, setAmount] = useState('');
  const [interval, setInterval] = useState('5000');
  const [notes, setNotes] = useState('');
  const problems = [];
  if (kind.needsOdo && !odometer.trim()) problems.push('اكتب قراية العداد');
  if (kind.amount && !amount.trim()) problems.push('اكتب المبلغ');
  if (kind.code === 'note' && !notes.trim()) problems.push('اكتب الملحوظة');

  return (
    <View>
      <Text style={s.sub}>خطوة واحدة وتتسجل في عربيتي وفلوسي.</Text>
      {kind.needsOdo || kind.code === 'expense' || kind.code === 'maintenance' ? (
        <Field label="قراية العداد (كيلومتر)" value={odometer}
          onChangeText={setOdometer} placeholder="مثال: 184250"
          keyboardType="number-pad" />
      ) : null}
      {kind.interval ? (
        <Field label="التغيير الجاي بعد كام كيلو؟" value={interval}
          onChangeText={setInterval} placeholder="5000" keyboardType="number-pad" />
      ) : null}
      {kind.amount ? (
        <Field label="المبلغ بالجنيه" value={amount} onChangeText={setAmount}
          placeholder="المبلغ" keyboardType="number-pad" />
      ) : null}
      <Field label="ملحوظة (اختياري)" value={notes} onChangeText={setNotes}
        placeholder="أي تفصيلة" />
      <PressBtn label={`سجّل ${kind.label}`} kind="green" busyKey="vehicle-record"
        disabled={problems.length > 0} disabledReason={problems[0]}
        onPress={() => ctx.run('vehicle-record', async () => {
          await ctx.api.addVehicleRecord({
            kind: kind.code,
            odometer_km: odometer.trim() || null,
            amount: amount.trim() || null,
            interval_km: kind.interval ? Number(interval) || null : null,
            notes: notes.trim(),
          });
          ctx.closeSheet();
          await onDone();
          return `${kind.label} اتسجل وهننبهك قبل الاستحقاق`;
        })} />
      <PressBtn label="رجوع" kind="ghost" onPress={ctx.closeSheet} />
    </View>
  );
}

function BreakdownForm({ vehicle, onDone }) {
  const ctx = useDriver();
  const [notes, setNotes] = useState('');
  const [stopVehicle, setStopVehicle] = useState(false);
  return (
    <View>
      <Text style={s.sub}>
        هنبلّغ الإدارة دلوقتي. اكتب العطل فين وإيه اللي حصل.
      </Text>
      <Field label="إيه العطل؟" value={notes} onChangeText={setNotes}
        placeholder="مثال: العربية سخنت ووقفت عند قويسنا" />
      <PressBtn kind="card"
        label={stopVehicle ? 'العربية واقفة — وقّف بيع الكراسي ✓' : 'العربية لسه ماشية'}
        notifyLabel={stopVehicle ? 'العربية واقفة' : 'العربية ماشية'}
        onPress={() => setStopVehicle(!stopVehicle)} style={styles.optBtn}>
        <Text style={styles.optTxt}>
          {stopVehicle ? 'العربية واقفة — وقّف بيع الكراسي ✓' : 'العربية لسه ماشية'}
        </Text>
        <Pill text={stopVehicle ? 'واقفة' : 'ماشية'} kind={stopVehicle ? 'r' : 'g'} />
      </PressBtn>
      <PressBtn label="أيوه، بلّغ العطل" kind="red" busyKey="breakdown"
        disabled={!notes.trim()} disabledReason="اكتب إيه العطل الأول"
        onPress={() => ctx.run('breakdown', async () => {
          await ctx.api.addVehicleRecord({
            kind: 'breakdown',
            odometer_km: vehicle?.odometer_km ?? null,
            notes: notes.trim(),
            stop_vehicle: stopVehicle,
          });
          ctx.closeSheet();
          await onDone();
          return 'اتبلغ العطل — الإدارة عرفت على طول';
        })} />
      <PressBtn label="رجوع" kind="ghost" onPress={ctx.closeSheet} />
    </View>
  );
}

export function MoneyPage() {
  const ctx = useDriver();
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = useCallback(async (target = page, force = false) => {
    setError(null);
    try {
      setData(await ctx.api.earnings(target, { force }));
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page]);

  useEffect(() => { load(page); }, [load, page]);

  if (loading && !data) return <LoadingState text="بنفتح فلوسي…" />;
  if (error && !data) return <ErrorState message={error} onRetry={() => load(page, true)} />;
  const view = earningsView(data);
  const movement = view.movement || {};

  return (
    <View>
      <ScreenTitle title="فلوسي"
        sub="الأرباح وموقفك له / عليه — نفس أرقام الإدارة عنك بالظبط."
        info="«له» فلوس تشغيل عند جوّه من الأونلاين، و«عليه» نسبة جوّه من الكاش اللي في إيدك. دي مش أجرة سواق مخترعة." />
      <View style={styles.hero}>
        <Text style={styles.heroK}>الصافي</Text>
        <Text style={styles.heroBig}>{moneyText(view.net)}</Text>
        <Text style={styles.heroSub}>
          {view.summary || 'أول رحلة تخلص وتتسوى هتظهر هنا'}
        </Text>
      </View>
      <View style={[styles.grid2, { marginTop: 12 }]}>
        <StatCard label="ليك عند جوّه" style={{ flex: 1 }}
          value={moneyText(view.dueTo)} sub="من الدفع الأونلاين" />
        <StatCard label="عليك لجوّه" style={{ flex: 1 }}
          value={moneyText(view.owes)} sub="نسبة جوّه من الكاش" />
      </View>
      <View style={[styles.grid2, { marginTop: 12 }]}>
        <StatCard label="كاش في إيدك" style={{ flex: 1 }}
          value={moneyText(view.cashInHand)} sub="لسه ما اتورّدش" />
        <StatCard label="معدل التحرك" style={{ flex: 1 }}
          value={movement.distance_km != null
            ? `${countText(movement.distance_km)} كم` : NOT_RECORDED}
          sub={movement.average_speed_kmh != null
            ? `متوسط ${countText(movement.average_speed_kmh)} كم/ساعة`
            : 'من نقط لوكيشن «وصلت»'} />
      </View>

      <Text style={[s.h1, { fontSize: 20 }]}>رحلاتك وفلوسها</Text>
      {view.trips.length ? view.trips.map((trip) => (
        <Card key={trip.trip_id} style={{ marginTop: 10 }}>
          <View style={s.rowBetween}>
            <Text style={styles.rowTitle}>{trip.route_name}</Text>
            <Pill text={trip.status?.label_ar || ''} />
          </View>
          <Text style={s.label}>
            {dayText(trip.departure_at)} · {countText(trip.reservations_count)} حجز
            {' · كاش في إيدك '}{moneyText(trip.cash_collected_amount)}
            {' · أونلاين عند جوّه '}{moneyText(trip.online_paid_amount)}
            {' · نسبة جوّه '}{moneyText(trip.gowwa_share_amount)}
          </Text>
        </Card>
      )) : (
        <Text style={s.sub}>لسه ما اتسجلتش رحلات بفلوس.</Text>
      )}
      <Pagination page={view.page} totalPages={view.totalPages}
        count={view.count} onPage={setPage} />
      <PressBtn label="حدّث" kind="ghost" icon="refresh" onPress={() => load(page, true)}
        notifyLabel="حدّثنا فلوسي" />
    </View>
  );
}

const styles = StyleSheet.create({
  grid2: { flexDirection: 'row', gap: 12 },
  rowBtn: { justifyContent: 'flex-start', paddingVertical: 15, marginTop: 10 },
  rowIcon: {
    width: 46, height: 46, borderRadius: 16, backgroundColor: C.card2,
    borderWidth: 1, borderColor: C.line, alignItems: 'center',
    justifyContent: 'center',
  },
  rowTitle: { fontWeight: '900', color: C.txt, fontSize: 16 },
  optBtn: { justifyContent: 'space-between', paddingVertical: 15, marginTop: 9 },
  optTxt: { fontWeight: '900', color: C.txt, fontSize: 16, flex: 1 },
  progress: {
    height: 10, backgroundColor: 'rgba(255,255,255,0.11)', borderRadius: 999,
    overflow: 'hidden', marginTop: 10,
  },
  progressFill: { height: '100%', borderRadius: 999 },
  hero: {
    backgroundColor: '#166534', borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.17)', borderRadius: 30, padding: 20,
  },
  heroK: { color: C.grnTxt, fontSize: 13, fontWeight: '800' },
  heroBig: { fontSize: 44, fontWeight: '900', color: '#fff', marginVertical: 4 },
  heroSub: { color: C.grnTxt, fontSize: 15, fontWeight: '700' },
});
