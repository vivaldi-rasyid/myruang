import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../features/auth/presentation/login_page.dart';
import '../../features/auth/presentation/session_controller.dart';
import '../../features/bookings/presentation/bookings_page.dart';
import '../../features/notifications/presentation/notifications_page.dart';
import '../../features/onboarding/presentation/onboarding_page.dart';
import '../../features/reports/presentation/report_page.dart';
import '../../features/schedule/presentation/schedule_page.dart';
import '../../features/support/presentation/support_page.dart';
import '../../features/checkin/presentation/active_session_page.dart';
import '../../features/checkin/presentation/scan_page.dart';
import '../../features/reservations/domain/reservation.dart';
import '../../features/reservations/presentation/booking_page.dart';
import '../../features/reservations/presentation/booking_success_page.dart';
import '../../features/reservations/presentation/room_detail_page.dart';
import '../../features/rooms/presentation/home_page.dart';
import '../../features/rooms/presentation/saved_page.dart';
import '../../features/rooms/presentation/search_page.dart';
import '../../features/onboarding/presentation/splash_page.dart';
import '../../features/profile/presentation/change_password_page.dart';
import '../../features/profile/presentation/profile_page.dart';
import '../../features/profile/presentation/settings_page.dart';
import '../../features/shell/presentation/main_shell.dart';
import '../providers.dart';

/// Path rute; layar fitur lain ditambahkan di Unit 6C–6E.
class Routes {
  const Routes._();
  static const splash = '/splash';
  static const onboarding = '/onboarding';
  static const login = '/login';
  static const home = '/home';
  static const search = '/search';
  static const calendar = '/calendar';
  static const profile = '/profile';
  static const settings = '/settings';
  static const changePassword = '/change-password';
  static const saved = '/saved';
  static const scan = '/scan';
  static String scanFor(String roomId, {String? reservationId}) =>
      '/scan?roomId=$roomId${reservationId == null ? '' : '&reservationId=$reservationId'}';
  static const bookings = '/bookings';
  static const notifications = '/notifications';
  static const support = '/support';
  static String report(String roomId) => '/report?roomId=$roomId';
  static const checkin = '/checkin';
  static const bookingSuccess = '/booking/success';
  static String book(String roomId) => '/rooms/$roomId/book';
  static const roomDetailPattern = '/rooms/:id';
  static String roomDetail(String id) => '/rooms/$id';
}

/// Membangkitkan ulang redirect router saat sesi / onboarding berubah.
class _RouterRefresh extends ChangeNotifier {
  _RouterRefresh(Ref ref) {
    ref.listen<SessionState>(sessionProvider, (_, _) => notifyListeners());
    ref.listen<bool>(onboardingDoneProvider, (_, _) => notifyListeners());
  }
}

/// Aturan alih (murni, mudah diuji).
String? resolveRedirect({
  required SessionState session,
  required bool onboardingDone,
  required String location,
}) {
  switch (session.status) {
    case SessionStatus.unknown:
      return location == Routes.splash ? null : Routes.splash;
    case SessionStatus.signedOut:
      final target = onboardingDone ? Routes.login : Routes.onboarding;
      return location == target ? null : target;
    case SessionStatus.signedIn:
      if (session.user?.mustChangePassword == true) {
        return location == Routes.changePassword ? null : Routes.changePassword;
      }
      const authOnly = {
        Routes.splash,
        Routes.onboarding,
        Routes.login,
      };
      return authOnly.contains(location) ? Routes.home : null;
  }
}

final routerProvider = Provider<GoRouter>((ref) {
  final refresh = _RouterRefresh(ref);
  final router = GoRouter(
    initialLocation: Routes.splash,
    refreshListenable: refresh,
    redirect: (context, state) => resolveRedirect(
      session: ref.read(sessionProvider),
      onboardingDone: ref.read(onboardingDoneProvider),
      location: state.matchedLocation,
    ),
    routes: [
      GoRoute(path: Routes.splash, builder: (_, _) => const SplashPage()),
      GoRoute(
          path: Routes.onboarding, builder: (_, _) => const OnboardingPage()),
      GoRoute(path: Routes.login, builder: (_, _) => const LoginPage()),
      GoRoute(
          path: Routes.changePassword,
          builder: (_, _) => const ChangePasswordPage()),
      GoRoute(path: Routes.settings, builder: (_, _) => const SettingsPage()),
      GoRoute(path: Routes.saved, builder: (_, _) => const SavedPage()),
      GoRoute(
          path: Routes.roomDetailPattern,
          builder: (_, s) => RoomDetailPage(s.pathParameters['id']!)),
      GoRoute(
          path: '/rooms/:id/book',
          builder: (_, s) => BookingPage(s.pathParameters['id']!)),
      GoRoute(
          path: Routes.bookingSuccess,
          redirect: (_, s) => s.extra is Reservation ? null : Routes.home,
          builder: (_, s) => BookingSuccessPage(s.extra! as Reservation)),
      GoRoute(
          path: Routes.scan,
          builder: (_, s) => ScanPage(
              roomId: s.uri.queryParameters['roomId'],
              reservationId: s.uri.queryParameters['reservationId'])),
      GoRoute(path: Routes.bookings, builder: (_, _) => const BookingsPage()),
      GoRoute(path: Routes.notifications, builder: (_, _) => const NotificationsPage()),
      GoRoute(path: Routes.support, builder: (_, _) => const SupportPage()),
      GoRoute(
          path: '/report',
          redirect: (_, s) => s.uri.queryParameters['roomId'] == null ? Routes.home : null,
          builder: (_, s) => ReportPage(s.uri.queryParameters['roomId']!)),
      GoRoute(path: Routes.checkin, builder: (_, _) => const ActiveSessionPage()),
      StatefulShellRoute.indexedStack(
        builder: (_, _, shell) => MainShell(shell: shell),
        branches: [
          StatefulShellBranch(routes: [
            GoRoute(
                path: Routes.home,
                builder: (_, _) => const HomePage()),
          ]),
          StatefulShellBranch(routes: [
            GoRoute(
                path: Routes.search,
                builder: (_, _) => const SearchPage()),
          ]),
          StatefulShellBranch(routes: [
            GoRoute(
                path: Routes.calendar,
                builder: (_, _) => const SchedulePage()),
          ]),
          StatefulShellBranch(routes: [
            GoRoute(
                path: Routes.profile, builder: (_, _) => const ProfilePage()),
          ]),
        ],
      ),
    ],
  );
  ref.onDispose(() {
    refresh.dispose();
    router.dispose();
  });
  return router;
});
