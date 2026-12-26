// تنبيهات: طريق وركاب وصيانة ورحلات من الباك إند، كارد قرار
// لحد هيركب، وبلاغ طريق بضغطة واحدة يوصل سواقين الخط والإدارة.
import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { C } from './theme';
import { useDriver } from './context';
import {
  Card, EmptyState, ErrorState, LoadingState, Pagination, Pill,
  PressBtn, ScreenTitle, styles as s,
} from './components';
import { ROAD_KINDS, alertKindCode, countText, dayText, timeText } from './logic';
import { vibrate } from './utils';

const KIND_ICON = {
  boarding_next_stop: '🙋', road_report: '🛣️', maintenance_due: '🔧',
  breakdown: '🚨', walk_in: '💺', info: '🔔',
};

export function AlertsPage() {
  const ctx = useDriver();
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = useCallback(async (target = page) => {
    setError(null);
    try {
      const result = await ctx.api.alerts(target);
      setData(result);
      ctx.setAlertsUnread(Number(result.alerts_unread || 0));
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page]);

  useEffect(() => { load(page); }, [load, page]);

  const alerts = data?.results || data?.alerts || [];
  const decision = alerts.find((a) => !a.acked_at
    && alertKindCode(a) === 'boarding_next_stop');

  const ack = (alert, message) => ctx.run(`ack-${alert.id}`, async () => {
    await ctx.api.ackAlert(alert.id);
    await load(page);
    return message || 'اتعلّم إنه اتشاف';
  });

  const roadReport = (kind) => ctx.run(`road-${kind.code}`, async () => {
    if (ctx.tripId == null) throw new Error('اختار رحلة الأول عشان البلاغ يوصل سواقين الخط.');
    const result = await ctx.api.roadReport(ctx.tripId, { kind: kind.code });
    await load(1);
    setPage(1);
    return result.message_ar || `بلاغ «${kind.label}» اتبعت للإدارة وسواقين الخط`;
  });

  return (
    <View>
      <ScreenTitle title="تنبيهات"
        sub="تنبيهات عمومًا وتنبيه طريق وحد هيركب في الطريق — صوت واهتزاز مختلفين لكل نوع."
        info="التنبيهات جاية من الباك إند: حد هيركب، بلاغات طريق سواقين الخط، صيانة مستحقة، وأعطال." />
      <View style={styles.chips}>
        <PressBtn small kind="card" label={ctx.muted ? 'الصوت مكتوم' : 'الصوت شغال'}
          onPress={() => ctx.setMuted(!ctx.muted)} style={styles.chip} />
        <PressBtn small kind="card" label="حدّث" icon="refresh"
          onPress={() => load(page)} notifyLabel="حدّثنا التنبيهات"
          style={styles.chip} />
      </View>

      {decision ? (
        <View style={styles.decision}>
          <View style={s.rowBetween}>
            <Pill text={ctx.trip?.route_name || 'رحلتك'} kind="y" />
            <Pill text="قرار سريع" kind="y" />
          </View>
          <Text style={styles.decisionTitle}>حد هيركب في الطريق</Text>
          <Text style={s.sub}>{decision.title}{decision.body ? ` · ${decision.body}` : ''}</Text>
          <View style={styles.grid2}>
            <PressBtn label="شفته" kind="dangerGhost" style={{ flex: 1 }}
              busyKey={`ack-${decision.id}`}
              onPress={() => ack(decision, 'تمام — اتعلّم إنه اتشاف')} />
            <PressBtn label="افتح الكراسي" style={{ flex: 1 }}
              onPress={async () => {
                await ack(decision, 'تمام — هنركّبه، افتح الكراسي');
                ctx.go('seats');
              }} />
          </View>
        </View>
      ) : null}

      {loading && !data ? <LoadingState text="بنفتح التنبيهات…" /> : null}
      {error && !data ? <ErrorState message={error} onRetry={() => load(page)} /> : null}
      {data && !alerts.length ? (
        <EmptyState title="مفيش تنبيهات" sub="أول ما يوصلك تنبيه هيظهر هنا." />
      ) : null}
      {alerts.map((alert) => {
        const kind = alertKindCode(alert);
        const seen = !!alert.acked_at;
        return (
          <PressBtn key={alert.id} kind="card" label={alert.title}
            notifyLabel={seen ? 'اتشاف خلاص' : 'اتعلّم إنه اتشاف'}
            onPress={() => (seen ? null : ack(alert))}
            style={[styles.alertRow, seen && { opacity: 0.62 }]}>
            <View style={styles.alertIcon}>
              <Text style={{ fontSize: 22 }}>{KIND_ICON[kind] || '🔔'}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.alertTitle}>{alert.title}</Text>
              {alert.body ? <Text style={s.label}>{alert.body}</Text> : null}
              <Text style={s.label}>
                {dayText(alert.created_at)} · {timeText(alert.created_at)}
              </Text>
            </View>
            <Pill text={seen ? 'اتشاف' : 'جديد'} kind={seen ? undefined : 'y'} />
          </PressBtn>
        );
      })}
      <Pagination page={data?.page || page} totalPages={data?.total_pages}
        count={data?.count} onPage={setPage} />

      <Text style={[s.h1, { fontSize: 20 }]}>بلاغ طريق — ضغطة واحدة</Text>
      <Text style={s.sub}>يوصل سواقين نفس الخط والإدارة على طول.</Text>
      <View style={styles.roadGrid}>
        {ROAD_KINDS.map((kind) => (
          <PressBtn key={kind.code} kind="card" label={kind.label}
            busyKey={`road-${kind.code}`}
            disabled={ctx.tripId == null}
            disabledReason="اختار رحلة الأول عشان البلاغ يوصل سواقين الخط"
            onPress={() => { vibrate([40, 30, 40]); return roadReport(kind); }}
            style={styles.roadBtn}>
            <View style={{ alignItems: 'center' }}>
              <Text style={{ fontSize: 30 }}>{kind.icon}</Text>
              <Text style={styles.roadTxt}>{kind.label}</Text>
            </View>
          </PressBtn>
        ))}
      </View>
      <Card style={{ marginTop: 14 }}>
        <Text style={s.label}>
          تنبيهاتك اللي ما اتشافتش: {countText(ctx.alertsUnread)}
        </Text>
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  chip: { marginTop: 0, paddingVertical: 10 },
  decision: {
    marginTop: 16, backgroundColor: '#1c2f12', borderWidth: 1.5,
    borderColor: C.yel, borderRadius: 28, padding: 18,
  },
  decisionTitle: { fontSize: 28, fontWeight: '900', color: C.txt, marginTop: 12 },
  grid2: { flexDirection: 'row', gap: 10 },
  alertRow: { justifyContent: 'flex-start', paddingVertical: 15, marginTop: 10 },
  alertIcon: {
    width: 46, height: 46, borderRadius: 16, backgroundColor: C.card2,
    borderWidth: 1, borderColor: C.line, alignItems: 'center',
    justifyContent: 'center',
  },
  alertTitle: { fontWeight: '900', color: C.txt, fontSize: 16 },
  roadGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  roadBtn: { width: '31%', paddingVertical: 16, marginTop: 0 },
  roadTxt: { fontWeight: '900', color: C.txt, marginTop: 6, textAlign: 'center' },
});
