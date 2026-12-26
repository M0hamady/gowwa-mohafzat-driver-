// طبقة اللوكل ستورج الوحيدة في تطبيق السواق — محدش غيرها يلمس
// localStorage أو SecureStore. الكونتكست هو اللي يتعامل معاها
// ويوزّع الحالة على الكومبوننتس.
// ويب: localStorage متزامن، أول رندر بالحالة المحفوظة على طول.
// موبايل: مراية في الذاكرة + SecureStore، وhydrate بتملأ المراية.
// أرقام موبايل الركاب وكلمات المرور ما بتتحفظش هنا أبدًا.
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

const PREFIX = 'gowwa-driver:';
const isWeb = () => Platform.OS === 'web' && typeof globalThis !== 'undefined'
  && !!globalThis.localStorage;
const mirror = new Map();

export const KEYS = {
  session: 'session',
  route: 'route',
  tripId: 'tripId',
  muted: 'muted',
  notifications: 'notifications',
  seenAlerts: 'seenAlerts',
  lastTrip: 'lastTrip',
  locationQueue: 'locationQueue',
  deviceId: 'deviceId',
};

export function readLocal(key, fallback = null) {
  try {
    const raw = isWeb() ? globalThis.localStorage.getItem(PREFIX + key)
      : mirror.get(key);
    if (raw == null) return fallback;
    return JSON.parse(raw);
  } catch { return fallback; }
}

export function writeLocal(key, value) {
  try {
    if (value == null) {
      mirror.delete(key);
      if (isWeb()) globalThis.localStorage.removeItem(PREFIX + key);
      else SecureStore.deleteItemAsync(PREFIX + key).catch(() => {});
      return;
    }
    const raw = JSON.stringify(value);
    mirror.set(key, raw);
    if (isWeb()) globalThis.localStorage.setItem(PREFIX + key, raw);
    else SecureStore.setItemAsync(PREFIX + key, raw).catch(() => {});
  } catch { /* فشل الحفظ ما يوقفش الشغل */ }
}

export function removeLocal(key) { writeLocal(key, null); }

export async function hydrateLocal() {
  if (isWeb()) return;
  await Promise.all(Object.values(KEYS).map(async (key) => {
    try {
      const raw = await SecureStore.getItemAsync(PREFIX + key);
      if (raw != null && !mirror.has(key)) mirror.set(key, raw);
    } catch { /* الحالة الافتراضية تكمل */ }
  }));
}

export function deviceId() {
  let id = readLocal(KEYS.deviceId, null);
  if (!id) {
    id = `driver-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    writeLocal(KEYS.deviceId, id);
  }
  return id;
}
