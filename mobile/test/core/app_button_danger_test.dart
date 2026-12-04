import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:myruang/core/theme/tokens.dart';
import 'package:myruang/core/widgets/app_button.dart';

Widget _wrap(Widget child, {AppColors colors = AppColors.light}) => MaterialApp(
      theme: ThemeData(extensions: [colors]),
      home: Scaffold(body: Center(child: child)),
    );

void main() {
  testWidgets('Danger = outline merah tua (bukan solid) + ikon Trash2 (sinkron Figma 8.2)', (t) async {
    await t.pumpWidget(_wrap(AppButton(label: 'Hapus', type: AppButtonType.danger, onPressed: () {})));
    final btn = t.widget<ElevatedButton>(find.byType(ElevatedButton));
    final s = btn.style!;
    expect(s.backgroundColor!.resolve({}), AppColors.light.bgDefault); // bukan solid merah
    expect(s.foregroundColor!.resolve({}), const Color(0xFF991B1B));
    final side = s.side!.resolve({})!;
    expect(side.color, const Color(0xFF991B1B));
    expect(side.width, 1.5);
    expect(find.byIcon(LucideIcons.trash2), findsOneWidget);
  });

  testWidgets('Danger Disabled: netral (bgSubtle + border default + teks muted)', (t) async {
    await t.pumpWidget(_wrap(const AppButton(label: 'Hapus', type: AppButtonType.danger, onPressed: null)));
    final s = t.widget<ElevatedButton>(find.byType(ElevatedButton)).style!;
    const d = {WidgetState.disabled};
    expect(s.backgroundColor!.resolve(d), AppColors.light.bgSubtle);
    expect(s.foregroundColor!.resolve(d), AppColors.light.textMuted);
    expect(s.side!.resolve(d)!.color, AppColors.light.borderDefault);
  });

  testWidgets('Danger dengan ikon kustom memakai ikon itu, bukan Trash2', (t) async {
    await t.pumpWidget(_wrap(AppButton(
        label: 'Keluar', type: AppButtonType.danger, icon: LucideIcons.logOut, onPressed: () {})));
    expect(find.byIcon(LucideIcons.logOut), findsOneWidget);
    expect(find.byIcon(LucideIcons.trash2), findsNothing);
  });
}
