// الدخول بالرقم الأول: مسجل يطلب كلمة المرور، غير مسجل يأكد
// بالرمز ويعيّن كلمة مرور ويكمل على طول. نسيت كلمة المرور:
// رمز استعادة ثم كلمة جديدة ودخول فوري.
import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { C } from './theme';
import { useDriver } from './context';
import {
  Card, ErrorState, Field, Icon, Pill, PressBtn, styles as s,
} from './components';
import {
  IN_TRIP_REASON, countText, isTripLive, normalizePhone, tripCounts,
  tripWhenText,
} from './logic';

export function LoginPage() {
  const ctx = useDriver();
  const [step, setStep] = useState('phone');
  // الرقم المحفوظ محليًا من آخر دخول ناجح — الخانة تتملى جاهزة،
  // وكلمة المرور بس اللي بتتكتب لو الجلسة انتهت.
  const [phone, setPhone] = useState(() => ctx.lastPhone || '');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [token, setToken] = useState(null);
  const [resendIn, setResendIn] = useState(0);

  useEffect(() => {
    if (!resendIn) return undefined;
    const t = setInterval(() => setResendIn((v) => Math.max(0, v - 1)), 1000);
    return () => clearInterval(t);
  }, [resendIn > 0]);

  const validPhone = normalizePhone(phone).length >= 11;

  const entry = () => ctx.run('login-entry', async () => {
    const result = await ctx.auth.phoneEntry(phone);
    if (result?.next === 'password') {
      setStep('password');
      return 'اكتب كلمة المرور';
    }
    await ctx.auth.requestOtp(phone, 'sign_in');
    setResendIn(60);
    setStep('otp');
    return 'بعتنا رمز التأكيد على موبايلك';
  });

  const login = () => ctx.run('login', async () => {
    await ctx.auth.login(phone, password);
    await ctx.afterLogin();
    return 'مسجل دخول — أول رحلة موجودة متعلمة ديفولت';
  });

  const verify = (purpose) => ctx.run('login-verify', async () => {
    const result = await ctx.auth.verifyOtp(phone, code, purpose);
    if (result?.password_required) {
      setStep('password');
      return 'اكتب كلمة المرور';
    }
    if (result?.setup_token) {
      setToken(result.setup_token);
      setStep('setup');
      return 'عيّن كلمة مرور وتدخل على طول';
    }
    if (result?.reset_token) {
      setToken(result.reset_token);
      setStep('reset');
      return 'عيّن كلمة مرور جديدة وتدخل على طول';
    }
    throw new Error('التأكيد ما كملش. حاول تاني.');
  });

  const forgot = () => ctx.run('login-forgot', async () => {
    await ctx.auth.requestOtp(phone, 'recover');
    setResendIn(60);
    setStep('recover');
    return 'لو الرقم مسجل هيوصله رمز الاستعادة';
  });

  const resend = (purpose) => ctx.run('login-resend', async () => {
    await ctx.auth.requestOtp(phone, purpose);
    setResendIn(60);
    return 'بعتنا رمز جديد';
  });

  const setup = (isReset) => ctx.run('login-setup', async () => {
    if (newPassword.length < 6) throw new Error('كلمة المرور قصيرة. اكتب 6 حروف على الأقل.');
    if (isReset) await ctx.auth.resetPassword(phone, token, newPassword);
    else await ctx.auth.setupPassword(phone, token, newPassword);
    await ctx.afterLogin();
    return 'مسجل دخول — أول رحلة موجودة متعلمة ديفولت';
  });

  return (
    <View style={styles.wrap}>
      <View style={styles.logo}><Icon name="bus" size={48} color={C.yel} strokeWidth={1.7} /></View>
      <Text style={styles.title}>أهلًا بيك يا كابتن</Text>
      <Text style={styles.sub}>سجّل دخولك وهتلاقي رحلتك القائمة أو الجاية على طول.</Text>

      {ctx.noProfile ? (
        <ErrorState message="الحساب ده مش مربوط بملف سواق محافظات. كلّم الإدارة تربطك، وبعدها سجّل دخولك تاني." />
      ) : null}
      {ctx.bootError && !ctx.session ? (
        <ErrorState message={ctx.bootError} onRetry={ctx.boot} />
      ) : null}

      {step === 'phone' ? (
        <>
          <Field label="رقم الموبايل" value={phone} onChangeText={setPhone}
            placeholder="01xxxxxxxxx" keyboardType="phone-pad" autoComplete="tel" />
          <PressBtn label="كمّل" busyKey="login-entry" disabled={!validPhone}
            disabledReason="اكتب رقم موبايلك صح الأول" onPress={entry} />
        </>
      ) : null}

      {step === 'password' ? (
        <>
          <Pill text={normalizePhone(phone)} />
          <Field label="كلمة المرور" value={password} onChangeText={setPassword}
            placeholder="••••••••" secureTextEntry autoComplete="current-password" />
          <PressBtn label="دخول" busyKey="login" disabled={!password}
            disabledReason="اكتب كلمة المرور" onPress={login} />
          <PressBtn label="نسيت كلمة المرور؟" kind="ghost" busyKey="login-forgot"
            onPress={forgot} />
          <PressBtn label="تغيير الرقم" kind="ghost"
            onPress={() => setStep('phone')} />
        </>
      ) : null}

      {(step === 'otp' || step === 'recover') ? (
        <>
          <Pill text={normalizePhone(phone)} />
          <Field label="رمز التأكيد" value={code} onChangeText={setCode}
            placeholder="الرمز اللي وصلك" keyboardType="number-pad" maxLength={6} />
          <PressBtn label="أكّد الرمز" busyKey="login-verify"
            disabled={code.trim().length < 4} disabledReason="اكتب الرمز اللي وصلك"
            onPress={() => verify(step === 'recover' ? 'recover' : 'sign_in')} />
          <PressBtn
            label={resendIn ? `ابعت الرمز تاني بعد ${countText(resendIn)} ثانية` : 'ابعت الرمز تاني'}
            kind="ghost" busyKey="login-resend" disabled={resendIn > 0}
            disabledReason="استنى شوية قبل ما تبعت رمز جديد"
            onPress={() => resend(step === 'recover' ? 'recover' : 'sign_in')} />
          <PressBtn label="تغيير الرقم" kind="ghost"
            onPress={() => setStep('phone')} />
        </>
      ) : null}

      {(step === 'setup' || step === 'reset') ? (
        <>
          <Field label="كلمة مرور جديدة" value={newPassword}
            onChangeText={setNewPassword} placeholder="6 حروف على الأقل"
            secureTextEntry autoComplete="new-password" />
          <PressBtn label="عيّن وادخل" busyKey="login-setup"
            disabled={newPassword.length < 6}
            disabledReason="كلمة المرور قصيرة. اكتب 6 حروف على الأقل."
            onPress={() => setup(step === 'reset')} />
        </>
      ) : null}

      <PressBtn label="أول مرة؟ شوف التطبيق في ٣ شاشات" kind="ghost"
        onPress={() => ctx.info('التطبيق في ٣ شاشات',
          '١) رحلتي — خطوتك الجاية زرار واحد كبير.\n٢) كراسي — مين دفع ومين لسه، وضغط الكرسي خطوات.\n٣) فلوسي — ليك وعليك والصافي من التسوية.')} />
    </View>
  );
}

export function PickTripPage() {
  const ctx = useDriver();
  const [picked, setPicked] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const trips = ctx.trips;
  const chosen = picked ?? trips[0]?.id ?? null;

  const refresh = async () => {
    setLoading(true);
    setError(null);
    try { await ctx.refreshHome(true); } catch (e) { setError(e.message); }
    setLoading(false);
  };

  return (
    <View>
      <Text style={s.h1}>اختار رحلتك</Text>
      <Text style={s.sub}>
        أول رحلة موجودة متعلمة ديفولت — دوس عليها أو اختار غيرها، وكل الشغل هيبقى منها.
      </Text>
      <PressBtn label="اعمل رحلة بنفسك" icon="bus"
        disabled={trips.some(isTripLive)}
        disabledReason={trips.some(isTripLive) ? IN_TRIP_REASON : undefined}
        notifyLabel="اعمل رحلة في أقل خطوات"
        onPress={() => ctx.go('createTrip')} style={{ marginBottom: 6 }} />
      {trips.some(isTripLive) ? (
        <Text style={[s.label, { marginBottom: 6 }]}>
          إنت في رحلة دلوقتي — خلّصها الأول وبعدها اعمل رحلة جديدة.
        </Text>
      ) : null}
      {error ? <ErrorState message={error} onRetry={refresh} /> : null}
      {!trips.length && !error ? (
        <Card style={{ alignItems: 'center', paddingVertical: 28 }}>
          <Icon name="bus" size={44} color={C.mut} />
          <Text style={[s.h1, { fontSize: 20, textAlign: 'center' }]}>
            مفيش رحلات متعيّنة ليك دلوقتي
          </Text>
          <Text style={[s.sub, { textAlign: 'center' }]}>
            اعمل رحلتك بنفسك من الزرار اللي فوق، أو حدّث عشان تتأكد من رحلات الإدارة.
          </Text>
          <PressBtn label="حدّث" icon="refresh" onPress={refresh}
            style={{ alignSelf: 'stretch' }} />
        </Card>
      ) : null}
      {trips.map((trip, i) => {
        const c = tripCounts(trip);
        const on = String(chosen) === String(trip.id);
        return (
          <PressBtn
            key={trip.id}
            kind="card"
            label={trip.route_name || trip.route?.name || 'رحلة'}
            notifyLabel={`اخترت ${trip.route_name || 'الرحلة'}`}
            onPress={() => setPicked(trip.id)}
            style={[styles.tripRow, on && styles.tripRowOn]}
          >
            <View style={styles.tripIcon}>
              <Icon name="bus" size={24} color={i === 0 ? C.yel : '#d9f99d'} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.tripTitle}>
                {trip.route_name || trip.route?.name || 'رحلة'}
              </Text>
              <Text style={s.label}>
                {tripWhenText(trip)} · {trip.vehicle?.capacity === 14
                  ? 'عربية 14 راكب' : `ميني باص ${countText(trip.vehicle?.capacity)}`}
                {i === 0 ? ' · أول رحلة موجودة (ديفولت)' : ''}
              </Text>
              <Text style={[s.label, { marginTop: 6 }]}>
                محجوز <Text style={styles.white}>{countText(c.booked)}</Text>
                {' · باقي '}<Text style={styles.white}>{countText(c.free)}</Text>
                {' كرسي · وصلوا وركبوا '}
                <Text style={styles.white}>{countText(c.arrived)}</Text>
              </Text>
            </View>
            <Pill text={on ? 'مختارة' : 'اختار'} kind={on ? 'y' : undefined} />
          </PressBtn>
        );
      })}
      {trips.length ? (
        <PressBtn
          label="افتح الرحلة دي"
          busyKey="pick-trip"
          disabled={chosen == null}
          disabledReason="اختار رحلة الأول"
          onPress={() => ctx.run('pick-trip', async () => {
            const detail = await ctx.selectTrip(chosen);
            const c = tripCounts(detail || trips.find(
              (t) => String(t.id) === String(chosen)));
            return `محجوز ${countText(c.booked)} · باقي ${countText(c.free)} كرسي · وصلوا ${countText(c.arrived)}`;
          })}
        />
      ) : null}
      {loading ? <Text style={[s.label, { textAlign: 'center' }]}>بنحدّث…</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { maxWidth: 460, width: '100%', alignSelf: 'center', paddingTop: 26 },
  logo: {
    width: 88, height: 88, borderRadius: 30, backgroundColor: '#052e16',
    alignItems: 'center', justifyContent: 'center', alignSelf: 'center',
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)', marginBottom: 18,
    shadowColor: '#000', shadowOpacity: 0.65, shadowRadius: 30,
    shadowOffset: { width: 0, height: 20 },
  },
  title: {
    fontSize: 27, fontWeight: '900', color: C.txt, textAlign: 'center',
  },
  sub: { color: C.mut, textAlign: 'center', marginTop: 6, marginBottom: 16 },
  tripRow: {
    justifyContent: 'flex-start', textAlign: 'right', paddingVertical: 15,
    marginTop: 10,
  },
  tripRowOn: { borderColor: C.yel, backgroundColor: 'rgba(255,210,31,0.08)' },
  tripIcon: {
    width: 46, height: 46, borderRadius: 16, backgroundColor: C.card2,
    borderWidth: 1, borderColor: C.line, alignItems: 'center',
    justifyContent: 'center',
  },
  tripTitle: { fontWeight: '900', color: C.txt, fontSize: 16 },
  white: { color: '#fff', fontWeight: '900' },
});
