import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:mobile_scanner/mobile_scanner.dart';

import '../../../core/theme/tokens.dart';

/// Pembuat pemindai QR. Dipisah agar tes bisa mengganti kamera dengan tiruan.
typedef QrScannerBuilder = Widget Function(
    BuildContext context, ValueChanged<String> onCode);

final qrScannerBuilderProvider =
    Provider<QrScannerBuilder>((ref) => (context, onCode) => CameraScanner(onCode: onCode));

/// Kamera sungguhan (mobile_scanner) dengan tombol senter dan penanganan izin.
class CameraScanner extends StatefulWidget {
  const CameraScanner({super.key, required this.onCode});
  final ValueChanged<String> onCode;
  @override
  State<CameraScanner> createState() => _CameraScannerState();
}

class _CameraScannerState extends State<CameraScanner> {
  final _ctl = MobileScannerController(
      formats: const [BarcodeFormat.qrCode], detectionSpeed: DetectionSpeed.noDuplicates);
  bool _torch = false;

  @override
  void dispose() {
    _ctl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return Stack(fit: StackFit.expand, children: [
      MobileScanner(
        controller: _ctl,
        onDetect: (cap) {
          for (final b in cap.barcodes) {
            final v = b.rawValue;
            if (v != null && v.isNotEmpty) {
              widget.onCode(v);
              break;
            }
          }
        },
        errorBuilder: (context, error) => Container(
          color: c.textPrimary,
          padding: const EdgeInsets.all(AppSpace.s6),
          alignment: Alignment.center,
          child: Text(
            error.errorCode == MobileScannerErrorCode.permissionDenied
                ? 'Izin kamera ditolak. Aktifkan izin kamera di pengaturan perangkat, atau masukkan kode secara manual.'
                : 'Kamera tidak dapat dibuka. Masukkan kode secara manual.',
            textAlign: TextAlign.center,
            style: AppText.bodyLarge.copyWith(color: c.bgDefault),
          ),
        ),
      ),
      Center(
        child: Container(
          width: 240,
          height: 240,
          decoration: BoxDecoration(
            border: Border.all(color: Colors.white, width: 3),
            borderRadius: AppRadius.rXl,
          ),
        ),
      ),
      Positioned(
        right: AppSpace.s4,
        bottom: AppSpace.s4,
        child: Material(
          color: Colors.black54,
          shape: const CircleBorder(),
          child: IconButton(
            tooltip: _torch ? 'Matikan senter' : 'Nyalakan senter',
            icon: Icon(_torch ? LucideIcons.zapOff : LucideIcons.zap, color: Colors.white),
            onPressed: () async {
              await _ctl.toggleTorch();
              if (mounted) setState(() => _torch = !_torch);
            },
          ),
        ),
      ),
    ]);
  }
}
