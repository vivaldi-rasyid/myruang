import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../config/env.dart';
import '../theme/tokens.dart';
import 'room_status.dart';

/// Figma `RoomCard`: gambar/placeholder, nama + StatusBadge, lokasi, kapasitas + ikon fasilitas.
class RoomCard extends StatelessWidget {
  const RoomCard({
    super.key,
    required this.name,
    required this.location,
    required this.capacity,
    required this.status,
    this.facilityIcons = const [],
    this.imageUrl,
    this.onTap,
    this.isSaved,
    this.onToggleSave,
  });

  final String name, location;
  final int capacity;
  final RoomStatus status;
  final List<IconData> facilityIcons;

  /// Path relatif dari API (`/uploads/...`) atau URL penuh.
  final String? imageUrl;
  final VoidCallback? onTap;

  /// Bila [onToggleSave] diberikan, tombol simpan (bookmark) ditampilkan.
  final bool? isSaved;
  final VoidCallback? onToggleSave;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final placeholder = Center(
        child: Icon(LucideIcons.building, size: 40, color: c.brandPrimary));
    return Semantics(
      container: true,
      button: onTap != null,
      label: '$name, $location, kapasitas $capacity orang, ${status.label}',
      child: Material(
        color: c.bgDefault,
        clipBehavior: Clip.antiAlias,
        shape: RoundedRectangleBorder(
            borderRadius: AppRadius.rLg,
            side: BorderSide(color: c.borderDefault)),
        child: InkWell(
          onTap: onTap,
          child: ExcludeSemantics(
            excluding: false,
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Stack(children: [
                Container(
                  height: 112,
                  width: double.infinity,
                  color: c.brandSubtle,
                  child: imageUrl == null
                      ? placeholder
                      : Image.network(Env.resolveAsset(imageUrl!),
                          fit: BoxFit.cover,
                          errorBuilder: (_, _, _) => placeholder),
                ),
                if (onToggleSave != null)
                  Positioned(
                    top: AppSpace.s2,
                    right: AppSpace.s2,
                    child: Material(
                      color: c.bgDefault,
                      shape: const CircleBorder(),
                      child: IconButton(
                        tooltip: isSaved == true
                            ? 'Hapus dari tersimpan'
                            : 'Simpan ruangan',
                        onPressed: onToggleSave,
                        icon: Icon(
                          isSaved == true ? LucideIcons.bookmarkCheck : LucideIcons.bookmark,
                          size: 20,
                          color: isSaved == true ? c.brandPrimary : c.textSecondary,
                        ),
                      ),
                    ),
                  ),
              ]),
              Padding(
                padding: const EdgeInsets.all(AppSpace.s4),
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Row(children: [
                    Expanded(
                        child: Text(name,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: AppText.h3.copyWith(color: c.textPrimary))),
                    const SizedBox(width: AppSpace.s2),
                    StatusBadge(status),
                  ]),
                  const SizedBox(height: AppSpace.s2),
                  Row(children: [
                    Icon(LucideIcons.mapPin, size: 16, color: c.textSecondary),
                    const SizedBox(width: AppSpace.s1),
                    Expanded(
                        child: Text(location,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: AppText.bodyMedium
                                .copyWith(color: c.textSecondary))),
                  ]),
                  const SizedBox(height: AppSpace.s2),
                  Row(children: [
                    Icon(LucideIcons.users, size: 16, color: c.textSecondary),
                    const SizedBox(width: AppSpace.s1),
                    Text('$capacity orang',
                        style: AppText.caption.copyWith(color: c.textSecondary)),
                    const SizedBox(width: AppSpace.s3),
                    for (final i in facilityIcons.take(4)) ...[
                      Icon(i, size: 16, color: c.textSecondary),
                      const SizedBox(width: AppSpace.s2),
                    ],
                  ]),
                ]),
              ),
            ]),
          ),
        ),
      ),
    );
  }
}
