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
  authApi, driverApi, getSession, saveSession, setSessionDeadHandler,
} from './api';
import {
  defaultTrip, sanitizeTripCache, statusLabel, tripsFromHome,
} from './logic';
import { listenRoute, parseRoute, writeRoute } from './router';
import { captureLocation, vibrate } from './utils';

const DriverContext = createContext(null);

export function useDriver() {
  const ctx = useContext(DriverContext);
  if (!ctx) throw new Error('useDriver لازم يبقى جوه DriverProvider');
  return ctx;
}

export function DriverProvider({ children }) {
  const [ready, setReady] = useState(Platform.OS === 'web');
  const [session, setSession] = useState(() => getSession());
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
      try { new Notification('سواقين جوّه محافظات', { body: message }); } catch { /* تجاهل */ }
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

  const refreshHome = useCallback(async () => {
    const data = await driverApi.home();
    setHome(data);
    setDriver(data.driver || null);
    setAlertsUnread(Number(data.alerts_unread || 0));
    const list = tripsFromHome(data);
    setTrips(list);
    return { data, list };
  }, []);

  const refreshTrip = useCallback(async (id) => {
    const targetId = id ?? stateRef.current.tripId;
    if (targetId == null) return null;
    try {
      const detail = await driverApi.trip(targetId);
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
      if (chosen) {
        setTripId(chosen.id);
        writeLocal(KEYS.tripId, chosen.id);
        await refreshTrip(chosen.id).catch(() => {});
      }
      const wanted = parseRoute() || readLocal(KEYS.route, null);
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
    setNoProfile(false);
    const { data, list } = await refreshHome();
    const chosen = defaultTrip(data);
    if (chosen) {
      setTripId(chosen.id);
      writeLocal(KEYS.tripId, chosen.id);
      await refreshTrip(chosen.id).catch(() => {});
    }
    go('pick');
    return list;
  }, [go, refreshHome, refreshTrip]);

  const logout = useCallback(() => {
    authApi.logout();
    setSession(null);
    setDriver(null);
    setHome(null);
    setTrips([]);
    setTrip(null);
    setAlertsUnread(0);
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

  // اللوكيشن بضغطة «وصلت» بس: نقطة واحدة، ولو النت قاطع تتخزن
  // وتتبعت مع أول أكشن جاي — مفيش إرسال وهو بيتحرك.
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

  const headerState = useMemo(() => {
    if (!session) return 'مش مسجل دخول';
    const parts = ['مسجل دخول'];
    if (driver?.name) parts.push(driver.name);
    if (trip) parts.push(statusLabel(trip));
    return parts.join(' · ');
  }, [session, driver, trip]);

  const value = useMemo(() => ({
    ready, session, route, go, driver, home, trips, tripId, trip,
    tripCached, alertsUnread, setAlertsUnread, muted, setMuted,
    toasts, notify, lastToastAt, sheet, openSheet, closeSheet, info,
    busy, doneFlash, run, boot, bootError, noProfile,
    refreshHome, refreshTrip, selectTrip, afterLogin, logout,
    sendLocationOnce, flushLocationQueue, headerState,
    api: driverApi, auth: authApi,
  }), [ready, session, route, go, driver, home, trips, tripId, trip,
    tripCached, alertsUnread, muted, setMuted, toasts, notify, sheet,
    openSheet, closeSheet, info, busy, doneFlash, run, boot, bootError,
    noProfile, refreshHome, refreshTrip, selectTrip, afterLogin, logout,
    sendLocationOnce, flushLocationQueue, headerState]);

  return <DriverContext.Provider value={value}>{children}</DriverContext.Provider>;
}
