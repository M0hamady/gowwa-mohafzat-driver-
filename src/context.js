// كونتكست السواق: صاحب الحالة، بيتعامل مع اللوكل ستورج والباك
// إند، والكومبوننتس تاخد منه بس — مفيش كومبوننت يقرأ تخزين أو
// يبعت طلب بنفسه. كل أكشن: ريأكشن ضغطة معروف، ريسبونس تحميل
// بمهلة ثم علامة تمام، ونوتيفيكيشن توست + سجل محفوظ.
import React, {
  createContext, useCallback, useContext, useEffect, useMemo, useRef, useState,
} from 'react';
import { Platform } from 'react-native';
import {
  KEYS, hydrateLocal, readLocal, removeLocal, writeLocal,
} from './storage';
import {
  authApi, driverApi, getSession, reloadSessionFromLocal, saveSession,
  seedTripCache, setSessionDeadHandler,
} from './api';
import {
  defaultTrip, sanitizeTripCache, shouldSendLocation, statusLabel,
  tripsFromHome,
} from './logic';
import { listenRoute, parseRoute, writeRoute } from './router';
import { captureLocation, vibrate, watchLocation } from './utils';
import { ensurePermissions, readPermissions } from './permissions';
import {
  enableDriverPush, ensureDriverPushRegistration, onDriverPush,
  readPushState, sendDriverPushTest, unregisterDriverPush,
} from './push';
import { pushTargetRoute, pushTestMessage } from './push-state';

const DriverContext = createContext(null);

export function useDriver() {
  const ctx = useContext(DriverContext);
  if (!ctx) throw new Error('useDriver لازم يبقى جوه DriverProvider');
  return ctx;
}

export function DriverProvider({ children }) {
  const [ready, setReady] = useState(Platform.OS === 'web');
  const [session, setSession] = useState(() => getSession());
  const [lastPhone, setLastPhone] = useState(
    () => readLocal(KEYS.lastPhone, '') || '');
  const [route, setRoute] = useState(() => parseRoute()
    || readLocal(KEYS.route, null) || 'trip');
  const [driver, setDriver] = useState(null);
  const [home, setHome] = useState(null);
  const [trips, setTrips] = useState([]);
  const [tripId, setTripId] = useState(() => readLocal(KEYS.tripId, null));
  const [trip, setTrip] = useState(null);
  const [tripCached, setTripCached] = useState(false);
  const [alertsUnread, setAlertsUnread] = useState(0);
  const [muted, setMutedState] = useState(() => !!readLocal(KEYS.muted, false));
  const [toasts, setToasts] = useState([]);
  const [sheet, setSheet] = useState(null);
  const [busy, setBusy] = useState({});
  const [doneFlash, setDoneFlash] = useState({});
  const [bootError, setBootError] = useState(null);
  const [noProfile, setNoProfile] = useState(false);
  const [permissions, setPermissions] = useState(() => readPermissions());
  const [pushState, setPushState] = useState(null);
  const lastToastAt = useRef(0);
  const stateRef = useRef({});
  stateRef.current = { session, route, tripId, trip, trips, muted };

  const notify = useCallback((message, kind = 'أكشن') => {
    if (!message) return;
    lastToastAt.current = Date.now();
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-2), { id, message, kind }]);
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 3400);
    const log = readLocal(KEYS.notifications, []) || [];
    writeLocal(KEYS.notifications,
      [{ message, kind, at: new Date().toISOString() }, ...log].slice(0, 100));
    if (!stateRef.current.muted) vibrate(25);
    if (Platform.OS === 'web' && typeof Notification !== 'undefined'
      && Notification.permission === 'granted'
      && typeof document !== 'undefined' && document.hidden) {
      try { new Notification('جوّه كابتن محافظات', { body: message }); } catch { /* تجاهل */ }
    }
  }, []);

  const go = useCallback((id) => {
    const logged = !!stateRef.current.session;
    const target = !logged && id !== 'login' ? 'login' : id;
    setRoute(target);
    writeLocal(KEYS.route, target);
    writeRoute(target);
  }, []);

  useEffect(() => listenRoute((id) => go(id)), [go]);

  useEffect(() => {
    setSessionDeadHandler(() => {
      setSession(null);
      setDriver(null);
      setHome(null);
      setTrips([]);
      setTrip(null);
      go('login');
      notify('جلسة الدخول انتهت. سجّل دخولك تاني.');
    });
    return () => setSessionDeadHandler(null);
  }, [go, notify]);

  // force بس بضغطة «حدّث»؛ غير كده قراءة طازة من الكاش
  // ما تحملش على السيرفر.
  const refreshHome = useCallback(async (force = false) => {
    const data = await driverApi.home({ force });
    setHome(data);
    setDriver(data.driver || null);
    setAlertsUnread(Number(data.alerts_unread || 0));
    const list = tripsFromHome(data);
    setTrips(list);
    return { data, list };
  }, []);

  const refreshTrip = useCallback(async (id, force = false) => {
    const targetId = id ?? stateRef.current.tripId;
    if (targetId == null) return null;
    try {
      const detail = await driverApi.trip(targetId, { force });
      setTrip(detail);
      setTripCached(false);
      writeLocal(KEYS.lastTrip, { at: Date.now(), trip: sanitizeTripCache(detail) });
      return detail;
    } catch (e) {
      const cached = readLocal(KEYS.lastTrip, null);
      if (cached?.trip && String(cached.trip.id) === String(targetId)) {
        setTrip(cached.trip);
        setTripCached(true);
        return cached.trip;
      }
      throw e;
    }
  }, []);

  // تفاصيل رحلة راجعة من رد كتابة: تتطبق وتتزرع في الكاش
  // بدل ما تتجاب من السيرفر تاني.
  const applyTrip = useCallback((detail) => {
    if (!detail?.id) return null;
    setTrip(detail);
    setTripCached(false);
    seedTripCache(detail.id, detail);
    writeLocal(KEYS.lastTrip, { at: Date.now(), trip: sanitizeTripCache(detail) });
    return detail;
  }, []);

  const selectTrip = useCallback(async (id, { open = true } = {}) => {
    setTripId(id);
    writeLocal(KEYS.tripId, id);
    const detail = await refreshTrip(id);
    if (open) go('trip');
    return detail;
  }, [go, refreshTrip]);

  // بداية: جلسة محفوظة تدخل على طول، وأول رحلة موجودة ديفولت.
  const boot = useCallback(async () => {
    setBootError(null);
    setNoProfile(false);
    // الدخول المحفوظ محليًا يرجع قبل أي شاشة — على الموبايل
    // الجلسة بتوصل بعد hydrate، فمن غير السطر ده كل فتحة
    // كانت بتطلب تسجيل من الأول.
    reloadSessionFromLocal();
    setLastPhone(readLocal(KEYS.lastPhone, '') || '');
    if (!getSession()) {
      setSession(null);
      go('login');
      setReady(true);
      return;
    }
    setSession(getSession());
    try {
      const { data, list } = await refreshHome();
      const stored = readLocal(KEYS.tripId, null);
      const chosen = list.find((t) => String(t.id) === String(stored))
        || defaultTrip(data);
      const wanted = parseRoute() || readLocal(KEYS.route, null);
      if (chosen) {
        setTripId(chosen.id);
        writeLocal(KEYS.tripId, chosen.id);
        // تفاصيل الرحلة وقت الحاجة بس: لو هيفتح عليها أو على
        // كراسيها. غير كده تتجاب أول ما يفتحها.
        if (!wanted || wanted === 'login' || wanted === 'trip'
          || wanted === 'seats') {
          await refreshTrip(chosen.id).catch(() => {});
        }
      }
      go(wanted && wanted !== 'login' ? wanted : (chosen ? 'trip' : 'pick'));
    } catch (e) {
      if (e?.status === 404) {
        setNoProfile(true);
        go('login');
      } else if (e?.status === 401 || e?.status === 403) {
        saveSession(null);
        setSession(null);
        go('login');
      } else {
        setBootError(e?.message || 'مفيش اتصال بالخادم دلوقتي. حاول تاني.');
        const cached = readLocal(KEYS.lastTrip, null);
        if (cached?.trip) {
          setTrip(cached.trip);
          setTripId(cached.trip.id);
          setTripCached(true);
          go('trip');
        }
      }
    } finally {
      setReady(true);
    }
  }, [go, refreshHome, refreshTrip]);

  useEffect(() => {
    hydrateLocal().then(() => {
      setMutedState(!!readLocal(KEYS.muted, false));
      setTripId(readLocal(KEYS.tripId, null));
      boot();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const afterLogin = useCallback(async () => {
    setSession(getSession());
    setLastPhone(readLocal(KEYS.lastPhone, '') || '');
    setNoProfile(false);
    const { data, list } = await refreshHome();
    const chosen = defaultTrip(data);
    if (chosen) {
      setTripId(chosen.id);
      writeLocal(KEYS.tripId, chosen.id);
      // شاشة الاختيار محتاجة القائمة بس؛ تفاصيل الرحلة تتجاب
      // لما يفتحها، مش تحميل على السيرفر من دلوقتي.
    }
    go('pick');
    return list;
  }, [go, refreshHome]);

  const logout = useCallback(async () => {
    // الجهاز ما يفضلش يرن لحساب خرج منه؛ إلغاء التسجيل قبل مسح
    // الجلسة لأن الطلب محتاجها، وفشله ما يمنعش الخروج.
    await unregisterDriverPush().catch(() => undefined);
    authApi.logout();
    setSession(null);
    setDriver(null);
    setHome(null);
    setTrips([]);
    setTrip(null);
    setAlertsUnread(0);
    setPushState(null);
    removeLocal(KEYS.lastTrip);
    go('login');
    notify('خرجت — سجّل دخولك لما ترجع');
  }, [go, notify]);

  // أكشن كامل: تحميل على نفس الزرار، علامة تمام، نوتيفيكيشن،
  // وخطأ واضح بـ«حاول تاني» من غير ما يضيع مكان السواق.
  const run = useCallback(async (key, fn, successMessage) => {
    if (stateRef.current.busy?.[key]) return null;
    setBusy((prev) => ({ ...prev, [key]: true }));
    try {
      const result = await fn();
      setDoneFlash((prev) => ({ ...prev, [key]: Date.now() }));
      setTimeout(() => setDoneFlash((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      }), 1100);
      const message = typeof successMessage === 'function'
        ? successMessage(result) : successMessage;
      if (message) notify(message);
      return result;
    } catch (e) {
      notify(e?.message || 'حصلت مشكلة. حاول تاني.', 'خطأ');
      throw e;
    } finally {
      setBusy((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  }, [notify]);
  stateRef.current.busy = busy;

  const openSheet = useCallback((title, node) => setSheet({ title, node }), []);
  const closeSheet = useCallback(() => setSheet(null), []);
  const info = useCallback((title, body) => {
    setSheet({ title, infoBody: body });
  }, []);

  const setMuted = useCallback((value) => {
    setMutedState(value);
    writeLocal(KEYS.muted, value);
    notify(value ? 'كتمنا صوت التنبيهات' : 'الصوت رجع شغال');
  }, [notify]);

  // نقطة لوكيشن فورية بضغطة «وصلت» فوق التتبع المستمر، ولو
  // النت قاطع تتخزن وتتبعت أول ما يرجع.
  const sendLocationOnce = useCallback(async (targetTripId) => {
    const point = await captureLocation();
    if (!point.ok) {
      return {
        sent: false,
        message: point.reason === 'denied'
          ? 'اتسجل وصولك، بس اللوكيشن ما اتبعتش — اسمح بالموقع من إعدادات المتصفح'
          : 'اتسجل وصولك، واللوكيشن ما اتبعتش المرة دي',
      };
    }
    const { ok, ...body } = point;
    try {
      await driverApi.location(targetTripId, body);
      return { sent: true, message: 'اللوكيشن اتبعت بضغطة وصلت' };
    } catch (e) {
      const queue = readLocal(KEYS.locationQueue, []) || [];
      writeLocal(KEYS.locationQueue,
        [...queue, { tripId: targetTripId, body }].slice(-20));
      return { sent: false, queued: true, message: 'اللوكيشن اتسجل وهيتبعت أول ما النت يرجع' };
    }
  }, []);

  const flushLocationQueue = useCallback(async () => {
    const queue = readLocal(KEYS.locationQueue, []) || [];
    if (!queue.length || !stateRef.current.session) return;
    const remaining = [];
    for (const item of queue) {
      try {
        // eslint-disable-next-line no-await-in-loop
        await driverApi.location(item.tripId, { ...item.body, offline: true });
      } catch { remaining.push(item); }
    }
    writeLocal(KEYS.locationQueue, remaining);
  }, []);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return undefined;
    const onOnline = () => { flushLocationQueue(); };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [flushLocationQueue]);

  // اللوكيشن بيطلب أول ما السواق يدخل ويفضل يتاخد طول ما هو
  // جوه: أول نقطة على طول، والإرسال للسيرفر مخفف (حركة ١٠٠ متر
  // أو ٣٠ ثانية) وبيتخزن لو النت قاطع. بيقف مع الخروج بس.
  const [locationState, setLocationState] = useState('idle');
  useEffect(() => {
    if (!session) { setLocationState('idle'); return undefined; }
    let lastSent = null;
    setLocationState('asking');
    const stop = watchLocation(
      (point) => {
        setLocationState('on');
        const targetTripId = stateRef.current.tripId;
        if (targetTripId == null) return;
        if (!shouldSendLocation(lastSent, point)) return;
        lastSent = { point, at: Date.now() };
        const { ok, ...body } = point;
        driverApi.location(targetTripId, body).catch(() => {
          const queue = readLocal(KEYS.locationQueue, []) || [];
          writeLocal(KEYS.locationQueue,
            [...queue, { tripId: targetTripId, body }].slice(-20));
        });
      },
      (reason) => setLocationState(reason === 'denied' ? 'denied' : 'unavailable'),
    );
    return stop;
  }, [session]);

  // كل الأذونات أول دخول: اللي اتطلب قبل كده حالته محفوظة لوكال
  // وما يتطلبش تاني، واللي لسه ما اتطلبش يتطلب مرة ويتحفظ.
  const requestPermissions = useCallback(async (force = false) => {
    const next = await ensurePermissions({ force });
    setPermissions(next);
    // إذن النوتفكيشن لوحده مش تسجيل جهاز: أول ما يبقى ممنوح،
    // اشتراك/توكن الجهاز يتسجل عند السيرفر بهوية السواق.
    if (next.notifications?.status === 'granted') {
      setPushState(await ensureDriverPushRegistration());
    } else {
      setPushState(await readPushState().catch(() => null));
    }
    return next;
  }, []);
  const enablePush = useCallback(async () => {
    const next = await enableDriverPush();
    setPushState(next);
    setPermissions(readPermissions());
    return next;
  }, []);
  const testPush = useCallback(async () => {
    const result = await sendDriverPushTest();
    return pushTestMessage(result);
  }, []);
  // نوتفكيشن وصلت والتطبيق مفتوح: العداد يزيد والتوست يبان من
  // غير تحميل على السيرفر؛ والضغطة عليها تفتح صفحة التنبيهات.
  useEffect(() => {
    if (!session) return undefined;
    return onDriverPush((note) => {
      if (note.tapped) { go(pushTargetRoute()); return; }
      setAlertsUnread((prev) => prev + 1);
      notify(note.body ? `${note.title} — ${note.body}` : note.title,
        'تنبيه جديد');
    });
  }, [session, go, notify]);
  useEffect(() => {
    if (!session) return;
    setPermissions(readPermissions());
    requestPermissions().catch(() => {});
  }, [session, requestPermissions]);

  const headerState = useMemo(() => {
    if (!session) return 'مش مسجل دخول';
    const parts = ['مسجل دخول'];
    if (driver?.name) parts.push(driver.name);
    if (trip) parts.push(statusLabel(trip));
    return parts.join(' · ');
  }, [session, driver, trip]);

  const value = useMemo(() => ({
    ready, session, lastPhone, route, go, driver, home, trips, tripId, trip,
    tripCached, alertsUnread, setAlertsUnread, muted, setMuted,
    toasts, notify, lastToastAt, sheet, openSheet, closeSheet, info,
    busy, doneFlash, run, boot, bootError, noProfile,
    refreshHome, refreshTrip, applyTrip, selectTrip, afterLogin, logout,
    sendLocationOnce, flushLocationQueue, headerState, locationState,
    permissions, requestPermissions, pushState, enablePush, testPush,
    api: driverApi, auth: authApi,
  }), [ready, session, lastPhone, route, go, driver, home, trips, tripId, trip,
    tripCached, alertsUnread, muted, setMuted, toasts, notify, sheet,
    openSheet, closeSheet, info, busy, doneFlash, run, boot, bootError,
    noProfile, refreshHome, refreshTrip, applyTrip, selectTrip, afterLogin, logout,
    sendLocationOnce, flushLocationQueue, headerState, locationState,
    permissions, requestPermissions, pushState, enablePush, testPush]);

  return <DriverContext.Provider value={value}>{children}</DriverContext.Provider>;
}
