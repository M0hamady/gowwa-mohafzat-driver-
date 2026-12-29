// حالة نوتفكيشن السواق الصافية: هوية التطبيق عند السيرفر، ومكان
// الضغطة، وكلام نتيجة التجربة — من غير شبكة ولا جهاز، عشان تتختبر.
export const PUSH_APP = 'mohafzat-driver';
export const PUSH_CHANNEL = 'mohafzat_driver';

// ضغطة النوتفكيشن تفتح تنبيهات السواق دايمًا؛ اللينك اللي جاي من
// السيرفر تعريف بالحدث، مش عنوان يتنفذ زي ما هو.
export function pushTargetRoute() {
  return 'alerts';
}

export function vapidKeyBytes(base64Url, atobFn) {
  try {
    const padding = '='.repeat((4 - (base64Url.length % 4)) % 4);
    const raw = atobFn((base64Url + padding).replace(/-/g, '+').replace(/_/g, '/'));
    const bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i += 1) bytes[i] = raw.charCodeAt(i);
    return bytes.length === 65 ? bytes : null;
  } catch { return null; }
}

// نتيجة «ابعت نوتفكيشن تيست» بكلام السواق: القبول عند المزود مش
// إثبات إنها ظهرت على الموبايل، فالكلام يقول اللي حصل بالظبط.
export function pushTestMessage(result) {
  const web = result?.web_push || {};
  const mobile = result?.mobile_push || {};
  const accepted = (Number(web.accepted) || 0) + (Number(mobile.accepted) || 0);
  const devices = Number(result?.total_devices ?? result?.devices) || 0;
  if (!devices) return 'مفيش جهاز مفعّل عليه النوتفكيشن لحسابك. فعّلها من الجهاز ده الأول.';
  if (accepted > 0) {
    return 'النوتفكيشن التجريبية اتبعتت لجهازك. لو ما ظهرتش بره التطبيق، راجع إعدادات إشعارات الجهاز.';
  }
  return 'النوتفكيشن التجريبية ما وصلتش لجهازك. فعّل الإشعارات من جديد وحاول تاني.';
}

export function pushStateLabel(state) {
  if (!state) return 'بنفحص حالة النوتفكيشن…';
  if (state.enabled) return 'النوتفكيشن شغالة على الجهاز ده — أحداث عربيتك وكراسيك هترن بره التطبيق.';
  if (state.permission === 'denied') {
    return 'إذن النوتفكيشن مقفول — افتحه من إعدادات الجهاز أو المتصفح وبعدين دوس فعّل.';
  }
  if (state.ios && !state.standalone) {
    return 'على الآيفون ضيف التطبيق للشاشة الرئيسية وافتحه من الأيقونة عشان النوتفكيشن تشتغل.';
  }
  if (!state.supported) return 'النوتفكيشن مش متاحة على المتصفح ده — التنبيهات باينة هنا في الصفحة.';
  if (state.serverEnabled === false) return 'خدمة النوتفكيشن لسه مش مفعّلة على السيرفر — التنبيهات باينة هنا في الصفحة.';
  return 'النوتفكيشن لسه مش مفعّلة على الجهاز ده.';
}
