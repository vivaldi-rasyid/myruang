import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../../core/network/api_exception.dart';
import '../../../core/router/app_router.dart';
import '../../../core/theme/tokens.dart';
import '../../../core/utils/wib.dart';
import '../../../core/widgets/app_button.dart';
import '../../../core/widgets/app_text_field.dart';
import '../../rooms/presentation/room_providers.dart';
import '../../reservations/presentation/reservation_providers.dart';
import 'qr_scanner.dart';

/// Pindai QR ruangan → check-in. [roomId] (opsional) dari layar Detail:
/// dipakai untuk mendeteksi QR yang tak cocok, dan untuk check-in manual tanpa QR.
class ScanPage extends ConsumerStatefulWidget {
  const ScanPage({super.key, this.roomId, this.reservationId});
  final String? roomId;

  /// Check-in ke pemesanan tertentu (dari layar Pesanan saya).
  final String? reservationId;
  @override
  ConsumerState<ScanPage> createState() => _ScanPageState();
}

class _ScanPageState extends ConsumerState<ScanPage> {
  final _code = TextEditingController();
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _code.dispose();
    super.dispose();
  }

  String _message(ApiException e) {
    if (e.code == 'CHECKIN_TOO_EARLY') {
      final raw = e.fieldMessage('opensAt');
      final opens = raw == null ? null : DateTime.tryParse(raw);
      return opens == null
          ? 'Check-in belum dibuka. Coba lagi mendekati waktu mulai.'
          : 'Check-in dibuka pukul ${Wib.hhmm(opens)}.';
    }
    return e.message;
  }

  Future<void> _checkIn({String? qr, bool manual = false}) async {
    if (_busy) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final session = await ref.read(reservationRepositoryProvider).checkIn(
            qrCode: qr,
            roomId: manual ? widget.roomId : (qr != null ? widget.roomId : null),
            reservationId: widget.reservationId,
          );
      ref.read(activeSessionProvider.notifier).set(session);
      ref.invalidate(availableNowProvider);
      if (mounted) context.pushReplacement(Routes.checkin);
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _busy = false;
        _error = _message(ApiException.from(e));
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final scanner = ref.watch(qrScannerBuilderProvider);
    return Scaffold(
      appBar: AppBar(title: const Text('Pindai QR ruangan')),
      body: Column(children: [
        Expanded(
          child: Container(
            color: Colors.black,
            child: scanner(context, (v) => _checkIn(qr: v.trim())),
          ),
        ),
        Padding(
          padding: const EdgeInsets.all(AppSpace.s4),
          child: SingleChildScrollView(
            child: Column(mainAxisSize: MainAxisSize.min, children: [
              Semantics(
                liveRegion: true,
                child: _error == null
                    ? Text('Arahkan kamera ke kode QR di pintu ruangan.',
                        textAlign: TextAlign.center,
                        style: AppText.bodyMedium.copyWith(color: c.textSecondary))
                    : Row(children: [
                        Icon(LucideIcons.circleAlert, size: 18, color: c.occupied),
                        const SizedBox(width: AppSpace.s2),
                        Expanded(
                            child: Text(_error!,
                                style: AppText.bodyMedium.copyWith(color: c.occupied))),
                      ]),
              ),
              const SizedBox(height: AppSpace.s3),
              AppTextField(
                label: 'Atau masukkan kode manual',
                controller: _code,
                hint: 'mis. MRQ-…',
                enabled: !_busy,
                textInputAction: TextInputAction.go,
                onSubmitted: (v) => v.trim().isEmpty ? null : _checkIn(qr: v.trim()),
              ),
              const SizedBox(height: AppSpace.s3),
              AppButton(
                label: 'Check-in',
                loading: _busy,
                onPressed: () {
                  final v = _code.text.trim();
                  if (v.isEmpty) {
                    setState(() => _error = 'Masukkan kode ruangan atau pindai QR.');
                  } else {
                    _checkIn(qr: v);
                  }
                },
              ),
              if (widget.roomId != null)
                TextButton(
                  onPressed: _busy ? null : () => _checkIn(manual: true),
                  child: Text('Check-in tanpa QR',
                      style: AppText.label.copyWith(color: c.brandPrimary)),
                ),
            ]),
          ),
        ),
      ]),
    );
  }
}
