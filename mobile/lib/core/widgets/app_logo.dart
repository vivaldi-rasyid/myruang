import 'package:flutter/material.dart';

import '../theme/tokens.dart';

/// Logo MyRuang: simbol rumah + pintu terbuka + pin lokasi (`assets/images/myruang_mark.png`,
/// sumber vektor di `docs/design/logo/`). Di atas latar brand (Splash) simbol ditaruh di kotak putih
/// agar garis navy tetap terbaca.
class AppLogo extends StatelessWidget {
  const AppLogo({super.key, this.size = 56, this.inverted = false});
  final double size;

  /// `true` untuk latar brand (Splash): kotak putih berisi simbol.
  final bool inverted;

  @override
  Widget build(BuildContext context) {
    final mark = Image.asset(
      'assets/images/myruang_mark.png',
      width: inverted ? size * 0.74 : size,
      height: inverted ? size * 0.74 : size,
      fit: BoxFit.contain,
      filterQuality: FilterQuality.medium,
    );
    return ExcludeSemantics(
      child: inverted
          ? Container(
              width: size,
              height: size,
              alignment: Alignment.center,
              decoration: BoxDecoration(
                color: context.colors.onBrand,
                borderRadius: BorderRadius.circular(size * 0.22),
              ),
              child: mark,
            )
          : mark,
    );
  }
}
