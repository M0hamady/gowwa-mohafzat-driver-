// طبقة اللوكل ستورج الوحيدة في تطبيق السواق — محدش غيرها يلمس
// localStorage أو SecureStore. الكونتكست هو اللي يتعامل معاها
// ويوزّع الحالة على الكومبوننتس.
// ويب: localStorage متزامن، أول رندر بالحالة المحفوظة على طول.
// موبايل: مراية في الذاكرة + SecureStore، وhydrate بتملأ المراية.
// تسجيل الدخول بيتحفظ محليًا (جلسة + رقم السواق نفسه عشان الخانة
// تتملى) عشان ما يطلبش الدخول كل مرة؛ الخروج الصريح بس يمسح
// الجلسة. أرقام موبايل الركاب وكلمات المرور ما بتتحفظش هنا أبدًا.
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { storageKeyFor } from './logic';

const isWeb = () => Platform.OS === 'web' && typeof globalThis !== 'undefined'
  && !!globalThis.localStorage;
const mirror = new Map();
// كتابات الموبايل بالترتيب: حفظ جلسة وبعدها مسحها (أو العكس) ما
// يسبقوش بعض في SecureStore فيرجع القديم فوق الجديد.
let nativeQueue = Promise.resolve();

export const KEYS = {
  session: 'session',
  lastPhone: 'lastPhone',
  route: 'route',
  tripId: 'tripId',
  muted: 'muted',
  notifications: 'notifications',
  seenAlerts: 'seenAlerts',
  lastTrip: 'lastTrip',
  locationQueue: 'locationQueue',
  deviceId: 'deviceId',
  permissions: 'permissions',
  pushToken: 'pushToken',
};

function queueNative(op) {
  nativeQueue = nativeQueue.catch(() => {}).then(op).catch(() => {});
  return nativeQueue;
}

// استنى لما آخر كتابة محلية تخلص فعلًا — الدخول بيستناها عشان
// الجلسة تبقى محفوظة قبل ما السواق يقفل التطبيق.
export function flushLocal() { return nativeQueue; }

export function readLocal(key, fallback = null) {
  try {
    const raw = isWeb()
      ? globalThis.localStorage.getItem(storageKeyFor(key, false))
      : mirror.get(key);
    if (raw == null) return fallback;
    return JSON.parse(raw);
  } catch { return fallback; }
}

export function writeLocal(key, value) {
  try {
    if (value == null) {
      mirror.delete(key);
      if (isWeb()) {
        globalThis.localStorage.removeItem(storageKeyFor(key, false));
      } else {
        queueNative(() => SecureStore.deleteItemAsync(storageKeyFor(key, true)));
      }
      return;
    }
    const raw = JSON.stringify(value);
    mirror.set(key, raw);
    if (isWeb()) globalThis.localStorage.setItem(storageKeyFor(key, false), raw);
    else queueNative(() => SecureStore.setItemAsync(storageKeyFor(key, true), raw));
  } catch { /* فشل الحفظ ما يوقفش الشغل */ }
}

export function removeLocal(key) { writeLocal(key, null); }

export async function hydrateLocal() {
  if (isWeb()) return;
  await Promise.all(Object.values(KEYS).map(async (key) => {
    try {
      const raw = await SecureStore.getItemAsync(storageKeyFor(key, true));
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
