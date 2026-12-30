// روتر السواق: كل بيج مستقلة بروت مميز، والروتس القديمة شغالة.
// ويب: الهاش هو العنوان (#/trip). موبايل: نفس الروت في الحالة.
import { Platform } from 'react-native';

export const ROUTES = {
  login: { path: '#/login', name: 'تسجيل الدخول', tab: false },
  pick: { path: '#/pick-trip', name: 'اختيار الرحلة', tab: false },
  createTrip: { path: '#/create-trip', name: 'اعمل رحلة', tab: false },
  trip: { path: '#/trip', name: 'رحلتي', tab: true },
  seats: { path: '#/seats', name: 'كراسي', tab: true },
  alerts: { path: '#/alerts', name: 'تنبيهات', tab: true },
  car: { path: '#/car', name: 'عربيتي', tab: true },
  money: { path: '#/money', name: 'فلوسي', tab: true },
};

const byPath = Object.fromEntries(
  Object.entries(ROUTES).map(([k, v]) => [v.path, k]));

export function parseRoute() {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
  const hash = window.location.hash || '';
  if (byPath[hash]) return byPath[hash];
  const legacy = hash.replace('#', '').replace('/', '');
  const legacyMap = { pick: 'pick', 'pick-trip': 'pick' };
  if (legacyMap[legacy]) return legacyMap[legacy];
  return ROUTES[legacy] ? legacy : null;
}

export function writeRoute(id) {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return;
  const path = ROUTES[id]?.path;
  if (path && window.location.hash !== path) {
    window.history.replaceState(null, '', path);
  }
}

export function listenRoute(fn) {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return () => {};
  const handler = () => {
    const id = parseRoute();
    if (id) fn(id);
  };
  window.addEventListener('hashchange', handler);
  return () => window.removeEventListener('hashchange', handler);
}
