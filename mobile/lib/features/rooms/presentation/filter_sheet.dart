import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/theme/tokens.dart';
import '../../../core/widgets/app_button.dart';
import '../../../core/widgets/app_filter_chip.dart';
import '../../../core/widgets/state_views.dart';
import '../domain/room_filter.dart';
import 'room_providers.dart';

/// Bottom sheet filter (Figma "Filter sheet"). Mengembalikan [RoomFilter] baru
/// atau `null` bila dibatalkan.
Future<RoomFilter?> showFilterSheet(BuildContext context, RoomFilter current) =>
    showModalBottomSheet<RoomFilter>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      useSafeArea: true,
      builder: (_) => _FilterSheet(initial: current),
    );

class _FilterSheet extends ConsumerStatefulWidget {
  const _FilterSheet({required this.initial});
  final RoomFilter initial;
  @override
  ConsumerState<_FilterSheet> createState() => _FilterSheetState();
}

class _FilterSheetState extends ConsumerState<_FilterSheet> {
  late RoomFilter _f = widget.initial;

  static const _capacities = [10, 30, 60];

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final buildings = ref.watch(buildingsProvider);
    final facilities = ref.watch(facilitiesProvider);

    Widget title(String t) => Padding(
          padding: const EdgeInsets.only(top: AppSpace.s4, bottom: AppSpace.s2),
          child: Text(t, style: AppText.label.copyWith(color: c.textPrimary)),
        );

    Widget loadable<T>(AsyncValue<T> v, Widget Function(T) build, VoidCallback retry) =>
        v.when(
          data: build,
          loading: () => const Padding(
              padding: EdgeInsets.all(AppSpace.s2),
              child: SizedBox(height: 20, width: 20, child: CircularProgressIndicator(strokeWidth: 2))),
          error: (e, _) => SizedBox(height: 120, child: ErrorState(error: e, onRetry: retry)),
        );

    return DraggableScrollableSheet(
      expand: false,
      initialChildSize: 0.85,
      maxChildSize: 0.95,
      builder: (_, scroll) => Column(children: [
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: AppSpace.s4),
          child: Row(children: [
            Expanded(
                child: Semantics(
                    header: true,
                    child: Text('Filter', style: AppText.h2.copyWith(color: c.textPrimary)))),
            TextButton(
              onPressed: () => setState(() => _f = RoomFilter(q: _f.q)),
              child: Text('Atur ulang', style: AppText.label.copyWith(color: c.brandPrimary)),
            ),
          ]),
        ),
        Expanded(
          child: ListView(
            controller: scroll,
            padding: const EdgeInsets.symmetric(horizontal: AppSpace.s4),
            children: [
              title('Gedung'),
              loadable<List<dynamic>>(buildings, (list) => Wrap(spacing: AppSpace.s2, runSpacing: AppSpace.s2, children: [
                    for (final b in list.cast())
                      AppFilterChip(
                        label: b.name as String,
                        selected: _f.buildingId == b.id,
                        onTap: () => setState(() => _f = _f.buildingId == b.id
                            ? _f.copyWith(buildingId: null, buildingName: null)
                            : _f.copyWith(buildingId: b.id as String, buildingName: b.name as String)),
                      ),
                  ]), () => ref.invalidate(buildingsProvider)),
              title('Kapasitas minimal'),
              Wrap(spacing: AppSpace.s2, runSpacing: AppSpace.s2, children: [
                for (final n in _capacities)
                  AppFilterChip(
                    label: '$n+ orang',
                    selected: _f.minCapacity == n,
                    onTap: () => setState(() =>
                        _f = _f.copyWith(minCapacity: _f.minCapacity == n ? null : n)),
                  ),
              ]),
              title('Fasilitas'),
              loadable<List<dynamic>>(facilities, (list) => Wrap(spacing: AppSpace.s2, runSpacing: AppSpace.s2, children: [
                    for (final fa in list.cast())
                      AppFilterChip(
                        label: fa.name as String,
                        selected: _f.facilityIds.contains(fa.id),
                        onTap: () => setState(() {
                          final ids = {..._f.facilityIds};
                          final names = {..._f.facilityNames};
                          if (!ids.remove(fa.id)) {
                            ids.add(fa.id as String);
                            names[fa.id as String] = fa.name as String;
                          } else {
                            names.remove(fa.id);
                          }
                          _f = _f.copyWith(facilityIds: ids, facilityNames: names);
                        }),
                      ),
                  ]), () => ref.invalidate(facilitiesProvider)),
              title('Status'),
              Wrap(spacing: AppSpace.s2, children: [
                AppFilterChip(
                  label: 'Hanya yang tersedia',
                  selected: _f.onlyAvailable,
                  onTap: () => setState(() => _f = _f.copyWith(onlyAvailable: !_f.onlyAvailable)),
                ),
              ]),
              const SizedBox(height: AppSpace.s4),
            ],
          ),
        ),
        Padding(
          padding: const EdgeInsets.all(AppSpace.s4),
          child: Row(children: [
            Expanded(
                child: AppButton(
                    label: 'Batal',
                    type: AppButtonType.secondary,
                    onPressed: () => Navigator.of(context).pop())),
            const SizedBox(width: AppSpace.s3),
            Expanded(
                child: AppButton(
                    label: 'Terapkan', onPressed: () => Navigator.of(context).pop(_f))),
          ]),
        ),
      ]),
    );
  }
}
