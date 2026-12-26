// يوتيليتيز السواق: اهتزاز، لوكيشن بضغطة «وصلت» بس، مشاركة،
// وفتح خرائط الجهاز. الإذن بيتطلب لحظة الاحتياج بس، والرفض
// بيبان سببه وطريق الحل — الشغل نفسه ما بيقفش.
import { Linking, Platform, Share, Vibration } from 'react-native';

export function vibrate(pattern = 18) {
  try {
    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.vibrate) {
      navigator.vibrate(pattern);
    } else {
      Vibration.vibrate(pattern);
    }
  } catch { /* الاهتزاز مش أساسي */ }
}

// نقطة لوكيشن واحدة وقت الضغطة — مفيش تتبع ولا إرسال دوري.
export function captureLocation(timeoutMs = 7000) {
  return new Promise((resolve) => {
    if (Platform.OS !== 'web' || typeof navigator === 'undefined'
      || !navigator.geolocation) {
      resolve({ ok: false, reason: 'unsupported' });
      return;
    }
    let done = false;
    const finish = (value) => { if (!done) { done = true; resolve(value); } };
    const timer = setTimeout(() => finish({ ok: false, reason: 'timeout' }), timeoutMs);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        clearTimeout(timer);
        finish({
          ok: true,
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracy_meters: pos.coords.accuracy ?? null,
          speed_kmh: pos.coords.speed != null ? pos.coords.speed * 3.6 : null,
          heading_degrees: pos.coords.heading ?? null,
          device_recorded_at: new Date(pos.timestamp || Date.now()).toISOString(),
        });
      },
      (err) => {
        clearTimeout(timer);
        finish({ ok: false, reason: err && err.code === 1 ? 'denied' : 'unavailable' });
      },
      { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 30000 },
    );
  });
}

export async function shareText(title, message, url) {
  try {
    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.share) {
      await navigator.share({ title, text: message, url });
      return 'shared';
    }
    if (Platform.OS === 'web' && typeof navigator !== 'undefined'
      && navigator.clipboard && url) {
      await navigator.clipboard.writeText(url);
      return 'copied';
    }
    await Share.share({ title, message: url ? `${message}\n${url}` : message });
    return 'shared';
  } catch { return 'cancelled'; }
}

export function openDirections(stop) {
  const lat = stop?.latitude ?? stop?.lat;
  const lng = stop?.longitude ?? stop?.lng ?? stop?.lon;
  const name = stop?.station_name || stop?.name_ar || '';
  const url = lat != null && lng != null
    ? `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`
    : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(name)}`;
  return Linking.openURL(url);
}

export function openUrl(url) {
  if (url) return Linking.openURL(url);
  return Promise.resolve();
}
