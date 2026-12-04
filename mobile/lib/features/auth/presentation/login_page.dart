import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../../core/network/api_exception.dart';
import '../../../core/providers.dart';
import '../../../core/theme/tokens.dart';
import '../../../core/widgets/app_button.dart';
import '../../../core/widgets/app_logo.dart';
import '../../../core/widgets/app_text_field.dart';

class LoginPage extends ConsumerStatefulWidget {
  const LoginPage({super.key});
  @override
  ConsumerState<LoginPage> createState() => _LoginPageState();
}

class _LoginPageState extends ConsumerState<LoginPage> {
  final _email = TextEditingController();
  final _password = TextEditingController();
  bool _loading = false;
  bool _showPassword = false;
  String? _banner, _emailError, _passwordError;

  @override
  void dispose() {
    _email.dispose();
    _password.dispose();
    super.dispose();
  }

  bool _validate() {
    final email = _email.text.trim();
    _emailError = email.isEmpty
        ? 'Email wajib diisi'
        : (!email.contains('@') ? 'Format email tidak valid' : null);
    _passwordError = _password.text.isEmpty ? 'Kata sandi wajib diisi' : null;
    return _emailError == null && _passwordError == null;
  }

  Future<void> _submit() async {
    FocusScope.of(context).unfocus();
    setState(() {
      _banner = null;
      _validate();
    });
    if (_emailError != null || _passwordError != null) return;

    setState(() => _loading = true);
    try {
      await ref
          .read(sessionProvider.notifier)
          .login(_email.text, _password.text);
      // Router mengalihkan otomatis saat sesi berubah.
    } catch (e) {
      final err = ApiException.from(e);
      if (!mounted) return;
      setState(() {
        _loading = false;
        switch (err.code) {
          case 'VALIDATION_ERROR':
            _emailError = err.fieldMessage('email');
            _passwordError = err.fieldMessage('password');
            _banner = (_emailError ?? _passwordError) == null ? err.message : null;
          case 'INVALID_CREDENTIALS':
            _banner = 'Email atau kata sandi salah. Periksa lagi lalu coba kembali.';
          case 'RATE_LIMITED':
            _banner = 'Terlalu banyak percobaan masuk. Tunggu sebentar lalu coba lagi.';
          case 'ACCOUNT_DISABLED':
            _banner = 'Akun Anda dinonaktifkan. Hubungi admin fakultas.';
          default:
            _banner = err.message;
        }
      });
      return;
    }
    if (mounted) setState(() => _loading = false);
  }

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return Scaffold(
      body: SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(AppSpace.s6),
          child: AutofillGroup(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              const SizedBox(height: AppSpace.s6),
              const AppLogo(),
              const SizedBox(height: AppSpace.s6),
              Semantics(
                  header: true,
                  child: Text('Masuk',
                      style: AppText.h1.copyWith(color: c.textPrimary))),
              const SizedBox(height: AppSpace.s1),
              Text('Gunakan email kampus Telkom University',
                  style: AppText.bodyLarge.copyWith(color: c.textSecondary)),
              const SizedBox(height: AppSpace.s6),
              if (_banner != null) ...[
                Semantics(
                  liveRegion: true,
                  child: Container(
                    padding: const EdgeInsets.all(AppSpace.s4),
                    decoration: BoxDecoration(
                        color: c.occupiedBg, borderRadius: AppRadius.rMd),
                    child: Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Icon(LucideIcons.circleAlert,
                              size: 20, color: c.occupied),
                          const SizedBox(width: AppSpace.s3),
                          Expanded(
                              child: Text(_banner!,
                                  style: AppText.bodyMedium
                                      .copyWith(color: c.textPrimary))),
                        ]),
                  ),
                ),
                const SizedBox(height: AppSpace.s4),
              ],
              AppTextField(
                label: 'Email',
                controller: _email,
                hint: 'nama@student.telkomuniversity.ac.id',
                keyboardType: TextInputType.emailAddress,
                textInputAction: TextInputAction.next,
                autofillHints: const [AutofillHints.username],
                enabled: !_loading,
                errorText: _emailError,
                onChanged: (_) {
                  if (_emailError != null) setState(() => _emailError = null);
                },
              ),
              const SizedBox(height: AppSpace.s4),
              AppTextField(
                label: 'Kata sandi',
                controller: _password,
                obscureText: !_showPassword,
                textInputAction: TextInputAction.done,
                autofillHints: const [AutofillHints.password],
                enabled: !_loading,
                errorText: _passwordError,
                onChanged: (_) {
                  if (_passwordError != null) {
                    setState(() => _passwordError = null);
                  }
                },
                onSubmitted: (_) => _submit(),
                suffix: IconButton(
                  tooltip: _showPassword ? 'Sembunyikan sandi' : 'Tampilkan sandi',
                  icon: Icon(_showPassword ? LucideIcons.eyeOff : LucideIcons.eye,
                      size: 20, color: c.textMuted),
                  onPressed: () => setState(() => _showPassword = !_showPassword),
                ),
              ),
              const SizedBox(height: AppSpace.s8),
              AppButton(label: 'Masuk', onPressed: _submit, loading: _loading),
              const SizedBox(height: AppSpace.s4),
              Center(
                child: Text('Belum punya akun? Hubungi admin fakultas.',
                    textAlign: TextAlign.center,
                    style: AppText.caption.copyWith(color: c.textSecondary)),
              ),
            ]),
          ),
        ),
      ),
    );
  }
}
