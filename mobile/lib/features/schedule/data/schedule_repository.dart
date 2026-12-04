import 'package:dio/dio.dart';

import '../../../core/network/api_client.dart';
import '../domain/schedule.dart';

class ScheduleRepository {
  ScheduleRepository(this.dio);
  final Dio dio;

  /// `month` = `YYYY-MM` (WIB).
  Future<MonthData> month(String month) => guardApi(() async {
        final res = await dio.get<Map<String, dynamic>>('/schedule/month',
            queryParameters: {'month': month});
        return MonthData.fromJson(res.data!);
      });

  /// `date` = `YYYY-MM-DD` (WIB).
  Future<DayData> day(String date) => guardApi(() async {
        final res = await dio.get<Map<String, dynamic>>('/schedule',
            queryParameters: {'date': date});
        return DayData.fromJson(res.data!);
      });

  Future<Prediction> prediction(String roomId, String date) => guardApi(() async {
        final res = await dio.get<Map<String, dynamic>>('/rooms/$roomId/prediction',
            queryParameters: {'date': date});
        return Prediction.fromJson(res.data!);
      });
}
