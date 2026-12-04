import 'package:dio/dio.dart';

import '../../../core/network/api_client.dart';
import '../domain/room.dart';
import '../domain/room_filter.dart';
import '../../reservations/domain/reservation.dart';

/// Akses API ruangan (Unit 5B + rekomendasi 5E).
class RoomRepository {
  RoomRepository(this.dio);
  final Dio dio;

  PagedRooms _paged(Map<String, dynamic> d) {
    final meta = d['meta'] as Map<String, dynamic>;
    return PagedRooms(
      [for (final r in d['data'] as List) Room.fromJson(r as Map<String, dynamic>)],
      (meta['page'] as num).toInt(),
      (meta['total'] as num).toInt(),
      (meta['totalPages'] as num).toInt(),
    );
  }

  Future<PagedRooms> search(RoomFilter f, {int page = 1, int pageSize = 20}) =>
      guardApi(() async {
        final res = await dio.get<Map<String, dynamic>>('/rooms',
            queryParameters: f.toQuery(page: page, pageSize: pageSize));
        return _paged(res.data!);
      });

  /// `GET /rooms/:id` — kartu + deskripsi, foto, jadwal sibuk 24 jam.
  Future<(Room, RoomDetailExtras)> detail(String id) => guardApi(() async {
        final res = await dio.get<Map<String, dynamic>>("/rooms/$id");
        final j = res.data!;
        final b = j["building"] as Map<String, dynamic>;
        return (
          Room.fromJson(j),
          RoomDetailExtras(
            description: j["description"] as String?,
            address: b["address"] as String?,
            images: [for (final i in (j["images"] as List? ?? const [])) "${(i as Map)["url"]}"],
            schedule: [
              for (final s in (j["schedule"] as List? ?? const []))
                BusySlot.fromJson(s as Map<String, dynamic>)
            ],
          ),
        );
      });

  Future<List<Room>> recommendations({int limit = 5}) => guardApi(() async {
        final res = await dio.get<Map<String, dynamic>>('/rooms/recommendations',
            queryParameters: {'limit': limit});
        return [
          for (final r in res.data!['data'] as List)
            Room.fromJson(r as Map<String, dynamic>)
        ];
      });

  Future<List<Building>> buildings() => guardApi(() async {
        final res = await dio.get<Map<String, dynamic>>('/buildings');
        return [
          for (final b in res.data!['data'] as List)
            Building.fromJson(b as Map<String, dynamic>)
        ];
      });

  Future<List<Facility>> facilities() => guardApi(() async {
        final res = await dio.get<Map<String, dynamic>>('/facilities');
        return [
          for (final f in res.data!['data'] as List)
            Facility.fromJson(f as Map<String, dynamic>)
        ];
      });

  Future<PagedRooms> saved({int page = 1}) => guardApi(() async {
        final res = await dio.get<Map<String, dynamic>>('/me/saved-rooms',
            queryParameters: {'page': page, 'pageSize': 20});
        return _paged(res.data!);
      });

  Future<void> setSaved(String roomId, bool saved) => guardApi(() => saved
      ? dio.put<void>('/me/saved-rooms/$roomId')
      : dio.delete<void>('/me/saved-rooms/$roomId'));

  Future<List<SearchHistoryItem>> history() => guardApi(() async {
        final res = await dio.get<Map<String, dynamic>>('/me/search-history');
        return [
          for (final h in res.data!['data'] as List)
            SearchHistoryItem((h as Map)['id'] as String, '${h['query']}')
        ];
      });

  Future<void> deleteHistoryItem(String id) =>
      guardApi(() => dio.delete<void>('/me/search-history/$id'));

  Future<void> clearHistory() =>
      guardApi(() => dio.delete<void>('/me/search-history'));
}
