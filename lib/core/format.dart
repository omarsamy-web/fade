import 'package:intl/intl.dart';
import 'package:timezone/timezone.dart' as tz;

/// Business rules run in Africa/Cairo (has DST). All instants from the API are UTC.
late final tz.Location cairo;
void initCairo() => cairo = tz.getLocation('Africa/Cairo');

String _tag(String lang) => lang == 'ar' ? 'ar_EG' : 'en';

/// Latin digits + plain currency label: ICU's ar_EG currency pattern inserts bidi control marks that
/// render as broken glyphs next to other numbers, and counts elsewhere in the UI use Latin digits.
String formatEGP(num amount, String lang) {
  final n = NumberFormat(amount == amount.roundToDouble() ? '#,##0' : '#,##0.00', 'en').format(amount);
  return lang == 'ar' ? '$n ج.م' : 'EGP $n';
}

tz.TZDateTime toCairo(DateTime utc) => tz.TZDateTime.from(utc, cairo);

String formatDateTime(DateTime utc, String lang) => DateFormat.yMMMd(_tag(lang)).add_jm().format(toCairo(utc));
String formatDate(DateTime utc, String lang) => DateFormat.yMMMEd(_tag(lang)).format(toCairo(utc));
String formatTime(DateTime utc, String lang) => DateFormat.jm(_tag(lang)).format(toCairo(utc));

/// Cairo calendar date as YYYY-MM-DD.
String cairoDateOf(DateTime utc) => DateFormat('yyyy-MM-dd').format(toCairo(utc));
String cairoToday() => cairoDateOf(DateTime.now().toUtc());

String addDays(String date, int n) {
  final d = DateTime.utc(int.parse(date.substring(0, 4)), int.parse(date.substring(5, 7)), int.parse(date.substring(8, 10))).add(Duration(days: n));
  return DateFormat('yyyy-MM-dd').format(d);
}

/// 0=Sunday..6=Saturday, matching the server's weekday convention.
int weekdayOf(String date) => DateTime.utc(int.parse(date.substring(0, 4)), int.parse(date.substring(5, 7)), int.parse(date.substring(8, 10))).weekday % 7;

/// UTC instant of a Cairo wall-clock time.
DateTime cairoWallToUtc(int y, int m, int d, int hour, int minute) => tz.TZDateTime(cairo, y, m, d, hour, minute).toUtc();

String dayLabel(String date, String lang) =>
    DateFormat.MMMEd(_tag(lang)).format(DateTime.utc(int.parse(date.substring(0, 4)), int.parse(date.substring(5, 7)), int.parse(date.substring(8, 10))));

String hhmm(int minutes) => '${(minutes ~/ 60).toString().padLeft(2, '0')}:${(minutes % 60).toString().padLeft(2, '0')}';
