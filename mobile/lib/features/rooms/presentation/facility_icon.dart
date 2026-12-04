import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../domain/room.dart';

/// Ikon fasilitas berdasarkan nama (kolom `icon` di DB bebas-isi, jadi
/// dipetakan dari nama; fallback ikon umum).
IconData facilityIcon(Facility f) {
  final n = '${f.name} ${f.icon ?? ''}'.toLowerCase();
  if (n.contains('wifi') || n.contains('wi-fi')) return LucideIcons.wifi;
  if (n.contains('proyektor') || n.contains('projector')) return LucideIcons.projector;
  if (n.contains('ac') && (n == 'ac' || n.contains('air') || n.startsWith('ac'))) {
    return LucideIcons.snowflake;
  }
  if (n.contains('colokan') || n.contains('listrik') || n.contains('plug')) return LucideIcons.plug;
  if (n.contains('papan') || n.contains('whiteboard')) return LucideIcons.presentation;
  if (n.contains('komputer') || n.contains('pc') || n.contains('lab')) return LucideIcons.monitor;
  return LucideIcons.circleCheck;
}
