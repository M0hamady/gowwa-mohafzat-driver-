// حالة الأذونات المحفوظة محليًا — منطق نقي قابل للاختبار.
// الإذن نفسه بتاع نظام التشغيل/المتصفح، واللي بيتحفظ هنا هو
// آخر حالة حقيقية اتقاست ووقت ما اتطلب، عشان التطبيق ما يطلبش
// نفس الإذن كل فتحة. الخروج ما بيمسحش الأذونات: دي بتاعة الجهاز.

export const PERMISSION_NAMES = ['location', 'notifications', 'camera'];
export const PERMISSION_STATUSES = [
  'granted', 'denied', 'prompt', 'unsupported', 'unknown',
];

export function emptyPermissions() {
  return Object.fromEntries(PERMISSION_NAMES.map((name) => [name, {
    status: 'unknown', requestedAt: null, checkedAt: null,
  }]));
}

export function normalizePermissions(saved) {
  const out = emptyPermissions();
  if (!saved || typeof saved !== 'object') return out;
  for (const name of PERMISSION_NAMES) {
    const entry = saved[name];
    if (!entry || typeof entry !== 'object') continue;
    out[name] = {
      status: PERMISSION_STATUSES.includes(entry.status)
        ? entry.status : 'unknown',
      requestedAt: typeof entry.requestedAt === 'string'
        ? entry.requestedAt : null,
      checkedAt: typeof entry.checkedAt === 'string'
        ? entry.checkedAt : null,
    };
  }
  return out;
}

// نطلب تلقائيًا أول مرة بس: لو الحالة الحقيقية دلوقتي «prompt»
// ولسه ما اتطلبش قبل كده. اتطلب واترفض أو اتساب من غير قرار،
// ما نزنّش كل فتحة — الطلب الصريح من السواق أو استخدام الميزة
// نفسها هو اللي يطلب تاني. «unsupported» ما بيتحسبش طلب، عشان
// لو السياق اتغير (تثبيت على الشاشة الرئيسية مثلًا) يطلب وقتها.
export function permissionNeedsAsk(savedEntry, actualStatus) {
  if (actualStatus !== 'prompt' && actualStatus !== 'unknown') return false;
  return !savedEntry?.requestedAt;
}

export function mergePermission(saved, name, status, at, requested = false) {
  const out = normalizePermissions(saved);
  if (!PERMISSION_NAMES.includes(name)) return out;
  out[name] = {
    status: PERMISSION_STATUSES.includes(status) ? status : 'unknown',
    requestedAt: requested ? at : out[name].requestedAt,
    checkedAt: at,
  };
  return out;
}
