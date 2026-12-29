// أذونات السواق: موقع وإشعارات وكاميرا. أول دخول بنقيس الحالة
// الحقيقية من الجهاز/المتصفح، واللي لسه ما اتطلبش بنطلبه مرة
// واحدة، والنتيجة بتتحفظ محليًا (storage) عشان ما تتطلبش كل
// فتحة. تسجيل الدخول نفسه محفوظ محليًا في api/storage، والخروج
// الصريح بس بيمسح الجلسة — الأذونات بتفضل على الجهاز.
import { Platform } from 'react-native';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import { KEYS, flushLocal, readLocal, writeLocal } from './storage';
import {
  mergePermission, normalizePermissions, permissionNeedsAsk,
} from './permissions-state';

const now = () => new Date().toISOString();
const isWeb = () => Platform.OS === 'web';

export function readPermissions() {
  return normalizePermissions(readLocal(KEYS.permissions, null));
}

export function recordPermission(name, status, requested = false) {
  const next = mergePermission(readPermissions(), name, status, now(), requested);
  writeLocal(KEYS.permissions, next);
  return next;
}

async function webActualStatus(name) {
  if (typeof navigator === 'undefined') return 'unsupported';
  if (name === 'location' && !navigator.geolocation) return 'unsupported';
  if (name === 'camera' && !navigator.mediaDevices?.getUserMedia) {
    return 'unsupported';
  }
  if (name === 'notifications') {
    if (typeof Notification === 'undefined') return 'unsupported';
    if (Notification.permission === 'granted') return 'granted';
    if (Notification.permission === 'denied') return 'denied';
    return 'prompt';
  }
  try {
    const queryName = name === 'location' ? 'geolocation' : name;
    const result = await navigator.permissions?.query({ name: queryName });
    if (result?.state === 'granted') return 'granted';
    if (result?.state === 'denied') return 'denied';
    if (result?.state === 'prompt') return 'prompt';
  } catch { /* المتصفح ما يعرفش الاستعلام ده */ }
  return 'unknown';
}

async function nativeActualStatus(name) {
  try {
    if (name === 'location') {
      const perm = await Location.getForegroundPermissionsAsync();
      return perm.status === 'granted' ? 'granted'
        : perm.status === 'denied' ? 'denied' : 'prompt';
    }
    if (name === 'notifications') {
      const perm = await Notifications.getPermissionsAsync();
      return perm.status === 'granted' ? 'granted'
        : perm.status === 'denied' ? 'denied' : 'prompt';
    }
  } catch { return 'unknown'; }
  // كاميرا QR على الموبايل مش مبنية أصلًا — ما ندّعيش إذن مش موجود.
  return 'unsupported';
}

export async function refreshPermissions() {
  let state = readPermissions();
  for (const name of ['location', 'notifications', 'camera']) {
    // eslint-disable-next-line no-await-in-loop
    const actual = isWeb() ? await webActualStatus(name)
      : await nativeActualStatus(name);
    // قياس «unknown» ما يمسحش حالة محفوظة معروفة.
    if (actual !== 'unknown' || state[name].status === 'unknown') {
      state = mergePermission(state, name, actual, now());
    }
  }
  writeLocal(KEYS.permissions, state);
  return state;
}

async function requestOne(name) {
  if (isWeb()) {
    if (name === 'notifications') {
      const result = await Notification.requestPermission().catch(() => 'denied');
      return result === 'granted' ? 'granted' : 'denied';
    }
    if (name === 'camera') {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
        });
        stream.getTracks().forEach((t) => t.stop());
        return 'granted';
      } catch (e) {
        return e?.name === 'NotFoundError' ? 'unsupported' : 'denied';
      }
    }
    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        () => resolve('granted'),
        (err) => resolve(err && err.code === 1 ? 'denied' : 'prompt'),
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 },
      );
    });
  }
  try {
    if (name === 'location') {
      const perm = await Location.requestForegroundPermissionsAsync();
      return perm.status === 'granted' ? 'granted' : 'denied';
    }
    if (name === 'notifications') {
      const perm = await Notifications.requestPermissionsAsync();
      return perm.status === 'granted' ? 'granted' : 'denied';
    }
  } catch { return 'denied'; }
  return 'unsupported';
}

// أول دخول: نقيس، واللي لسه ما اتطلبش نطلبه بالترتيب (موقع ثم
// إشعارات ثم كاميرا) عشان النوافذ ما تركبش فوق بعض، وكل نتيجة
// تتحفظ محليًا على طول. force للطلب الصريح من السواق بس.
let ensuring = null;
export function ensurePermissions({ force = false } = {}) {
  if (ensuring && !force) return ensuring;
  ensuring = (async () => {
    let state = await refreshPermissions();
    for (const name of ['location', 'notifications', 'camera']) {
      const actual = state[name].status;
      if (actual === 'unsupported') continue;
      if (!force && !permissionNeedsAsk(state[name], actual)) continue;
      if (force && actual === 'granted') continue;
      // eslint-disable-next-line no-await-in-loop
      const status = await requestOne(name);
      state = mergePermission(state, name, status, now(), true);
      writeLocal(KEYS.permissions, state);
    }
    await flushLocal();
    return state;
  })().finally(() => { ensuring = null; });
  return ensuring;
}
