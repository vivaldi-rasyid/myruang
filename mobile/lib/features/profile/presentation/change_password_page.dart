import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/network/api_exception.dart';
import '../../../core/providers.dart';
import '../../../core/router/app_router.dart';
import '../../../core/theme/tokens.dart';
import '../../../core/widgets/app_button.dart';
import '../../../core/widgets/app_text_field.dart';
import '../../../core/widgets/app_toast.dart';

/// Ubah kata sandi. Juga dipakai paksa untuk akun `mustChangePassword`
/// (sandi sementara dari admin) — dalam mode itu tidak bisa dilewati.
class ChangePasswordPage extends ConsumerStatefulWidget {
  const ChangePasswordPage({super.key});
  @override
  ConsumerState<ChangePasswordPage> createState() => _ChangePasswordPageState();
}

class _ChangePasswordPageState extends ConsumerState<ChangePasswordPage> {
  final _current = TextEditingController();
  final _next = TextEditingController();
  final _confirm = TextEditingController();
  bool _loading = false;
  String? _eCurrent, _eNext, _eConfirm, _banner;

  @override
  void dispose() {
    _current.dispose();
    _next.dispose();
    _confirm.dispose();
    super.dispose();
  }

  /// Aturan sama dengan backend (`PasswordSchema`): 8–72, huruf + angka.
  static String? validateNewPassword(String v) {
    if (v.length < 8) return 'Minimal 8 karakter';
    if (v.length > 72) return 'Maksimal 72 karakter';
    if (!RegExp(r'[A-Za-z]').hasMatch(v)) return 'Harus mengandung huruf';
    if (!RegExp(r'\d').hasMatch(v)) return 'Harus mengandung angka';
    return null;
  }

  Future<void> _submit() async {
    FocusScope.of(context).unfocus();
    setState(() {
      _banner = null;
      _eCurrent = _current.text.isEmpty ? 'Kata sandi saat ini wajib diisi' : null;
      _eNext = validateNewPassword(_next.text);
      _eConfirm = _confirm.text != _next.text ? 'Konfirmasi tidak sama' : null;
    });
    if (_eCurrent != null || _eNext != null || _eConfirm != null) return;

    setState(() => _loading = true);
    try {
      await ref
          .read(authRepositoryProvider)
          .changePassword(_current.text, _next.text);
      await ref.read(sessionProvider.notifier).passwordChanged();
      if (!mounted) return;
      showAppToast(context, 'Kata sandi berhasil diubah.',
          type: ToastType.success);
      // Sandi sementara: halaman ini adalah satu-satunya rute (tak bisa pop) → arahkan ke Beranda.
      if (context.canPop()) {
        context.pop();
      } else {
        context.go(Routes.home);
      }
    } catch (e) {
      final err = ApiException.from(e);
      if (!mounted) return;
      setState(() {
        switch (err.code) {
          case 'WRONG_PASSWORD':
            _eCurrent = 'Kata sandi saat ini salah';
          case 'SAME_PASSWORD':
            _eNext = 'Kata sandi baru harus berbeda dari yang lama';
          case 'VALIDATION_ERROR':
            _eNext = err.fieldMessage('newPassword');
            _eCurrent = err.fieldMessage('currentPassword');
            _banner = (_eNext ?? _eCurrent) == null ? err.message : null;
          default:
            _banner = err.message;
        }
      });
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final forced = ref.watch(sessionProvider).user?.mustChangePassword ?? false;
    return PopScope(
      canPop: !forced,
      child: Scaffold(
        appBar: AppBar(
          title: const Text('Ubah kata sandi'),
          automaticallyImplyLeading: !forced,
          actions: [
            if (forced)
              TextButton(
                onPressed: () => ref.read(sessionProvider.notifier).logout(),
                child: const Text('Keluar'),
              ),
          ],
        ),
        body: SingleChildScrollView(
          padding: const EdgeInsets.all(AppSpace.s6),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            if (forced) ...[
              Text('Anda masuk dengan kata sandi sementara. Buat kata sandi baru untuk melanjutkan.',
                  style: AppText.bodyLarge.copyWith(color: c.textSecondary)),
              const SizedBox(height: AppSpace.s4),
            ],
            if (_banner != null) ...[
              Text(_banner!,
                  style: AppText.bodyMedium.copyWith(color: c.occupied)),
              const SizedBox(height: AppSpace.s4),
            ],
            AppTextField(
                label: 'Kata sandi saat ini',
                controller: _current,
                obscureText: true,
                enabled: !_loading,
                errorText: _eCurrent,
                textInputAction: TextInputAction.next),
            const SizedBox(height: AppSpace.s4),
            AppTextField(
                label: 'Kata sandi baru',
                controller: _next,
                obscureText: true,
                enabled: !_loading,
                errorText: _eNext,
                textInputAction: TextInputAction.next),
            const SizedBox(height: AppSpace.s1),
            Text('Minimal 8 karakter, mengandung huruf dan angka.',
                style: AppText.caption.copyWith(color: c.textSecondary)),
            const SizedBox(height: AppSpace.s4),
            AppTextField(
                label: 'Konfirmasi kata sandi baru',
                controller: _confirm,
                obscureText: true,
                enabled: !_loading,
                errorText: _eConfirm,
                onSubmitted: (_) => _submit()),
            const SizedBox(height: AppSpace.s8),
            AppButton(label: 'Simpan', onPressed: _submit, loading: _loading),
          ]),
        ),
      ),
    );
  }
}

/// Akses validator untuk tes.
class ChangePasswordPageStateAccess {
  const ChangePasswordPageStateAccess._();
  static String? v(String s) => _ChangePasswordPageState.validateNewPassword(s);
}
