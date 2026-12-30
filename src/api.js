// عميل الباك إند الواحد لتطبيق السواق — HTTP بس، مفيش WebSocket
// في الباك إند أصلًا. عقد السواق driver/me/ من غير شركة: السواق
// المستقل وسواق الشركة نفس الشاشات ونفس العقد.
// قواعد: مهلة لكل طلب + «حاول تاني»، نفس الـGET وهو شغال يشارك
// نفس الطلب، وقراءة اتجابت من أقل من دقيقة ما تتحملش من
// السيرفر تاني إلا بضغطة «حدّث» أو بعد كتابة غيّرتها — مفيش
// تحميل دوري. Idempotency-Key لكل كتابة، تجديد جلسة مرة واحدة
// عند 401، والرفض القاطع بس يمسح الدخول المحفوظ.
import {
  KEYS, deviceId, flushLocal, readLocal, writeLocal,
} from './storage';
import { normalizePhone, validSavedSession } from './logic';
import { createGetCache } from './cache';

export const API_BASE = (process.env.EXPO_PUBLIC_API_URL
  || 'https://gowwa-backend.vercel.app').replace(/\/$/, '');
const ROOT = '/api/v1/gowwa_mohafzat';
const ACCOUNTS = '/api/v1/accounts_roles';
const NOTIFY = '/api/v1/notifications_mailer';
const PUSH_APP = 'mohafzat-driver';
const TIMEOUT_MS = 12000;
const TERMS_VERSION = '2026-11-29';
const PRIVACY_VERSION = '2026-11-29';

let session = validSavedSession(readLocal(KEYS.session, null));
let refreshPromise = null;
const getCache = createGetCache();
let onSessionDead = null;

export function setSessionDeadHandler(fn) { onSessionDead = fn; }
export function getSession() { return session; }

// على الموبايل الجلسة المحفوظة بتوصل بعد hydrate (SecureStore
// غير متزامن)، فالقراءة الأولى فوق بتلاقي فاضي. دي بتتنده بعد
// hydrate وقبل أول شاشة عشان الدخول المحفوظ يرجع من غير ما
// يطلب تسجيل كل مرة.
export function reloadSessionFromLocal() {
  session = validSavedSession(readLocal(KEYS.session, null));
  return session;
}

export function saveSession(next) {
  session = validSavedSession(next);
  // دخول أو خروج: بيانات سواق ما تفضلش للي بعده.
  if (!session) getCache.clear();
  writeLocal(KEYS.session, session);
  return session;
}

// دخول ناجح: الجلسة ورقم السواق نفسه بيتحفظوا محليًا، ونستنى
// الكتابة تخلص فعلًا قبل ما نكمل — قفل التطبيق بعدها على طول
// ما يضيّعش الدخول. كلمة المرور ما بتتحفظش أبدًا.
async function keepLogin(phone, data) {
  const saved = saveSession(data);
  if (!saved) throw new Error('الدخول ما كملش، حاول تاني.');
  writeLocal(KEYS.lastPhone, normalizePhone(phone));
  await flushLocal();
  return saved;
}

function errorMessage(data, status) {
  if (data && typeof data === 'object') {
    if (typeof data.detail === 'string') return data.detail;
    if (typeof data.message === 'string') return data.message;
    const field = Object.values(data).find((v) => typeof v === 'string'
      || (Array.isArray(v) && typeof v[0] === 'string'));
    if (field) return Array.isArray(field) ? field[0] : field;
  }
  if (status === 401) return 'جلسة الدخول انتهت. سجّل دخولك تاني.';
  if (status === 403) return 'الحساب ده مش مربوط بملف سواق محافظات. كلّم الإدارة.';
  if (status === 404) return 'الحاجة دي مش موجودة أو مش من شغلك.';
  return 'حصلت مشكلة عندنا دلوقتي. جرّب تاني كمان شوية.';
}

async function raw(path, options = {}, useToken = true) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`${API_BASE}${path}`, {
      ...options,
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(useToken && session?.access ? { Authorization: `Bearer ${session.access}` } : {}),
        ...(options.headers || {}),
      },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(errorMessage(data, res.status));
      err.status = res.status;
      err.code = data?.code || data?.error_code;
      throw err;
    }
    return data?.data ?? data;
  } catch (e) {
    if (e?.name === 'AbortError') {
      const err = new Error('الطلب أخد وقت طويل. اتأكد من النت وحاول تاني.');
      err.code = 'timeout';
      throw err;
    }
    if (e instanceof TypeError) {
      const err = new Error('مفيش اتصال بالخادم دلوقتي. حاول تاني.');
      err.code = 'offline';
      throw err;
    }
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

async function refreshSession() {
  if (!session?.refresh) {
    saveSession(null);
    if (onSessionDead) onSessionDead();
    return false;
  }
  if (!refreshPromise) {
    const current = session;
    refreshPromise = (async () => {
      try {
        const data = await raw(`${ACCOUNTS}/auth/token/refresh/`, {
          method: 'POST',
          body: JSON.stringify({ refresh: current.refresh }),
        }, false);
        if (!data?.access) throw new Error('تجديد الجلسة ما كملش، حاول تاني.');
        saveSession({ access: data.access, refresh: data.refresh || current.refresh });
        return true;
      } catch (e) {
        // انقطاع نت أو مهلة ما يطردش السواق؛ الرفض القاطع بس.
        if ([400, 401, 403].includes(e?.status)) {
          saveSession(null);
          if (onSessionDead) onSessionDead();
        }
        throw e;
      }
    })().finally(() => { refreshPromise = null; });
  }
  return refreshPromise;
}

const inflightGets = new Map();

// كتابة بتمسح قراءة اللي غيّرته بس، عشان أول فتح بعدها يجيب
// الجديد — والباقي يفضل من الكاش من غير تحميل على السيرفر.
function invalidateForWrite(path) {
  if (path.includes('/auth/')) { getCache.clear(); return; }
  if (path.includes('/alerts/') && path.endsWith('/ack/')) return;
  if (path.includes('/road-report/')) { getCache.invalidate('/alerts/'); return; }
  if (path.includes('/vehicle')) {
    getCache.invalidate('/vehicle');
    getCache.invalidate('/earnings/');
    return;
  }
  if (path.includes('/location/')) { getCache.invalidate('/trips/'); return; }
  if (path.includes('/quick-trip/')) {
    getCache.invalidate('/home/');
    getCache.invalidate('/trips/');
    getCache.invalidate('/quick-trip/');
    getCache.invalidate('/alerts/');
    return;
  }
  if (path.includes('/trips/')) {
    getCache.invalidate('/trips/');
    getCache.invalidate('/home/');
    getCache.invalidate('/earnings/');
    getCache.invalidate('/alerts/');
  }
}

function request(path, options = {}) {
  const method = (options.method || 'GET').toUpperCase();
  if (method !== 'GET') {
    return requestOnce(path, options).then((data) => {
      invalidateForWrite(path);
      return data;
    });
  }
  if (!options.force) {
    const cached = getCache.fresh(path);
    if (cached !== null) return Promise.resolve(cached);
  }
  const held = inflightGets.get(path);
  if (held) return held;
  const flight = requestOnce(path, options)
    .then((data) => {
      getCache.set(path, data);
      return data;
    })
    .finally(() => {
      if (inflightGets.get(path) === flight) inflightGets.delete(path);
    });
  inflightGets.set(path, flight);
  return flight;
}

// رد كتابة راجع بتفاصيل الرحلة كاملة: يتزرع في الكاش فالشاشة
// ما تجيبهاش من السيرفر تاني على طول.
export function seedTripCache(id, detail) {
  if (id != null && detail) getCache.set(driver(`trips/${id}/`), detail);
}

async function requestOnce(path, options = {}) {
  const isAuth = path.includes('/auth/');
  try {
    return await raw(path, options, !isAuth);
  } catch (e) {
    if (isAuth || e?.status !== 401 || !session?.refresh) throw e;
    await refreshSession();
    return raw(path, options);
  }
}

const qs = (params) => {
  const parts = Object.entries(params || {})
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`);
  return parts.length ? `?${parts.join('&')}` : '';
};
const get = (path, params, opts) => request(`${path}${qs(params)}`,
  { force: !!opts?.force });
let writeSeq = 0;
const write = (method, path, body, key) => request(path, {
  method,
  headers: {
    'Idempotency-Key': key
      || `driver-${method.toLowerCase()}-${Date.now().toString(36)}-${(writeSeq += 1)}`,
  },
  body: body === undefined ? undefined : JSON.stringify(body),
});
const post = (path, body, key) => write('POST', path, body ?? {}, key);

// ---------- الدخول: الرقم الأول، وبعده كلمة المرور أو الرمز ----------
export const authApi = {
  phoneEntry: (phone) => post(`${ACCOUNTS}/auth/phone/entry/`,
    { phone: normalizePhone(phone) }),
  login: async (phone, password) => {
    const data = await post(`${ACCOUNTS}/auth/native/login/`,
      { phone: normalizePhone(phone), password });
    return keepLogin(phone, data);
  },
  requestOtp: (phone, purpose) => post(`${ACCOUNTS}/auth/otp/request/`,
    { phone: normalizePhone(phone), purpose }),
  verifyOtp: (phone, code, purpose) => post(`${ACCOUNTS}/auth/otp/verify/`, {
    phone: normalizePhone(phone), code: String(code || '').trim(), purpose,
    terms_version: TERMS_VERSION, privacy_version: PRIVACY_VERSION,
    terms_accepted: true, privacy_acknowledged: true, age_confirmed: true,
    device_id: deviceId(),
  }),
  setupPassword: async (phone, setupToken, newPassword) => {
    const data = await post(`${ACCOUNTS}/auth/native/setup/`, {
      phone: normalizePhone(phone), setup_token: setupToken,
      new_password: newPassword,
    });
    return keepLogin(phone, data);
  },
  resetPassword: async (phone, resetToken, newPassword) => {
    const data = await post(`${ACCOUNTS}/auth/native/reset/`, {
      phone: normalizePhone(phone), reset_token: resetToken,
      new_password: newPassword,
    });
    return keepLogin(phone, data);
  },
  logout: () => { saveSession(null); },
};

// ---------- عقد السواق driver/me/ ----------
const driver = (rest) => `${ROOT}/driver/me/${rest}`;
export const driverApi = {
  home: (opts) => get(driver('home/'), null, opts),
  // اعمل رحلة: الخطوط مرتبة آخر خط اشتغل عليه أول اختيار.
  quickTripOptions: (opts) => get(driver('quick-trip/options/'), null, opts),
  createQuickTrip: (body, key) => post(driver('quick-trip/'), body, key),
  trip: (id, opts) => get(driver(`trips/${id}/`), null, opts),
  // اللوكيشن بيتبعت بضغطة «وصلت» بس — مفيش إرسال دوري وهو بيتحرك.
  location: (tripId, body, key) => post(driver(`trips/${tripId}/location/`), body, key),
  movement: (tripId, body) => post(driver(`trips/${tripId}/movement/`), body),
  verify: (tripId, body) => post(driver(`trips/${tripId}/verify/`), body),
  board: (tripId, body) => post(driver(`trips/${tripId}/board/`), body),
  walkIn: (tripId, seatId, body) => post(
    driver(`trips/${tripId}/seats/${seatId}/walk-in/`), body),
  noShow: (tripId, reservationId) => post(
    driver(`trips/${tripId}/reservations/${reservationId}/no-show/`)),
  collectCash: (tripId, reservationId) => post(
    driver(`trips/${tripId}/reservations/${reservationId}/collect-cash/`)),
  // لينك دفع لكرسي عليه فلوس — السيرفر بيفتح جلسة الدفع أو يرجع
  // الجلسة الشغالة، ومفيش حاجة بتتعلّم مدفوعة من هنا.
  paymentLink: (tripId, reservationId) => post(
    driver(`trips/${tripId}/reservations/${reservationId}/payment-link/`)),
  alight: (tripId, body) => post(driver(`trips/${tripId}/alight/`), body),
  alerts: (page = 1, opts) => get(driver('alerts/'), { page, page_size: 20 }, opts),
  ackAlert: (id) => post(driver(`alerts/${id}/ack/`)),
  roadReport: (tripId, body) => post(driver(`trips/${tripId}/road-report/`), body),
  vehicle: (opts) => get(driver('vehicle/'), null, opts),
  updateVehicle: (body) => post(driver('vehicle/'), body),
  vehicleRecords: (page = 1, opts) => get(driver('vehicle/records/'),
    { page, page_size: 20 }, opts),
  addVehicleRecord: (body) => post(driver('vehicle/records/'), body),
  earnings: (page = 1, opts) => get(driver('earnings/'), { page, page_size: 20 }, opts),
  work: (opts) => get(driver('work/'), null, opts),
};

// ---------- نوتفكيشن السواق بره التطبيق ----------
// هوية mohafzat-driver لوحدها عند السيرفر: اشتراك الويب/iOS من
// اللينك، وتوكن الجهاز من الـAPK، والتجربة لنفس الحساب بس.
export const notificationsApi = {
  webPushConfig: () => get(`${NOTIFY}/push-device/`, { app: PUSH_APP }),
  checkWebPush: (endpoint) => post(`${NOTIFY}/push-device/`,
    { app: PUSH_APP, endpoint, check_only: true }),
  registerWebPush: (endpoint, keys) => post(`${NOTIFY}/push-device/`,
    { app: PUSH_APP, endpoint, keys }),
  unregisterWebPush: (endpoint) => write('DELETE', `${NOTIFY}/push-device/`,
    { app: PUSH_APP, endpoint }),
  nativePushStatus: () => get(`${NOTIFY}/mobile-push-device/`, { app: PUSH_APP }),
  registerNativePush: (token, platform) => post(
    `${NOTIFY}/mobile-push-device/`, { token, platform, app: PUSH_APP }),
  unregisterNativePush: (token) => write('DELETE',
    `${NOTIFY}/mobile-push-device/`, { token }),
  pushTest: (requestId) => post(`${NOTIFY}/push-device/test/`,
    { app: PUSH_APP, request_id: requestId }),
};
