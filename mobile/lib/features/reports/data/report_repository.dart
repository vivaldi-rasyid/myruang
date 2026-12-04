import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';

import '../../../core/network/api_client.dart';

enum ReportCategory {
  statusMismatch('STATUS_MISMATCH', 'Status ruangan tidak sesuai'),
  facilityDamage('FACILITY_DAMAGE', 'Kerusakan fasilitas'),
  cleanliness('CLEANLINESS', 'Kebersihan'),
  other('OTHER', 'Lainnya');

  const ReportCategory(this.api, this.label);
  final String api, label;
}

/// Foto terpilih (dibaca ke memori; maks 5 MB divalidasi di klien & server).
class PickedPhoto {
  const PickedPhoto(this.name, this.bytes);
  final String name;
  final Uint8List bytes;
  int get sizeBytes => bytes.length;
}

const kMaxPhotoBytes = 5 * 1024 * 1024;

class ReportResult {
  const ReportResult(this.code);
  final String code;
}

class ReportRepository {
  ReportRepository(this.dio);
  final Dio dio;

  /// `POST /reports` (multipart). [claimedStatus] hanya untuk STATUS_MISMATCH.
  Future<ReportResult> create({
    required String roomId,
    required ReportCategory category,
    String? description,
    String? claimedStatus,
    PickedPhoto? photo,
    void Function(double)? onProgress,
  }) =>
      guardApi(() async {
        final form = FormData.fromMap({
          'roomId': roomId,
          'category': category.api,
          if (description != null && description.trim().isNotEmpty)
            'description': description.trim(),
          'claimedStatus': ?claimedStatus,
          if (photo != null)
            'photo': MultipartFile.fromBytes(photo.bytes, filename: photo.name),
        });
        final res = await dio.post<Map<String, dynamic>>(
          '/reports',
          data: form,
          onSendProgress: (sent, total) {
            if (total > 0) onProgress?.call(sent / total);
          },
        );
        return ReportResult('${res.data!['code']}');
      });
}
