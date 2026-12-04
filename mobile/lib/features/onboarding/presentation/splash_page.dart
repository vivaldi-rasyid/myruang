import 'package:flutter/material.dart';

import '../../../core/theme/tokens.dart';
import '../../../core/widgets/app_logo.dart';

/// Splash: tampil selama sesi dipulihkan (router lalu mengalihkan).
class SplashPage extends StatelessWidget {
  const SplashPage({super.key});

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return Scaffold(
      backgroundColor: c.brandPrimary,
      body: Center(
        child: Semantics(
          label: 'MyRuang, memuat',
          child: Column(mainAxisSize: MainAxisSize.min, children: [
            const AppLogo(size: 88, inverted: true),
            const SizedBox(height: AppSpace.s6),
            Text('MyRuang',
                style: AppText.display.copyWith(color: c.onBrand)),
            const SizedBox(height: AppSpace.s2),
            Text('Temukan ruangan kosong, kapan saja.',
                style: AppText.bodyLarge
                    .copyWith(color: c.onBrand.withValues(alpha: 0.85))),
          ]),
        ),
      ),
    );
  }
}
