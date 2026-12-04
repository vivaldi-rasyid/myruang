import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:myruang/core/theme/app_theme.dart';
import 'package:myruang/core/widgets/app_button.dart';
import 'package:myruang/core/widgets/app_text_field.dart';
import 'package:myruang/core/widgets/room_card.dart';
import 'package:myruang/core/widgets/room_status.dart';
import 'package:myruang/core/widgets/state_views.dart';

Widget wrap(Widget w, {ThemeData? theme}) =>
    MaterialApp(theme: theme ?? AppTheme.light, home: Scaffold(body: w));

void main() {
  testWidgets('StatusBadge: ikon + label untuk tiap status', (t) async {
    for (final s in RoomStatus.values) {
      await t.pumpWidget(wrap(StatusBadge(s)));
      expect(find.text(s.label), findsOneWidget);
      expect(find.byIcon(s.icon), findsOneWidget);
    }
  });

  testWidgets('fromApi memetakan nilai API', (t) async {
    expect(RoomStatus.fromApi('OCCUPIED'), RoomStatus.occupied);
    expect(RoomStatus.fromApi('RESERVED'), RoomStatus.reserved);
    expect(RoomStatus.fromApi(null), RoomStatus.available);
  });

  testWidgets('AppButton: onPressed, disabled, dan loading', (t) async {
    var n = 0;
    await t.pumpWidget(wrap(AppButton(label: 'Masuk', onPressed: () => n++)));
    await t.tap(find.text('Masuk'));
    expect(n, 1);

    await t.pumpWidget(wrap(AppButton(label: 'Masuk', onPressed: () => n++, loading: true)));
    expect(find.byType(CircularProgressIndicator), findsOneWidget);
    await t.tap(find.byType(ElevatedButton), warnIfMissed: false);
    expect(n, 1);

    await t.pumpWidget(wrap(const AppButton(label: 'Masuk', onPressed: null)));
    expect(t.widget<ElevatedButton>(find.byType(ElevatedButton)).onPressed, isNull);
  });

  testWidgets('AppTextField menampilkan ikon + pesan error', (t) async {
    await t.pumpWidget(wrap(const AppTextField(label: 'Email', errorText: 'Wajib diisi')));
    expect(find.text('Wajib diisi'), findsOneWidget);
    expect(find.byIcon(Icons.error_outline), findsNothing); // memakai ikon Lucide
    expect(find.byType(Icon), findsOneWidget);
  });

  testWidgets('ErrorState: pesan jaringan + Coba lagi', (t) async {
    var retried = false;
    await t.pumpWidget(wrap(ErrorState(
      error: const _NetErr(),
      onRetry: () => retried = true,
    )));
    await t.tap(find.text('Coba lagi'));
    expect(retried, true);
  });

  testWidgets('RoomCard tampil di tema gelap tanpa error', (t) async {
    await t.pumpWidget(wrap(
      const RoomCard(name: 'TULT 301', location: 'Gedung TULT · Lantai 3', capacity: 40, status: RoomStatus.occupied),
      theme: AppTheme.dark,
    ));
    expect(find.text('TULT 301'), findsOneWidget);
    expect(find.text('Terisi'), findsOneWidget);
  });
}

class _NetErr implements Exception {
  const _NetErr();
}
