// كومبوننتس السواق المشتركة: هيدر مميز ثابت، فوتر نافيجيشن
// أيكون + كلمة مرجعية، زرار بكل ضغطة لها ريأكشن وريسبونس
// ونوتيفيكيشن، شيت خطوات، كروت أرقام، خريطة رحلة، وكراسي.
import React, { useRef, useState } from 'react';
import {
  ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text,
  TextInput, View, useWindowDimensions,
} from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { C } from './theme';
import { useDriver } from './context';
import { vibrate } from './utils';
import {
  SEAT_STATE_AR, STOP_KIND_AR, countText, seatPayment, seatRows,
  seatStateCode, statusLabel, stopKind, stopName, tripStops,
} from './logic';
import { ROUTES } from './router';

export const ICONS = {
  trip: 'M12 21s7-5.6 7-11a7 7 0 1 0-14 0c0 5.4 7 11 7 11Z M12 12.6a2.6 2.6 0 1 0 0-5.2 2.6 2.6 0 0 0 0 5.2Z',
  seats: 'M7 4v9h10 M7 13h11a2 2 0 0 1 2 2v1H7 M7 20v-4 M18 20v-4',
  alerts: 'M18 16v-5a6 6 0 1 0-12 0v5l-2 3h16l-2-3Z M10 21a2.2 2.2 0 0 0 4 0',
  car: 'M4 16V8a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3v8 M3 16h18v3h-2.5 M3 19h2.5 M7.5 19h.01 M16.5 19h.01 M4 11.5h16',
  money: 'M3 9a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V9Z M3 10h18 M16.5 15h.01',
  bus: 'M4 16V7a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3v9 M3 16h18v3h-2.5 M3 19h2.5 M7.5 19h.01 M16.5 19h.01 M4 11h16 M12 4v7',
  check: 'M4 12.5 9.5 18 20 6.5',
  refresh: 'M20 12a8 8 0 1 1-2.3-5.6 M20 3v5h-5',
  compass: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z M15.5 8.5 13 13l-4.5 2.5L11 11l4.5-2.5Z',
  qr: 'M4 4h6v6H4z M14 4h6v6h-6z M4 14h6v6H4z M14 14h3v3h-3z M20 14v.01 M14 20v.01 M20 20v.01',
  warn: 'M12 3 2.5 20h19L12 3Z M12 10v4 M12 17.5v.01',
  swap: 'M4 7h13 M13 3l4 4-4 4 M20 17H7 M11 13l-4 4 4 4',
  oil: 'M12 3c3 4.5 6 8 6 11a6 6 0 1 1-12 0c0-3 3-6.5 6-11Z',
  tire: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z M12 3v5.5 M12 15.5V21 M3 12h5.5 M15.5 12H21',
  receipt: 'M5 4h14v16l-2.3-1.6L14.4 20l-2.4-1.6L9.6 20l-2.3-1.6L5 20V4Z M9 9h6 M9 13h6',
  doc: 'M6 3h9l5 5v13H6z M14 3v6h6 M9 13h7 M9 17h5',
  gauge: 'M4 14a8 8 0 1 1 16 0 M12 14l4.5-4.5 M5 19h14',
  wrench: 'M14.7 6.3a4.5 4.5 0 0 0-6 6L3 18v3h3l5.7-5.7a4.5 4.5 0 0 0 6-6L14 13l-3-3 3.7-3.7Z',
  pin: 'M12 21s7-5.6 7-11a7 7 0 1 0-14 0c0 5.4 7 11 7 11Z',
  phone: 'M5 4h4l2 5-2.5 1.5a12 12 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2Z',
};

export function Icon({ name, size = 24, color = C.txt, strokeWidth = 1.9 }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessible={false}>
      <Path d={ICONS[name] || ICONS.bus} stroke={color} strokeWidth={strokeWidth}
        fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

// كل ضغطة: ريأكشن فوري باين + اهتزاز، ريسبونس تحميل ثم علامة
// تمام على نفس الزرار، ونوتيفيكيشن — لو الأكشن ما طلّعش توست
// بيطلع تأكيد باسم الزرار.
export function PressBtn({
  label, onPress, kind = 'primary', busyKey, small, style, textStyle,
  disabled, disabledReason, notifyLabel, icon, children,
}) {
  const ctx = useDriver();
  const [pressed, setPressed] = useState(false);
  const busy = busyKey ? !!ctx.busy[busyKey] : false;
  const done = busyKey ? !!ctx.doneFlash[busyKey] : false;
  const started = useRef(0);
  const isDisabled = disabled || busy;
  const handle = async () => {
    if (isDisabled) {
      if (disabledReason) ctx.notify(disabledReason, 'سبب');
      return;
    }
    started.current = Date.now();
    try {
      const result = onPress ? await onPress() : null;
      setTimeout(() => {
        if (ctx.lastToastAt.current < started.current && (notifyLabel || label)) {
          ctx.notify(`تمام — ${notifyLabel || label}`);
        }
      }, 800);
      return result;
    } catch { return null; }
  };
  const kinds = {
    primary: { bg: C.yel, fg: C.yelInk, border: 'transparent' },
    green: { bg: C.grn, fg: '#fff', border: 'transparent' },
    ghost: { bg: 'transparent', fg: C.txt, border: C.line },
    card: { bg: C.card, fg: C.txt, border: C.line },
    red: { bg: C.redBg, fg: '#fecaca', border: 'transparent' },
    dangerGhost: { bg: 'transparent', fg: '#fecaca', border: 'rgba(248,113,113,0.45)' },
  };
  const k = kinds[kind] || kinds.primary;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!isDisabled, busy }}
      onPressIn={() => { setPressed(true); vibrate(15); }}
      onPressOut={() => setPressed(false)}
      onPress={handle}
      style={[styles.btn, small && styles.btnSmall, {
        backgroundColor: k.bg, borderColor: k.border,
        opacity: disabled ? 0.45 : 1,
        transform: [{ scale: pressed ? 0.965 : 1 }],
        shadowColor: done ? C.grn : 'transparent',
        shadowOpacity: done ? 0.9 : 0, shadowRadius: done ? 14 : 0,
        borderWidth: done ? 2 : 1.5,
        ...(done ? { borderColor: '#4ade80' } : null),
      }, style]}
    >
      {busy ? <ActivityIndicator color={k.fg} size="small" /> : null}
      {!busy && icon ? <Icon name={icon} size={small ? 18 : 22} color={k.fg} /> : null}
      {children || (
        <Text style={[styles.btnText, small && styles.btnTextSmall,
          { color: k.fg }, textStyle]}>
          {done ? `✓ ${label}` : label}
        </Text>
      )}
    </Pressable>
  );
}

export function InfoBtn({ title, body }) {
  const ctx = useDriver();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`شرح ${title}`}
      onPress={() => ctx.info(title, body)}
      onPressIn={() => vibrate(12)}
      style={({ pressed }) => [styles.infoBtn,
        { transform: [{ scale: pressed ? 0.9 : 1 }] }]}
    >
      <Text style={styles.infoTxt}>i</Text>
    </Pressable>
  );
}

export function Header() {
  const ctx = useDriver();
  const page = ROUTES[ctx.route]?.name || '';
  return (
    <View style={styles.header}>
      <View style={{ flex: 1, minWidth: 150 }}>
        <Text style={styles.brand} numberOfLines={1}>
          جوّه كابتن <Text style={{ color: C.yel }}>محافظات</Text>
        </Text>
        <Text style={styles.brandSub} numberOfLines={1}>
          <Text style={styles.hPage}>{page}</Text>
        </Text>
      </View>
      <View style={styles.headerSide}>
        <View style={styles.hState}>
          <View style={[styles.dot, {
            backgroundColor: ctx.session ? '#4ade80' : '#f59e0b',
          }]} />
          <Text style={styles.hStateTxt} numberOfLines={2}>{ctx.headerState}</Text>
        </View>
        {ctx.session ? (
          <PressBtn label="خروج" small kind="ghost" onPress={ctx.logout}
            style={styles.logoutBtn} notifyLabel="خرجت" />
        ) : null}
      </View>
    </View>
  );
}

const TABS = [
  ['trip', 'رحلتي', 'trip'], ['seats', 'كراسي', 'seats'],
  ['alerts', 'تنبيهات', 'alerts'], ['car', 'عربيتي', 'car'],
  ['money', 'فلوسي', 'money'],
];

export function FooterNav() {
  const ctx = useDriver();
  const { width } = useWindowDimensions();
  if (!ctx.session || ctx.route === 'login' || ctx.route === 'pick') return null;
  return (
    <View style={[styles.footer, { width: Math.min(640, width - 24) }]}>
      {TABS.map(([id, label, icon]) => {
        const on = ctx.route === id;
        return (
          <Pressable
            key={id}
            accessibilityRole="button"
            accessibilityLabel={label}
            accessibilityState={{ selected: on }}
            onPressIn={() => vibrate(15)}
            onPress={() => ctx.go(id)}
            style={({ pressed }) => [styles.tab, on && styles.tabOn,
              { transform: [{ scale: pressed ? 0.94 : 1 }] }]}
          >
            <Icon name={icon} size={24} color={on ? C.yelInk : '#b9cfc0'} />
            <Text style={[styles.tabTxt, on && { color: C.yelInk }]}>{label}</Text>
            {id === 'alerts' && ctx.alertsUnread > 0 ? (
              <View style={styles.tabBadge}>
                <Text style={styles.tabBadgeTxt}>{countText(ctx.alertsUnread)}</Text>
              </View>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

export function ToastStack() {
  const ctx = useDriver();
  if (!ctx.toasts.length) return null;
  return (
    <View style={styles.toastStack} pointerEvents="none">
      {ctx.toasts.map((t) => (
        <View key={t.id} style={styles.toast}>
          <Text style={styles.toastTxt}>{t.message}</Text>
        </View>
      ))}
    </View>
  );
}

export function SheetHost() {
  const ctx = useDriver();
  const sheet = ctx.sheet;
  return (
    <Modal visible={!!sheet} transparent animationType="slide"
      onRequestClose={ctx.closeSheet}>
      <Pressable style={styles.sheetBackdrop} onPress={ctx.closeSheet}>
        <Pressable style={styles.sheet} onPress={() => {}}>
          <ScrollView showsVerticalScrollIndicator={false}>
            {sheet?.title ? <Text style={styles.sheetTitle}>{sheet.title}</Text> : null}
            {sheet?.infoBody ? (
              <>
                <Text style={styles.sheetBody}>{sheet.infoBody}</Text>
                <PressBtn label="تمام" onPress={ctx.closeSheet} notifyLabel="تمام" />
              </>
            ) : sheet?.node}
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

export function Card({ children, style }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function StatCard({ label, value, sub, info, style }) {
  return (
    <Card style={style}>
      <View style={styles.rowBetween}>
        <Text style={styles.label}>{label}</Text>
        {info ? <InfoBtn title={label} body={info} /> : null}
      </View>
      <Text style={styles.num}>{value}</Text>
      {sub ? <Text style={styles.label}>{sub}</Text> : null}
    </Card>
  );
}

export function Pill({ text, kind }) {
  const bg = kind === 'y' ? C.amberBg : kind === 'g' ? C.grnSoft
    : kind === 'r' ? C.redBg : C.card2;
  const fg = kind === 'y' ? C.amberTxt : kind === 'g' ? C.grnTxt
    : kind === 'r' ? '#fecaca' : C.txt;
  return (
    <View style={[styles.pill, { backgroundColor: bg }]}>
      <Text style={[styles.pillTxt, { color: fg }]}>{text}</Text>
    </View>
  );
}

export function Field({
  label, value, onChangeText, placeholder, keyboardType, secureTextEntry,
  autoComplete, maxLength,
}) {
  return (
    <View>
      {label ? <Text style={[styles.label, { marginTop: 10 }]}>{label}</Text> : null}
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={C.mut}
        keyboardType={keyboardType}
        secureTextEntry={secureTextEntry}
        autoComplete={autoComplete}
        maxLength={maxLength}
        style={styles.input}
      />
    </View>
  );
}

export function ScreenTitle({ title, sub, info }) {
  return (
    <View>
      <View style={styles.rowBetween}>
        <Text style={styles.h1}>{title}</Text>
        {info ? <InfoBtn title={title} body={info} /> : null}
      </View>
      {sub ? <Text style={styles.sub}>{sub}</Text> : null}
    </View>
  );
}

export function LoadingState({ text = 'ثواني…' }) {
  return (
    <Card style={styles.centerCard}>
      <ActivityIndicator color={C.yel} size="large" />
      <Text style={[styles.sub, { marginTop: 12, textAlign: 'center' }]}>{text}</Text>
    </Card>
  );
}

export function ErrorState({ message, onRetry }) {
  return (
    <Card style={styles.centerCard}>
      <Icon name="warn" size={40} color={C.yel} />
      <Text style={[styles.sub, { marginTop: 12, textAlign: 'center' }]}>
        {message || 'حصلت مشكلة. حاول تاني.'}
      </Text>
      {onRetry ? (
        <PressBtn label="حاول تاني" icon="refresh" onPress={onRetry}
          style={{ alignSelf: 'stretch' }} />
      ) : null}
    </Card>
  );
}

export function EmptyState({ title, sub }) {
  return (
    <Card style={styles.centerCard}>
      <Icon name="bus" size={44} color={C.mut} />
      <Text style={[styles.h1, { fontSize: 20, textAlign: 'center' }]}>{title}</Text>
      {sub ? <Text style={[styles.sub, { textAlign: 'center' }]}>{sub}</Text> : null}
    </Card>
  );
}

export function Pagination({ page, totalPages, count, onPage, busyKey }) {
  if (!totalPages || totalPages <= 1) {
    return count != null
      ? <Text style={[styles.label, { textAlign: 'center', marginTop: 10 }]}>
          الكل {countText(count)}
        </Text> : null;
  }
  return (
    <View style={styles.pagination}>
      <PressBtn label="اللي قبلها" small kind="ghost" busyKey={busyKey}
        disabled={page <= 1} disabledReason="دي أول صفحة"
        onPress={() => onPage(page - 1)} style={{ flex: 1 }} />
      <Text style={styles.label}>
        صفحة {countText(page)} من {countText(totalPages)} · الكل {countText(count)}
      </Text>
      <PressBtn label="اللي بعدها" small kind="ghost" busyKey={busyKey}
        disabled={page >= totalPages} disabledReason="دي آخر صفحة"
        onPress={() => onPage(page + 1)} style={{ flex: 1 }} />
    </View>
  );
}

export function StationSteps({ trip }) {
  const stops = tripStops(trip);
  if (!stops.length) return null;
  const currentSeq = Math.max(0, ...stops
    .filter((s) => s.actual_arrival_at).map((s) => s.sequence || 0));
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.steps}>
      {stops.map((stop) => {
        const done = !!stop.actual_departure_at;
        const now = (stop.sequence || 0) === currentSeq && !done;
        const kind = stopKind(trip, stop);
        return (
          <View key={stop.id} style={styles.step}>
            <View style={[styles.stepDot, done && styles.stepDone,
              now && styles.stepNow]} />
            <Text style={[styles.stepName, now && { color: C.yel }]}
              numberOfLines={2}>
              {stopName(stop).split(' — ')[0]}
            </Text>
            <Text style={styles.stepKind}>{STOP_KIND_AR[kind]}</Text>
          </View>
        );
      })}
    </ScrollView>
  );
}

export function MapCard({ trip, locationText }) {
  const stops = tripStops(trip);
  const from = stops[0] ? stopName(stops[0]) : '';
  const to = stops.length ? stopName(stops[stops.length - 1]) : '';
  return (
    <View style={styles.map}>
      <Svg width="100%" height="100%" viewBox="0 0 400 238" preserveAspectRatio="none">
        <Defs>
          <LinearGradient id="rt" x1="0" y1="1" x2="1" y2="0">
            <Stop offset="0" stopColor="#22c55e" />
            <Stop offset="1" stopColor="#ffd21f" />
          </LinearGradient>
        </Defs>
        {[40, 90, 140, 190].map((y) => (
          <Path key={y} d={`M0 ${y}h400`} stroke="rgba(255,255,255,0.08)" />
        ))}
        {[50, 120, 190, 260, 330].map((x) => (
          <Path key={x} d={`M${x} 0v238`} stroke="rgba(255,255,255,0.08)" />
        ))}
        <Path d="M40 205 C120 190 130 120 205 112 S320 70 362 34" fill="none"
          stroke="rgba(255,255,255,0.2)" strokeWidth="10" strokeLinecap="round" />
        <Path d="M40 205 C120 190 130 120 205 112 S320 70 362 34" fill="none"
          stroke="url(#rt)" strokeWidth="5" strokeLinecap="round" />
        <Circle cx="40" cy="205" r="10" fill="#22c55e" stroke="#fff" strokeWidth="3" />
        <Circle cx="205" cy="112" r="8" fill="#0a2015" stroke="#ffd21f" strokeWidth="3" />
        <Circle cx="362" cy="34" r="10" fill="#ffd21f" stroke="#fff" strokeWidth="3" />
        <Rect x="101" y="145" width="34" height="26" rx="8" fill="#ffd21f" />
        <Path d="M108 162h20M112 145v17M124 145v17" stroke="#17230a"
          strokeWidth="2.4" fill="none" />
      </Svg>
      <View style={styles.mapLoc}>
        <Text style={styles.mapLocTxt}>📍 {locationText}</Text>
        <Text style={styles.mapLocSub}>
          اللوكيشن بيتبعت لما تضغط «وصلت» بس · مفيش تحديث وانت بتتحرك
        </Text>
        {from && to ? (
          <Text style={styles.mapLocSub}>{from} ← {to} · {statusLabel(trip)}</Text>
        ) : null}
      </View>
    </View>
  );
}

export function SeatMap({ trip, onSeat }) {
  const rows = seatRows(trip);
  const kind = trip?.layout?.layout_kind || trip?.vehicle?.layout_kind;
  const capacity = trip?.vehicle?.capacity || trip?.seats_total;
  return (
    <View style={styles.bus}>
      <View style={styles.busFront}>
        <View style={styles.wheel}><Text style={styles.wheelTxt}>سواق</Text></View>
        <Text style={styles.label}>
          {kind === 'microbus_14' || capacity === 14
            ? 'عربية 14 راكب — سواق جنبه 2 وورا أربع كنبات ×3'
            : `ميني باص ${countText(capacity)} — صفين وممر في النص`}
        </Text>
        <Text style={styles.label}>الباب</Text>
      </View>
      {rows.map((row, ri) => (
        <View key={ri} style={styles.bench}>
          {row.map((cell, ci) => {
            if (cell.type !== 'seat') {
              return (
                <View key={ci} style={styles.seatCell}>
                  <Text style={styles.aisleTxt}>
                    {cell.type === 'driver' ? 'سواق'
                      : cell.type === 'door' ? 'باب'
                        : cell.type === 'aisle' ? 'ممر' : ''}
                  </Text>
                </View>
              );
            }
            const seat = cell.seat;
            const state = seatStateCode(seat);
            const payment = seatPayment(seat);
            const colors = {
              paid: [C.grnSoft, '#22c55e'], cashdue: [C.amberBg, '#f59e0b'],
              boarded: [C.grn, C.grnTxt], hold: [C.blueBg, C.blue],
              blocked: ['rgba(255,255,255,0.04)', C.line],
            };
            const key = state === 'boarded' ? 'boarded'
              : payment?.code === 'online_paid' ? 'paid'
                : payment?.code === 'cash_due' ? 'cashdue'
                  : state === 'hold' ? 'hold'
                    : state === 'blocked' ? 'blocked' : null;
            const [bg, border] = key ? colors[key]
              : ['rgba(255,255,255,0.06)', 'rgba(255,255,255,0.3)'];
            return (
              <Pressable
                key={seat.id}
                accessibilityRole="button"
                accessibilityLabel={`كرسي ${seat.label} ${SEAT_STATE_AR[state] || ''}`}
                onPressIn={() => vibrate(15)}
                onPress={() => onSeat(seat)}
                style={({ pressed }) => [styles.seat, {
                  backgroundColor: bg, borderColor: border,
                  borderStyle: key ? 'solid' : 'dashed',
                  transform: [{ scale: pressed ? 0.94 : 1 }],
                }]}
              >
                <Text style={styles.seatNum}>{seat.label}</Text>
                <Text style={styles.seatState} numberOfLines={1}>
                  {payment && state !== 'boarded' ? payment.label
                    : SEAT_STATE_AR[state] || state}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ))}
      <View style={styles.legend}>
        <Pill text="مدفوع أونلاين" kind="g" />
        <Pill text="كاش عليه" kind="y" />
        <Pill text="ركب" kind="g" />
        <Pill text="فاضي" />
      </View>
    </View>
  );
}

export const styles = StyleSheet.create({
  header: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    gap: 10, backgroundColor: 'rgba(20,83,45,0.95)', borderWidth: 1,
    borderColor: 'rgba(255,210,31,0.27)', borderRadius: 24,
    paddingVertical: 12, paddingHorizontal: 14, zIndex: 50,
    shadowColor: '#000', shadowOpacity: 0.55, shadowRadius: 22,
    shadowOffset: { width: 0, height: 14 }, elevation: 8,
  },
  brand: { fontWeight: '900', fontSize: 21, color: C.txt, letterSpacing: -0.4 },
  brandSub: { fontSize: 11, color: C.mut, fontWeight: '700' },
  hPage: { fontSize: 12, color: C.yel, fontWeight: '900' },
  headerSide: {
    flexDirection: 'row', gap: 8, alignItems: 'center', flexWrap: 'wrap',
    justifyContent: 'flex-end', flexShrink: 1,
  },
  hState: {
    flexDirection: 'row', alignItems: 'center', gap: 7,
    backgroundColor: 'rgba(0,0,0,0.27)', borderWidth: 1, borderColor: C.line,
    paddingVertical: 7, paddingHorizontal: 11, borderRadius: 999, maxWidth: 168,
  },
  dot: { width: 9, height: 9, borderRadius: 5 },
  hStateTxt: { fontSize: 12, fontWeight: '800', color: C.txt },
  logoutBtn: { marginTop: 0, paddingVertical: 7, paddingHorizontal: 11 },
  footer: {
    position: 'absolute', bottom: 12, alignSelf: 'center',
    flexDirection: 'row', backgroundColor: 'rgba(10,31,20,0.96)',
    borderWidth: 1, borderColor: C.line, borderRadius: 28, padding: 8,
    zIndex: 40, shadowColor: '#000', shadowOpacity: 0.7, shadowRadius: 24,
    shadowOffset: { width: 0, height: 16 }, elevation: 10,
  },
  tab: {
    flex: 1, alignItems: 'center', paddingVertical: 8, paddingHorizontal: 2,
    borderRadius: 19, position: 'relative',
  },
  tabOn: { backgroundColor: C.yel },
  tabTxt: { fontWeight: '800', fontSize: 12.5, color: '#b9cfc0', marginTop: 3 },
  tabBadge: {
    position: 'absolute', top: 2, insetInlineEnd: '22%', backgroundColor: '#ef4444',
    minWidth: 18, height: 18, borderRadius: 999, alignItems: 'center',
    justifyContent: 'center', paddingHorizontal: 5,
  },
  tabBadgeTxt: { color: '#fff', fontSize: 10, fontWeight: '900' },
  btn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 8, borderRadius: 20, paddingVertical: 17, paddingHorizontal: 16,
    marginTop: 14, shadowColor: '#000', shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.25, shadowRadius: 18, elevation: 4,
  },
  btnSmall: { paddingVertical: 11, borderRadius: 16, marginTop: 10 },
  btnText: { fontSize: 18, fontWeight: '900', textAlign: 'center' },
  btnTextSmall: { fontSize: 15 },
  infoBtn: {
    width: 26, height: 26, borderRadius: 13, borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.35)', alignItems: 'center',
    justifyContent: 'center',
  },
  infoTxt: { color: '#fff', fontWeight: '900', fontSize: 13 },
  toastStack: {
    position: 'absolute', bottom: 112, left: 16, right: 16, zIndex: 90,
    alignItems: 'center', gap: 8,
  },
  toast: {
    backgroundColor: '#f0fdf4', borderRadius: 18, paddingVertical: 13,
    paddingHorizontal: 18, shadowColor: '#000', shadowOpacity: 0.45,
    shadowRadius: 20, shadowOffset: { width: 0, height: 12 }, maxWidth: 430,
  },
  toastTxt: { color: C.grnSoft, fontWeight: '900', textAlign: 'center' },
  sheetBackdrop: {
    flex: 1, backgroundColor: 'rgba(2,8,5,0.72)', justifyContent: 'flex-end',
    padding: 12,
  },
  sheet: {
    backgroundColor: '#0c2417', borderWidth: 1, borderColor: C.line,
    borderRadius: 28, padding: 22, maxHeight: '88%', alignSelf: 'center',
    width: '100%', maxWidth: 460,
  },
  sheetTitle: { fontSize: 21, fontWeight: '900', color: C.txt, marginBottom: 8 },
  sheetBody: { color: C.mut, lineHeight: 26, marginBottom: 8, fontSize: 15 },
  card: {
    backgroundColor: C.card, borderWidth: 1, borderColor: C.line,
    borderRadius: 24, padding: 16,
  },
  centerCard: { alignItems: 'center', marginTop: 16, paddingVertical: 28 },
  rowBetween: {
    flexDirection: 'row', justifyContent: 'space-between',
    alignItems: 'center', gap: 10,
  },
  label: { color: C.mut, fontSize: 13, fontWeight: '700' },
  num: { fontSize: 31, fontWeight: '900', color: C.txt, letterSpacing: -0.6 },
  pill: {
    paddingVertical: 4, paddingHorizontal: 10, borderRadius: 999,
    borderWidth: 1, borderColor: C.line, alignSelf: 'flex-start',
  },
  pillTxt: { fontSize: 12, fontWeight: '800' },
  input: {
    backgroundColor: 'rgba(0,0,0,0.25)', borderWidth: 1.5, borderColor: C.line,
    color: C.txt, borderRadius: 16, padding: 15, fontSize: 16,
    marginTop: 6, marginBottom: 6, textAlign: 'right',
  },
  h1: { fontSize: 26, fontWeight: '900', color: C.txt, marginTop: 18, marginBottom: 4 },
  sub: { color: C.mut, fontSize: 13.5, marginBottom: 14, lineHeight: 21 },
  pagination: {
    flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 14,
  },
  steps: { flexDirection: 'row', paddingVertical: 10, gap: 4 },
  step: { width: 76, alignItems: 'center' },
  stepDot: {
    width: 15, height: 15, borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.17)', borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.27)',
  },
  stepDone: { backgroundColor: C.grn, borderColor: '#4ade80' },
  stepNow: { backgroundColor: C.yel, borderColor: '#fff' },
  stepName: {
    fontSize: 10.5, color: C.mut, fontWeight: '700', marginTop: 6,
    textAlign: 'center', lineHeight: 15,
  },
  stepKind: { fontSize: 10, color: C.mut, opacity: 0.75 },
  map: {
    height: 238, borderRadius: 30, marginTop: 14, overflow: 'hidden',
    borderWidth: 1, borderColor: C.line, backgroundColor: C.bg2,
  },
  mapLoc: {
    position: 'absolute', top: 12, insetInlineStart: 12, maxWidth: '86%',
    backgroundColor: 'rgba(6,18,12,0.88)', borderWidth: 1, borderColor: C.line,
    borderRadius: 14, paddingVertical: 8, paddingHorizontal: 11,
  },
  mapLocTxt: { fontSize: 12, fontWeight: '800', color: C.txt },
  mapLocSub: { fontSize: 11.5, color: C.mut, marginTop: 2 },
  // جسم العربية اتجاهه مادي ثابت (السواق شمال والباب يمين) مهما
  // كانت لغة الشاشة RTL — من غير ده الصفوف بتتعكس والخريطة تبان معكوسة.
  bus: {
    direction: 'ltr',
    backgroundColor: 'rgba(255,255,255,0.05)', borderWidth: 1.5,
    borderColor: C.line, borderRadius: 34, padding: 16, marginTop: 12,
  },
  busFront: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    gap: 8, marginBottom: 12,
  },
  wheel: {
    width: 54, height: 54, borderRadius: 27, borderWidth: 3,
    borderColor: 'rgba(255,255,255,0.35)', alignItems: 'center',
    justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.25)',
  },
  wheelTxt: { fontSize: 11, fontWeight: '900', color: '#fff' },
  bench: { flexDirection: 'row', gap: 9, marginTop: 9 },
  seat: {
    flex: 1, aspectRatio: 0.98, borderWidth: 2, borderRadius: 18,
    alignItems: 'center', justifyContent: 'center', padding: 3,
  },
  seatCell: { flex: 1, aspectRatio: 0.98, alignItems: 'center', justifyContent: 'center' },
  aisleTxt: { color: 'rgba(255,255,255,0.35)', fontSize: 11, fontWeight: '800' },
  seatNum: { fontWeight: '900', fontSize: 17, color: '#fff' },
  seatState: { fontSize: 9.5, fontWeight: '800', color: C.mut },
  legend: {
    direction: 'rtl', flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12,
  },
});
