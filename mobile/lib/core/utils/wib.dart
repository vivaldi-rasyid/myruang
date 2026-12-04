/// Waktu WIB (UTC+7) tanpa bergantung zona waktu perangkat.
/// API memakai UTC; UI menampilkan WIB (api-conventions: "Waktu").
class Wib {
  const Wib._();
  static const offset = Duration(hours: 7);

  static const _months = [
    'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'
  ];
  static const _days = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

  /// Instan UTC → "jam dinding" WIB (disimpan sebagai DateTime UTC yang digeser).
  static DateTime toWib(DateTime utc) => utc.toUtc().add(offset);

  /// Jam dinding WIB (y-m-d h:m) → instan UTC.
  static DateTime fromWib(int y, int m, int d, [int h = 0, int min = 0]) =>
      DateTime.utc(y, m, d, h, min).subtract(offset);

  /// Hari (00:00 WIB) dari instan [utc], sebagai DateTime UTC bertanda tengah malam WIB-nya.
  static DateTime wibDate(DateTime utc) {
    final w = toWib(utc);
    return DateTime.utc(w.year, w.month, w.day);
  }

  static String hhmm(DateTime utc) {
    final w = toWib(utc);
    return '${w.hour.toString().padLeft(2, '0')}:${w.minute.toString().padLeft(2, '0')}';
  }

  /// "8 Des" untuk tanggal wib (DateTime UTC bertanda tanggal dinding).
  static String dayMonth(DateTime wibDay) => '${wibDay.day} ${_months[wibDay.month - 1]}';

  /// "Rab, 10 Des"
  static String weekdayDayMonth(DateTime wibDay) =>
      '${_days[wibDay.weekday - 1]}, ${dayMonth(wibDay)}';

  /// "YYYY-MM-DD" untuk query `date` (hari WIB).
  static String ymd(DateTime wibDay) =>
      '${wibDay.year.toString().padLeft(4, '0')}-${wibDay.month.toString().padLeft(2, '0')}-${wibDay.day.toString().padLeft(2, '0')}';

  /// "01:12:36"
  static String countdown(int seconds) {
    final s = seconds < 0 ? 0 : seconds;
    String two(int n) => n.toString().padLeft(2, '0');
    return '${two(s ~/ 3600)}:${two((s % 3600) ~/ 60)}:${two(s % 60)}';
  }

  /// "1 jam", "1,5 jam", "30 menit"
  static String duration(int minutes) {
    if (minutes < 60) return '$minutes menit';
    final h = minutes ~/ 60;
    final m = minutes % 60;
    if (m == 0) return '$h jam';
    if (m == 30) return '$h,5 jam';
    return '$h jam $m menit';
  }
}
