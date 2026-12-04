import '../../reservations/domain/reservation.dart';

enum CalendarSync { notConfigured, ok, stale }

class CalendarState {
  const CalendarState(this.sync, this.warning);
  final CalendarSync sync;
  final String? warning;

  factory CalendarState.fromJson(Map<String, dynamic> j) => CalendarState(
        switch (j['state']) {
          'OK' => CalendarSync.ok,
          'STALE' => CalendarSync.stale,
          _ => CalendarSync.notConfigured,
        },
        j['warning'] as String?,
      );
}

class MonthDay {
  const MonthDay(this.date, this.events, this.mine);
  final String date; // YYYY-MM-DD
  final int events, mine;
}

class MonthData {
  const MonthData(this.days, this.calendar);
  final Map<String, MonthDay> days;
  final CalendarState calendar;

  factory MonthData.fromJson(Map<String, dynamic> j) => MonthData({
        for (final d in j['days'] as List)
          '${(d as Map)['date']}': MonthDay('${d['date']}', (d['events'] as num).toInt(), (d['mine'] as num).toInt())
      }, CalendarState.fromJson(j['calendar'] as Map<String, dynamic>));
}

class ScheduleItem {
  const ScheduleItem({
    required this.slot,
    required this.roomId,
    required this.roomLabel,
    this.title,
    required this.mine,
  });
  final BusySlot slot;
  final String roomId, roomLabel;
  final String? title;
  final bool mine;

  factory ScheduleItem.fromJson(Map<String, dynamic> j) => ScheduleItem(
        slot: BusySlot.fromJson(j),
        roomId: '${j['roomId']}',
        roomLabel: '${j['roomLabel']}',
        title: j['title'] as String?,
        mine: j['mine'] == true,
      );
}

class DayData {
  const DayData(this.items, this.calendar);
  final List<ScheduleItem> items;
  final CalendarState calendar;

  factory DayData.fromJson(Map<String, dynamic> j) => DayData([
        for (final i in j['items'] as List) ScheduleItem.fromJson(i as Map<String, dynamic>)
      ], CalendarState.fromJson(j['calendar'] as Map<String, dynamic>));
}

class HourPrediction {
  const HourPrediction(this.hour, this.probability, this.level, this.known);
  final int hour;
  final double probability;
  final String level; // LOW | MEDIUM | HIGH
  final bool known;
}

class Prediction {
  const Prediction(this.hours, this.bestHours, this.confidence);
  final List<HourPrediction> hours;
  final List<int> bestHours;
  final String confidence;

  factory Prediction.fromJson(Map<String, dynamic> j) => Prediction([
        for (final h in j['hours'] as List)
          HourPrediction((h['hour'] as num).toInt(), (h['probability'] as num).toDouble(),
              '${h['level']}', h['known'] == true)
      ], [for (final b in j['bestHours'] as List) (b as num).toInt()], '${j['confidence']}');
}
