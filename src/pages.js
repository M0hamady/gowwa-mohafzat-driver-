// سجل صفحات السواق: كل صفحة مستقلة بروت مميز، ومش كلها فيها
// تسجيل دخول — الدخول صفحة، واختيار الرحلة صفحة، وكل شغل
// صفحة من الخمسة.
import { LoginPage, PickTripPage } from './pages-login';
import { TripPage } from './pages-trip';
import { SeatsPage } from './pages-seats';
import { AlertsPage } from './pages-alerts';
import { CarPage, MoneyPage } from './pages-car-money';

export const PAGES = {
  login: LoginPage,
  pick: PickTripPage,
  trip: TripPage,
  seats: SeatsPage,
  alerts: AlertsPage,
  car: CarPage,
  money: MoneyPage,
};
