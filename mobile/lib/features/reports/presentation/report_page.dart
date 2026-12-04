import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:image_picker/image_picker.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../../core/network/api_exception.dart';
import '../../../core/providers.dart';
import '../../../core/router/app_router.dart';
import '../../../core/theme/tokens.dart';
import '../../../core/widgets/app_button.dart';
import '../../../core/widgets/app_filter_chip.dart';
import '../../../core/widgets/room_status.dart';
import '../../../core/widgets/state_views.dart';
import '../../reservations/presentation/reservation_providers.dart';
import '../data/report_repository.dart';

final reportRepositoryProvider =
    Provider<ReportRepository>((ref) => ReportRepository(ref.watch(dioProvider)));

/// Pemilih foto (kamera/galeri). Diganti tiruan di tes.
typedef PhotoPicker = Future<PickedPhoto?> Function(bool camera);

final photoPickerProvider = Provider<PhotoPicker>((ref) => (camera) async {
      final x = await ImagePicker().pickImage(
        source: camera ? ImageSource.camera : ImageSource.gallery,
        maxWidth: 1920,
        imageQuality: 85,
      );
      if (x == null) return null;
      final Uint8List bytes = await x.readAsBytes();
      return PickedPhoto(x.name, bytes);
    });

class ReportPage extends ConsumerStatefulWidget {
  const ReportPage(this.roomId, {super.key});
  final String roomId;
  @override
  ConsumerState<ReportPage> createState() => _ReportPageState();
}

class _ReportPageState extends ConsumerState<ReportPage> {
  ReportCategory? _category;
  RoomStatus? _claimed;
  final _desc = TextEditingController();
  PickedPhoto? _photo;
  bool _sending = false;
  double _progress = 0;
  String? _error, _photoError, _descError, _catError, _claimError;
  String? _doneCode;

  @override
  void dispose() {
    _desc.dispose();
    super.dispose();
  }

  bool get _descRequired =>
      _category == ReportCategory.other || _category == ReportCategory.facilityDamage;

  Future<void> _pickPhoto() async {
    final camera = await showModalBottomSheet<bool>(
      context: context,
      showDragHandle: true,
      builder: (ctx) => SafeArea(
        child: Column(mainAxisSize: MainAxisSize.min, children: [
          ListTile(
              leading: const Icon(LucideIcons.camera),
              title: const Text('Ambil foto'),
              onTap: () => Navigator.pop(ctx, true)),
          ListTile(
              leading: const Icon(LucideIcons.image),
              title: const Text('Pilih dari galeri'),
              onTap: () => Navigator.pop(ctx, false)),
        ]),
      ),
    );
    if (camera == null) return;
    try {
      final p = await ref.read(photoPickerProvider)(camera);
      if (p == null || !mounted) return;
      setState(() {
        if (p.sizeBytes > kMaxPhotoBytes) {
          _photo = null;
          _photoError = 'Ukuran foto maksimal 5 MB.';
        } else {
          _photo = p;
          _photoError = null;
        }
      });
    } catch (_) {
      if (mounted) {
        setState(() => _photoError = 'Foto tidak dapat dibuka. Periksa izin kamera/galeri.');
      }
    }
  }

  bool _validate() {
    _catError = _category == null ? 'Pilih jenis masalah' : null;
    _claimError = _category == ReportCategory.statusMismatch && _claimed == null
        ? 'Pilih status yang menurut Anda benar'
        : null;
    _descError = _descRequired && _desc.text.trim().length < 5
        ? 'Jelaskan masalahnya (min. 5 karakter)'
        : null;
    return _catError == null && _claimError == null && _descError == null;
  }

  Future<void> _submit() async {
    FocusScope.of(context).unfocus();
    setState(() {
      _error = null;
      _validate();
    });
    if (_catError != null || _claimError != null || _descError != null) return;
    setState(() {
      _sending = true;
      _progress = 0;
    });
    try {
      final res = await ref.read(reportRepositoryProvider).create(
            roomId: widget.roomId,
            category: _category!,
            description: _desc.text,
            claimedStatus: _category == ReportCategory.statusMismatch
                ? switch (_claimed!) {
                    RoomStatus.available => 'AVAILABLE',
                    RoomStatus.reserved => 'RESERVED',
                    RoomStatus.occupied => 'OCCUPIED',
                  }
                : null,
            photo: _photo,
            onProgress: (p) {
              if (mounted) setState(() => _progress = p);
            },
          );
      if (mounted) setState(() => _doneCode = res.code);
    } catch (e) {
      final err = ApiException.from(e);
      if (!mounted) return;
      setState(() {
        _sending = false;
        if (err.code == 'VALIDATION_ERROR') {
          _descError = err.fieldMessage('description');
          _claimError = err.fieldMessage('claimedStatus');
          _error = (_descError ?? _claimError) == null ? err.message : null;
        } else if (err.statusCode == 413) {
          _photoError = 'Ukuran foto terlalu besar.';
        } else {
          _error = err.message;
        }
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    if (_doneCode != null) return _ReportDone(_doneCode!);
    final room = ref.watch(roomDetailProvider(widget.roomId));
    final filled = [_category != null, _desc.text.trim().isNotEmpty, _photo != null];

    return Scaffold(
      appBar: AppBar(title: const Text('Laporkan ruangan')),
      body: room.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (e, _) => ErrorState(
            error: e, onRetry: () => ref.invalidate(roomDetailProvider(widget.roomId))),
        data: (d) => Column(children: [
          Expanded(
            child: ListView(padding: const EdgeInsets.all(AppSpace.s4), children: [
              Semantics(
                label: 'Kelengkapan formulir: ${filled.where((f) => f).length} dari 3',
                child: Row(children: [
                  for (final f in filled)
                    Expanded(
                      child: Container(
                        height: 4,
                        margin: const EdgeInsets.symmetric(horizontal: 2),
                        decoration: BoxDecoration(
                            color: f ? c.brandPrimary : c.borderDefault,
                            borderRadius: BorderRadius.circular(2)),
                      ),
                    ),
                ]),
              ),
              const SizedBox(height: AppSpace.s4),
              Container(
                padding: const EdgeInsets.all(AppSpace.s4),
                decoration: BoxDecoration(
                    borderRadius: AppRadius.rLg, border: Border.all(color: c.borderDefault)),
                child: Row(children: [
                  Container(
                    width: 48,
                    height: 48,
                    decoration: BoxDecoration(color: c.brandSubtle, borderRadius: AppRadius.rMd),
                    child: Icon(LucideIcons.building, color: c.brandPrimary),
                  ),
                  const SizedBox(width: AppSpace.s3),
                  Expanded(
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Text(d.room.displayName, style: AppText.h3.copyWith(color: c.textPrimary)),
                      Text(d.room.location,
                          style: AppText.caption.copyWith(color: c.textSecondary)),
                    ]),
                  ),
                ]),
              ),
              const SizedBox(height: AppSpace.s6),
              Semantics(
                  header: true,
                  child: Text('Apa masalahnya?', style: AppText.h2.copyWith(color: c.textPrimary))),
              if (_error != null) ...[
                const SizedBox(height: AppSpace.s3),
                Semantics(
                  liveRegion: true,
                  child: Row(children: [
                    Icon(LucideIcons.circleAlert, size: 18, color: c.occupied),
                    const SizedBox(width: AppSpace.s2),
                    Expanded(
                        child: Text(_error!,
                            style: AppText.bodyMedium.copyWith(color: c.occupied))),
                  ]),
                ),
              ],
              const SizedBox(height: AppSpace.s4),
              Text('Jenis masalah', style: AppText.label.copyWith(color: c.textPrimary)),
              const SizedBox(height: AppSpace.s2),
              DropdownButtonFormField<ReportCategory>(
                initialValue: _category,
                isExpanded: true,
                hint: const Text('Pilih jenis masalah'),
                items: [
                  for (final k in ReportCategory.values)
                    DropdownMenuItem(value: k, child: Text(k.label)),
                ],
                onChanged: _sending
                    ? null
                    : (v) => setState(() {
                          _category = v;
                          _catError = null;
                          if (v != ReportCategory.statusMismatch) _claimed = null;
                        }),
              ),
              if (_catError != null) _FieldError(_catError!),
              if (_category == ReportCategory.statusMismatch) ...[
                const SizedBox(height: AppSpace.s4),
                Text('Menurut Anda status yang benar',
                    style: AppText.label.copyWith(color: c.textPrimary)),
                const SizedBox(height: AppSpace.s2),
                Wrap(spacing: AppSpace.s2, runSpacing: AppSpace.s2, children: [
                  for (final s in RoomStatus.values)
                    AppFilterChip(
                      label: s.label,
                      selected: _claimed == s,
                      onTap: _sending
                          ? () {}
                          : () => setState(() {
                                _claimed = s;
                                _claimError = null;
                              }),
                    ),
                ]),
                if (_claimError != null) _FieldError(_claimError!),
              ],
              const SizedBox(height: AppSpace.s4),
              Text(_descRequired ? 'Deskripsi' : 'Deskripsi (opsional)',
                  style: AppText.label.copyWith(color: c.textPrimary)),
              const SizedBox(height: AppSpace.s2),
              TextField(
                controller: _desc,
                enabled: !_sending,
                maxLines: 5,
                maxLength: 1000,
                onChanged: (_) => setState(() => _descError = null),
                decoration: const InputDecoration(hintText: 'Ceritakan apa yang Anda lihat…'),
              ),
              if (_descError != null) _FieldError(_descError!),
              const SizedBox(height: AppSpace.s2),
              Text('Foto bukti (opsional)', style: AppText.label.copyWith(color: c.textPrimary)),
              const SizedBox(height: AppSpace.s2),
              if (_photo == null)
                OutlinedButton.icon(
                  onPressed: _sending ? null : _pickPhoto,
                  icon: const Icon(LucideIcons.imagePlus),
                  label: const Text('Tambah foto'),
                  style: OutlinedButton.styleFrom(
                      minimumSize: const Size.fromHeight(56),
                      shape: RoundedRectangleBorder(borderRadius: AppRadius.rMd)),
                )
              else
                Container(
                  padding: const EdgeInsets.all(AppSpace.s3),
                  decoration: BoxDecoration(
                      borderRadius: AppRadius.rMd, border: Border.all(color: c.borderDefault)),
                  child: Row(children: [
                    ClipRRect(
                      borderRadius: AppRadius.rSm,
                      child: Image.memory(_photo!.bytes,
                          width: 48,
                          height: 48,
                          fit: BoxFit.cover,
                          errorBuilder: (_, _, _) => Container(
                              width: 48,
                              height: 48,
                              color: c.brandSubtle,
                              child: Icon(LucideIcons.image, color: c.brandPrimary))),
                    ),
                    const SizedBox(width: AppSpace.s3),
                    Expanded(
                      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                        Text(_photo!.name,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: AppText.label.copyWith(color: c.textPrimary)),
                        Text(
                            _sending && _progress < 1
                                ? 'Mengunggah ${(_progress * 100).round()}%'
                                : '${(_photo!.sizeBytes / (1024 * 1024)).toStringAsFixed(1).replaceAll('.', ',')} MB',
                            style: AppText.caption.copyWith(color: c.textSecondary)),
                      ]),
                    ),
                    IconButton(
                      tooltip: 'Hapus foto',
                      onPressed: _sending ? null : () => setState(() => _photo = null),
                      icon: Icon(LucideIcons.x, size: 20, color: c.textSecondary),
                    ),
                  ]),
                ),
              if (_photoError != null) _FieldError(_photoError!),
            ]),
          ),
          Container(
            padding: const EdgeInsets.all(AppSpace.s4),
            decoration: BoxDecoration(
                color: c.bgDefault, border: Border(top: BorderSide(color: c.borderDefault))),
            child: SafeArea(
              top: false,
              child: AppButton(label: 'Kirim laporan', loading: _sending, onPressed: _submit),
            ),
          ),
        ]),
      ),
    );
  }
}

class _FieldError extends StatelessWidget {
  const _FieldError(this.text);
  final String text;
  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return Padding(
      padding: const EdgeInsets.only(top: AppSpace.s1),
      child: Row(children: [
        Icon(LucideIcons.circleAlert, size: 16, color: c.occupied),
        const SizedBox(width: AppSpace.s1),
        Expanded(child: Text(text, style: AppText.caption.copyWith(color: c.occupied))),
      ]),
    );
  }
}

class _ReportDone extends StatelessWidget {
  const _ReportDone(this.code);
  final String code;
  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return Scaffold(
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(AppSpace.s6),
          child: Column(children: [
            const Spacer(),
            Container(
              width: 96,
              height: 96,
              decoration: BoxDecoration(color: c.availableBg, shape: BoxShape.circle),
              child: Icon(LucideIcons.circleCheck, size: 48, color: c.available),
            ),
            const SizedBox(height: AppSpace.s6),
            Semantics(
                header: true,
                child: Text('Laporan terkirim', style: AppText.h1.copyWith(color: c.textPrimary))),
            const SizedBox(height: AppSpace.s2),
            Text('Kode laporan $code',
                style: AppText.bodyLarge.copyWith(color: c.textSecondary)),
            const SizedBox(height: AppSpace.s2),
            Text('Admin akan meninjau laporan Anda. Hasilnya dikabarkan lewat notifikasi.',
                textAlign: TextAlign.center,
                style: AppText.bodyMedium.copyWith(color: c.textSecondary)),
            const Spacer(),
            AppButton(
                label: 'Selesai',
                onPressed: () => context.canPop() ? context.pop() : context.go(Routes.home)),
          ]),
        ),
      ),
    );
  }
}
