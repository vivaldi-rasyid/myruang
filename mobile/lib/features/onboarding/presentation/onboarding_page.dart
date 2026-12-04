import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../../core/providers.dart';
import '../../../core/theme/tokens.dart';
import '../../../core/widgets/app_button.dart';

class _Slide {
  const _Slide(this.icon, this.title, this.body);
  final IconData icon;
  final String title, body;
}

const _slides = [
  _Slide(LucideIcons.search, 'Cari ruangan kosong',
      'Filter berdasarkan gedung, kapasitas, dan fasilitas untuk menemukan ruang yang pas.'),
  _Slide(LucideIcons.radio, 'Status real-time',
      'Lihat apakah ruangan tersedia, dipesan, atau terisi — diperbarui langsung.'),
  _Slide(LucideIcons.qrCode, 'Check-in dengan QR',
      'Pesan ruangan lalu check-in cukup dengan memindai kode QR di pintu.'),
];

class OnboardingPage extends ConsumerStatefulWidget {
  const OnboardingPage({super.key});
  @override
  ConsumerState<OnboardingPage> createState() => _OnboardingPageState();
}

class _OnboardingPageState extends ConsumerState<OnboardingPage> {
  final _ctl = PageController();
  int _i = 0;

  bool get _last => _i == _slides.length - 1;

  Future<void> _finish() =>
      ref.read(onboardingDoneProvider.notifier).complete();

  void _next() {
    if (_last) {
      _finish();
    } else {
      _ctl.nextPage(
          duration: const Duration(milliseconds: 250), curve: Curves.easeOut);
    }
  }

  @override
  void dispose() {
    _ctl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return Scaffold(
      body: SafeArea(
        child: Column(children: [
          Align(
            alignment: Alignment.centerRight,
            child: Padding(
              padding: const EdgeInsets.all(AppSpace.s2),
              child: TextButton(
                onPressed: _finish,
                child: Text('Lewati',
                    style: AppText.label.copyWith(color: c.brandPrimary)),
              ),
            ),
          ),
          Expanded(
            child: PageView.builder(
              controller: _ctl,
              itemCount: _slides.length,
              onPageChanged: (v) => setState(() => _i = v),
              itemBuilder: (_, i) {
                final s = _slides[i];
                return Padding(
                  padding: const EdgeInsets.symmetric(horizontal: AppSpace.s6),
                  child: Column(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        ExcludeSemantics(
                          child: Container(
                            width: 240,
                            height: 240,
                            decoration: BoxDecoration(
                                color: c.brandSubtle, shape: BoxShape.circle),
                            alignment: Alignment.center,
                            child: Container(
                              width: 140,
                              height: 140,
                              decoration: BoxDecoration(
                                  color: c.brandPrimary,
                                  shape: BoxShape.circle),
                              child: Icon(s.icon, size: 64, color: c.onBrand),
                            ),
                          ),
                        ),
                        const SizedBox(height: AppSpace.s8),
                        Text(s.title,
                            textAlign: TextAlign.center,
                            style: AppText.h1.copyWith(color: c.textPrimary)),
                        const SizedBox(height: AppSpace.s3),
                        Text(s.body,
                            textAlign: TextAlign.center,
                            style: AppText.bodyLarge
                                .copyWith(color: c.textSecondary)),
                      ]),
                );
              },
            ),
          ),
          Semantics(
            label: 'Halaman ${_i + 1} dari ${_slides.length}',
            child: Row(mainAxisAlignment: MainAxisAlignment.center, children: [
              for (var d = 0; d < _slides.length; d++)
                AnimatedContainer(
                  duration: const Duration(milliseconds: 200),
                  margin: const EdgeInsets.all(AppSpace.s1),
                  width: d == _i ? 24 : 8,
                  height: 8,
                  decoration: BoxDecoration(
                    color: d == _i ? c.brandPrimary : c.borderDefault,
                    borderRadius: BorderRadius.circular(AppRadius.full),
                  ),
                ),
            ]),
          ),
          Padding(
            padding: const EdgeInsets.all(AppSpace.s4),
            child: AppButton(label: _last ? 'Mulai' : 'Lanjut', onPressed: _next),
          ),
        ]),
      ),
    );
  }
}
