// نوتفكيشن السواق بره التطبيق: ويب/iOS من اللينك باشتراك Push،
// والـAPK بتوكن الجهاز (FCM على أندرويد). الهوية عند السيرفر
// mohafzat-driver لوحدها — مش أدمن المحافظات ومش العميل — فحجز
// جديد أو تعيين أو بلاغ طريق يرن أيقونة السواق بس. كل خطوة بمهلة
// و«حاول تاني»، والنجاح هو تأكيد السيرفر بالتسجيل، مش الإذن بس.
import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { notificationsApi } from './api';
import { KEYS, readLocal, removeLocal, writeLocal } from './storage';
import { PUSH_APP, PUSH_CHANNEL, vapidKeyBytes } from './push-state';
import { recordPermission } from './permissions';

const isWeb = () => Platform.OS === 'web' && typeof globalThis !== 'undefined';
const nav = () => (isWeb() ? globalThis.navigator : null);
const win = () => (isWeb() ? globalThis : null);

function withDeadline(promise, ms) {
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      setTimeout(() => reject(new Error('الخطوة أخدت وقت طويل. حاول تاني.')), ms);
    }),
  ]);
}

function isIos() {
  const ua = String(nav()?.userAgent || '');
  return /iPhone|iPad|iPod/.test(ua)
    || (nav()?.platform === 'MacIntel' && nav()?.maxTouchPoints > 1);
}

function isStandalone() {
  return Boolean(nav()?.standalone
    || win()?.matchMedia?.('(display-mode: standalone)')?.matches);
}

export function pushSupported() {
  if (isWeb()) {
    return Boolean(nav()?.serviceWorker && 'PushManager' in win()
      && 'Notification' in win());
  }
  return Platform.OS === 'android' || Platform.OS === 'ios';
}

async function webSubscription() {
  const registration = await withDeadline(
    nav().serviceWorker.getRegistration(), 8000).catch(() => null);
  if (!registration) return null;
  return withDeadline(registration.pushManager.getSubscription(), 8000)
    .catch(() => null);
}

export async function readPushState() {
  const state = {
    supported: pushSupported(), permission: 'unsupported',
    ios: isIos(), standalone: isStandalone(),
    subscribed: null, serverEnabled: null, devicesRegistered: null,
    enabled: false,
  };
  if (!state.supported) return state;
  if (isWeb()) {
    state.permission = win().Notification.permission;
    try {
      const config = await notificationsApi.webPushConfig();
      state.serverEnabled = config?.enabled === true;
      state.devicesRegistered = typeof config?.devices_registered === 'number'
        ? config.devices_registered : null;
    } catch { state.serverEnabled = null; }
    const subscription = await webSubscription();
    if (!subscription) state.subscribed = false;
    else {
      try {
        const answer = await notificationsApi.checkWebPush(subscription.endpoint);
        state.subscribed = answer?.registered === true;
      } catch { state.subscribed = null; }
    }
  } else {
    const perm = await Notifications.getPermissionsAsync().catch(() => null);
    state.permission = perm?.status === 'granted' ? 'granted'
      : perm?.status === 'denied' ? 'denied' : 'default';
    try {
      const status = await notificationsApi.nativePushStatus();
      state.serverEnabled = status?.enabled === true;
      state.devicesRegistered = typeof status?.registered_devices === 'number'
        ? status.registered_devices : null;
    } catch { state.serverEnabled = null; }
    state.subscribed = Boolean(readLocal(KEYS.pushToken, null))
      && (state.devicesRegistered || 0) > 0;
  }
  state.enabled = state.permission === 'granted' && state.subscribed === true;
  return state;
}

async function enableWebPush() {
  // الإذن جوه ضغطة السواق نفسها — الآيفون ما بيظهرش الطلب إلا من
  // حركة صريحة، والممنوح ما بيتطلبش تاني.
  let permission = win().Notification.permission;
  if (permission === 'default') {
    permission = await withDeadline(win().Notification.requestPermission(), 30000)
      .catch(() => 'denied');
  }
  recordPermission('notifications',
    permission === 'granted' ? 'granted' : 'denied', true);
  if (permission !== 'granted') {
    throw new Error('إذن النوتفكيشن مقفول — افتحه من إعدادات المتصفح أو التطبيق وبعدين دوس فعّل تاني.');
  }
  const config = await notificationsApi.webPushConfig();
  const key = config?.enabled === true
    ? vapidKeyBytes(config.public_key || '', win().atob.bind(win())) : null;
  if (!key) {
    throw new Error('خدمة النوتفكيشن لسه مش مفعّلة على السيرفر — التنبيهات باينة في صفحة التنبيهات.');
  }
  const registration = await withDeadline(
    nav().serviceWorker.register('sw.js'), 12000);
  await withDeadline(nav().serviceWorker.ready, 12000).catch(() => registration);
  let subscription = await withDeadline(
    registration.pushManager.getSubscription(), 8000);
  const currentKey = subscription?.options?.applicationServerKey
    ? new Uint8Array(subscription.options.applicationServerKey) : null;
  if (subscription && (!currentKey || currentKey.length !== key.length
    || currentKey.some((b, i) => b !== key[i]))) {
    await withDeadline(subscription.unsubscribe(), 8000).catch(() => undefined);
    subscription = null;
  }
  if (!subscription) {
    subscription = await withDeadline(registration.pushManager.subscribe({
      userVisibleOnly: true, applicationServerKey: key,
    }), 15000);
  }
  const details = subscription.toJSON();
  if (!details.endpoint || !details.keys?.p256dh || !details.keys?.auth) {
    throw new Error('اشتراك الجهاز ما كملش. حاول تاني.');
  }
  const registered = await notificationsApi.registerWebPush(
    details.endpoint, { p256dh: details.keys.p256dh, auth: details.keys.auth });
  if (registered?.registered !== true || registered?.app !== PUSH_APP) {
    throw new Error('السيرفر ما أكّدش تسجيل الجهاز ده. حاول تاني.');
  }
  return readPushState();
}

async function enableNativePush() {
  const status = await notificationsApi.nativePushStatus();
  const useFcm = Platform.OS === 'android' && status?.transports?.fcm === true;
  const projectId = process.env.EXPO_PUBLIC_EAS_PROJECT_ID;
  if (!status?.enabled || (!useFcm && !projectId)) {
    throw new Error('خدمة نوتفكيشن السواق لسه ما اتفتحتش على السيرفر أو النسخة. دي خطوة عندنا مش عندك.');
  }
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(PUSH_CHANNEL, {
      name: 'تنبيهات جوّه كابتن محافظات',
      importance: Notifications.AndroidImportance.HIGH,
      sound: 'default',
      vibrationPattern: [0, 250, 150, 250],
    });
  }
  let permission = await Notifications.getPermissionsAsync();
  if (!permission.granted) permission = await Notifications.requestPermissionsAsync();
  recordPermission('notifications',
    permission.granted ? 'granted' : 'denied', true);
  if (!permission.granted) {
    throw new Error('اسمح بالنوتفكيشن من إعدادات الجهاز وبعدين دوس فعّل تاني.');
  }
  let token = '';
  try {
    const push = useFcm
      ? await withDeadline(Notifications.getDevicePushTokenAsync(), 15000)
      : await withDeadline(
        Notifications.getExpoPushTokenAsync({ projectId }), 15000);
    token = String(push?.data || '');
  } catch {
    throw new Error('تعذّر ربط الجهاز بالنوتفكيشن. اتأكد من النت وحاول تاني.');
  }
  if (!token) throw new Error('تعذّر الحصول على رمز نوتفكيشن الجهاز. حاول تاني.');
  const previous = readLocal(KEYS.pushToken, null);
  if (previous && previous !== token) {
    await notificationsApi.unregisterNativePush(previous).catch(() => undefined);
  }
  const registered = await notificationsApi.registerNativePush(token, Platform.OS);
  if (registered?.registered !== true || registered?.app !== PUSH_APP) {
    throw new Error('السيرفر ما أكّدش تسجيل الجهاز ده. حاول تاني.');
  }
  writeLocal(KEYS.pushToken, token);
  return readPushState();
}

export async function enableDriverPush() {
  if (!pushSupported()) {
    throw new Error(isIos() && !isStandalone()
      ? 'على الآيفون ضيف التطبيق للشاشة الرئيسية وافتحه من الأيقونة وبعدين فعّل النوتفكيشن.'
      : 'النوتفكيشن مش متاحة على المتصفح ده — التنبيهات باينة في صفحة التنبيهات.');
  }
  return isWeb() ? enableWebPush() : enableNativePush();
}

// الإذن ممنوح أصلًا من قبل: التسجيل يكمل لوحده من غير ما يطلب
// الإذن تاني ولا يزحم السواق. أي فشل صامت هنا — صفحة التنبيهات
// فيها الحالة والزرار الصريح.
export async function ensureDriverPushRegistration() {
  try {
    const state = await readPushState();
    if (state.enabled) return state;
    if (state.permission !== 'granted' || !state.supported) return state;
    return await enableDriverPush();
  } catch {
    return readPushState().catch(() => null);
  }
}

export async function unregisterDriverPush() {
  try {
    if (isWeb()) {
      const subscription = await webSubscription();
      if (subscription?.endpoint) {
        await notificationsApi.unregisterWebPush(subscription.endpoint);
      }
    } else {
      const token = readLocal(KEYS.pushToken, null);
      if (token) await notificationsApi.unregisterNativePush(token);
    }
  } finally {
    removeLocal(KEYS.pushToken);
  }
}

export async function sendDriverPushTest() {
  const requestId = win()?.crypto?.randomUUID
    ? win().crypto.randomUUID()
    : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = Math.random() * 16;
      return (c === 'x' ? r : (r % 4) + 8).toString(16);
    });
  return notificationsApi.pushTest(requestId);
}

// النوتفكيشن اللي توصل والتطبيق مفتوح تحدّث العداد على طول،
// والضغطة عليها تفتح صفحة التنبيهات — ويب من السيرفس ووركر،
// وموبايل من مستمعات Expo.
export function onDriverPush(handler) {
  if (isWeb()) {
    const listener = (event) => {
      if (event.data?.type === 'mohafzat-driver-push') handler(event.data);
    };
    nav()?.serviceWorker?.addEventListener?.('message', listener);
    return () => nav()?.serviceWorker?.removeEventListener?.('message', listener);
  }
  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true, shouldShowList: true,
        shouldSetBadge: false, shouldPlaySound: true,
      }),
    });
    const received = Notifications.addNotificationReceivedListener((item) => {
      handler({
        title: item.request.content.title || '',
        body: item.request.content.body || '',
      });
    });
    const tapped = Notifications.addNotificationResponseReceivedListener((response) => {
      const content = response.notification.request.content;
      handler({ title: content.title || '', body: content.body || '', tapped: true });
    });
    Notifications.getLastNotificationResponseAsync()
      .then((response) => {
        if (response) {
          handler({
            title: response.notification.request.content.title || '',
            body: response.notification.request.content.body || '',
            tapped: true,
          });
        }
      }).catch(() => undefined);
    return () => { received.remove(); tapped.remove(); };
  } catch {
    return () => {};
  }
}
