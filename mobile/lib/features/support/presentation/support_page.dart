import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../../core/config/env.dart';
import '../../../core/theme/tokens.dart';
import '../../../core/widgets/app_button.dart';
import '../../../core/widgets/app_toast.dart';

const _faq = [
  ('Bagaimana cara check-in?',
      'Pindai QR di pintu ruangan lewat tombol Check-in, atau masukkan kode secara manual. Check-in dibuka 15 menit sebelum jadwal.'),
  ('Status ruangan tidak sesuai, apa yang harus dilakukan?',
      'Buka detail ruangan lalu ketuk ikon bendera untuk melapor. Admin akan meninjau laporan Anda dan memberi kabar lewat notifikasi.'),
  ('Bisakah membatalkan pesanan?',
      'Bisa, selama belum check-in. Buka Profil › Pesanan saya, lalu ketuk Batalkan pada pesanan yang dimaksud.'),
  ('Mengapa kalender tidak muncul?',
      'Jadwal kuliah/acara diambil dari kalender organisasi. Bila sinkronisasi sedang bermasalah, aplikasi menampilkan data terakhir dengan peringatan. Coba muat ulang beberapa saat lagi.'),
];

class SupportPage extends StatefulWidget {
  const SupportPage({super.key});
  @override
  State<SupportPage> createState() => _SupportPageState();
}

class _SupportPageState extends State<SupportPage> {
  Future<void> _contact() async {
    final uri = Uri(scheme: 'mailto', path: Env.supportEmail, query: 'subject=Bantuan MyRuang');
    var ok = false;
    try {
      ok = await launchUrl(uri);
    } catch (_) {}
    if (!ok && mounted) {
      showAppToast(context, 'Tidak ada aplikasi email. Hubungi: ${Env.supportEmail}',
          type: ToastType.error);
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final configured = Env.supportEmail.isNotEmpty;
    return Scaffold(
      appBar: AppBar(title: const Text('Customer service')),
      body: Column(children: [
        Expanded(
          child: ListView(padding: const EdgeInsets.all(AppSpace.s4), children: [
            Container(
              padding: const EdgeInsets.all(AppSpace.s4),
              decoration: BoxDecoration(color: c.brandSubtle, borderRadius: AppRadius.rLg),
              child: Row(children: [
                Container(
                  width: 48,
                  height: 48,
                  decoration: BoxDecoration(color: c.bgDefault, shape: BoxShape.circle),
                  child: Icon(LucideIcons.headset, color: c.brandPrimary),
                ),
                const SizedBox(width: AppSpace.s3),
                Expanded(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text('Ada kendala?', style: AppText.h3.copyWith(color: c.textPrimary)),
                    Text('Tim fasilitas siap membantu, Senin–Jumat 08:00–16:00.',
                        style: AppText.bodyMedium.copyWith(color: c.textSecondary)),
                  ]),
                ),
              ]),
            ),
            const SizedBox(height: AppSpace.s6),
            Semantics(
                header: true,
                child: Text('Pertanyaan umum', style: AppText.h3.copyWith(color: c.textPrimary))),
            const SizedBox(height: AppSpace.s3),
            Container(
              decoration: BoxDecoration(
                  borderRadius: AppRadius.rLg, border: Border.all(color: c.borderDefault)),
              clipBehavior: Clip.antiAlias,
              child: Column(children: [
                for (var i = 0; i < _faq.length; i++) ...[
                  if (i > 0) Divider(height: 1, color: c.borderDefault),
                  Theme(
                    data: Theme.of(context).copyWith(dividerColor: Colors.transparent),
                    child: ExpansionTile(
                      title: Text(_faq[i].$1, style: AppText.label.copyWith(color: c.textPrimary)),
                      childrenPadding: const EdgeInsets.fromLTRB(
                          AppSpace.s4, 0, AppSpace.s4, AppSpace.s4),
                      expandedCrossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(_faq[i].$2,
                            style: AppText.bodyMedium.copyWith(color: c.textSecondary)),
                      ],
                    ),
                  ),
                ],
              ]),
            ),
            if (!configured) ...[
              const SizedBox(height: AppSpace.s4),
              Text('Kontak admin belum dikonfigurasi untuk build ini.',
                  style: AppText.caption.copyWith(color: c.textMuted)),
            ],
          ]),
        ),
        Container(
          padding: const EdgeInsets.all(AppSpace.s4),
          decoration: BoxDecoration(
              color: c.bgDefault, border: Border(top: BorderSide(color: c.borderDefault))),
          child: SafeArea(
            top: false,
            child: AppButton(
                label: 'Hubungi admin', onPressed: configured ? _contact : null),
          ),
        ),
      ]),
    );
  }
}
