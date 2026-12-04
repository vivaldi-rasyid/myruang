import 'package:flutter/foundation.dart';

/// Parameter pencarian `GET /rooms` (FR-U01).
@immutable
class RoomFilter {
  const RoomFilter({
    this.q = '',
    this.buildingId,
    this.buildingName,
    this.minCapacity,
    this.facilityIds = const {},
    this.facilityNames = const {},
    this.onlyAvailable = false,
  });

  final String q;
  final String? buildingId, buildingName;
  final int? minCapacity;
  final Set<String> facilityIds;

  /// Hanya untuk label chip (id → nama).
  final Map<String, String> facilityNames;
  final bool onlyAvailable;

  bool get isEmpty =>
      q.trim().isEmpty &&
      buildingId == null &&
      minCapacity == null &&
      facilityIds.isEmpty &&
      !onlyAvailable;

  /// Jumlah filter aktif selain teks (untuk badge tombol filter).
  int get activeCount =>
      (buildingId != null ? 1 : 0) +
      (minCapacity != null ? 1 : 0) +
      facilityIds.length +
      (onlyAvailable ? 1 : 0);

  RoomFilter copyWith({
    String? q,
    Object? buildingId = _keep,
    Object? buildingName = _keep,
    Object? minCapacity = _keep,
    Set<String>? facilityIds,
    Map<String, String>? facilityNames,
    bool? onlyAvailable,
  }) =>
      RoomFilter(
        q: q ?? this.q,
        buildingId: identical(buildingId, _keep) ? this.buildingId : buildingId as String?,
        buildingName: identical(buildingName, _keep) ? this.buildingName : buildingName as String?,
        minCapacity: identical(minCapacity, _keep) ? this.minCapacity : minCapacity as int?,
        facilityIds: facilityIds ?? this.facilityIds,
        facilityNames: facilityNames ?? this.facilityNames,
        onlyAvailable: onlyAvailable ?? this.onlyAvailable,
      );

  static const _keep = Object();

  Map<String, dynamic> toQuery({int page = 1, int pageSize = 20}) => {
        if (q.trim().isNotEmpty) 'q': q.trim(),
        if (buildingId != null) 'building': buildingId,
        if (minCapacity != null) 'minCapacity': minCapacity,
        if (facilityIds.isNotEmpty) 'facilities': facilityIds.join(','),
        if (onlyAvailable) 'onlyAvailable': 'true',
        'page': page,
        'pageSize': pageSize,
      };

  @override
  bool operator ==(Object other) =>
      other is RoomFilter &&
      other.q == q &&
      other.buildingId == buildingId &&
      other.minCapacity == minCapacity &&
      setEquals(other.facilityIds, facilityIds) &&
      other.onlyAvailable == onlyAvailable;

  @override
  int get hashCode =>
      Object.hash(q, buildingId, minCapacity, Object.hashAllUnordered(facilityIds), onlyAvailable);
}
