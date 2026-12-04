import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../../core/theme/tokens.dart';
import '../../../core/utils/wib.dart';
import '../domain/schedule.dart';

const _monthNames = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus',
  'September', 'Oktober', 'November', 'Desember'
];

/// Kalender bulanan (minggu mulai Senin). Tanggal = hari dinding WIB.
class MonthCalendar extends StatelessWidget {
  const MonthCalendar({
    super.key,
    required this.month,
    required this.selected,
    required this.today,
    required this.data,
    required this.onSelect,
    required this.onMonthChanged,
  });

  /// Tanggal 1 bulan yang tampil (DateTime UTC bertanda tanggal dinding).
  final DateTime month;
  final DateTime selected, today;
  final MonthData? data;
  final ValueChanged<DateTime> onSelect;
  final ValueChanged<DateTime> onMonthChanged;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final first = DateTime.utc(month.year, month.month, 1);
    final lead = first.weekday - 1; // Senin = 0
    final start = first.subtract(Duration(days: lead));
    final daysInMonth = DateTime.utc(month.year, month.month + 1, 0).day;
    final rows = ((lead + daysInMonth) / 7).ceil();

    DateTime shift(int by) => DateTime.utc(month.year, month.month + by, 1);

    return Container(
      padding: const EdgeInsets.all(AppSpace.s3),
      decoration: BoxDecoration(
          borderRadius: AppRadius.rLg, border: Border.all(color: c.borderDefault)),
      child: Column(children: [
        Row(children: [
          IconButton(
              tooltip: 'Bulan sebelumnya',
              onPressed: () => onMonthChanged(shift(-1)),
              icon: const Icon(LucideIcons.chevronLeft)),
          Expanded(
            child: Semantics(
              header: true,
              liveRegion: true,
              child: Text('${_monthNames[month.month - 1]} ${month.year}',
                  textAlign: TextAlign.center,
                  style: AppText.h3.copyWith(color: c.textPrimary)),
            ),
          ),
          IconButton(
              tooltip: 'Bulan berikutnya',
              onPressed: () => onMonthChanged(shift(1)),
              icon: const Icon(LucideIcons.chevronRight)),
        ]),
        Row(children: [
          for (final d in const ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'])
            Expanded(
                child: Center(
                    child: Text(d, style: AppText.caption.copyWith(color: c.textSecondary)))),
        ]),
        const SizedBox(height: AppSpace.s1),
        for (var r = 0; r < rows; r++)
          Row(children: [
            for (var col = 0; col < 7; col++)
              Expanded(child: _cell(context, start.add(Duration(days: r * 7 + col)))),
          ]),
      ]),
    );
  }

  Widget _cell(BuildContext context, DateTime day) {
    final c = context.colors;
    final inMonth = day.month == month.month;
    final isSel = day == selected;
    final isToday = day == today;
    final info = data?.days[Wib.ymd(day)];
    final events = info?.events ?? 0;
    final label = '${day.day} ${_monthNames[day.month - 1]}'
        '${isToday ? ', hari ini' : ''}'
        '${events > 0 ? ', $events acara' : ''}';
    return Semantics(
      button: true,
      selected: isSel,
      label: label,
      excludeSemantics: true,
      child: InkWell(
        borderRadius: BorderRadius.circular(AppRadius.full),
        onTap: () => onSelect(day),
        child: SizedBox(
          height: 48,
          child: Center(
            child: Column(mainAxisSize: MainAxisSize.min, children: [
              Container(
                width: 36,
                height: 36,
                alignment: Alignment.center,
                decoration: BoxDecoration(
                  color: isSel ? c.brandPrimary : null,
                  shape: BoxShape.circle,
                  border: isToday && !isSel ? Border.all(color: c.brandPrimary) : null,
                ),
                child: Text('${day.day}',
                    style: AppText.bodyMedium.copyWith(
                        color: isSel ? c.onBrand : (inMonth ? c.textPrimary : c.textMuted),
                        fontWeight: isSel || isToday ? FontWeight.w700 : FontWeight.w400)),
              ),
              SizedBox(
                height: 6,
                child: events > 0
                    ? Container(
                        width: 5,
                        height: 5,
                        decoration: BoxDecoration(color: c.reserved, shape: BoxShape.circle))
                    : null,
              ),
            ]),
          ),
        ),
      ),
    );
  }
}
