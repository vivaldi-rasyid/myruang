import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../../core/network/api_exception.dart';
import '../../../core/theme/tokens.dart';
import '../../../core/widgets/app_filter_chip.dart';
import '../../../core/widgets/app_search_bar.dart';
import '../../../core/widgets/app_toast.dart';
import '../../../core/widgets/skeleton.dart';
import '../../../core/widgets/state_views.dart';
import '../domain/room_filter.dart';
import 'filter_sheet.dart';
import 'room_providers.dart';
import 'room_tile.dart';

class SearchPage extends ConsumerStatefulWidget {
  const SearchPage({super.key});
  @override
  ConsumerState<SearchPage> createState() => _SearchPageState();
}

class _SearchPageState extends ConsumerState<SearchPage> {
  final _text = TextEditingController();
  final _scroll = ScrollController();

  @override
  void initState() {
    super.initState();
    _text.text = ref.read(searchControllerProvider).filter.q;
    _scroll.addListener(() {
      if (_scroll.position.pixels > _scroll.position.maxScrollExtent - 300) {
        ref.read(searchControllerProvider.notifier).loadMore();
      }
    });
  }

  @override
  void dispose() {
    _text.dispose();
    _scroll.dispose();
    super.dispose();
  }

  RoomFilter get _filter => ref.read(searchControllerProvider).filter;

  void _run(RoomFilter f) {
    FocusScope.of(context).unfocus();
    if (f.isEmpty) {
      ref.read(searchControllerProvider.notifier).reset();
    } else {
      ref.read(searchControllerProvider.notifier).submit(f);
    }
  }

  Future<void> _openFilter() async {
    final res = await showFilterSheet(context, _filter.copyWith(q: _text.text));
    if (res != null) _run(res);
  }


  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final s = ref.watch(searchControllerProvider);

    // Sinkronkan kolom teks bila filter diubah dari luar (mis. dari Home).
    ref.listen<SearchState>(searchControllerProvider, (prev, next) {
      if (next.filter.q != _text.text && prev?.filter.q != next.filter.q) {
        _text.text = next.filter.q;
      }
    });

    final badge = s.filter.activeCount;

    return Scaffold(
      body: SafeArea(
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          if (!s.searched)
            Padding(
              padding: const EdgeInsets.fromLTRB(AppSpace.s4, AppSpace.s4, AppSpace.s4, 0),
              child: Semantics(
                  header: true,
                  child: Text('Cari ruangan', style: AppText.h1.copyWith(color: c.textPrimary))),
            ),
          Padding(
            padding: const EdgeInsets.all(AppSpace.s4),
            child: Row(children: [
              Expanded(
                child: AppSearchBar(
                  controller: _text,
                  onSubmitted: (v) => _run(_filter.copyWith(q: v)),
                  onChanged: (v) {
                    if (v.isEmpty && s.filter.q.isNotEmpty) {
                      _run(_filter.copyWith(q: ''));
                    }
                  },
                ),
              ),
              const SizedBox(width: AppSpace.s2),
              Badge(
                isLabelVisible: badge > 0,
                label: Text('$badge'),
                backgroundColor: c.occupied,
                child: Material(
                  color: c.brandPrimary,
                  borderRadius: AppRadius.rMd,
                  child: IconButton(
                    tooltip: badge > 0 ? 'Filter, $badge aktif' : 'Filter',
                    constraints: const BoxConstraints(minWidth: 48, minHeight: 48),
                    onPressed: _openFilter,
                    icon: Icon(LucideIcons.slidersHorizontal, size: 22, color: c.onBrand),
                  ),
                ),
              ),
            ]),
          ),
          Expanded(child: s.searched ? _Results(s, _scroll, _run) : _Idle(_run, _text)),
        ]),
      ),
    );
  }
}

/// Tampilan awal: riwayat + filter disarankan.
class _Idle extends ConsumerWidget {
  const _Idle(this.run, this.text);
  final void Function(RoomFilter) run;
  final TextEditingController text;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final c = context.colors;
    final history = ref.watch(searchHistoryProvider);
    final facilities = ref.watch(facilitiesProvider).value ?? const [];
    String? facId(String needle) {
      for (final f in facilities) {
        if (f.name.toLowerCase().contains(needle)) return f.id;
      }
      return null;
    }

    Future<void> guarded(Future<void> Function() a) async {
      try {
        await a();
      } catch (e) {
        if (context.mounted) {
          showAppToast(context, ApiException.from(e).message, type: ToastType.error);
        }
      }
    }

    final wifi = facId('wi');
    final proj = facId('proyektor');

    return ListView(padding: const EdgeInsets.symmetric(horizontal: AppSpace.s4), children: [
      ...history.when(
        data: (items) => items.isEmpty
            ? const <Widget>[]
            : [
                Row(children: [
                  Expanded(
                      child: Text('Pencarian terakhir',
                          style: AppText.h3.copyWith(color: c.textPrimary))),
                  TextButton(
                    onPressed: () =>
                        guarded(() => ref.read(searchHistoryProvider.notifier).clear()),
                    child: Text('Hapus semua',
                        style: AppText.label.copyWith(color: c.brandPrimary)),
                  ),
                ]),
                Wrap(spacing: AppSpace.s2, runSpacing: AppSpace.s2, children: [
                  for (final h in items)
                    _HistoryChip(
                      label: h.query,
                      onTap: () => run(RoomFilter(q: h.query)),
                      onRemove: () =>
                          guarded(() => ref.read(searchHistoryProvider.notifier).remove(h)),
                    ),
                ]),
                const SizedBox(height: AppSpace.s6),
              ],
        // Riwayat bersifat pelengkap: gagal/memuat tidak menghalangi pencarian.
        loading: () => const <Widget>[Skeleton.text(width: 140), SizedBox(height: AppSpace.s6)],
        error: (_, _) => const <Widget>[],
      ),
      Text('Filter disarankan', style: AppText.h3.copyWith(color: c.textPrimary)),
      const SizedBox(height: AppSpace.s2),
      Wrap(spacing: AppSpace.s2, runSpacing: AppSpace.s2, children: [
        AppFilterChip(
            label: 'Kosong sekarang',
            selected: false,
            onTap: () => run(const RoomFilter(onlyAvailable: true))),
        if (wifi != null)
          AppFilterChip(
              label: 'Wi-Fi',
              selected: false,
              onTap: () => run(RoomFilter(facilityIds: {wifi}, facilityNames: {wifi: 'Wi-Fi'}))),
        if (proj != null)
          AppFilterChip(
              label: 'Proyektor',
              selected: false,
              onTap: () => run(RoomFilter(facilityIds: {proj}, facilityNames: {proj: 'Proyektor'}))),
        AppFilterChip(
            label: 'Kapasitas 30+',
            selected: false,
            onTap: () => run(const RoomFilter(minCapacity: 30))),
      ]),
    ]);
  }
}

class _HistoryChip extends StatelessWidget {
  const _HistoryChip({required this.label, required this.onTap, required this.onRemove});
  final String label;
  final VoidCallback onTap, onRemove;

  /// Visual chip 40dp, area sentuh 48dp (pedoman a11y Android; temuan audit 9.2).
  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return ConstrainedBox(
      constraints: const BoxConstraints(minHeight: 48),
      child: Row(mainAxisSize: MainAxisSize.min, children: [
        DecoratedBox(
          decoration: BoxDecoration(
            color: c.bgSubtle,
            borderRadius: BorderRadius.circular(AppRadius.full),
            border: Border.all(color: c.borderDefault),
          ),
          child: Row(mainAxisSize: MainAxisSize.min, children: [
            InkWell(
              borderRadius: BorderRadius.circular(AppRadius.full),
              onTap: onTap,
              child: ConstrainedBox(
                constraints: const BoxConstraints(minHeight: 48),
                child: Padding(
                  padding: const EdgeInsets.only(left: AppSpace.s3, right: AppSpace.s1),
                  child: Row(mainAxisSize: MainAxisSize.min, children: [
                    Icon(LucideIcons.history, size: 16, color: c.textSecondary),
                    const SizedBox(width: AppSpace.s2),
                    Text(label, style: AppText.label.copyWith(color: c.textPrimary)),
                  ]),
                ),
              ),
            ),
            IconButton(
              tooltip: 'Hapus "$label" dari riwayat',
              constraints: const BoxConstraints(minWidth: 48, minHeight: 48),
              onPressed: onRemove,
              icon: Icon(LucideIcons.x, size: 16, color: c.textSecondary),
            ),
          ]),
        ),
      ]),
    );
  }
}

class _Results extends ConsumerWidget {
  const _Results(this.s, this.scroll, this.run);
  final SearchState s;
  final ScrollController scroll;
  final void Function(RoomFilter) run;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final c = context.colors;
    final f = s.filter;

    // Chip filter aktif — ketuk untuk melepas.
    final chips = <Widget>[
      if (f.buildingName != null)
        AppFilterChip(
            label: f.buildingName!,
            selected: true,
            onTap: () => run(f.copyWith(buildingId: null, buildingName: null))),
      if (f.minCapacity != null)
        AppFilterChip(
            label: 'Kapasitas ${f.minCapacity}+',
            selected: true,
            onTap: () => run(f.copyWith(minCapacity: null))),
      for (final id in f.facilityIds)
        AppFilterChip(
            label: f.facilityNames[id] ?? 'Fasilitas',
            selected: true,
            onTap: () => run(f.copyWith(
                facilityIds: {...f.facilityIds}..remove(id),
                facilityNames: {...f.facilityNames}..remove(id)))),
      if (f.onlyAvailable)
        AppFilterChip(
            label: 'Tersedia',
            selected: true,
            onTap: () => run(f.copyWith(onlyAvailable: false))),
    ];

    Widget body;
    if (s.loading) {
      body = ListView(padding: const EdgeInsets.all(AppSpace.s4), children: const [
        Skeleton.card(),
        SizedBox(height: AppSpace.s3),
        Skeleton.card(),
      ]);
    } else if (s.error != null) {
      body = ErrorState(error: s.error, onRetry: () => ref.read(searchControllerProvider.notifier).retry());
    } else if (s.items.isEmpty) {
      body = EmptyState(
        title: 'Ruangan tidak ditemukan',
        message: 'Coba kata kunci lain atau longgarkan filter.',
        actionLabel: 'Reset pencarian',
        onAction: () => ref.read(searchControllerProvider.notifier).reset(),
      );
    } else {
      body = ListView.separated(
        controller: scroll,
        padding: const EdgeInsets.fromLTRB(AppSpace.s4, 0, AppSpace.s4, AppSpace.s6),
        itemCount: s.items.length + 1,
        separatorBuilder: (_, _) => const SizedBox(height: AppSpace.s3),
        itemBuilder: (_, i) {
          if (i == 0) {
            return Padding(
              padding: const EdgeInsets.only(bottom: AppSpace.s1),
              child: Semantics(
                liveRegion: true,
                child: Text('${s.total} ruangan ditemukan',
                    style: AppText.bodyMedium.copyWith(color: c.textSecondary)),
              ),
            );
          }
          final idx = i - 1;
          final tile = RoomTile(s.items[idx]);
          if (idx == s.items.length - 1 && s.loadingMore) {
            return Column(children: [
              tile,
              const Padding(
                  padding: EdgeInsets.all(AppSpace.s4),
                  child: Center(child: CircularProgressIndicator(strokeWidth: 2))),
            ]);
          }
          return tile;
        },
      );
    }

    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      if (chips.isNotEmpty)
        SizedBox(
          height: 48,
          child: ListView.separated(
            scrollDirection: Axis.horizontal,
            padding: const EdgeInsets.symmetric(horizontal: AppSpace.s4),
            itemCount: chips.length,
            separatorBuilder: (_, _) => const SizedBox(width: AppSpace.s2),
            itemBuilder: (_, i) => Center(child: chips[i]),
          ),
        ),
      Expanded(child: body),
    ]);
  }
}
