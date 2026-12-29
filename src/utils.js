// يوتيليتيز السواق: اهتزاز، لوكيشن بيطلب أول ما يدخل ويفضل
// يتاخد طول ما هو جوه، مشاركة، وفتح خرائط الجهاز. الرفض بيبان
// سببه وطريق الحل — الشغل نفسه ما بيقفش.
import { Linking, Platform, Share, Vibration } from 'react-native';
import * as Location from 'expo-location';
import { recordPermission } from './permissions';

// نتيجة إذن الموقع بتتحفظ لوكال أول ما تتغير بس، مش مع كل نقطة.
let lastLocationPermission = null;
function noteLocationPermission(status) {
  if (lastLocationPermission === status) return;
  lastLocationPermission = status;
  recordPermission('location', status, true);
}

export function vibrate(pattern = 18) {
  try {
    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.vibrate) {
      navigator.vibrate(pattern);
    } else {
      Vibration.vibrate(pattern);
    }
  } catch { /* الاهتزاز مش أساسي */ }
}

function pointFromCoords(coords, timestamp) {
  return {
    ok: true,
    latitude: coords.latitude,
    longitude: coords.longitude,
    accuracy_meters: coords.accuracy ?? null,
    speed_kmh: coords.speed != null && coords.speed >= 0
      ? coords.speed * 3.6 : null,
    heading_degrees: coords.heading != null && coords.heading >= 0
      ? coords.heading : null,
    device_recorded_at: new Date(timestamp || Date.now()).toISOString(),
  };
}

const webGeo = () => (Platform.OS === 'web' && typeof navigator !== 'undefined'
  && navigator.geolocation ? navigator.geolocation : null);

// نقطة لوكيشن واحدة — وطلبها هو نفسه طلب الإذن أول الدخول.
export function captureLocation(timeoutMs = 7000) {
  const geo = webGeo();
  if (geo) {
    return new Promise((resolve) => {
      let done = false;
      const finish = (value) => { if (!done) { done = true; resolve(value); } };
      const timer = setTimeout(
        () => finish({ ok: false, reason: 'timeout' }), timeoutMs);
      geo.getCurrentPosition(
        (pos) => {
          clearTimeout(timer);
          noteLocationPermission('granted');
          finish(pointFromCoords(pos.coords, pos.timestamp));
        },
        (err) => {
          clearTimeout(timer);
          if (err && err.code === 1) noteLocationPermission('denied');
          finish({ ok: false, reason: err && err.code === 1 ? 'denied' : 'unavailable' });
        },
        { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 30000 },
      );
    });
  }
  if (Platform.OS === 'web') {
    return Promise.resolve({ ok: false, reason: 'unsupported' });
  }
  return (async () => {
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      noteLocationPermission(perm.status === 'granted' ? 'granted' : 'denied');
      if (perm.status !== 'granted') return { ok: false, reason: 'denied' };
      const pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });
      return pointFromCoords(pos.coords, pos.timestamp);
    } catch {
      return { ok: false, reason: 'unavailable' };
    }
  })();
}

// اللوكيشن يفضل يتاخد طول ما السواق جوه التطبيق: أول نقطة على
// طول (وهي طلب الإذن)، وبعدها كل حركة. بيرجع دالة إيقاف.
export function watchLocation(onPoint, onError) {
  const geo = webGeo();
  if (geo) {
    const id = geo.watchPosition(
      (pos) => {
        noteLocationPermission('granted');
        onPoint(pointFromCoords(pos.coords, pos.timestamp));
      },
      (err) => {
        if (err && err.code === 1) noteLocationPermission('denied');
        onError(err && err.code === 1 ? 'denied' : 'unavailable');
      },
      { enableHighAccuracy: true, maximumAge: 10000, timeout: 20000 },
    );
    return () => geo.clearWatch(id);
  }
  if (Platform.OS === 'web') {
    onError('unsupported');
    return () => {};
  }
  let sub = null;
  let stopped = false;
  (async () => {
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      noteLocationPermission(perm.status === 'granted' ? 'granted' : 'denied');
      if (perm.status !== 'granted') { onError('denied'); return; }
      const first = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      }).catch(() => null);
      if (first && !stopped) onPoint(pointFromCoords(first.coords, first.timestamp));
      sub = await Location.watchPositionAsync(
        {
          accuracy: Location.Accuracy.High,
          distanceInterval: 25,
          timeInterval: 10000,
        },
        (pos) => { if (!stopped) onPoint(pointFromCoords(pos.coords, pos.timestamp)); },
      );
      if (stopped && sub) sub.remove();
    } catch {
      onError('unavailable');
    }
  })();
  return () => { stopped = true; if (sub) sub.remove(); };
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
