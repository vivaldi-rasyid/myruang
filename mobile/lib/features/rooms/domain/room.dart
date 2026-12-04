import '../../../core/widgets/room_status.dart';

class Building {
  const Building({required this.id, required this.name, required this.code, this.roomCount});
  final String id, name, code;
  final int? roomCount;

  factory Building.fromJson(Map<String, dynamic> j) => Building(
        id: j['id'] as String,
        name: j['name'] as String,
        code: j['code'] as String,
        roomCount: j['roomCount'] as int?,
      );
}

class Facility {
  const Facility({required this.id, required this.name, this.icon, this.quantity = 1});
  final String id, name;
  final String? icon;
  final int quantity;

  factory Facility.fromJson(Map<String, dynamic> j) => Facility(
        id: j['id'] as String,
        name: j['name'] as String,
        icon: j['icon'] as String?,
        quantity: (j['quantity'] as num?)?.toInt() ?? 1,
      );
}

/// Kartu ruangan (daftar / hasil cari / tersimpan / rekomendasi).
class Room {
  const Room({
    required this.id,
    required this.number,
    this.name,
    required this.floor,
    required this.capacity,
    required this.building,
    required this.facilities,
    this.thumbnail,
    required this.status,
    this.until,
    required this.isSaved,
    this.reasons = const [],
  });

  final String id, number;
  final String? name;
  final int floor, capacity;
  final Building building;
  final List<Facility> facilities;
  final String? thumbnail;
  final RoomStatus status;

  /// Kapan sumber status saat ini berakhir (null = tak terbatas).
  final DateTime? until;
  final bool isSaved;

  /// Alasan rekomendasi (hanya dari /rooms/recommendations).
  final List<String> reasons;

  String get displayName => (name != null && name!.isNotEmpty) ? name! : number;
  String get location => '${building.name} · Lantai $floor';

  Room copyWith({RoomStatus? status, bool? isSaved}) => Room(
        id: id,
        number: number,
        name: name,
        floor: floor,
        capacity: capacity,
        building: building,
        facilities: facilities,
        thumbnail: thumbnail,
        status: status ?? this.status,
        until: until,
        isSaved: isSaved ?? this.isSaved,
        reasons: reasons,
      );

  factory Room.fromJson(Map<String, dynamic> j) {
    final st = j['status'] as Map<String, dynamic>?;
    final b = j['building'] as Map<String, dynamic>;
    return Room(
      id: j['id'] as String,
      number: '${j['number']}',
      name: j['name'] as String?,
      floor: (j['floor'] as num).toInt(),
      capacity: (j['capacity'] as num).toInt(),
      building: Building.fromJson({...b, 'code': b['code'] ?? ''}),
      facilities: [
        for (final f in (j['facilities'] as List? ?? const []))
          Facility.fromJson(f as Map<String, dynamic>)
      ],
      thumbnail: j['thumbnail'] as String?,
      status: RoomStatus.fromApi(st?['status'] as String?),
      until: st?['until'] == null ? null : DateTime.tryParse('${st!['until']}'),
      isSaved: j['isSaved'] == true,
      reasons: [for (final r in (j['reasons'] as List? ?? const [])) '$r'],
    );
  }
}

class PagedRooms {
  const PagedRooms(this.items, this.page, this.total, this.totalPages);
  final List<Room> items;
  final int page, total, totalPages;
  bool get hasMore => page < totalPages;
}

class SearchHistoryItem {
  const SearchHistoryItem(this.id, this.query);
  final String id, query;
}
