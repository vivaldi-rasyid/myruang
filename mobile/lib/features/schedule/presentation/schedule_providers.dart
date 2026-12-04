import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/providers.dart';
import '../data/schedule_repository.dart';
import '../domain/schedule.dart';

final scheduleRepositoryProvider =
    Provider<ScheduleRepository>((ref) => ScheduleRepository(ref.watch(dioProvider)));

/// Argumen `YYYY-MM`.
final scheduleMonthProvider = FutureProvider.autoDispose.family<MonthData, String>((ref, month) {
  ref.watch(sessionProvider.select((s) => s.user?.id));
  return ref.watch(scheduleRepositoryProvider).month(month);
});

/// Argumen `YYYY-MM-DD`.
final scheduleDayProvider = FutureProvider.autoDispose.family<DayData, String>((ref, date) {
  ref.watch(sessionProvider.select((s) => s.user?.id));
  return ref.watch(scheduleRepositoryProvider).day(date);
});

typedef PredictionKey = ({String roomId, String date});

final predictionProvider = FutureProvider.autoDispose.family<Prediction, PredictionKey>(
    (ref, k) => ref.watch(scheduleRepositoryProvider).prediction(k.roomId, k.date));
