import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/providers.dart';
import '../../../core/widgets/room_status.dart';
import '../data/room_repository.dart';
import '../domain/room.dart';
import '../domain/room_filter.dart';

final roomRepositoryProvider =
    Provider<RoomRepository>((ref) => RoomRepository(ref.watch(dioProvider)));

/// Id pengguna aktif — provider data pengguna memantau ini agar ter-reset saat ganti akun.
final _userIdProvider = Provider<String?>(
    (ref) => ref.watch(sessionProvider.select((s) => s.user?.id)));

/// Status ruangan terbaru dari Socket.IO (`room:status`), menimpa status dari REST.
class LiveStatusNotifier extends Notifier<Map<String, RoomStatus>> {
  /// Terapkan status yang baru diketahui klien (mis. setelah "Saya masuk").
  void put(String roomId, RoomStatus s) => state = {...state, roomId: s};

  @override
  Map<String, RoomStatus> build() {
    ref.watch(_userIdProvider);
    final socket = ref.read(socketServiceProvider);
    socket.watchAll();
    final sub = socket.roomStatus.listen((e) {
      state = {...state, e.roomId: RoomStatus.fromApi(e.status)};
    });
    ref.onDispose(sub.cancel);
    return {};
  }
}

final liveStatusProvider =
    NotifierProvider<LiveStatusNotifier, Map<String, RoomStatus>>(
        LiveStatusNotifier.new);

/// Status akhir sebuah ruangan: realtime bila ada, jika tidak dari REST.
RoomStatus effectiveStatus(Room r, Map<String, RoomStatus> live) =>
    live[r.id] ?? r.status;

/// Override optimistis status "tersimpan" (id → saved).
class SavedOverrides extends Notifier<Map<String, bool>> {
  @override
  Map<String, bool> build() {
    ref.watch(_userIdProvider);
    return {};
  }

  /// Balik status simpan; kembalikan ke semula bila gagal. Melempar error API.
  Future<void> toggle(Room r) async {
    final next = !(state[r.id] ?? r.isSaved);
    state = {...state, r.id: next};
    try {
      await ref.read(roomRepositoryProvider).setSaved(r.id, next);
      ref.invalidate(savedRoomsProvider);
    } catch (e) {
      state = {...state, r.id: !next};
      rethrow;
    }
  }
}

final savedOverridesProvider =
    NotifierProvider<SavedOverrides, Map<String, bool>>(SavedOverrides.new);

bool isRoomSaved(Room r, Map<String, bool> o) => o[r.id] ?? r.isSaved;

// ── Data ──
final savedRoomsProvider = FutureProvider.autoDispose<List<Room>>((ref) async {
  ref.watch(_userIdProvider);
  final p = await ref.watch(roomRepositoryProvider).saved();
  return p.items;
});

final availableNowProvider = FutureProvider.autoDispose<PagedRooms>((ref) {
  ref.watch(_userIdProvider);
  return ref
      .watch(roomRepositoryProvider)
      .search(const RoomFilter(onlyAvailable: true), pageSize: 5);
});

final recommendationsProvider = FutureProvider.autoDispose<List<Room>>((ref) {
  ref.watch(_userIdProvider);
  return ref.watch(roomRepositoryProvider).recommendations();
});

final buildingsProvider = FutureProvider<List<Building>>(
    (ref) => ref.watch(roomRepositoryProvider).buildings());
final facilitiesProvider = FutureProvider<List<Facility>>(
    (ref) => ref.watch(roomRepositoryProvider).facilities());

class HistoryNotifier extends AsyncNotifier<List<SearchHistoryItem>> {
  @override
  Future<List<SearchHistoryItem>> build() {
    ref.watch(_userIdProvider);
    return ref.watch(roomRepositoryProvider).history();
  }

  Future<void> remove(SearchHistoryItem h) async {
    final before = state.value ?? const [];
    state = AsyncData(before.where((e) => e.id != h.id).toList());
    try {
      await ref.read(roomRepositoryProvider).deleteHistoryItem(h.id);
    } catch (e) {
      state = AsyncData(before);
      rethrow;
    }
  }

  Future<void> clear() async {
    final before = state.value ?? const [];
    state = const AsyncData([]);
    try {
      await ref.read(roomRepositoryProvider).clearHistory();
    } catch (e) {
      state = AsyncData(before);
      rethrow;
    }
  }
}

final searchHistoryProvider =
    AsyncNotifierProvider<HistoryNotifier, List<SearchHistoryItem>>(
        HistoryNotifier.new);

// ── Pencarian ──
class SearchState {
  const SearchState({
    this.filter = const RoomFilter(),
    this.searched = false,
    this.items = const [],
    this.page = 0,
    this.total = 0,
    this.hasMore = false,
    this.loading = false,
    this.loadingMore = false,
    this.error,
  });

  final RoomFilter filter;
  final bool searched, hasMore, loading, loadingMore;
  final List<Room> items;
  final int page, total;
  final Object? error;
}

class SearchController extends Notifier<SearchState> {
  int _token = 0;

  @override
  SearchState build() {
    ref.watch(_userIdProvider);
    return const SearchState();
  }

  /// Jalankan pencarian baru (halaman 1). Dipanggil saat submit / terapkan filter.
  Future<void> submit(RoomFilter f) async {
    final token = ++_token;
    state = SearchState(filter: f, searched: true, loading: true);
    try {
      final p = await ref.read(roomRepositoryProvider).search(f);
      if (token != _token) return;
      state = SearchState(
          filter: f,
          searched: true,
          items: p.items,
          page: p.page,
          total: p.total,
          hasMore: p.hasMore);
      if (f.q.trim().length >= 2) ref.invalidate(searchHistoryProvider);
    } catch (e) {
      if (token != _token) return;
      state = SearchState(filter: f, searched: true, error: e);
    }
  }

  Future<void> retry() => submit(state.filter);

  Future<void> loadMore() async {
    final s = state;
    if (!s.hasMore || s.loadingMore || s.loading) return;
    final token = _token;
    state = SearchState(
        filter: s.filter,
        searched: true,
        items: s.items,
        page: s.page,
        total: s.total,
        hasMore: s.hasMore,
        loadingMore: true);
    try {
      final p =
          await ref.read(roomRepositoryProvider).search(s.filter, page: s.page + 1);
      if (token != _token) return;
      state = SearchState(
          filter: s.filter,
          searched: true,
          items: [...s.items, ...p.items],
          page: p.page,
          total: p.total,
          hasMore: p.hasMore);
    } catch (_) {
      if (token != _token) return;
      // Gagal memuat halaman berikut: pertahankan daftar, izinkan coba lagi.
      state = SearchState(
          filter: s.filter,
          searched: true,
          items: s.items,
          page: s.page,
          total: s.total,
          hasMore: s.hasMore);
    }
  }

  /// Kembali ke tampilan awal (riwayat + saran).
  void reset() {
    _token++;
    state = const SearchState();
  }
}

final searchControllerProvider =
    NotifierProvider<SearchController, SearchState>(SearchController.new);
